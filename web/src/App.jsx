import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useDebouncedCallback, useDebouncedValue, useRafThrottle } from './timing';

const sections = ['Overview', 'Account Credentials', 'Departments', 'Faculty', 'Courses', 'Modules', 'Students', 'Enrollments', 'Batches & Sessions', 'Attendance', 'Attendance reports', 'Fees', 'Payments'];
const apiResources = { Students: 'students', Faculty: 'faculty', Departments: 'departments', Courses: 'courses', Modules: 'modules', 'Batches & Sessions': 'batches', Enrollments: 'enrollments', Attendance: 'attendance', 'Attendance reports': 'attendance/report', Fees: 'fee-records', Payments: 'payments' };
const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 420;
const SIDEBAR_DEFAULT_WIDTH = 250;
const iconPaths = {
  Overview: ['M3 3h8v8H3z', 'M13 3h8v5h-8z', 'M13 10h8v11h-8z', 'M3 13h8v8H3z'],
  'Account Credentials': ['M7 14a5 5 0 1 1 4.2-2.3L21 21', 'M16 16l2-2', 'M18 18l2-2'],
  Students: ['M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M20 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  Departments: ['M3 21h18', 'M5 21V5l7-2 7 2v16', 'M9 8h1', 'M14 8h1', 'M9 12h1', 'M14 12h1', 'M10 21v-5h4v5'],
  Faculty: ['M12 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M5 21a7 7 0 0 1 14 0', 'm16 11 2 2 4-4'],
  Courses: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
  Modules: ['M3 3h8v8H3z', 'M13 3h8v8h-8z', 'M3 13h8v8H3z', 'M13 13h8v8h-8z'],
  'Module packages': ['m12 3 9 5-9 5-9-5 9-5z', 'M3 8v8l9 5 9-5V8', 'M12 13v8'],
  'Batches & Sessions': ['M3 7h8v8H3z', 'M13 7h8v8h-8z', 'M8 17h8v4H8z', 'M7 3h10v2H7z'],
  Batches: ['M3 7h8v8H3z', 'M13 7h8v8h-8z', 'M8 17h8v4H8z', 'M7 3h10v2H7z'],
  Enrollments: ['M8 3h8l2 2h3v16H3V5h3l2-2z', 'M8 11h8', 'M8 15h8'],
  Sessions: ['M8 2v4', 'M16 2v4', 'M3 9h18', 'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z', 'm9 15 2 2 4-4'],
  Attendance: ['M22 11.1V12a10 10 0 1 1-5.9-9.1', 'm9 11 3 3L22 4'],
  'Attendance reports': ['M3 3v18h18', 'M8 16v-4', 'M13 16V8', 'M18 16v-7'],
  Fees: ['M4 3h16v18l-3-2-3 2-3-2-3 2-4-2V3z', 'M8 8h8', 'M8 12h8', 'M8 16h4'],
  Payments: ['M2 7h20v13H2z', 'M2 11h20', 'M6 16h4', 'M2 7l2-4h16l2 4'],
  edit: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z'],
  shield: ['M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z', 'm9 12 2 2 4-4'],
  camera: ['M14 5h-4l-2 3H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-4z', 'M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
  image: ['M4 4h16v16H4z', 'm4 15 5-5 4 4 3-3 4 4', 'M9 9h.01'],
  trash: ['M3 6h18', 'M8 6V4h8v2', 'm19 6-1 14H6L5 6', 'M10 11v5', 'M14 11v5'],
  archive: ['M3 4h18v4H3z', 'M5 8v12h14V8', 'M10 12h4'],
  power: ['M12 2v10', 'M18.4 6.6a9 9 0 1 1-12.8 0'],
  logout: ['M10 17l5-5-5-5', 'M15 12H3', 'M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7'],
  save: ['M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z', 'M17 21v-8H7v8', 'M7 3v5h8'],
  close: ['m18 6-12 12', 'm6 6 12 12'],
  key: ['M21 2l-2 2', 'M7 14a5 5 0 1 1 4.2-2.3L21 21', 'M16 16l2-2'],
  filter: ['M3 4h18l-7 8.5v5l-4 2v-7L3 4z'],
};

function AppIcon({ name, size = 18, className = '' }) {
  return <svg className={`app-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{(iconPaths[name] || iconPaths.Overview).map((path, index) => <path d={path} key={`${name}-${index}`} />)}</svg>;
}

function RoleBadge({ role, size = 'sm' }) {
  if (!role) return null;
  const normalized = String(role).toUpperCase();
  const label = normalized === 'ADMIN' ? 'Admin' : normalized === 'FACULTY' ? 'Faculty' : 'Student';
  const icon = normalized === 'ADMIN' ? '★ ' : normalized === 'FACULTY' ? '🎓 ' : normalized === 'STUDENT' ? '📚 ' : '';
  return <span className={`role-badge role-badge-${normalized.toLowerCase()} ${size === 'lg' ? 'role-badge-lg' : ''}`}>{icon}{label}</span>;
}

function indiaTodayIso() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function formatRecordValue(field, value) {
  if (value == null) return '-';
  if (typeof value === 'object') return JSON.stringify(value);
  const raw = String(value);
  if (!/(date|_at|_on|time|recorded at|created at)/i.test(field)) return raw;
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  if (field === 'Admission recorded at') return date.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });
  const options = { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' };
  if (/[T ]\d{2}:\d{2}/.test(raw)) Object.assign(options, { hour: '2-digit', minute: '2-digit', hour12: true });
  return date.toLocaleString('en-IN', options);
}

function randomHex(length = 12) {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  try {
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else throw new Error('Secure random values are unavailable.');
  } catch {
    for (let index = 0; index < bytes.length; index++) bytes[index] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').slice(0, length);
}

function randomId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${randomHex(16)}`;
}

const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function buildAutoBatchName(moduleName, selectedDays, startTime, endTime, startDate) {
  const parts = [];
  if (moduleName) parts.push(moduleName);
  const ordered = WEEK_DAYS.filter(d => selectedDays.includes(d));
  if (ordered.length) {
    const key = ordered.join(',');
    if (key === 'Mon,Tue,Wed,Thu,Fri') parts.push('Weekday');
    else if (key === 'Sun,Sat') parts.push('Weekend');
    else if (ordered.length === 7) parts.push('Daily');
    else parts.push(`(${ordered.join(', ')})`);
  }
  if (startTime && endTime) {
    parts.push(`(${formatTime12h(startTime)} - ${formatTime12h(endTime)})`);
  } else if (startTime) {
    parts.push(`(${formatTime12h(startTime)})`);
  }
  if (startDate) {
    const m = String(startDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const label = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      parts.push(`· ${label}`);
    }
  }
  return parts.join(' ');
}

const ATTENDANCE_META = {
  PRESENT: { short: 'P', label: 'Present', cls: 'att-present' },
  ABSENT: { short: 'A', label: 'Absent', cls: 'att-absent' },
  LATE: { short: 'L', label: 'Late', cls: 'att-late' },
  LEAVE: { short: 'LV', label: 'Leave', cls: 'att-leave' },
};

function AnimatedTabs({ ariaLabel, tabs, value, onChange }) {
  const wrapRef = useRef(null);
  const btnRefs = useRef({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  useEffect(() => {
    function syncIndicator() {
      const btn = btnRefs.current[value];
      if (!btn) {
        setIndicator(prev => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true });
    }
    syncIndicator();
    const frame = requestAnimationFrame(syncIndicator);
    window.addEventListener('resize', syncIndicator);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', syncIndicator);
    };
  }, [value, tabs.map(t => `${t.value}:${t.count ?? ''}`).join('|')]);

  return (
    <div ref={wrapRef} className="ses-tabs" role="tablist" aria-label={ariaLabel}>
      {indicator.ready && (
        <span
          className="ses-tab-indicator"
          aria-hidden="true"
          style={{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }}
        />
      )}
      {tabs.map(tab => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={el => { if (el) btnRefs.current[tab.value] = el; else delete btnRefs.current[tab.value]; }}
            type="button"
            role="tab"
            aria-selected={active}
            className={`ses-tab ${active ? 'active' : ''}`}
            onClick={() => onChange(tab.value)}
          >
            {tab.label}
            {tab.count !== undefined && <span className="enr-count-chip">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

async function fetchAllPages(path, options = {}) {
  const all = [];
  let nextPath = path;
  let guard = 0;
  while (nextPath && guard < 30) {
    const data = await api(nextPath, options);
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) all.push(...data.results);
    else return data;
    if (!data.next) break;
    try {
      const parsed = new URL(data.next, window.location.origin);
      const apiPrefix = '/api/v1';
      const relPath = parsed.pathname.startsWith(apiPrefix) ? parsed.pathname.slice(apiPrefix.length) : parsed.pathname;
      nextPath = `${relPath}${parsed.search}`;
    } catch {
      break;
    }
    guard += 1;
  }
  return all;
}

function getAttendanceBatchKey(rec) {
  return rec.batch_id != null ? `id:${rec.batch_id}` : `name:${rec.batch_name || 'Unassigned batch'}`;
}

function getBatchObjectKey(batch) {
  return batch.id != null ? `id:${batch.id}` : `name:${batch.name || 'Unassigned batch'}`;
}

function summarizeAttendanceStatuses(records) {
  const counts = { PRESENT: 0, ABSENT: 0, LATE: 0, LEAVE: 0 };
  for (const r of records) {
    if (counts[r.status] !== undefined) counts[r.status] += 1;
  }
  const total = records.length;
  const pct = total ? Math.round(((counts.PRESENT + counts.LATE * 0.5) / total) * 100) : 0;
  return { counts, total, pct };
}

function formatShortSessionDate(dateIso) {
  const m = String(dateIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateIso || '-';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function batchToneClass(counts, total) {
  if (!total) return 'att-more';
  if (counts.ABSENT > 0 && counts.PRESENT === 0 && counts.LATE === 0 && counts.LEAVE === 0) return 'att-absent';
  if (counts.PRESENT === total) return 'att-present';
  if (counts.ABSENT > 0) return 'att-absent';
  if (counts.LATE > 0) return 'att-late';
  return 'att-leave';
}

function compactBatchStatusSummary(counts) {
  const parts = [];
  if (counts.PRESENT) parts.push(`${counts.PRESENT}P`);
  if (counts.ABSENT) parts.push(`${counts.ABSENT}A`);
  if (counts.LATE) parts.push(`${counts.LATE}L`);
  if (counts.LEAVE) parts.push(`${counts.LEAVE}LV`);
  return parts.join(' ');
}

function AttendanceCalendar({ items, batches = [], userRole }) {
  const [selectedBatch, setSelectedBatch] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const [collapsedDayBatches, setCollapsedDayBatches] = useState({});
  const todayIso = indiaTodayIso();
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);

  const batchMetaByKey = new Map();
  for (const b of batches || []) {
    batchMetaByKey.set(getBatchObjectKey(b), {
      key: getBatchObjectKey(b),
      name: b.name || `Batch #${b.id}`,
      moduleName: b.module_name || '',
      courseName: b.course_name || '',
      departmentName: b.department_name || 'Unassigned',
      facultyNames: b.faculty_names || [],
    });
  }
  for (const item of items || []) {
    const k = getAttendanceBatchKey(item);
    if (!batchMetaByKey.has(k)) {
      batchMetaByKey.set(k, {
        key: k,
        name: item.batch_name || 'Unassigned batch',
        moduleName: item.module_name || '',
        courseName: item.course_name || '',
        departmentName: item.department_name || 'Unassigned',
        facultyNames: [],
      });
    }
  }
  const batchOptions = Array.from(batchMetaByKey.values()).sort((a, b) => a.name.localeCompare(b.name));
  const students = Array.from(new Set((items || []).map(item => item.student_name).filter(Boolean))).sort();
  const modules = Array.from(new Set((items || []).map(item => item.module_name).filter(Boolean))).sort();

  const filtered = (items || []).filter(item => {
    if (selectedBatch !== 'ALL' && getAttendanceBatchKey(item) !== selectedBatch) return false;
    if (userRole !== 'STUDENT' && selectedStudent !== 'ALL' && item.student_name !== selectedStudent) return false;
    if (selectedModule !== 'ALL' && item.module_name !== selectedModule) return false;
    return true;
  });

  const latestDate = filtered.map(item => item.session_date).filter(Boolean).sort().at(-1);
  const [cursor, setCursor] = useState(() => {
    if (latestDate) {
      const [y, m] = latestDate.split('-').map(Number);
      return { year: y, month: m };
    }
    return { year: todayYear, month: todayMonth };
  });
  const [selectedDate, setSelectedDate] = useState(latestDate || '');

  useEffect(() => {
    if (latestDate) {
      const [y, m] = latestDate.split('-').map(Number);
      setCursor({ year: y, month: m });
      setSelectedDate(latestDate);
    } else {
      setSelectedDate('');
    }
  }, [latestDate]);

  const monthPrefix = `${cursor.year}-${String(cursor.month).padStart(2, '0')}`;
  const monthItems = filtered.filter(item => String(item.session_date || '').startsWith(monthPrefix));

  const byDate = {};
  for (const item of monthItems) {
    if (!item.session_date) continue;
    (byDate[item.session_date] ||= []).push(item);
  }

  function groupRecordsByBatch(records) {
    const map = new Map();
    for (const rec of records) {
      const key = getAttendanceBatchKey(rec);
      const meta = batchMetaByKey.get(key);
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: meta?.name || rec.batch_name || 'Unassigned batch',
          moduleName: rec.module_name || meta?.moduleName || '',
          courseName: rec.course_name || meta?.courseName || '',
          departmentName: rec.department_name || meta?.departmentName || 'Unassigned',
          facultyNames: meta?.facultyNames || [],
          sessions: new Set(),
          records: [],
        });
      }
      const group = map.get(key);
      if (rec.session_starts_at || rec.session_topic) {
        const timeStr = rec.session_starts_at ? `${String(rec.session_starts_at).slice(0, 5)}–${String(rec.session_ends_at || '').slice(0, 5)}` : '';
        group.sessions.add([timeStr, rec.session_topic].filter(Boolean).join(' · '));
      }
      group.records.push(rec);
    }
    return Array.from(map.values())
      .map(group => ({
        ...group,
        ...summarizeAttendanceStatuses(group.records),
        records: [...group.records].sort((a, b) => String(a.student_name || '').localeCompare(String(b.student_name || ''))),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  const { counts, total: totalMonth, pct } = summarizeAttendanceStatuses(monthItems);

  const firstWeekday = new Date(cursor.year, cursor.month - 1, 1).getDay();
  const daysInMonth = new Date(cursor.year, cursor.month, 0).getDate();
  const monthTitle = new Date(cursor.year, cursor.month - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  function shiftMonth(delta) {
    const next = new Date(cursor.year, cursor.month - 1 + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 });
    setSelectedDate('');
  }

  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);

  const selectedRecords = selectedDate ? (byDate[selectedDate] || []) : [];
  const selectedDayBatches = groupRecordsByBatch(selectedRecords);

  return <div className="att-calendar-wrap">
    <div className="att-calendar-controls">
      <div className="att-month-nav">
        <button type="button" className="btn btn-sm btn-outline-secondary" aria-label="Previous month" onClick={() => shiftMonth(-1)}>&lsaquo;</button>
        <strong>{monthTitle}</strong>
        <button type="button" className="btn btn-sm btn-outline-secondary" aria-label="Next month" onClick={() => shiftMonth(1)}>&rsaquo;</button>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { setCursor({ year: todayYear, month: todayMonth }); setSelectedDate(todayIso); }}>Today</button>
      </div>
      <div className="att-filter-row">
        {batchOptions.length > 1 && (
          <ThemedSelect className="form-select form-select-sm" aria-label="Filter calendar by batch" value={selectedBatch} onChange={e => setSelectedBatch(e.target.value)}>
            <option value="ALL">All batches ({batchOptions.length})</option>
            {batchOptions.map(b => <option key={b.key} value={b.key}>{b.name}</option>)}
          </ThemedSelect>
        )}
        {modules.length > 1 && (
          <ThemedSelect className="form-select form-select-sm" aria-label="Filter by module" value={selectedModule} onChange={e => setSelectedModule(e.target.value)}>
            <option value="ALL">All modules</option>
            {modules.map(name => <option key={name} value={name}>{name}</option>)}
          </ThemedSelect>
        )}
        {userRole !== 'STUDENT' && students.length > 1 && (
          <ThemedSelect className="form-select form-select-sm" aria-label="Filter by student" value={selectedStudent} onChange={e => setSelectedStudent(e.target.value)}>
            <option value="ALL">All students</option>
            {students.map(name => <option key={name} value={name}>{name}</option>)}
          </ThemedSelect>
        )}
      </div>
    </div>

    <div className="att-summary-strip">
      <span className="att-stat att-present"><b>P</b> Present: {counts.PRESENT}</span>
      <span className="att-stat att-absent"><b>A</b> Absent: {counts.ABSENT}</span>
      <span className="att-stat att-late"><b>L</b> Late: {counts.LATE}</span>
      <span className="att-stat att-leave"><b>LV</b> Leave: {counts.LEAVE}</span>
      <span className="att-stat att-rate">Attendance: <strong>{totalMonth ? `${pct}%` : '-'}</strong></span>
    </div>

    <div className="att-calendar-grid" role="grid" aria-label={`Attendance calendar for ${monthTitle}`}>
      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
        <div className="att-weekday" key={day}>{day}</div>
      ))}
      {cells.map((day, index) => {
        if (!day) return <div className="att-day att-day-empty" key={`empty-${index}`} />;
        const dateIso = `${monthPrefix}-${String(day).padStart(2, '0')}`;
        const records = byDate[dateIso] || [];
        const dayBatches = groupRecordsByBatch(records);
        const isToday = dateIso === todayIso;
        const isSelected = dateIso === selectedDate;
        const dayTooltip = dayBatches.length
          ? dayBatches.map(b => `${b.name}: ${compactBatchStatusSummary(b.counts)}`).join('\n')
          : dateIso;
        return (
          <button
            type="button"
            key={dateIso}
            className={`att-day ${records.length ? 'has-records' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
            onClick={() => setSelectedDate(dateIso)}
            title={dayTooltip}
          >
            <div className="att-day-top">
              <span className="att-day-num">{day}</span>
              {dayBatches.length > 0 && <span className="att-day-batch-count">{dayBatches.length}b</span>}
            </div>
            {dayBatches.length > 0 && (
              <div className="att-day-batches">
                {dayBatches.slice(0, 2).map(batch => {
                  const tone = batchToneClass(batch.counts, batch.total);
                  return (
                    <div key={batch.key} className={`att-day-batch-chip ${tone}`}>
                      <span className="att-day-batch-name">{batch.name}</span>
                      <span className="att-day-batch-stat">{compactBatchStatusSummary(batch.counts)}</span>
                    </div>
                  );
                })}
                {dayBatches.length > 2 && (
                  <span className="att-pill att-more">+{dayBatches.length - 2} batch{dayBatches.length - 2 === 1 ? '' : 'es'}</span>
                )}
              </div>
            )}
          </button>
        );
      })}
    </div>

    {selectedDate && (
      <div key={selectedDate} className="att-day-details ses-tab-panel">
        <div className="att-day-details-head">
          <strong>{formatRecordValue('date', selectedDate)}</strong>
          <span>
            {selectedDayBatches.length
              ? `${selectedDayBatches.length} batch${selectedDayBatches.length === 1 ? '' : 'es'} · ${selectedRecords.length} attendance record${selectedRecords.length === 1 ? '' : 's'}`
              : 'No attendance sessions recorded'}
          </span>
        </div>
        {selectedDayBatches.length > 0 && (
          <div className="att-day-batch-list">
            {selectedDayBatches.map(batch => {
              const collapseKey = `${selectedDate}:${batch.key}`;
              const isCollapsed = Boolean(collapsedDayBatches[collapseKey]);
              const sessionList = Array.from(batch.sessions);
              return (
                <div className="att-batch-card" key={batch.key}>
                  <button
                    type="button"
                    className="att-batch-head cm-collapse-btn"
                    aria-expanded={!isCollapsed}
                    onClick={() => setCollapsedDayBatches(prev => ({ ...prev, [collapseKey]: !prev[collapseKey] }))}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <span className={`cm-chevron ${isCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                        <strong style={{ fontSize: 13.5 }}>{batch.name}</strong>
                        {batch.departmentName && batch.departmentName !== 'Unassigned' && <span className="cm-subpill">{batch.departmentName}</span>}
                        {batch.moduleName && <span className="cm-subpill">{batch.moduleName}</span>}
                      </div>
                      {(sessionList.length > 0 || batch.facultyNames.length > 0) && (
                        <small className="muted d-block mt-1">
                          {batch.facultyNames.length > 0 ? `Faculty: ${batch.facultyNames.join(', ')}` : ''}
                          {batch.facultyNames.length > 0 && sessionList.length > 0 ? ' · ' : ''}
                          {sessionList.join(' | ')}
                        </small>
                      )}
                    </div>
                    <div className="d-flex align-items-center gap-1 flex-wrap flex-shrink-0">
                      <span className="enr-count-chip">{batch.total} student{batch.total === 1 ? '' : 's'}</span>
                      {['PRESENT', 'ABSENT', 'LATE', 'LEAVE'].map(st => {
                        if (!batch.counts[st]) return null;
                        const meta = ATTENDANCE_META[st];
                        return <span key={st} className={`att-pill ${meta.cls}`}>{meta.short}: {batch.counts[st]}</span>;
                      })}
                      <span className="att-pill att-more">{batch.pct}%</span>
                    </div>
                  </button>
                  {!isCollapsed && (
                    <div className="att-day-list cm-collapse-body">
                      {batch.records.map(rec => {
                        const meta = ATTENDANCE_META[rec.status] || { short: '?', label: rec.status, cls: '' };
                        return (
                          <div className="att-day-item" key={rec.id}>
                            <div className="d-flex align-items-center gap-2 att-day-item-main" style={{ minWidth: 0, flex: '1 1 200px' }}>
                              {userRole !== 'STUDENT' && (
                                <span className="avatar avatar-student" style={{ width: 28, height: 28, fontSize: 11, flex: '0 0 28px' }}>
                                  {(rec.student_name || 'S')[0]?.toUpperCase()}
                                </span>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <strong className="text-break">{userRole !== 'STUDENT' ? (rec.student_name || 'Student') : (rec.module_name || batch.name)}</strong>
                                {(rec.session_topic || rec.remarks || rec.session_starts_at) && (
                                  <small className="text-break">
                                    {rec.session_starts_at ? `${String(rec.session_starts_at).slice(0, 5)}–${String(rec.session_ends_at || '').slice(0, 5)}` : ''}
                                    {rec.session_topic ? `${rec.session_starts_at ? ' · ' : ''}${rec.session_topic}` : ''}
                                    {rec.remarks ? ` · Note: ${rec.remarks}` : ''}
                                  </small>
                                )}
                              </div>
                            </div>
                            <span className={`att-status-badge flex-shrink-0 ${meta.cls}`}>{meta.short} · {meta.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    )}
  </div>;
}

function AttendanceTableView({ items, batches = [], userRole }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [collapsedDepts, setCollapsedDepts] = useState({});
  const [collapsedBatches, setCollapsedBatches] = useState({});
  const debouncedSearch = useDebouncedValue(search, 220);
  const q = debouncedSearch.trim().toLowerCase();

  const statusFiltered = (items || []).filter(rec => statusFilter === 'ALL' || rec.status === statusFilter);
  const batchGroupMap = new Map();

  for (const batch of batches || []) {
    const key = getBatchObjectKey(batch);
    batchGroupMap.set(key, {
      key,
      id: batch.id,
      name: batch.name || `Batch #${batch.id}`,
      departmentName: batch.department_name || 'Unassigned',
      courseName: batch.course_name || '',
      moduleName: batch.module_name || '',
      facultyNames: batch.faculty_names || [],
      enrolledStudents: batch.students || [],
      batchStatus: batch.status || '',
      records: [],
    });
  }

  for (const rec of items || []) {
    const key = getAttendanceBatchKey(rec);
    if (!batchGroupMap.has(key)) {
      batchGroupMap.set(key, {
        key,
        id: rec.batch_id || null,
        name: rec.batch_name || 'Unassigned batch',
        departmentName: rec.department_name || 'Unassigned',
        courseName: rec.course_name || '',
        moduleName: rec.module_name || '',
        facultyNames: [],
        enrolledStudents: [],
        batchStatus: '',
        records: [],
      });
    }
  }

  for (const rec of statusFiltered) {
    const key = getAttendanceBatchKey(rec);
    const group = batchGroupMap.get(key);
    if (!group) continue;
    if (q) {
      const hay = [
        rec.student_name,
        rec.module_name,
        rec.batch_name,
        rec.course_name,
        rec.department_name,
        rec.session_topic,
        rec.session_date,
      ];
      if (!hay.some(v => String(v || '').toLowerCase().includes(q))) continue;
    }
    group.records.push(rec);
  }

  const allBatchesList = Array.from(batchGroupMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const filterBatchesList = deptFilter === 'ALL' ? allBatchesList : allBatchesList.filter(b => b.departmentName === deptFilter);
  const allDepts = Array.from(new Set(allBatchesList.map(b => b.departmentName || 'Unassigned'))).sort();

  useEffect(() => {
    if (batchFilter !== 'ALL' && !filterBatchesList.some(b => b.key === batchFilter)) {
      setBatchFilter('ALL');
    }
  }, [deptFilter]);

  const visibleBatches = allBatchesList.filter(group => {
    if (deptFilter !== 'ALL' && group.departmentName !== deptFilter) return false;
    if (batchFilter !== 'ALL' && group.key !== batchFilter) return false;
    if (statusFilter !== 'ALL' || q) {
      if (q && [group.name, group.moduleName, group.courseName, group.departmentName, ...group.enrolledStudents].some(v => String(v || '').toLowerCase().includes(q))) {
        return statusFilter === 'ALL' || group.records.length > 0;
      }
      return group.records.length > 0;
    }
    return group.records.length > 0 || group.enrolledStudents.length > 0 || (batches || []).some(b => getBatchObjectKey(b) === group.key);
  });

  const deptGroups = new Map();
  for (const group of visibleBatches) {
    const dept = group.departmentName || 'Unassigned';
    if (!deptGroups.has(dept)) deptGroups.set(dept, []);
    deptGroups.get(dept).push(group);
  }
  const visibleDepts = Array.from(deptGroups.keys()).sort();

  const statusCounts = {
    ALL: (items || []).length,
    PRESENT: (items || []).filter(r => r.status === 'PRESENT').length,
    ABSENT: (items || []).filter(r => r.status === 'ABSENT').length,
    LATE: (items || []).filter(r => r.status === 'LATE').length,
    LEAVE: (items || []).filter(r => r.status === 'LEAVE').length,
  };
  const activeFilterCount = (deptFilter !== 'ALL' ? 1 : 0) + (batchFilter !== 'ALL' ? 1 : 0) + (sortOrder !== 'desc' ? 1 : 0);

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      <div className="d-flex align-items-center gap-2 flex-wrap" style={{ flex: '1 1 260px' }}>
        <input className="form-control form-control-sm" style={{ maxWidth: 260 }} type="search" placeholder="Search batch, student, module..." value={search} onChange={e => setSearch(e.target.value)} />
        <AnimatedTabs
          ariaLabel="Filter by attendance status"
          value={statusFilter}
          onChange={setStatusFilter}
          tabs={[['ALL', 'All'], ['PRESENT', 'Present'], ['ABSENT', 'Absent'], ['LATE', 'Late'], ['LEAVE', 'Leave']].map(([val, lbl]) => ({ value: val, label: lbl, count: statusCounts[val] }))}
        />
      </div>
      <div className="ses-filter-wrap">
        <button
          type="button"
          className={`btn btn-sm ${activeFilterCount ? 'btn-outline-primary' : 'btn-outline-secondary'} button-icon`}
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen(open => !open)}
        >
          <AppIcon name="filter" size={14} />
          Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
        {filterOpen && (
          <div className="ses-filter-popover" role="region" aria-label="Attendance table filters">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <strong style={{ fontSize: 13 }}>Filter &amp; sort attendance</strong>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none"
                  onClick={() => { setDeptFilter('ALL'); setBatchFilter('ALL'); setSortOrder('desc'); }}
                >
                  Reset
                </button>
              )}
            </div>
            {allDepts.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Department</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter attendance by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
                  <option value="ALL">All departments ({allDepts.length})</option>
                  {allDepts.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {filterBatchesList.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Batch</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter attendance by batch" value={batchFilter} onChange={e => setBatchFilter(e.target.value)}>
                  <option value="ALL">All batches ({filterBatchesList.length})</option>
                  {filterBatchesList.map(b => <option key={b.key} value={b.key}>{b.name}</option>)}
                </ThemedSelect>
              </div>
            )}
            <div>
              <label className="form-label mb-1">Session date columns</label>
              <div className="d-flex gap-2">
                <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'desc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('desc')}>Newest first ↓</button>
                <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'asc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('asc')}>Oldest first ↑</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>

    {visibleDepts.length === 0 ? (
      <div key={statusFilter} className="empty-state ses-tab-panel"><span>?</span><strong>No matching batch attendance</strong><small>Try a different search or filter.</small></div>
    ) : (
      <div key={statusFilter} className="ses-faculty-list ses-tab-panel">
        {visibleDepts.map(deptName => {
          const deptBatches = deptGroups.get(deptName);
          const isDeptCollapsed = Boolean(collapsedDepts[deptName]);
          const deptRecordCount = deptBatches.reduce((sum, b) => sum + b.records.length, 0);
          return (
            <article className="cm-card" key={deptName}>
              <button
                type="button"
                className="cm-card-head cm-collapse-btn"
                aria-expanded={!isDeptCollapsed}
                onClick={() => setCollapsedDepts(prev => ({ ...prev, [deptName]: !prev[deptName] }))}
                style={isDeptCollapsed ? { borderBottom: 0, paddingBottom: 0 } : undefined}
              >
                <div>
                  <h4>{deptName}</h4>
                  <span className="cm-dept">{deptBatches.length} batch{deptBatches.length === 1 ? '' : 'es'} · {deptRecordCount} attendance record{deptRecordCount === 1 ? '' : 's'}</span>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <span className="enr-count-chip">{deptBatches.length} batch{deptBatches.length === 1 ? '' : 'es'}</span>
                  <span className={`cm-chevron ${isDeptCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                </div>
              </button>

              {!isDeptCollapsed && (
                <div className="att-dept-batches cm-collapse-body">
                  {deptBatches.map(batch => {
                    const isBatchCollapsed = Boolean(collapsedBatches[batch.key]);
                    const sessionMap = new Map();
                    const studentRecordsMap = new Map();
                    const cellMap = new Map();

                    for (const rec of batch.records) {
                      const sesKey = rec.session != null ? `ses:${rec.session}` : `dt:${rec.session_date || ''}:${rec.session_starts_at || ''}:${rec.session_topic || ''}`;
                      if (!sessionMap.has(sesKey)) {
                        sessionMap.set(sesKey, {
                          key: sesKey,
                          date: rec.session_date || '',
                          startsAt: rec.session_starts_at ? String(rec.session_starts_at).slice(0, 5) : '',
                          endsAt: rec.session_ends_at ? String(rec.session_ends_at).slice(0, 5) : '',
                          topic: rec.session_topic || '',
                        });
                      }
                      const studentName = rec.student_name || 'Student';
                      if (!studentRecordsMap.has(studentName)) studentRecordsMap.set(studentName, []);
                      studentRecordsMap.get(studentName).push(rec);
                      cellMap.set(`${studentName}::${sesKey}`, rec);
                    }

                    const sessions = Array.from(sessionMap.values()).sort((a, b) => {
                      const cmpDate = sortOrder === 'asc' ? String(a.date).localeCompare(String(b.date)) : String(b.date).localeCompare(String(a.date));
                      if (cmpDate !== 0) return cmpDate;
                      return sortOrder === 'asc' ? String(a.startsAt).localeCompare(String(b.startsAt)) : String(b.startsAt).localeCompare(String(a.startsAt));
                    });
                    const studentNames = Array.from(studentRecordsMap.keys()).sort((a, b) => a.localeCompare(b));
                    const { counts, total, pct } = summarizeAttendanceStatuses(batch.records);

                    return (
                      <div className="att-batch-panel" key={batch.key}>
                        <button
                          type="button"
                          className="att-batch-head cm-collapse-btn"
                          aria-expanded={!isBatchCollapsed}
                          onClick={() => setCollapsedBatches(prev => ({ ...prev, [batch.key]: !prev[batch.key] }))}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div className="d-flex align-items-center gap-2 flex-wrap">
                              <span className={`cm-chevron ${isBatchCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                              <strong style={{ fontSize: 14, color: 'var(--mit-ink)' }}>{batch.name}</strong>
                              {batch.batchStatus && (
                                <span className={`mod-assign-pill ${batch.batchStatus === 'ACTIVE' ? 'is-ongoing' : batch.batchStatus === 'COMPLETED' ? 'is-completed' : 'is-planned'}`} style={{ fontSize: 10 }}>
                                  {batch.batchStatus}
                                </span>
                              )}
                              {batch.courseName && <span className="cm-subpill">{batch.courseName}</span>}
                              {batch.moduleName && <span className="cm-subpill">{batch.moduleName}</span>}
                            </div>
                            <small className="muted d-block mt-1">
                              {batch.facultyNames.length > 0 ? `Faculty: ${batch.facultyNames.join(', ')} · ` : ''}
                              {studentNames.length || batch.enrolledStudents.length} student{(studentNames.length || batch.enrolledStudents.length) === 1 ? '' : 's'} · {sessions.length} session{sessions.length === 1 ? '' : 's'}
                            </small>
                          </div>
                          <div className="d-flex align-items-center gap-1 flex-wrap flex-shrink-0">
                            {['PRESENT', 'ABSENT', 'LATE', 'LEAVE'].map(st => {
                              if (!counts[st]) return null;
                              const meta = ATTENDANCE_META[st];
                              return <span key={st} className={`att-pill ${meta.cls}`}>{meta.short}: {counts[st]}</span>;
                            })}
                            {total > 0 && <span className="att-stat att-rate" style={{ marginLeft: 4, padding: '3px 9px', fontSize: 11 }}>{pct}%</span>}
                          </div>
                        </button>

                        {!isBatchCollapsed && (
                          <div className="att-batch-body cm-collapse-body">
                            {sessions.length > 0 ? (
                              <div className="table-responsive">
                                <table className="table align-middle att-matrix-table mb-0">
                                  <thead>
                                    <tr>
                                      <th className="att-sticky-col">{userRole === 'STUDENT' ? 'Student' : `Students (${studentNames.length})`}</th>
                                      <th>Attendance</th>
                                      {sessions.map(ses => (
                                        <th key={ses.key} title={[formatRecordValue('date', ses.date), ses.startsAt ? `${ses.startsAt}–${ses.endsAt}` : '', ses.topic].filter(Boolean).join(' · ')}>
                                          <div className="att-ses-col-head">
                                            <span>{formatShortSessionDate(ses.date)}</span>
                                            {ses.startsAt && <small>{ses.startsAt}</small>}
                                            {ses.topic && <small className="att-ses-col-topic">{ses.topic}</small>}
                                          </div>
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {studentNames.map(studentName => {
                                      const stRecords = studentRecordsMap.get(studentName) || [];
                                      const stSummary = summarizeAttendanceStatuses(stRecords);
                                      return (
                                        <tr key={studentName}>
                                          <td className="att-sticky-col">
                                            <div className="d-flex align-items-center gap-2">
                                              {userRole !== 'STUDENT' && (
                                                <span className="avatar avatar-student" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>
                                                  {studentName[0]?.toUpperCase() || 'S'}
                                                </span>
                                              )}
                                              <strong>{studentName}</strong>
                                            </div>
                                          </td>
                                          <td>
                                            <div className="d-flex align-items-center gap-1 flex-nowrap">
                                              <span className={`att-pill ${batchToneClass(stSummary.counts, stSummary.total)}`} style={{ minWidth: 38 }}>
                                                {stSummary.pct}%
                                              </span>
                                              <small className="muted" style={{ whiteSpace: 'nowrap' }}>
                                                ({stSummary.counts.PRESENT + stSummary.counts.LATE * 0.5}/{stSummary.total})
                                              </small>
                                            </div>
                                          </td>
                                          {sessions.map(ses => {
                                            const rec = cellMap.get(`${studentName}::${ses.key}`);
                                            if (!rec) return <td key={ses.key} className="text-center muted">-</td>;
                                            const meta = ATTENDANCE_META[rec.status] || { short: '?', label: rec.status, cls: '' };
                                            return (
                                              <td key={ses.key}>
                                                <span
                                                  className={`att-status-badge ${meta.cls}`}
                                                  title={[studentName, formatRecordValue('date', ses.date), meta.label, ses.topic, rec.remarks].filter(Boolean).join(' · ')}
                                                >
                                                  {meta.short} · {meta.label}
                                                </span>
                                              </td>
                                            );
                                          })}
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <div className="att-empty-batch">
                                <small className="muted d-block mb-2">No attendance sessions recorded yet for this batch.</small>
                                {batch.enrolledStudents.length > 0 && (
                                  <div className="d-flex flex-wrap gap-1">
                                    {batch.enrolledStudents.map((name, idx) => (
                                      <span key={`${name}-${idx}`} className="cm-subpill">{name}</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>
    )}
  </div>;
}

function CourseModulesView({ modules, packages, courses, isAdmin, onEditModule, onDeleteModule, onDeletePackage }) {
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [collapsed, setCollapsed] = useState({});
  const courseMap = new Map();

  for (const c of courses || []) {
    courseMap.set(c.id, { id: c.id, name: c.name, department: c.department_name || 'Unassigned', modules: [], packages: [] });
  }
  for (const m of modules || []) {
    if (!courseMap.has(m.course)) {
      courseMap.set(m.course, { id: m.course, name: m.course_name || 'Course', department: m.department_name || 'Unassigned', modules: [], packages: [] });
    }
    courseMap.get(m.course).modules.push(m);
  }
  for (const p of packages || []) {
    if (!courseMap.has(p.course)) {
      courseMap.set(p.course, { id: p.course, name: p.course_name || 'Course', department: 'Unassigned', modules: [], packages: [] });
    }
    courseMap.get(p.course).packages.push(p);
  }

  const allGroups = Array.from(courseMap.values()).filter(g => g.modules.length > 0 || g.packages.length > 0);
  const visibleGroups = courseFilter === 'ALL' ? allGroups : allGroups.filter(g => String(g.id) === String(courseFilter));

  if (!allGroups.length) {
    return <div className="empty-state"><span>?</span><strong>No course modules yet</strong><small>Add modules or packages to a course to see them here.</small></div>;
  }

  return <div className="cm-wrap">
    <div className="cm-toolbar">
      <ThemedSelect className="form-select form-select-sm" aria-label="Filter by course" value={courseFilter} onChange={e => setCourseFilter(e.target.value)}>
        <option value="ALL">All courses ({allGroups.length})</option>
        {allGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
      </ThemedSelect>
    </div>
    <div className="cm-grid">
      {visibleGroups.map(group => {
        const isCollapsed = Boolean(collapsed[group.id]);
        return (
          <article className="cm-card" key={group.id}>
            <button
              type="button"
              className="cm-card-head cm-collapse-btn"
              aria-expanded={!isCollapsed}
              onClick={() => setCollapsed(prev => ({ ...prev, [group.id]: !prev[group.id] }))}
              style={isCollapsed ? { borderBottom: 0, paddingBottom: 0 } : undefined}
            >
              <div className="text-start">
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <h4>{group.name}</h4>
                  <span className="enr-count-chip">{group.department}</span>
                </div>
                <span className="cm-dept">{group.modules.length} module{group.modules.length === 1 ? '' : 's'} · {group.packages.length} package{group.packages.length === 1 ? '' : 's'}</span>
              </div>
              <span className={`cm-chevron ${isCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
            </button>

            {!isCollapsed && <>
              <div className="cm-section">
                <div className="cm-label">Modules</div>
                {group.modules.length ? (
                  <div className="cm-pills">
                    {group.modules.map(mod => (
                      <span className="cm-pill" key={mod.id}>
                        <span className="cm-pill-dot" aria-hidden="true" />
                        <span>{mod.name}</span>
                        {isAdmin && (
                          <span className="cm-pill-actions">
                            <button type="button" className="cm-pill-edit" aria-label={`Edit ${mod.name}`} title={`Edit ${mod.name}`} onClick={() => onEditModule(mod)}><AppIcon name="edit" size={12} /></button>
                            <button type="button" className="cm-pill-del" aria-label={`Delete ${mod.name}`} title={`Delete ${mod.name}`} onClick={() => onDeleteModule(mod)}>&times;</button>
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                ) : <small className="muted">No modules added yet.</small>}
              </div>

              {group.packages.length > 0 && (
                <div className="cm-section">
                  <div className="cm-label">Fixed packages</div>
                  <div className="cm-packages">
                    {group.packages.map(pkg => (
                      <div className="cm-pkg-row" key={pkg.id}>
                        <div className="cm-pkg-info">
                          <div className="d-flex align-items-center gap-2 flex-wrap">
                            <strong>{pkg.name}</strong>
                            {pkg.is_default && <span className="role-badge role-badge-faculty">Default</span>}
                          </div>
                          <div className="cm-pkg-mods">
                            {(pkg.module_names || []).length
                              ? pkg.module_names.map((mName, idx) => <span className="cm-subpill" key={`${pkg.id}-${idx}`}>{mName}</span>)
                              : <small className="muted">No modules linked</small>}
                          </div>
                        </div>
                        {isAdmin && (
                          <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeletePackage(pkg)}><AppIcon name="trash" size={14} />Delete</button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>}
          </article>
        );
      })}
    </div>
  </div>;
}

function SessionsView({ items, canManage, onEditSession, onDeleteSession, batchFilter = 'ALL', onBatchFilterChange }) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('asc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const todayIso = indiaTodayIso();

  const allDeptsSet = new Set();
  const allBatchesMap = new Map();
  for (const s of items || []) {
    allDeptsSet.add(s.department_name || 'Unassigned');
    if (s.batch && !allBatchesMap.has(String(s.batch))) {
      allBatchesMap.set(String(s.batch), s.batch_name || `Batch #${s.batch}`);
    }
  }
  const deptNames = Array.from(allDeptsSet).sort();
  const batchOptions = Array.from(allBatchesMap.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  const batchFilteredItems = batchFilter === 'ALL' ? (items || []) : (items || []).filter(s => String(s.batch) === String(batchFilter));

  const ongoingItems = batchFilteredItems.filter(s => String(s.date || '') >= todayIso);
  const completedItems = batchFilteredItems.filter(s => String(s.date || '') < todayIso);
  const [activeTab, setActiveTab] = useState(() => ongoingItems.length > 0 ? 'ongoing' : 'completed');

  useEffect(() => {
    if (activeTab === 'ongoing' && ongoingItems.length === 0 && completedItems.length > 0) setActiveTab('completed');
  }, [items?.length]);

  const allFacultySet = new Set();
  for (const session of items || []) {
    const names = (session.faculty_names && session.faculty_names.length) ? session.faculty_names : ['Unassigned faculty'];
    names.forEach(n => allFacultySet.add(n));
  }
  const facultyNames = Array.from(allFacultySet).sort();

  function formatMonthLabel(monthKey) {
    const m = monthKey.match(/^(\d{4})-(\d{2})$/);
    if (!m) return monthKey;
    return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  }

  function getWeekInfo(dateStr) {
    const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return { key: '0', label: 'Unknown week' };
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const weekNum = Math.ceil(day / 7);
    const startDay = (weekNum - 1) * 7 + 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const endDay = Math.min(weekNum * 7, daysInMonth);
    return { key: String(weekNum), label: `Week ${weekNum} (${startDay}–${endDay})` };
  }

  function buildHierarchy(list) {
    const deptMap = new Map();
    for (const session of list) {
      const deptName = session.department_name || 'Unassigned';
      if (deptFilter !== 'ALL' && deptName !== deptFilter) continue;
      const names = (session.faculty_names && session.faculty_names.length) ? session.faculty_names : ['Unassigned faculty'];
      if (facultyFilter !== 'ALL' && !names.includes(facultyFilter)) continue;
      const bKey = String(session.batch || 'unassigned');
      const bName = session.batch_name || (session.batch ? `Batch #${session.batch}` : 'Unassigned batch');
      const d = String(session.date || '');
      const ym = d.match(/^(\d{4})-(\d{2})/);
      const year = ym ? ym[1] : 'Unknown';
      const monthKey = ym ? `${ym[1]}-${ym[2]}` : 'Unknown';
      const week = getWeekInfo(d);
      if (!deptMap.has(deptName)) deptMap.set(deptName, new Map());
      const batchMap = deptMap.get(deptName);
      if (!batchMap.has(bKey)) {
        batchMap.set(bKey, {
          key: bKey,
          name: bName,
          moduleName: session.module_name || '',
          courseName: session.course_name || '',
          facultySet: new Set(),
          yearMap: new Map(),
        });
      }
      const group = batchMap.get(bKey);
      if (!group.moduleName && session.module_name) group.moduleName = session.module_name;
      if (!group.courseName && session.course_name) group.courseName = session.course_name;
      for (const facName of names) {
        if (facName !== 'Unassigned faculty') group.facultySet.add(facName);
      }
      const yearMap = group.yearMap;
      if (!yearMap.has(year)) yearMap.set(year, new Map());
      const monthMap = yearMap.get(year);
      if (!monthMap.has(monthKey)) monthMap.set(monthKey, new Map());
      const weekMap = monthMap.get(monthKey);
      if (!weekMap.has(week.key)) weekMap.set(week.key, { label: week.label, sessions: [] });
      weekMap.get(week.key).sessions.push(session);
    }
    return deptMap;
  }

  const currentList = activeTab === 'ongoing' ? ongoingItems : completedItems;
  const deptMap = buildHierarchy(currentList);
  const bucketDepts = Array.from(deptMap.keys()).sort();
  const cmpSort = (a, b) => sortOrder === 'asc' ? a.localeCompare(b) : b.localeCompare(a);

  const activeFilterCount = (deptFilter !== 'ALL' ? 1 : 0) + (batchFilter !== 'ALL' ? 1 : 0) + (facultyFilter !== 'ALL' ? 1 : 0) + (sortOrder !== 'asc' ? 1 : 0);

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      <AnimatedTabs
        ariaLabel="Session status"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          { value: 'ongoing', label: 'Ongoing', count: ongoingItems.length },
          { value: 'completed', label: 'Completed', count: completedItems.length },
        ]}
      />
      <div className="ses-filter-wrap">
        <button
          type="button"
          className={`btn btn-sm ${activeFilterCount ? 'btn-outline-primary' : 'btn-outline-secondary'} button-icon`}
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen(open => !open)}
        >
          <AppIcon name="filter" size={14} />
          Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
        {filterOpen && (
          <div className="ses-filter-popover" role="region" aria-label="Session filters">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <strong style={{ fontSize: 13 }}>Filter &amp; sort sessions</strong>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none"
                  onClick={() => { setDeptFilter('ALL'); onBatchFilterChange?.('ALL'); setFacultyFilter('ALL'); setSortOrder('asc'); }}
                >
                  Reset
                </button>
              )}
            </div>
            {deptNames.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Department</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
                  <option value="ALL">All departments ({deptNames.length})</option>
                  {deptNames.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {batchOptions.length > 0 && (
              <div className="mb-2">
                <label className="form-label mb-1">Batch</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter by batch" value={batchFilter} onChange={e => onBatchFilterChange?.(e.target.value)}>
                  <option value="ALL">All batches ({batchOptions.length})</option>
                  {batchOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {facultyNames.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Faculty</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter by faculty" value={facultyFilter} onChange={e => setFacultyFilter(e.target.value)}>
                  <option value="ALL">All faculty ({facultyNames.length})</option>
                  {facultyNames.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            <div>
              <label className="form-label mb-1">Date order</label>
              <div className="d-flex gap-2">
                <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'asc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('asc')}>Oldest first ↑</button>
                <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'desc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('desc')}>Newest first ↓</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>

    {bucketDepts.length === 0 ? (
      <div key={activeTab} className="empty-state ses-tab-panel"><span>?</span><strong>No {activeTab} sessions</strong><small>{activeTab === 'ongoing' ? 'Sessions scheduled for today or future dates will appear here.' : 'Past sessions will appear here.'}</small></div>
    ) : (
      <div key={activeTab} className="ses-faculty-list ses-tab-panel">
        {bucketDepts.map(deptName => {
          const batchMap = deptMap.get(deptName);
          const deptBatches = Array.from(batchMap.values()).sort((a, b) => a.name.localeCompare(b.name));
          const deptTotal = deptBatches.reduce((sum, g) => sum + Array.from(g.yearMap.values()).reduce((ys, mm) => ys + Array.from(mm.values()).reduce((ms, wm) => ms + Array.from(wm.values()).reduce((ws, w) => ws + w.sessions.length, 0), 0), 0), 0);
          const dKey = `${activeTab}:dept:${deptName}`;
          const deptCollapsed = Boolean(collapsed[dKey]);
          return (
            <article className="cm-card" key={dKey}>
              <button
                type="button"
                className="cm-card-head cm-collapse-btn"
                aria-expanded={!deptCollapsed}
                onClick={() => setCollapsed(prev => ({ ...prev, [dKey]: !deptCollapsed }))}
                style={deptCollapsed ? { borderBottom: 0, paddingBottom: 0 } : undefined}
              >
                <div className="d-flex align-items-center gap-2 text-start" style={{ minWidth: 0, flex: 1 }}>
                  <span className="avatar avatar-faculty" style={{ width: 32, height: 32, fontSize: 12, flex: '0 0 32px' }}><AppIcon name="Departments" size={16} /></span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <h4 className="text-break">{deptName}</h4>
                    <span className="cm-dept">{deptBatches.length} batch{deptBatches.length === 1 ? '' : 'es'} · {deptTotal} session{deptTotal === 1 ? '' : 's'}</span>
                  </div>
                </div>
                <span className={`cm-chevron ${deptCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
              </button>

              {!deptCollapsed && (
                <div className="enr-tree">
                  {deptBatches.map(group => {
                    const yearMap = group.yearMap;
                    const years = Array.from(yearMap.keys()).sort(cmpSort);
                    const batchTotal = years.reduce((sum, y) => sum + Array.from(yearMap.get(y).values()).reduce((s, mm) => s + Array.from(mm.values()).reduce((ws, w) => ws + w.sessions.length, 0), 0), 0);
                    const bKey = `${dKey}:batch:${group.key}`;
                    const batchCollapsed = Boolean(collapsed[bKey]);
                    const groupFaculty = Array.from(group.facultySet).sort();
                    return (
                      <div className="enr-year-group" key={bKey}>
                        <button
                          type="button"
                          className="enr-year-btn cm-collapse-btn"
                          aria-expanded={!batchCollapsed}
                          onClick={() => setCollapsed(prev => ({ ...prev, [bKey]: !batchCollapsed }))}
                        >
                          <div className="d-flex align-items-center gap-2 flex-wrap text-start" style={{ minWidth: 0, flex: 1 }}>
                            <span className="avatar avatar-student" style={{ width: 26, height: 26, fontSize: 11, flex: '0 0 26px' }}><AppIcon name="Batches" size={13} /></span>
                            <strong className="text-break">{group.name}</strong>
                            {group.courseName && <span className="enr-count-chip">{group.courseName}</span>}
                            {group.moduleName && <span className="cm-subpill">{group.moduleName}</span>}
                            {groupFaculty.map(facName => <span key={facName} className="role-badge role-badge-faculty">🎓 {facName}</span>)}
                            <small className="muted">{batchTotal} session{batchTotal === 1 ? '' : 's'}</small>
                          </div>
                          <span className={`cm-chevron ${batchCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                        </button>

                        {!batchCollapsed && (
                          <div className="enr-month-list">
                            {years.map((year, yIdx) => {
                              const monthMap = yearMap.get(year);
                              const months = Array.from(monthMap.keys()).sort(cmpSort);
                              const yTotal = months.reduce((s, mk) => s + Array.from(monthMap.get(mk).values()).reduce((ws, w) => ws + w.sessions.length, 0), 0);
                              const yKey = `${bKey}:y:${year}`;
                              const yearCollapsed = collapsed[yKey] !== undefined ? Boolean(collapsed[yKey]) : yIdx > 0;
                              return (
                                <div className="enr-year-group" key={yKey}>
                                  <button type="button" className="enr-year-btn cm-collapse-btn" aria-expanded={!yearCollapsed} onClick={() => setCollapsed(prev => ({ ...prev, [yKey]: !yearCollapsed }))}>
                                    <div className="d-flex align-items-center gap-2">
                                      <span className="enr-year-tag">{year}</span>
                                      <small className="muted">{yTotal} session{yTotal === 1 ? '' : 's'}</small>
                                    </div>
                                    <span className={`cm-chevron ${yearCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                                  </button>

                                  {!yearCollapsed && (
                                    <div className="enr-month-list">
                                      {months.map((monthKey, mIdx) => {
                                        const weekMap = monthMap.get(monthKey);
                                        const weekKeys = Array.from(weekMap.keys()).sort((a, b) => sortOrder === 'asc' ? Number(a) - Number(b) : Number(b) - Number(a));
                                        const mTotal = weekKeys.reduce((s, wk) => s + weekMap.get(wk).sessions.length, 0);
                                        const mKey = `${yKey}:m:${monthKey}`;
                                        const monthCollapsed = collapsed[mKey] !== undefined ? Boolean(collapsed[mKey]) : (yIdx > 0 || mIdx > 0);
                                        return (
                                          <div className="enr-month-group" key={mKey}>
                                            <button type="button" className="enr-month-btn cm-collapse-btn" aria-expanded={!monthCollapsed} onClick={() => setCollapsed(prev => ({ ...prev, [mKey]: !monthCollapsed }))}>
                                              <div className="d-flex align-items-center gap-2">
                                                <strong>{formatMonthLabel(monthKey)}</strong>
                                                <span className="enr-count-chip">{mTotal}</span>
                                              </div>
                                              <span className={`cm-chevron ${monthCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                                            </button>

                                            {!monthCollapsed && (
                                              <div className="ses-week-list">
                                                {weekKeys.map((wk, wIdx) => {
                                                  const weekObj = weekMap.get(wk);
                                                  const wKey = `${mKey}:w:${wk}`;
                                                  const weekCollapsed = collapsed[wKey] !== undefined ? Boolean(collapsed[wKey]) : (yIdx > 0 || mIdx > 0 || wIdx > 0);
                                                  const sortedSessions = [...weekObj.sessions].sort((a, b) => {
                                                    const cmp = String(a.date || '').localeCompare(String(b.date || '')) || String(a.starts_at || '').localeCompare(String(b.starts_at || ''));
                                                    return sortOrder === 'asc' ? cmp : -cmp;
                                                  });
                                                  return (
                                                    <div className="ses-week-group" key={wKey}>
                                                      <button type="button" className="ses-week-btn cm-collapse-btn" aria-expanded={!weekCollapsed} onClick={() => setCollapsed(prev => ({ ...prev, [wKey]: !weekCollapsed }))}>
                                                        <div className="d-flex align-items-center gap-2">
                                                          <strong>{weekObj.label}</strong>
                                                          <span className="enr-count-chip">{sortedSessions.length}</span>
                                                        </div>
                                                        <span className={`cm-chevron ${weekCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                                                      </button>

                                                      {!weekCollapsed && (
                                                        <div className="ses-items mt-1">
                                                          {sortedSessions.map(ses => (
                                                            <div className="ses-item" key={ses.id}>
                                                              <div className="ses-item-main" style={{ minWidth: 0, width: '100%' }}>
                                                                <div className="d-flex align-items-start justify-content-between gap-2 flex-wrap">
                                                                  <div className="d-flex align-items-center gap-2 flex-wrap" style={{ minWidth: 0, flex: '1 1 180px' }}>
                                                                    <strong className="text-break">{ses.topic || 'No topic recorded'}</strong>
                                                                    {ses.module_name && <span className="cm-subpill">{ses.module_name}</span>}
                                                                  </div>
                                                                  <span className="ses-time">{formatRecordValue('date', ses.date)} · {String(ses.starts_at || '').slice(0, 5)}–{String(ses.ends_at || '').slice(0, 5)}</span>
                                                                </div>
                                                                <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mt-2">
                                                                  <small className="muted text-break" style={{ minWidth: 0, flex: '1 1 180px' }}>{(ses.faculty_names && ses.faculty_names.length) ? `Faculty: ${ses.faculty_names.join(', ')}` : 'Unassigned faculty'}{ses.notes ? ` · ${ses.notes}` : ''}</small>
                                                                  {canManage && (
                                                                    <div className="stu-actions">
                                                                      <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditSession(ses)}><AppIcon name="edit" size={13} />Edit</button>
                                                                      <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteSession(ses)}><AppIcon name="trash" size={13} />Delete</button>
                                                                    </div>
                                                                  )}
                                                                </div>
                                                              </div>
                                                            </div>
                                                          ))}
                                                        </div>
                                                      )}
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>
    )}
  </div>;
}

function BatchesView({
  items,
  allSessions = [],
  batchSessionsMap = {},
  onToggleBatchSessions,
  onAddSessionForBatch,
  onEditSession,
  onDeleteSession,
  canManageSessions = false,
  onSelectBatch,
  canEdit,
  canDelete,
  onEditBatch,
  onDeleteBatch,
}) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [expandedSessions, setExpandedSessions] = useState({});
  const todayIso = indiaTodayIso();
  const allFacultySet = new Set();
  const allCoursesSet = new Set();
  const deptGroups = new Map();

  for (const batch of items || []) {
    const names = (batch.faculty_names && batch.faculty_names.length) ? batch.faculty_names : ['Unassigned faculty'];
    names.forEach(name => allFacultySet.add(name));
    if (batch.course_name) allCoursesSet.add(batch.course_name);
    if (statusFilter !== 'ALL' && batch.status !== statusFilter) continue;
    if (courseFilter !== 'ALL' && batch.course_name !== courseFilter) continue;
    if (facultyFilter !== 'ALL' && !names.includes(facultyFilter)) continue;
    const deptName = batch.department_name || 'Unassigned';
    if (!deptGroups.has(deptName)) deptGroups.set(deptName, []);
    deptGroups.get(deptName).push(batch);
  }

  const allDepts = Array.from(new Set((items || []).map(batch => batch.department_name || 'Unassigned'))).sort();
  const courseNames = Array.from(allCoursesSet).sort();
  const facultyNames = Array.from(allFacultySet).sort();
  const visibleDepts = (deptFilter === 'ALL' ? Array.from(deptGroups.keys()) : Array.from(deptGroups.keys()).filter(name => name === deptFilter)).sort();
  const activeCount = (items || []).filter(b => b.status === 'ACTIVE').length;
  const plannedCount = (items || []).filter(b => b.status === 'PLANNED').length;
  const completedCount = (items || []).filter(b => b.status === 'COMPLETED').length;
  const activeFilterCount = (deptFilter !== 'ALL' ? 1 : 0) + (courseFilter !== 'ALL' ? 1 : 0) + (facultyFilter !== 'ALL' ? 1 : 0) + (sortOrder !== 'desc' ? 1 : 0);

  function toggleBatchSessionsPanel(batchId) {
    const key = String(batchId);
    const willOpen = !expandedSessions[key];
    setExpandedSessions(prev => ({ ...prev, [key]: willOpen }));
    if (willOpen) onToggleBatchSessions?.(batchId);
  }

  const batchTabs = [
    { value: 'ALL', label: 'All', count: (items || []).length },
    { value: 'ACTIVE', label: 'Active', count: activeCount },
    { value: 'PLANNED', label: 'Planned', count: plannedCount },
    ...(completedCount > 0 ? [{ value: 'COMPLETED', label: 'Completed', count: completedCount }] : []),
  ];

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      <AnimatedTabs ariaLabel="Batch status" value={statusFilter} onChange={setStatusFilter} tabs={batchTabs} />
      <div className="ses-filter-wrap">
        <button
          type="button"
          className={`btn btn-sm ${activeFilterCount ? 'btn-outline-primary' : 'btn-outline-secondary'} button-icon`}
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen(open => !open)}
        >
          <AppIcon name="filter" size={14} />
          Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
        {filterOpen && (
          <div className="ses-filter-popover" role="region" aria-label="Batch filters">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <strong style={{ fontSize: 13 }}>Filter &amp; sort batches</strong>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none"
                  onClick={() => { setDeptFilter('ALL'); setCourseFilter('ALL'); setFacultyFilter('ALL'); setSortOrder('desc'); }}
                >
                  Reset
                </button>
              )}
            </div>
            {allDepts.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Department</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter batches by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
                  <option value="ALL">All departments ({allDepts.length})</option>
                  {allDepts.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {courseNames.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Course</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter batches by course" value={courseFilter} onChange={e => setCourseFilter(e.target.value)}>
                  <option value="ALL">All courses ({courseNames.length})</option>
                  {courseNames.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {facultyNames.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Faculty</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter batches by faculty" value={facultyFilter} onChange={e => setFacultyFilter(e.target.value)}>
                  <option value="ALL">All faculty ({facultyNames.length})</option>
                  {facultyNames.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            <div>
              <label className="form-label mb-1">Start date order</label>
              <div className="d-flex gap-2">
                <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'desc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('desc')}>Newest first ↓</button>
                <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'asc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('asc')}>Oldest first ↑</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    {visibleDepts.length === 0 ? (
      <div key={statusFilter} className="empty-state ses-tab-panel"><span>?</span><strong>No matching batches</strong><small>Try a different status, department, course, or faculty filter.</small></div>
    ) : (
      <div key={statusFilter} className="ses-faculty-list ses-tab-panel">
        {visibleDepts.map(deptName => {
          const deptBatches = [...deptGroups.get(deptName)].sort((a, b) => {
            const cmp = String(a.start_date || '').localeCompare(String(b.start_date || '')) || String(a.name || '').localeCompare(String(b.name || ''));
            return sortOrder === 'asc' ? cmp : -cmp;
          });
          const isCollapsed = Boolean(collapsed[deptName]);
          return (
            <article className="cm-card" key={deptName}>
              <button
                type="button"
                className="cm-card-head cm-collapse-btn"
                aria-expanded={!isCollapsed}
                onClick={() => setCollapsed(prev => ({ ...prev, [deptName]: !isCollapsed }))}
                style={isCollapsed ? { borderBottom: 0, paddingBottom: 0 } : undefined}
              >
                <div className="d-flex align-items-center gap-2 text-start" style={{ minWidth: 0, flex: 1 }}>
                  <span className="avatar avatar-faculty" style={{ width: 32, height: 32, fontSize: 12, flex: '0 0 32px' }}><AppIcon name="Departments" size={16} /></span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <h4 className="text-break">{deptName}</h4>
                    <span className="cm-dept">{deptBatches.length} batch{deptBatches.length === 1 ? '' : 'es'}</span>
                  </div>
                </div>
                <span className={`cm-chevron ${isCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
              </button>
              {!isCollapsed && (
                <div className="ses-items">
                  {deptBatches.map(batch => {
                    const batchFaculty = batch.faculty_names || [];
                    const studentCount = (batch.students || []).length;
                    const bKey = String(batch.id);
                    const sessionsOpen = Boolean(expandedSessions[bKey]);
                    const entry = batchSessionsMap[bKey];
                    const batchSessions = entry?.items || (allSessions || []).filter(s => String(s.batch) === bKey);
                    const sortedBatchSessions = [...batchSessions].sort((a, b) => (
                      String(b.date || '').localeCompare(String(a.date || '')) || String(b.starts_at || '').localeCompare(String(a.starts_at || ''))
                    ));
                    return (
                      <div key={batch.id} className="w-100">
                        <div
                          role="button"
                          tabIndex={0}
                          className="ses-item batch-clickable-row text-start w-100"
                          onClick={() => onSelectBatch(batch)}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectBatch(batch); } }}
                          title="Click to view batch details and students"
                        >
                          <div className="ses-item-main" style={{ minWidth: 0, flex: '1 1 220px' }}>
                            <div className="d-flex align-items-center gap-2 flex-wrap">
                              <strong className="text-primary text-break">{batch.name}</strong>
                              {batch.course_name && <span className="enr-count-chip">{batch.course_name}</span>}
                              {batch.module_name && <span className="cm-subpill">{batch.module_name}</span>}
                              {batchFaculty.map((facName, idx) => <span key={idx} className="role-badge role-badge-faculty">🎓 {facName}</span>)}
                              <span className="role-badge role-badge-student">📚 {studentCount} student{studentCount === 1 ? '' : 's'}</span>
                            </div>
                            <small className="muted d-block mt-1">
                              {formatRecordValue('start_date', batch.start_date)} – {batch.end_date ? formatRecordValue('end_date', batch.end_date) : 'Ongoing'}
                            </small>
                          </div>
                          <div className="stu-actions" onClick={e => e.stopPropagation()}>
                            <span className="ses-time">{batch.status}</span>
                            <button
                              type="button"
                              className={`btn btn-sm ${sessionsOpen ? 'btn-primary' : 'btn-outline-secondary'} button-icon`}
                              aria-expanded={sessionsOpen}
                              onClick={() => toggleBatchSessionsPanel(batch.id)}
                            >
                              <AppIcon name="Sessions" size={14} />Sessions ({sortedBatchSessions.length})
                            </button>
                            {canManageSessions && (
                              <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onAddSessionForBatch?.(batch.id)}>
                                + Session
                              </button>
                            )}
                            {canEdit && <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditBatch(batch)}><AppIcon name="edit" size={14} />Edit</button>}
                            {canDelete && <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteBatch(batch)}><AppIcon name="trash" size={14} />Delete</button>}
                          </div>
                        </div>

                        {sessionsOpen && (
                          <div className="enr-tree batch-inline-sessions mt-2 mb-2 p-2 border rounded bg-light">
                            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
                              <small className="fw-semibold">Sessions for {batch.name}</small>
                              {canManageSessions && (
                                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => onAddSessionForBatch?.(batch.id)}>
                                  + Add session
                                </button>
                              )}
                            </div>
                            {entry?.loading ? (
                              <small className="muted d-block py-2">Loading sessions...</small>
                            ) : sortedBatchSessions.length === 0 ? (
                              <small className="muted d-block py-2">No class sessions scheduled for this batch yet.</small>
                            ) : (
                              <div className="ses-items">
                                {sortedBatchSessions.map(ses => {
                                  const isOngoing = String(ses.date || '') >= todayIso;
                                  return (
                                    <div className="ses-item" key={ses.id}>
                                      <div className="ses-item-main" style={{ minWidth: 0, flex: '1 1 200px' }}>
                                        <div className="d-flex align-items-center gap-2 flex-wrap">
                                          <strong className="text-break">{ses.topic || 'No topic recorded'}</strong>
                                          <span className={`mod-assign-pill ${isOngoing ? 'is-ongoing' : 'is-completed'}`}>
                                            {isOngoing ? '● Upcoming' : '✓ Completed'}
                                          </span>
                                        </div>
                                        <small className="muted d-block mt-1 text-break">
                                          {formatRecordValue('date', ses.date)} · {String(ses.starts_at || '').slice(0, 5)}–{String(ses.ends_at || '').slice(0, 5)}
                                          {ses.notes ? ` · ${ses.notes}` : ''}
                                        </small>
                                      </div>
                                      {canManageSessions && (
                                        <div className="stu-actions">
                                          <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditSession?.(ses)}><AppIcon name="edit" size={13} />Edit</button>
                                          <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteSession?.(ses)}><AppIcon name="trash" size={13} />Delete</button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>
    )}
  </div>;
}

function EnrollmentsView({ items, onSelectEnrollment }) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [collapsed, setCollapsed] = useState({});
  const deptGroups = new Map();

  for (const enr of items || []) {
    const dept = enr.department_name || 'Unassigned';
    const rawDate = String(enr.enrolled_on || '');
    const match = rawDate.match(/^(\d{4})-(\d{2})/);
    const year = match ? match[1] : 'Unknown year';
    const monthKey = match ? `${match[1]}-${match[2]}` : 'Unknown';
    if (!deptGroups.has(dept)) deptGroups.set(dept, new Map());
    const yearMap = deptGroups.get(dept);
    if (!yearMap.has(year)) yearMap.set(year, new Map());
    const monthMap = yearMap.get(year);
    if (!monthMap.has(monthKey)) monthMap.set(monthKey, []);
    monthMap.get(monthKey).push(enr);
  }

  const deptNames = Array.from(deptGroups.keys()).sort();
  const visibleDepts = deptFilter === 'ALL' ? deptNames : deptNames.filter(name => name === deptFilter);
  const toggleKey = key => setCollapsed(prev => ({ ...prev, [key]: !prev[key] }));

  function formatMonthLabel(monthKey) {
    const m = monthKey.match(/^(\d{4})-(\d{2})$/);
    if (!m) return monthKey;
    return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  }

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      {deptNames.length > 1 && (
        <div className="cm-toolbar">
          <ThemedSelect className="form-select form-select-sm" aria-label="Filter enrollments by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
            <option value="ALL">All departments ({deptNames.length})</option>
            {deptNames.map(name => <option key={name} value={name}>{name}</option>)}
          </ThemedSelect>
        </div>
      )}
      <div className="enr-legend" aria-label="Module status legend">
        <span className="mod-assign-pill is-completed">✓ Completed</span>
        <span className="mod-assign-pill is-ongoing">● Ongoing</span>
        <span className="mod-assign-pill is-planned">◷ Planned</span>
        <span className="mod-assign-pill is-unassigned">○ Unassigned</span>
      </div>
    </div>
    <div className="ses-faculty-list">
      {visibleDepts.map(dept => {
        const yearMap = deptGroups.get(dept);
        const years = Array.from(yearMap.keys()).sort((a, b) => b.localeCompare(a));
        const deptCount = years.reduce((sum, y) => sum + Array.from(yearMap.get(y).values()).reduce((s, arr) => s + arr.length, 0), 0);
        const deptKey = `dept:${dept}`;
        const deptCollapsed = Boolean(collapsed[deptKey]);
        return (
          <article className="cm-card" key={dept}>
            <button
              type="button"
              className="cm-card-head cm-collapse-btn"
              aria-expanded={!deptCollapsed}
              onClick={() => toggleKey(deptKey)}
              style={deptCollapsed ? { borderBottom: 0, paddingBottom: 0 } : undefined}
            >
              <div className="text-start">
                <h4>{dept}</h4>
                <span className="cm-dept">{years.length} year{years.length === 1 ? '' : 's'} · {deptCount} enrollment{deptCount === 1 ? '' : 's'}</span>
              </div>
              <span className={`cm-chevron ${deptCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
            </button>
            {!deptCollapsed && (
              <div className="enr-tree">
                {years.map((year, yIdx) => {
                  const monthMap = yearMap.get(year);
                  const months = Array.from(monthMap.keys()).sort((a, b) => b.localeCompare(a));
                  const yearCount = months.reduce((s, mk) => s + monthMap.get(mk).length, 0);
                  const yearKey = `year:${dept}:${year}`;
                  const yearCollapsed = collapsed[yearKey] !== undefined ? Boolean(collapsed[yearKey]) : yIdx > 0;
                  return (
                    <div className="enr-year-group" key={year}>
                      <button
                        type="button"
                        className="enr-year-btn cm-collapse-btn"
                        aria-expanded={!yearCollapsed}
                        onClick={() => setCollapsed(prev => ({ ...prev, [yearKey]: !yearCollapsed }))}
                      >
                        <div className="d-flex align-items-center gap-2">
                          <span className="enr-year-tag">{year}</span>
                          <small className="muted">{yearCount} student{yearCount === 1 ? '' : 's'}</small>
                        </div>
                        <span className={`cm-chevron ${yearCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                      </button>
                      {!yearCollapsed && (
                        <div className="enr-month-list">
                          {months.map((monthKey, mIdx) => {
                            const list = [...monthMap.get(monthKey)].sort((a, b) => String(b.enrolled_on || '').localeCompare(String(a.enrolled_on || '')) || (Number(b.id || 0) - Number(a.id || 0)));
                            const mStateKey = `month:${dept}:${year}:${monthKey}`;
                            const monthCollapsed = collapsed[mStateKey] !== undefined ? Boolean(collapsed[mStateKey]) : (yIdx > 0 || mIdx > 0);
                            return (
                              <div className="enr-month-group" key={monthKey}>
                                <button
                                  type="button"
                                  className="enr-month-btn cm-collapse-btn"
                                  aria-expanded={!monthCollapsed}
                                  onClick={() => setCollapsed(prev => ({ ...prev, [mStateKey]: !monthCollapsed }))}
                                >
                                  <div className="d-flex align-items-center gap-2">
                                    <strong>{formatMonthLabel(monthKey)}</strong>
                                    <span className="enr-count-chip">{list.length}</span>
                                  </div>
                                  <span className={`cm-chevron ${monthCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                                </button>
                                {!monthCollapsed && (
                                  <div className="enr-student-list">
                                    {list.map(enr => (
                                      <button
                                        type="button"
                                        className="enr-student-row batch-clickable-row text-start w-100"
                                        key={enr.id}
                                        onClick={() => onSelectEnrollment?.(enr)}
                                        title="Click to view student, fee & module details"
                                      >
                                        <div className="enr-student-head">
                                          <div>
                                            <strong>{enr.student_name || `Student #${enr.student}`}</strong>
                                            <span className="enr-course-meta">{enr.course_name || '-'} · {enr.package_name || enr.selection_type}</span>
                                          </div>
                                          <span className="ses-time">{enr.status}</span>
                                        </div>
                                        {(enr.modules || []).length > 0 && (
                                          <div className="enr-mod-chips">
                                            {enr.modules.map((m, idx) => {
                                              const st = m.batch_status;
                                              const stateClass = !m.batch_name ? 'is-unassigned' : st === 'COMPLETED' ? 'is-completed' : st === 'PLANNED' ? 'is-planned' : st === 'CANCELLED' ? 'is-cancelled' : 'is-ongoing';
                                              const stateText = !m.batch_name ? 'Unassigned' : st === 'COMPLETED' ? 'Completed' : st === 'PLANNED' ? 'Planned' : st === 'CANCELLED' ? 'Cancelled' : 'Ongoing';
                                              const icon = !m.batch_name ? '○' : st === 'COMPLETED' ? '✓' : st === 'PLANNED' ? '◷' : '●';
                                              return (
                                                <span key={m.id || idx} className={`mod-assign-pill ${stateClass}`} title={m.batch_name ? `${stateText} · Batch: ${m.batch_name}` : 'Unassigned'}>
                                                  {icon} {m.module_name || m.name}
                                                </span>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        );
      })}
    </div>
  </div>;
}

function readSessionValue(key, fallback = '') {
  try { return sessionStorage.getItem(key) ?? fallback; }
  catch { return fallback; }
}

function writeSessionValue(key, value) {
  try { sessionStorage.setItem(key, value); return true; }
  catch { return false; }
}

function removeSessionValue(key) {
  try { sessionStorage.removeItem(key); }
  catch { /* Storage may be disabled in private browser contexts. */ }
}

function ToastNotification({ toast, onDismiss }) {
  if (!toast) return null;
  return <div className="toast-viewport" aria-live={toast.type === 'error' ? 'assertive' : 'polite'}>
    <section className={`app-toast app-toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
      <span className="app-toast-icon" aria-hidden="true">{toast.type === 'error' ? '!' : '✓'}</span>
      <div className="app-toast-copy"><strong>{toast.title}</strong><p>{toast.message}</p></div>
      <button type="button" className="app-toast-close" aria-label="Dismiss notification" onClick={onDismiss}>×</button>
    </section>
  </div>;
}

function visibleStudentRecords(data, includeArchived) {
  const records = data?.results || data || [];
  return includeArchived ? records : records.filter(student => student.status !== 'ARCHIVED');
}

function CredentialsPage({ credentials, onClear }) {
  return <section className="panel credentials-panel">
    <div className="table-toolbar">
      <div><h3>Account credentials</h3><p>Student and faculty logins issued in this browser session.</p></div>
      <span className="panel-badge">ADMIN ONLY</span>
    </div>
    {credentials.length === 0 ? (
      <div className="empty-state"><span>i</span><strong>No credentials to show</strong><small>New student and faculty credentials will appear here after their accounts are issued.</small></div>
    ) : (
      <div className="credential-groups">
        {['Student', 'Faculty'].map(type => {
          const group = credentials.filter(credential => credential.type === type);
          return (
            <section key={type} className="credential-group">
              <div className="d-flex align-items-center gap-2 mb-2">
                <h4 className="m-0">{type} logins</h4>
                <RoleBadge role={type.toUpperCase()} />
                <span className="enr-count-chip">{group.length}</span>
              </div>
              {group.length === 0 ? (
                <p className="muted mb-0">No {type.toLowerCase()} credentials in this session.</p>
              ) : (
                <div className="ses-items">
                  {group.map(credential => (
                    <div className="ses-item" key={credential.id}>
                      <div className="d-flex align-items-center gap-3 ses-item-main">
                        <span className={`avatar avatar-${type.toLowerCase()}`} style={{ width: 32, height: 32, fontSize: 11, flex: '0 0 32px' }}>{credential.person[0]?.toUpperCase()}</span>
                        <div>
                          <strong>{credential.person}</strong>
                          <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                            <span className="cm-subpill">User: <code>{credential.username}</code></span>
                            <span className="cm-subpill">Pass: <code>{credential.password}</code></span>
                          </div>
                        </div>
                      </div>
                      <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onClear(credential.id)}><AppIcon name="trash" size={13} />Clear</button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    )}
  </section>;
}

function DepartmentsView({ items, isAdmin, onEdit, onToggleActive, onDelete }) {
  return <div className="dir-grid">
    {items.map(dept => (
      <article className="dir-card" key={dept.id}>
        <div className="dir-card-head">
          <div>
            <h4>{dept.name}</h4>
            <span className={`mod-assign-pill mt-1 ${dept.is_active ? 'is-completed' : 'is-unassigned'}`}>
              {dept.is_active ? '● Active' : '○ Inactive'}
            </span>
          </div>
        </div>
        <p className="dir-card-desc">{dept.description || 'No description provided.'}</p>
        {isAdmin && (
          <div className="dir-card-actions">
            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEdit(dept)}><AppIcon name="edit" size={13} />Edit</button>
            <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onToggleActive(dept)}><AppIcon name="power" size={13} />{dept.is_active ? 'Deactivate' : 'Activate'}</button>
            <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDelete(dept)}><AppIcon name="trash" size={13} />Delete</button>
          </div>
        )}
      </article>
    ))}
  </div>;
}

function StudentsView({ items, isAdmin, onSelectStudent, onIssueCredentials, onEditStudent, onDeleteStudent, onRestoreStudent }) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const debouncedSearch = useDebouncedValue(search, 220);
  const depts = Array.from(new Set(items.map(s => s.department_name).filter(Boolean))).sort();
  const q = debouncedSearch.trim().toLowerCase();
  const filtered = items.filter(s => {
    if (deptFilter !== 'ALL' && s.department_name !== deptFilter) return false;
    if (!q) return true;
    return [s.name, s.admission_number, s.email, s.mobile, s.department_name].some(v => String(v || '').toLowerCase().includes(q));
  });

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      <input className="form-control form-control-sm" style={{ maxWidth: 280 }} type="search" placeholder="Search name, admission no., email..." value={search} onChange={e => setSearch(e.target.value)} />
      {depts.length > 1 && (
        <ThemedSelect className="form-select form-select-sm" aria-label="Filter students by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
          <option value="ALL">All departments ({depts.length})</option>
          {depts.map(d => <option key={d} value={d}>{d}</option>)}
        </ThemedSelect>
      )}
    </div>
    {filtered.length === 0 ? (
      <div className="empty-state"><span>?</span><strong>No matching students</strong><small>Try a different search term or department filter.</small></div>
    ) : (
      <div className="ses-items">
        {filtered.map(row => (
          <div
            key={row.id}
            className="ses-item batch-clickable-row"
            onClick={() => onSelectStudent(row)}
            title="Click to view student profile"
          >
            <div className="d-flex align-items-start gap-3 ses-item-main" style={{ minWidth: 0, flex: '1 1 240px' }}>
              <span className="avatar avatar-student" style={{ width: 36, height: 36, fontSize: 13, flex: '0 0 36px' }}>{(row.name || 'S')[0]?.toUpperCase()}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <strong className="text-break">{row.name}</strong>
                  <RoleBadge role="STUDENT" />
                  {row.admission_number && <span className="enr-count-chip">#{row.admission_number}</span>}
                  {row.department_name && <span className="cm-subpill">{row.department_name}</span>}
                </div>
                <small className="muted d-block mt-1 text-break">
                  {row.email || 'No email'} · {row.mobile || 'No mobile'}
                </small>
              </div>
            </div>
            {isAdmin && (
              <div className="stu-actions" onClick={e => e.stopPropagation()}>
                {row.status === 'ARCHIVED' ? (
                  <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => onRestoreStudent(row)}>Return to main list</button>
                ) : <>
                  <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onIssueCredentials(row)}><AppIcon name="key" size={13} />Issue login</button>
                  <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditStudent(row)}><AppIcon name="edit" size={13} />Edit</button>
                  <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteStudent(row)}><AppIcon name="archive" size={13} />Archive</button>
                </>}
              </div>
            )}
          </div>
        ))}
      </div>
    )}
  </div>;
}

function FacultyView({ items, isAdmin, onIssueCredentials, onEditFaculty, onToggleActive, onDeleteFaculty }) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const debouncedSearch = useDebouncedValue(search, 220);
  const depts = Array.from(new Set(items.map(f => f.department).filter(Boolean))).sort();
  const q = debouncedSearch.trim().toLowerCase();
  const filtered = items.filter(f => {
    if (deptFilter !== 'ALL' && f.department !== deptFilter) return false;
    if (!q) return true;
    return [f.name, f.email, f.mobile, f.department].some(v => String(v || '').toLowerCase().includes(q));
  });

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      <input className="form-control form-control-sm" style={{ maxWidth: 280 }} type="search" placeholder="Search faculty name, email..." value={search} onChange={e => setSearch(e.target.value)} />
      {depts.length > 1 && (
        <ThemedSelect className="form-select form-select-sm" aria-label="Filter faculty by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
          <option value="ALL">All departments ({depts.length})</option>
          {depts.map(d => <option key={d} value={d}>{d}</option>)}
        </ThemedSelect>
      )}
    </div>
    {filtered.length === 0 ? (
      <div className="empty-state"><span>?</span><strong>No matching faculty</strong><small>Try a different search term or department filter.</small></div>
    ) : (
      <div className="dir-grid">
        {filtered.map(row => (
          <article className="dir-card" key={row.id}>
            <div className="d-flex align-items-start justify-content-between gap-2 flex-wrap">
              <div className="d-flex align-items-center gap-2" style={{ minWidth: 0, flex: '1 1 180px' }}>
                <span className="avatar avatar-faculty" style={{ width: 38, height: 38, fontSize: 13, flex: '0 0 38px' }}>{(row.name || 'F')[0]?.toUpperCase()}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h4 className="m-0 text-break">{row.name}</h4>
                    <RoleBadge role="FACULTY" />
                  </div>
                  <span className="cm-dept">{row.department || 'Unassigned'}</span>
                </div>
              </div>
              <span className={`mod-assign-pill flex-shrink-0 ${row.is_active ? 'is-completed' : 'is-unassigned'}`}>{row.is_active ? '● Active' : '○ Inactive'}</span>
            </div>
            <div className="dir-card-desc">
              <div>{row.email || 'No email'}</div>
              <div>{row.mobile || 'No mobile'}</div>
            </div>
            {isAdmin && (
              <div className="dir-card-actions">
                <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onIssueCredentials(row)}><AppIcon name="key" size={13} />Issue login</button>
                <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditFaculty(row)}><AppIcon name="edit" size={13} />Edit</button>
                <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onToggleActive(row)}><AppIcon name="power" size={13} />{row.is_active ? 'Deactivate' : 'Activate'}</button>
                <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteFaculty(row)}><AppIcon name="trash" size={13} />Delete</button>
              </div>
            )}
          </article>
        ))}
      </div>
    )}
  </div>;
}

function CoursesView({ items, isAdmin, onEditCourse, onDeleteCourse }) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [collapsed, setCollapsed] = useState({});
  const deptGroups = new Map();
  for (const c of items || []) {
    const dept = c.department_name || 'Unassigned';
    if (!deptGroups.has(dept)) deptGroups.set(dept, []);
    deptGroups.get(dept).push(c);
  }
  const deptNames = Array.from(deptGroups.keys()).sort();
  const visibleDepts = deptFilter === 'ALL' ? deptNames : deptNames.filter(d => d === deptFilter);

  return <div className="ses-wrap">
    {deptNames.length > 1 && (
      <div className="cm-toolbar">
        <ThemedSelect className="form-select form-select-sm" aria-label="Filter courses by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
          <option value="ALL">All departments ({deptNames.length})</option>
          {deptNames.map(d => <option key={d} value={d}>{d}</option>)}
        </ThemedSelect>
      </div>
    )}
    <div className="ses-faculty-list">
      {visibleDepts.map(dept => {
        const list = deptGroups.get(dept);
        const isCollapsed = Boolean(collapsed[dept]);
        return (
          <article className="cm-card" key={dept}>
            <button
              type="button"
              className="cm-card-head cm-collapse-btn"
              aria-expanded={!isCollapsed}
              onClick={() => setCollapsed(prev => ({ ...prev, [dept]: !prev[dept] }))}
              style={isCollapsed ? { borderBottom: 0, paddingBottom: 0 } : undefined}
            >
              <div className="text-start">
                <h4>{dept}</h4>
                <span className="cm-dept">{list.length} course{list.length === 1 ? '' : 's'}</span>
              </div>
              <span className={`cm-chevron ${isCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
            </button>
            {!isCollapsed && (
              <div className="dir-grid">
                {list.map(course => (
                  <div className="dir-card" key={course.id}>
                    <div className="dir-card-head">
                      <div>
                        <h4>{course.name}</h4>
                        <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                          {course.duration_months && <span className="cm-subpill">{course.duration_months} months</span>}
                          <span className="cm-subpill">₹{Number(course.standard_fee || 0).toLocaleString('en-IN')}</span>
                          <span className={`mod-assign-pill ${course.is_active ? 'is-completed' : 'is-unassigned'}`}>{course.is_active ? '● Active' : '○ Inactive'}</span>
                        </div>
                      </div>
                    </div>
                    <p className="dir-card-desc">{course.description || 'No description provided.'}</p>
                    {isAdmin && (
                      <div className="dir-card-actions">
                        <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditCourse(course)}><AppIcon name="edit" size={13} />Edit</button>
                        <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteCourse(course)}><AppIcon name="trash" size={13} />Delete</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </div>
  </div>;
}

function ProfileImageCropper({ imageUrl, onCancel, onApply }) {
  const imageRef = useRef(null);
  const frameRef = useRef(null);
  const dragRef = useRef(null);
  const pendingDeltaRef = useRef({ dx: 0, dy: 0 });
  const [crop, setCrop] = useState(null);
  function initializeCrop(event) {
    const image = event.currentTarget;
    const size = frameRef.current?.getBoundingClientRect().width || 280;
    const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
    setCrop({ size, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, baseScale: scale, zoom: 1, x: (size - image.naturalWidth * scale) / 2, y: (size - image.naturalHeight * scale) / 2 });
  }
  function clampPosition(x, y, state) {
    const scaled = state.baseScale * state.zoom;
    return { x: Math.min(0, Math.max(state.size - state.naturalWidth * scaled, x)), y: Math.min(0, Math.max(state.size - state.naturalHeight * scaled, y)) };
  }
  const [flushCropMove, cancelCropMove] = useRafThrottle(() => {
    const { dx, dy } = pendingDeltaRef.current;
    pendingDeltaRef.current = { dx: 0, dy: 0 };
    if (!dx && !dy) return;
    setCrop(current => {
      if (!current) return current;
      return { ...current, ...clampPosition(current.x + dx, current.y + dy, current) };
    });
  });
  function moveCrop(event) {
    if (!dragRef.current) return;
    pendingDeltaRef.current.dx += event.clientX - dragRef.current.clientX;
    pendingDeltaRef.current.dy += event.clientY - dragRef.current.clientY;
    dragRef.current = { clientX: event.clientX, clientY: event.clientY };
    flushCropMove();
  }
  function endCropDrag() {
    dragRef.current = null;
    cancelCropMove();
    const { dx, dy } = pendingDeltaRef.current;
    pendingDeltaRef.current = { dx: 0, dy: 0 };
    if (dx || dy) {
      setCrop(current => {
        if (!current) return current;
        return { ...current, ...clampPosition(current.x + dx, current.y + dy, current) };
      });
    }
  }
  function changeZoom(value) {
    setCrop(current => {
      if (!current) return current;
      const zoom = Number(value);
      const factor = zoom / current.zoom;
      const x = current.size / 2 + (current.x - current.size / 2) * factor;
      const y = current.size / 2 + (current.y - current.size / 2) * factor;
      return { ...current, zoom, ...clampPosition(x, y, { ...current, zoom }) };
    });
  }
  function applyCrop() {
    const image = imageRef.current;
    if (!crop || !image) return;
    const scale = crop.baseScale * crop.zoom;
    const sourceX = -crop.x / scale;
    const sourceY = -crop.y / scale;
    const sourceSize = crop.size / scale;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    canvas.getContext('2d')?.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, 512, 512);
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], 'profile-picture.jpg', { type: 'image/jpeg' });
      onApply(file, canvas.toDataURL('image/jpeg', 0.92));
    }, 'image/jpeg', 0.92);
  }
  return <div className="crop-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onCancel(); }}><section className="crop-modal" role="dialog" aria-modal="true" aria-labelledby="crop-title"><div className="crop-modal-heading"><div><h3 id="crop-title">Crop profile picture</h3><p>Drag the image and adjust zoom to frame your photo.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={onCancel}><AppIcon name="close" size={15} />Close</button></div><div className="crop-frame" ref={frameRef} onPointerDown={event => { if (!crop) return; event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { clientX: event.clientX, clientY: event.clientY }; }} onPointerMove={moveCrop} onPointerUp={endCropDrag} onPointerCancel={endCropDrag}>
    <img ref={imageRef} src={imageUrl} alt="Crop preview" onLoad={initializeCrop} draggable="false" style={crop ? { left: crop.x, top: crop.y, width: crop.naturalWidth * crop.baseScale * crop.zoom, height: crop.naturalHeight * crop.baseScale * crop.zoom } : undefined} />
  </div><label className="crop-zoom-label">Zoom<input type="range" min="1" max="3" step="0.01" value={crop?.zoom || 1} disabled={!crop} onChange={event => changeZoom(event.target.value)} /></label><div className="crop-actions"><button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button><button type="button" className="btn btn-primary" disabled={!crop} onClick={applyCrop}>Use cropped photo</button></div></section></div>;
}

function ProfilePage({ user, onSave, saving, onLogout }) {
  const [editing, setEditing] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(user?.profile_picture || '');
  const [photoFile, setPhotoFile] = useState(null);
  const [cropSource, setCropSource] = useState('');
  const [clearPicture, setClearPicture] = useState(false);
  const [name, setName] = useState(user?.display_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [mobile, setMobile] = useState(user?.mobile || '');
  const [profileError, setProfileError] = useState('');
  const videoRef = useRef(null);
  const cameraStream = useRef(null);
  const galleryInput = useRef(null);
  const cameraInput = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  useEffect(() => {
    setPhotoPreview(user?.profile_picture || '');
    setPhotoFile(null);
    setCropSource('');
    setClearPicture(false);
    setName(user?.display_name || '');
    setEmail(user?.email || '');
    setMobile(user?.mobile || '');
    setProfileError('');
  }, [user?.id, user?.display_name, user?.email, user?.mobile, user?.profile_picture]);
  function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCropSource(String(reader.result || ''));
    reader.readAsDataURL(file);
  }
  function stopCamera() {
    cameraStream.current?.getTracks().forEach(track => track.stop());
    cameraStream.current = null;
    setCameraOpen(false);
  }
  async function openCamera() {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      if (cameraInput.current) {
        cameraInput.current.click();
        return;
      }
      setCameraError('Camera live preview requires a secure page (HTTPS or localhost). Tap below to take a photo directly with your device camera.');
      setCameraOpen(true);
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!devices.some(device => device.kind === 'videoinput')) {
        setCameraError('No camera is available on this device. Connect or enable a camera, then try again.');
        setCameraOpen(true);
        return;
      }
      cameraStream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      setCameraOpen(true);
    } catch (error) {
      const message = error?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access for this site in your browser settings, then try again.' : error?.name === 'NotFoundError' ? 'No camera is available on this device. Connect or enable a camera, then try again.' : error?.name === 'NotReadableError' ? 'A camera is available but cannot be opened. Close other apps using the camera and try again.' : `Could not open the camera. ${error?.message || 'Check browser camera permissions.'}`;
      setCameraError(message);
      setCameraOpen(true);
    }
  }
  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !cameraStream.current) return;
    videoRef.current.srcObject = cameraStream.current;
    videoRef.current.play().catch(() => {});
  }, [cameraOpen]);
  useEffect(() => () => cameraStream.current?.getTracks().forEach(track => track.stop()), []);
  function captureCameraPhoto() {
    const video = videoRef.current;
    if (!video?.videoWidth || !video.videoHeight) {
      setCameraError('The camera is still starting. Wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) {
        setCameraError('Could not capture the camera image. Please try again.');
        return;
      }
      const file = new File([blob], 'camera-photo.jpg', { type: 'image/jpeg' });
      const reader = new FileReader();
      reader.onload = () => {
        setCropSource(String(reader.result || ''));
        setCameraError('');
      };
      reader.readAsDataURL(file);
      stopCamera();
    }, 'image/jpeg', 0.92);
  }
  async function submit(event) {
    event.preventDefault();
    if (['STUDENT', 'FACULTY'].includes(user?.role) && mobile.trim()) {
      const digits = mobile.replace(/\D/g, '');
      if (!/^\+?[\d\s().-]+$/.test(mobile.trim()) || digits.length < 7 || digits.length > 15) {
        setProfileError('Enter a valid phone number with 7 to 15 digits. You may use a leading +, spaces, parentheses, periods, or hyphens.');
        return;
      }
    }
    setProfileError('');
    const data = new FormData();
    data.set('name', name.trim());
    data.set('email', email.trim());
    if (['STUDENT', 'FACULTY'].includes(user?.role)) data.set('mobile', mobile.trim());
    if (photoFile) data.set('profile_picture', photoFile);
    if (clearPicture) data.set('clear_profile_picture', 'true');
    if (await onSave(data)) setEditing(false);
  }
  function cancelEdit() {
    setName(user?.display_name || '');
    setEmail(user?.email || '');
    setMobile(user?.mobile || '');
    setProfileError('');
    setPhotoPreview(user?.profile_picture || '');
    setPhotoFile(null);
    setCropSource('');
    setClearPicture(false);
    setEditing(false);
  }
  const initials = (user?.display_name || user?.username || 'U')[0]?.toUpperCase();
  const details = [['Full name', user?.display_name], ['Email', user?.email], ['Username', user?.username], ['Role', user?.role], ['Mobile', user?.mobile], ['Department', user?.department], ['Admission number', user?.admission_number], ['Admission date', user?.admission_date], ['Admission recorded at', user?.admission_recorded_at], ['Account status', user?.profile_status]].filter(([label]) => {
    if (label === 'Role' && user?.role === 'STUDENT') return false;
    if (['Admission number', 'Admission date', 'Admission recorded at'].includes(label) && ['ADMIN', 'FACULTY'].includes(user?.role)) return false;
    if (['Department', 'Mobile'].includes(label) && user?.role === 'ADMIN') return false;
    return true;
  });
  if (!editing) return <section className="panel profile-panel">
    <div className="profile-heading"><div className="profile-avatar-wrapper"><div className={`avatar profile-avatar avatar-${(user?.role || '').toLowerCase()}`}>{user?.profile_picture ? <img src={user.profile_picture} alt="Profile" /> : initials}</div>{user?.role === 'ADMIN' && <span className="avatar-corner-badge badge-admin" title="Administrator">★</span>}{user?.role === 'FACULTY' && <span className="avatar-corner-badge badge-faculty" title="Faculty">🎓</span>}{user?.role === 'STUDENT' && <span className="avatar-corner-badge badge-student" title="Student">📚</span>}</div><div className="profile-heading-copy"><div className="d-flex align-items-center gap-2 flex-wrap"><h3 className="m-0">{user?.display_name || 'Profile information'}</h3>{user?.role && <RoleBadge role={user.role} size="lg" />}</div><p className="mt-1 mb-0">{user?.role ? `${user.role === 'ADMIN' ? 'Administrator' : user.role === 'FACULTY' ? 'Faculty Member' : 'Student'} account` : 'User account'}</p></div><div className="profile-action-group"><button type="button" className="btn btn-primary button-icon" onClick={() => setEditing(true)}><AppIcon name="edit" size={16} />Edit profile</button><button type="button" className="btn btn-outline-secondary button-icon profile-signout-btn" onClick={onLogout}><AppIcon name="logout" size={16} />Sign out</button></div></div>
    <dl className="profile-details">{details.map(([label, value]) => <div className="profile-detail" key={label}><dt>{label}</dt><dd>{value ? formatRecordValue(label, value) : 'Not provided'}</dd></div>)}</dl>
  </section>;
  return <form className="panel profile-panel" onSubmit={submit}>
    <div className="profile-heading"><div className="profile-avatar-wrapper"><div className={`avatar profile-avatar avatar-${(user?.role || '').toLowerCase()}`}>{photoPreview ? <img src={photoPreview} alt="Profile preview" /> : initials}</div>{user?.role === 'ADMIN' && <span className="avatar-corner-badge badge-admin" title="Administrator">★</span>}{user?.role === 'FACULTY' && <span className="avatar-corner-badge badge-faculty" title="Faculty">🎓</span>}{user?.role === 'STUDENT' && <span className="avatar-corner-badge badge-student" title="Student">📚</span>}</div><div className="profile-heading-copy"><div className="d-flex align-items-center gap-2 flex-wrap"><h3 className="m-0">Edit profile</h3>{user?.role && <RoleBadge role={user.role} size="lg" />}</div><p className="mt-1 mb-0">{user?.role ? `${user.role === 'ADMIN' ? 'Administrator' : user.role === 'FACULTY' ? 'Faculty Member' : 'Student'} account` : 'User account'}</p></div></div>
    <div className="profile-photo-control"><span className="form-label">Profile picture</span><input ref={galleryInput} className="visually-hidden" type="file" accept="image/*" onChange={choosePhoto} /><input ref={cameraInput} className="visually-hidden" type="file" accept="image/*" capture="user" onChange={choosePhoto} /><div className="profile-photo-actions"><button type="button" className="btn btn-outline-primary button-icon" onClick={openCamera}><AppIcon name="camera" size={16} />Use camera</button><button type="button" className="btn btn-outline-secondary button-icon" onClick={() => galleryInput.current?.click()}><AppIcon name="image" size={16} />Choose from gallery</button>{photoPreview && <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => { setPhotoPreview(''); setPhotoFile(null); setClearPicture(true); }}><AppIcon name="trash" size={15} />Remove picture</button>}</div><small>PNG, JPG, GIF, or WebP. Up to 5 MB.</small></div>
    {profileError && <div className="alert alert-danger mt-3 mb-0" role="alert">{profileError}</div>}
    <div className="profile-form-grid"><label className="profile-field"><span className="form-label">Full name</span><input className="form-control" value={name} onChange={event => setName(event.target.value)} autoComplete="name" maxLength={200} required /></label><label className="profile-field"><span className="form-label">Email</span><input className="form-control" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></label>{['STUDENT', 'FACULTY'].includes(user?.role) && <label className="profile-field"><span className="form-label">Mobile</span><input className="form-control" type="tel" value={mobile} onChange={event => { setMobile(event.target.value); setProfileError(''); }} autoComplete="tel" maxLength={30} aria-invalid={Boolean(profileError)} /></label>}<label className="profile-field"><span className="form-label">Username</span><input className="form-control" value={user?.username || ''} readOnly aria-readonly="true" /></label></div>
    <div className="profile-save-row"><button type="button" className="btn btn-outline-secondary" onClick={cancelEdit} disabled={saving}>Cancel</button><button className="btn btn-primary button-icon" disabled={saving}><AppIcon name="save" size={16} />{saving ? 'Saving...' : 'Save profile'}</button></div>
    {cameraOpen && <div className="camera-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) stopCamera(); }}><section className="camera-modal" role="dialog" aria-modal="true" aria-labelledby="camera-title"><div className="crop-modal-heading"><div><h3 id="camera-title">Take profile photo</h3><p>Position yourself in the camera preview.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={stopCamera}><AppIcon name="close" size={15} />Close</button></div>{cameraError && <div className="alert alert-warning mt-3 mb-0" role="alert"><div>{cameraError}</div><div className="mt-2"><button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { stopCamera(); cameraInput.current?.click(); }}><AppIcon name="camera" size={15} />Take photo with device camera</button></div></div>}{cameraStream.current && <video ref={videoRef} className="camera-preview" autoPlay playsInline muted />}{cameraStream.current && <div className="crop-actions"><button type="button" className="btn btn-outline-secondary" onClick={stopCamera}>Cancel</button><button type="button" className="btn btn-primary" onClick={captureCameraPhoto}>Capture photo</button></div>}</section></div>}    {cropSource && <ProfileImageCropper imageUrl={cropSource} onCancel={() => setCropSource('')} onApply={(file, preview) => { setPhotoFile(file); setPhotoPreview(preview); setClearPicture(false); setCropSource(''); }} />}
  </form>;
}
function CredentialsSettings({ user, onSave, saving }) {
  const [editing, setEditing] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const isFaculty = user?.role === 'FACULTY';
  async function submit(event) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (/^\d+$/.test(newPassword)) {
      setError('The password cannot contain only numbers.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new password and confirmation do not match.');
      return;
    }
    const payload = { current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword };
    if (isFaculty) payload.new_username = newUsername.trim();
    if (await onSave(payload)) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setEditing(false);
    }
  }
  function cancel() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setNewUsername(user?.username || '');
    setError('');
    setEditing(false);
  }
  return <section className="panel credential-settings">
    <div className="security-heading"><div><h3 className="icon-heading"><AppIcon name="shield" size={18} />Account security</h3><p>{isFaculty ? 'Change your temporary username and password.' : 'Change your temporary password.'}</p></div>{!editing && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => setEditing(true)}><AppIcon name={isFaculty ? 'key' : 'shield'} size={16} />{isFaculty ? 'Change credentials' : 'Change password'}</button>}</div>
    {editing && <form onSubmit={submit} className="credential-edit-form">
      {isFaculty && <label className="profile-field"><span className="form-label">New username</span><input className="form-control" autoComplete="username" value={newUsername} onChange={event => { setNewUsername(event.target.value); setError(''); }} maxLength={150} required /></label>}
      <label className="profile-field"><span className="form-label">Current password</span><input className="form-control" type="password" autoComplete="current-password" value={currentPassword} onChange={event => { setCurrentPassword(event.target.value); setError(''); }} required /></label>
      <label className="profile-field"><span className="form-label">New password</span><input className="form-control" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={event => { setNewPassword(event.target.value); setError(''); }} required /><small>Use at least 8 characters. Numeric-only and commonly used passwords are rejected.</small></label>
      <label className="profile-field"><span className="form-label">Confirm new password</span><input className="form-control" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event => { setConfirmPassword(event.target.value); setError(''); }} required /></label>
      {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
      <div className="profile-save-row"><button type="button" className="btn btn-outline-secondary" onClick={cancel} disabled={saving}>Cancel</button><button className="btn btn-primary button-icon" disabled={saving}><AppIcon name="save" size={16} />{saving ? 'Saving...' : 'Save security changes'}</button></div>
    </form>}
  </section>;
}

function ThemedSelect({ name, value, defaultValue, onChange, required = false, multiple = false, disabled = false, children }) {
  const [open, setOpen] = useState(false);
  const [localValue, setLocalValue] = useState(() => multiple ? (Array.isArray(defaultValue) ? defaultValue.map(String) : []) : String(defaultValue ?? ''));
  const triggerRef = useRef(null);
  const options = React.Children.toArray(children).filter(option => React.isValidElement(option) && option.type === 'option');
  const rawValue = value === undefined ? localValue : value;
  const selectedValues = multiple
    ? (Array.isArray(rawValue) ? rawValue : rawValue == null || rawValue === '' ? [] : [rawValue]).map(String)
    : [String(rawValue ?? '')];
  const selectedOptions = options.filter(option => selectedValues.includes(String(option.props.value ?? '')));
  const hasSelection = multiple ? selectedValues.length > 0 : selectedValues[0] !== '';
  const placeholderOption = options.find(option => option.props.disabled && String(option.props.value ?? '') === '');
  const labels = (multiple ? selectedOptions : selectedOptions.slice(0, 1)).map(option => option.props.children);
  const triggerText = multiple
    ? (labels.length ? labels.length > 2 ? `${labels.slice(0, 2).join(', ')} +${labels.length - 2}` : labels.join(', ') : 'Choose one or more')
    : (labels[0] ?? placeholderOption?.props.children ?? 'Select an option');

  function changeSelection(optionValue) {
    if (multiple) {
      const next = selectedValues.includes(optionValue)
        ? selectedValues.filter(selected => selected !== optionValue)
        : [...selectedValues, optionValue];
      if (value === undefined) setLocalValue(next);
      onChange?.({ target: { name, value: next } });
      return;
    }
    if (value === undefined) setLocalValue(optionValue);
    onChange?.({ target: { name, value: optionValue } });
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') setOpen(false);
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  }

  return <div
    className="form-dropdown"
    data-form-dropdown="true"
    data-required={required ? 'true' : 'false'}
    data-selected={hasSelection ? 'true' : 'false'}
    data-field-label={placeholderOption?.props.children || name || 'option'}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
  >
    {name && <select className="form-dropdown-native" name={name} multiple={multiple} value={multiple ? selectedValues : selectedValues[0]} onChange={() => {}} aria-hidden="true" tabIndex={-1}>{options}</select>}
    <button
      ref={triggerRef}
      type="button"
      className={`form-select form-dropdown-trigger ${hasSelection ? '' : 'placeholder'}`}
      aria-label={placeholderOption?.props.children || name || 'Select an option'}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-required={required}
      aria-invalid={required && !hasSelection}
      aria-multiselectable={multiple || undefined}
      disabled={disabled}
      onClick={() => setOpen(current => !current)}
      onKeyDown={handleKeyDown}
    >
      <span className="form-dropdown-value">{triggerText}</span>
    </button>
    {open && <div className="workspace-dropdown department-dropdown form-dropdown-menu" role="listbox" aria-label={placeholderOption?.props.children || name || 'Options'} aria-multiselectable={multiple || undefined}>
      {options.map((option, index) => {
        const optionValue = String(option.props.value ?? '');
        const isSelected = selectedValues.includes(optionValue);
        return <button
          key={option.key ?? `${optionValue}-${index}`}
          type="button"
          role="option"
          aria-selected={isSelected}
          className={isSelected ? 'active' : ''}
          disabled={option.props.disabled}
          onClick={() => changeSelection(optionValue)}
        >{option.props.children}</button>;
      })}
    </div>}
  </div>;
}

function validateFormDropdowns(form, setError) {
  const missing = Array.from(form.querySelectorAll('[data-form-dropdown="true"][data-required="true"]'))
    .find(dropdown => dropdown.dataset.selected !== 'true');
  if (!missing) return true;
  const label = String(missing.dataset.fieldLabel || 'option').replace(/^Select (a |an )?/i, '').replace(/[.:]$/, '');
  setError(`Please select ${label.toLowerCase()}.`);
  missing.querySelector('button')?.focus();
  return false;
}

function DepartmentSelect({ value, options }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(value || '');
  return <div className="workspace-switcher department-switcher" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <input type="hidden" name="department" value={selected} />
    <button type="button" className="crumb-select department-select" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>{selected || 'Select department'}</button>
    {open && <div className="workspace-dropdown department-dropdown" role="listbox" aria-label="Departments"><button type="button" role="option" aria-selected={!selected} className={!selected ? 'active' : ''} onClick={() => { setSelected(''); setOpen(false); }}>No department</button>{options.map(name => <button type="button" role="option" aria-selected={selected === name} className={selected === name ? 'active' : ''} key={name} onClick={() => { setSelected(name); setOpen(false); }}>{name}</button>)}</div>}
  </div>;
}

export default function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [section, setSection] = useState('Overview');
  const [studentStatusFilter, setStudentStatusFilter] = useState('ALL');
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(readSessionValue('mit-sidebar-width'));
    return Number.isFinite(saved) && saved >= SIDEBAR_MIN_WIDTH && saved <= SIDEBAR_MAX_WIDTH ? saved : SIDEBAR_DEFAULT_WIDTH;
  });
  const shellRef = useRef(null);
  const sidebarWidthRef = useRef(sidebarWidth);
  const resizeStart = useRef(null);
  const [items, setItems] = useState([]);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const actionLockRef = useRef(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [credentialSaving, setCredentialSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [studentFormCourse, setStudentFormCourse] = useState('');
  const [studentFormSelectionType, setStudentFormSelectionType] = useState('FIXED');
  const [studentFormTotalFee, setStudentFormTotalFee] = useState('');
  const [studentFormPayment, setStudentFormPayment] = useState('');
  const [showFacultyForm, setShowFacultyForm] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState(null);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [recordFormKind, setRecordFormKind] = useState(null);
  const [batchesViewMode, setBatchesViewMode] = useState('batches');
  const [sessionsItems, setSessionsItems] = useState([]);
  const [batchSessionsMap, setBatchSessionsMap] = useState({});
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);
  const [editingModule, setEditingModule] = useState(null);
  const [editingBatch, setEditingBatch] = useState(null);
  const [editingSession, setEditingSession] = useState(null);
  const [selectedBatchModule, setSelectedBatchModule] = useState('');
  const [batchDays, setBatchDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [batchStartTime, setBatchStartTime] = useState('12:00');
  const [batchEndTime, setBatchEndTime] = useState('13:30');
  const [batchStartDate, setBatchStartDate] = useState('');
  const [batchName, setBatchName] = useState('');
  const [batchNameEdited, setBatchNameEdited] = useState(false);
  const [selectedEnrollmentCourse, setSelectedEnrollmentCourse] = useState('');
  const [selectedEnrollmentDepartment, setSelectedEnrollmentDepartment] = useState('');
  const [selectedEnrollmentType, setSelectedEnrollmentType] = useState('FIXED');
  const [selectedSessionBatch, setSelectedSessionBatch] = useState('');
  const [selectedSessionBatchDetail, setSelectedSessionBatchDetail] = useState(null);
  const [sessionBatchLoading, setSessionBatchLoading] = useState(false);
  const [selectedAttendanceSession, setSelectedAttendanceSession] = useState('');
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [sessionBatchFilter, setSessionBatchFilter] = useState('ALL');
  const [selectedStudentDetail, setSelectedStudentDetail] = useState(null);
  const [overviewStats, setOverviewStats] = useState({ students: '-', batches: '-', courses: '-' });
  const [moduleFormMode, setModuleFormMode] = useState('modules');
  const [attendanceView, setAttendanceView] = useState(null);
  const [attendanceBatches, setAttendanceBatches] = useState([]);
  const effectiveAttendanceView = attendanceView ?? (user?.role === 'STUDENT' ? 'calendar' : 'table');
  const [lookups, setLookups] = useState({ courses: [], modules: [], 'module-packages': [], enrollments: [], sessions: [], 'fee-records': [], faculty: [], students: [], batches: [], departments: [] });
  const effectiveFormSection = section === 'Batches & Sessions' ? (recordFormKind === 'session' ? 'Sessions' : 'Batches') : section;
  const recordLabel = { Courses: 'course', Modules: 'course module', 'Module packages': 'module package', Batches: 'batch', Enrollments: 'course enrollment', Departments: 'department', Sessions: 'class session', Attendance: 'attendance record', Fees: 'fee record', Payments: 'payment' }[effectiveFormSection] || 'record';
  const [issuedCredentials, setIssuedCredentials] = useState(() => {
    try { return JSON.parse(readSessionValue('issuedCredentials', '[]')).map(credential => ({ ...credential, id: credential.id || randomId() })); }
    catch { return []; }
  });
  const visibleSections = sections.filter(name => name !== 'Account Credentials');

  function notifyToast(title, message, type = 'success') {
    setToast({ id: Date.now(), title, message, type });
  }

  function setError(message) {
    if (message) notifyToast('Could not complete the action', message, 'error');
  }

  useEffect(() => {
    if (!toast) return undefined;
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), toast.type === 'error' ? 7000 : 4500);
    return () => clearTimeout(toastTimer.current);
  }, [toast]);

  useEffect(() => {
    if (!mobileSidebarOpen) return undefined;
    document.body.classList.add('mobile-sidebar-open');
    function closeOnEscape(event) { if (event.key === 'Escape') setMobileSidebarOpen(false); }
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.classList.remove('mobile-sidebar-open');
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileSidebarOpen]);

  function rememberCredentials(credentials) {
    const entry = { ...credentials, id: randomId() };
    setIssuedCredentials(current => {
      const next = [...current, entry];
      writeSessionValue('issuedCredentials', JSON.stringify(next));
      return next;
    });
  }

  function clearCredentials(id) {
    setIssuedCredentials(current => {
      const next = current.filter(credential => credential.id !== id);
      writeSessionValue('issuedCredentials', JSON.stringify(next));
      if (next.length === 0 && section === 'Account Credentials') setSection('Overview');
      return next;
    });
  }

  function generatedPassword() {
    return `${randomHex(12)}Aa1!`;
  }

  const debouncedSaveSidebarWidth = useDebouncedCallback(width => {
    writeSessionValue('mit-sidebar-width', String(width));
  }, 200);

  const [scheduleSidebarWidthUpdate, cancelSidebarWidthFrame] = useRafThrottle(width => {
    setSidebarWidth(width);
  });

  async function runLockedAction(fn) {
    if (actionLockRef.current) return undefined;
    actionLockRef.current = true;
    setSubmitting(true);
    try {
      return await fn();
    } finally {
      actionLockRef.current = false;
      setSubmitting(false);
    }
  }

  function startSidebarResize(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    resizeStart.current = { pointerX: event.clientX, width: sidebarWidthRef.current };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add('sidebar-resizing');
  }

  function moveSidebarResize(event) {
    if (!resizeStart.current) return;
    const next = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, resizeStart.current.width + event.clientX - resizeStart.current.pointerX));
    sidebarWidthRef.current = next;
    shellRef.current?.style.setProperty('--sidebar-width', `${next}px`);
    scheduleSidebarWidthUpdate(next);
  }

  function finishSidebarResize() {
    if (!resizeStart.current) return;
    resizeStart.current = null;
    cancelSidebarWidthFrame();
    document.body.classList.remove('sidebar-resizing');
    setSidebarWidth(sidebarWidthRef.current);
    writeSessionValue('mit-sidebar-width', String(sidebarWidthRef.current));
  }

  function resizeSidebarWithKeyboard(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? SIDEBAR_MIN_WIDTH : event.key === 'End' ? SIDEBAR_MAX_WIDTH : Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, sidebarWidthRef.current + (event.key === 'ArrowRight' ? 20 : -20)));
    sidebarWidthRef.current = next;
    setSidebarWidth(next);
    debouncedSaveSidebarWidth(next);
  }

  useEffect(() => {
    api('/auth/csrf/').then(() => api('/auth/me/')).then(data => { setUser(data); setAuthenticated(true); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!authenticated) return undefined;
    const controller = new AbortController();
    const { signal } = controller;

    if (section === 'Overview') {
      setItems([]);
      const timer = setTimeout(() => {
        Promise.allSettled([api('/students/', { signal }), api('/batches/', { signal }), api('/courses/', { signal })]).then(([sRes, bRes, cRes]) => {
          if (signal.aborted) return;
          const sList = sRes.status === 'fulfilled' ? visibleStudentRecords(sRes.value, false) : null;
          const bList = bRes.status === 'fulfilled' ? (bRes.value.results || bRes.value) : null;
          const cList = cRes.status === 'fulfilled' ? (cRes.value.results || cRes.value) : null;
          setOverviewStats({
            students: sList ? sList.length : '-',
            batches: bList ? bList.filter(b => b.status === 'ACTIVE').length : '-',
            courses: cList ? cList.filter(c => c.is_active).length : '-',
          });
        });
      }, 80);
      return () => {
        clearTimeout(timer);
        controller.abort();
      };
    }

    if (['Account Credentials', 'My Profile'].includes(section)) {
      setItems([]);
      return () => controller.abort();
    }

    setLoading(true);
    setError('');
    setItems([]);
    const resource = apiResources[section];
    const query = section === 'Students' && user?.role === 'ADMIN' && studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';

    const timer = setTimeout(() => {
      if (section === 'Batches & Sessions') {
        Promise.all([api('/batches/', { signal }), api('/sessions/', { signal })])
          .then(([batchData, sessionData]) => {
            if (signal.aborted) return;
            setItems(batchData.results || batchData);
            setSessionsItems(sessionData.results || sessionData);
          })
          .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Modules') {
        Promise.all([api('/modules/', { signal }), api('/module-packages/', { signal }), api('/courses/', { signal })])
          .then(([modData, pkgData, courseData]) => {
            if (signal.aborted) return;
            setItems(modData.results || modData);
            setLookups(current => ({ ...current, 'module-packages': pkgData.results || pkgData, courses: courseData.results || courseData }));
          })
          .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Attendance') {
        Promise.all([fetchAllPages('/attendance/', { signal }), fetchAllPages('/batches/', { signal })])
          .then(([attRows, batchRows]) => {
            if (signal.aborted) return;
            setItems(attRows);
            setAttendanceBatches(batchRows);
          })
          .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      api(`/${resource}/${query}`, { signal })
        .then(data => {
          if (signal.aborted) return;
          setItems(section === 'Students' ? visibleStudentRecords(data, studentStatusFilter === 'ARCHIVED') : data.results || data);
        })
        .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
        .finally(() => { if (!signal.aborted) setLoading(false); });
    }, 100);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [authenticated, section, studentStatusFilter, user?.role]);

  useEffect(() => {
    if (!showRecordForm || effectiveFormSection !== 'Sessions' || !selectedSessionBatch) {
      setSelectedSessionBatchDetail(null);
      setSessionBatchLoading(false);
      return undefined;
    }
    const cached = lookups.batches.find(item => String(item.id) === String(selectedSessionBatch)) || null;
    if (cached) setSelectedSessionBatchDetail(cached);
    const controller = new AbortController();
    setSessionBatchLoading(true);
    api(`/batches/${selectedSessionBatch}/`, { signal: controller.signal })
      .then(batch => {
        if (!controller.signal.aborted) setSelectedSessionBatchDetail(batch);
      })
      .catch(e => {
        if (e?.name !== 'AbortError' && !cached) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSessionBatchLoading(false);
      });
    return () => controller.abort();
  }, [showRecordForm, effectiveFormSection, selectedSessionBatch]);

  async function login(event) {
    event.preventDefault(); setError('');
    const form = new FormData(event.currentTarget);
    await runLockedAction(async () => {
      try {
        await api('/auth/csrf/');
        const data = await api('/auth/session/', { method: 'POST', body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
        setUser(data); setAuthenticated(true); notifyToast('Signed in', 'Welcome to the ERP workspace.');
      } catch (e) { setError(e.message); }
    });
  }

  async function saveProfile(formData) {
    setProfileSaving(true);
    try {
      const updated = await api('/auth/me/', { method: 'PATCH', body: formData });
      let latest = updated;
      try { latest = await api('/auth/me/', { cache: 'no-store' }); }
      catch { /* PATCH already returned the saved profile. */ }
      setUser(latest);
      notifyToast('Profile saved', 'Your name, email, and profile picture have been updated.');
      return true;
    } catch (error) {
      setError(error.message);
      return false;
    } finally {
      setProfileSaving(false);
    }
  }

  async function saveCredentials(payload) {
    setCredentialSaving(true);
    try {
      const updated = await api('/auth/credentials/', { method: 'POST', body: JSON.stringify(payload) });
      setUser(updated);
      notifyToast('Credentials updated', 'Your account credentials were changed successfully.');
      return true;
    } catch (error) {
      setError(error.message);
      return false;
    } finally {
      setCredentialSaving(false);
    }
  }

  async function logout() {
    try { await api('/auth/logout/', { method: 'POST' }); }
    finally { removeSessionValue('issuedCredentials'); removeSessionValue('mit-sidebar-width'); setIssuedCredentials([]); setSidebarWidth(SIDEBAR_DEFAULT_WIDTH); sidebarWidthRef.current = SIDEBAR_DEFAULT_WIDTH; setMobileSidebarOpen(false); setAuthenticated(false); setUser(null); setItems([]); }
  }

  async function openStudentForm(student = null) {
    setEditingStudent(student);
    setStudentFormCourse('');
    setStudentFormSelectionType('FIXED');
    setStudentFormTotalFee(student?.fee_summary?.total_fee ? String(student.fee_summary.total_fee) : '');
    setStudentFormPayment('');
    setError('');
    setShowCreate(true);
    try {
      const [deptRes, courseRes, modRes] = await Promise.all([api('/departments/'), api('/courses/'), api('/modules/')]);
      setLookups(current => ({
        ...current,
        departments: deptRes.results || deptRes,
        courses: courseRes.results || courseRes,
        modules: modRes.results || modRes,
      }));
    } catch (e) { setError(e.message); }
  }

  async function saveStudent(event) {
    event.preventDefault(); setError('');
    const formEl = event.currentTarget;
    if (!validateFormDropdowns(formEl, setError)) return;
    await runLockedAction(async () => {
      const data = Object.fromEntries(new FormData(formEl));
      data.department = Number(data.department);
      const hasEnrollmentInForm = editingStudent ? Boolean(editingStudent.fee_summary) : Boolean(data.course);
      if (!editingStudent) {
        if (data.course) {
          data.course = Number(data.course);
          data.selection_type = studentFormSelectionType;
          if (studentFormSelectionType === 'CUSTOM') {
            data.module_ids = Array.from(formEl.elements.module_ids?.selectedOptions || [], opt => Number(opt.value));
          }
        } else {
          delete data.course;
          delete data.selection_type;
        }
      }
      if (hasEnrollmentInForm) {
        if (data.total_fee !== undefined && data.total_fee !== '') data.total_fee = Number(data.total_fee);
        else delete data.total_fee;
        data.fee_due_date = data.fee_due_date || null;
        if (data.payment_amount && Number(data.payment_amount) > 0) {
          data.payment_amount = Number(data.payment_amount);
        } else {
          delete data.payment_amount;
          delete data.payment_method;
          delete data.payment_reference;
        }
      } else {
        delete data.total_fee;
        delete data.fee_due_date;
        delete data.payment_amount;
        delete data.payment_method;
        delete data.payment_reference;
      }
      const credentials = editingStudent ? null : { username: data.admission_number, password: generatedPassword() };
      if (credentials) {
        data.account_username = credentials.username;
        data.account_password = credentials.password;
      }
      try {
        const savedStudent = await api(editingStudent ? `/students/${editingStudent.id}/` : '/students/', { method: editingStudent ? 'PATCH' : 'POST', body: JSON.stringify(data) });
        if (credentials) rememberCredentials({ ...credentials, username: savedStudent.username || credentials.username, person: data.name, type: 'Student' });
        notifyToast(editingStudent ? 'Student updated' : 'Student added', `${data.name} ${editingStudent ? 'has been updated' : 'was added to the student list'}.`);
        setShowCreate(false);
        setEditingStudent(null);
        const query = studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';
        const result = await api(`/students/${query}`); setItems(visibleStudentRecords(result, studentStatusFilter === 'ARCHIVED'));
      } catch (e) { setError(e.message); }
    });
  }

  function openFacultyForm(faculty = null) {
    setEditingFaculty(faculty);
    setError('');
    setShowFacultyForm(true);
    api('/departments/?is_active=true').then(data => setLookups(current => ({ ...current, departments: data.results || data }))).catch(e => setError(e.message));
  }

  async function saveFaculty(event) {
    event.preventDefault(); setError('');
    const formEl = event.currentTarget;
    if (!validateFormDropdowns(formEl, setError)) return;
    await runLockedAction(async () => {
      const form = new FormData(formEl);
      const data = Object.fromEntries(form);
      data.is_active = form.get('is_active') === 'true';
      const path = editingFaculty ? `/faculty/${editingFaculty.id}/` : '/faculty/';
      const credentials = !editingFaculty ? { username: `${(data.email || data.name).toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')}.faculty.${randomHex(4)}`, password: generatedPassword() } : null;
      if (credentials) {
        data.account_username = credentials.username;
        data.account_password = credentials.password;
      }
      try {
        await api(path, { method: editingFaculty ? 'PATCH' : 'POST', body: JSON.stringify(data) });
        if (credentials) rememberCredentials({ ...credentials, person: data.name, type: 'Faculty' });
        notifyToast(editingFaculty ? 'Faculty updated' : 'Faculty added', `${data.name} ${editingFaculty ? 'has been updated' : 'was added to the faculty list'}.`);
        setShowFacultyForm(false); setEditingFaculty(null);
        const result = await api('/faculty/'); setItems(result.results || result);
      } catch (e) { setError(e.message); }
    });
  }

  async function setFacultyActive(faculty) {
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/faculty/${faculty.id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: !faculty.is_active }) });
        notifyToast(faculty.is_active ? 'Faculty deactivated' : 'Faculty activated', `${faculty.name} is now ${faculty.is_active ? 'inactive' : 'active'}.`);
        const result = await api('/faculty/'); setItems(result.results || result);
      } catch (e) { setError(e.message); }
    });
  }

  async function issueCredentials(sectionName, record) {
    setError('');
    await runLockedAction(async () => {
      try {
        const credential = await api(`/${sectionName.toLowerCase()}/${record.id}/credentials/`, { method: 'POST', body: JSON.stringify({}) });
        rememberCredentials(credential);
        notifyToast('Login credentials generated', `Credentials for ${credential.person} are available in the Account credentials panel.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function setDepartmentActive(department) {
    await runLockedAction(async () => {
      try {
        await api(`/departments/${department.id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: !department.is_active }) });
        notifyToast(department.is_active ? 'Department deactivated' : 'Department activated', `${department.name} is now ${department.is_active ? 'inactive' : 'active'}.`);
        const result = await api('/departments/'); setItems(result.results || result);
      } catch (e) { setError(e.message); }
    });
  }

  async function loadBatchSessions(batchId) {
    if (!batchId) return;
    const key = String(batchId);
    setBatchSessionsMap(prev => ({ ...prev, [key]: { items: prev[key]?.items || [], loading: true } }));
    try {
      const data = await api(`/sessions/?batch=${key}`);
      setBatchSessionsMap(prev => ({ ...prev, [key]: { items: data.results || data, loading: false } }));
    } catch (e) {
      setBatchSessionsMap(prev => ({ ...prev, [key]: { items: prev[key]?.items || [], loading: false } }));
      setError(e.message);
    }
  }

  async function deleteRecord(sectionName, record) {
    const isStudent = sectionName === 'Students';
    const action = isStudent ? 'Archive' : 'Delete';
    const retentionNote = isStudent ? ' The profile will be retained and the admission number will stay reserved.' : '';
    const displayLabel = record.name || record.admission_number || record.topic || `#${record.id}`;
    if (!window.confirm(`${action} ${sectionName.slice(0, -1).toLowerCase()} "${displayLabel}"?${retentionNote}`)) return;
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/${sectionName.toLowerCase()}/${record.id}/`, { method: 'DELETE' });
        if (section === 'Batches & Sessions') {
          if (sectionName === 'Sessions') {
            const sessionRes = await api('/sessions/');
            setSessionsItems(sessionRes.results || sessionRes);
            if (record.batch && batchSessionsMap[String(record.batch)]) {
              await loadBatchSessions(record.batch);
            }
          } else {
            const [batchRes, sessionRes] = await Promise.all([api('/batches/'), api('/sessions/')]);
            setItems(batchRes.results || batchRes);
            setSessionsItems(sessionRes.results || sessionRes);
          }
          notifyToast('Record deleted', `${displayLabel} was deleted.`);
          return;
        }
        const query = isStudent && studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';
        const result = await api(`/${sectionName.toLowerCase()}/${query}`); setItems(isStudent ? visibleStudentRecords(result, studentStatusFilter === 'ARCHIVED') : result.results || result);
        if (isStudent) notifyToast('Student archived', `${record.name || record.admission_number} moved to the archive. Their admission number remains reserved.`);
        else notifyToast('Record deleted', `${displayLabel} was deleted.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function deleteModulePackage(pkg) {
    if (!window.confirm(`Delete module package "${pkg.name}"?`)) return;
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/module-packages/${pkg.id}/`, { method: 'DELETE' });
        const pkgRes = await api('/module-packages/');
        setLookups(current => ({ ...current, 'module-packages': pkgRes.results || pkgRes }));
        notifyToast('Package deleted', `${pkg.name} was deleted.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function restoreStudent(student) {
    if (!window.confirm(`Return "${student.name || student.admission_number}" to the main student list? Their login account will be reactivated.`)) return;
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/students/${student.id}/restore/`, { method: 'POST', body: JSON.stringify({}) });
        const result = await api('/students/?status=ARCHIVED');
        setItems(result.results || result);
        notifyToast('Student restored', `${student.name || student.admission_number} returned to the main student list.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function openRecordForm(kindOverride = null, presetBatchId = '') {
    const targetKind = section === 'Batches & Sessions'
      ? (typeof kindOverride === 'string' ? kindOverride : (batchesViewMode === 'sessions' ? 'session' : 'batch'))
      : null;
    const formSection = section === 'Batches & Sessions' ? (targetKind === 'session' ? 'Sessions' : 'Batches') : section;
    setRecordFormKind(targetKind);
    setError('');
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingModule(null);
    setEditingBatch(null);
    setEditingSession(null);
    setSelectedBatchModule('');
    setBatchDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    setBatchStartTime('12:00');
    setBatchEndTime('13:30');
    setBatchStartDate('');
    setBatchName('');
    setBatchNameEdited(false);
    setSelectedEnrollmentCourse('');
    setSelectedEnrollmentDepartment('');
    setSelectedEnrollmentType('FIXED');
    setSelectedSessionBatch(formSection === 'Sessions' ? (presetBatchId ? String(presetBatchId) : (sessionBatchFilter !== 'ALL' ? String(sessionBatchFilter) : '')) : '');
    setSelectedSessionBatchDetail(null);
    setSelectedAttendanceSession('');
    setShowRecordForm(true);
    const resourcesBySection = { Courses: ['departments'], Modules: ['courses', 'modules'], Batches: ['modules', 'faculty','enrollments','students'], Enrollments: ['students','departments','courses','modules','module-packages'], Sessions: ['batches'], Attendance: ['sessions', 'enrollments','students'], Fees: ['enrollments'], Payments: ['fee-records'] };
    const resources = resourcesBySection[formSection] || [];
    try {
      const entries = await Promise.all(resources.map(async resource => {
        const data = await api(`/${resource}/`);
        return [resource, data.results || data];
      }));
      setLookups(current => ({ ...current, ...Object.fromEntries(entries) }));
    } catch (e) { setError(e.message); }
  }

  async function editCourse(course) {
    setEditingDepartment(null);
    setEditingCourse(course);
    setEditingModule(null);
    setError('');
    setShowRecordForm(true);
    try {
      const data = await api('/departments/?is_active=true');
      setLookups(current => ({ ...current, departments: data.results || data }));
    } catch (e) { setError(e.message); }
  }

  async function editModule(mod) {
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingBatch(null);
    setEditingModule(mod);
    setModuleFormMode('modules');
    setError('');
    setShowRecordForm(true);
    try {
      const data = await api('/courses/');
      setLookups(current => ({ ...current, courses: data.results || data }));
    } catch (e) { setError(e.message); }
  }

  async function openStudentModal({ student = null, enrollment = null, studentName = '' }) {
    setError('');
    try {
      const [studentsRes, enrRes] = await Promise.all([api('/students/'), api('/enrollments/')]);
      const allStudents = studentsRes.results || studentsRes;
      const allEnrs = enrRes.results || enrRes;
      const resolvedStudent = student
        || allStudents.find(s => enrollment && s.id === enrollment.student)
        || allStudents.find(s => studentName && s.name.trim().toLowerCase() === studentName.trim().toLowerCase())
        || { id: enrollment?.student, name: enrollment?.student_name || studentName || 'Student', department_name: enrollment?.department_name };
      const studentEnrs = resolvedStudent?.id
        ? allEnrs.filter(e => e.student === resolvedStudent.id)
        : (enrollment ? [enrollment] : []);
      setSelectedStudentDetail({ student: resolvedStudent, enrollments: studentEnrs });
    } catch (e) { setError(e.message); }
  }

  async function openBatchById(batchId) {
    if (!batchId) return;
    setError('');
    setSection('Batches & Sessions');
    setBatchesViewMode('batches');
    try {
      const batch = await api(`/batches/${batchId}/`);
      setSelectedBatch(batch);
    } catch (e) { setError(e.message); }
  }

  async function editBatch(batch) {
    setRecordFormKind('batch');
    setSelectedBatch(null);
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingModule(null);
    setEditingSession(null);
    setEditingBatch(batch);
    setSelectedBatchModule(String(batch.module || ''));
    const sched = Array.isArray(batch.schedule) && batch.schedule[0] ? batch.schedule[0] : null;
    setBatchDays(Array.isArray(sched?.days) && sched.days.length ? sched.days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    setBatchStartTime(sched?.starts_at || '12:00');
    setBatchEndTime(sched?.ends_at || '13:30');
    setBatchStartDate(batch.start_date || '');
    setBatchName(batch.name || '');
    setBatchNameEdited(true);
    setError('');
    setShowRecordForm(true);
    try {
      const entries = await Promise.all(['modules', 'faculty', 'enrollments', 'students'].map(async resource => {
        const data = await api(`/${resource}/`);
        return [resource, data.results || data];
      }));
      setLookups(current => ({ ...current, ...Object.fromEntries(entries) }));
    } catch (e) { setError(e.message); }
  }

  async function editSession(ses) {
    setRecordFormKind('session');
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingModule(null);
    setEditingBatch(null);
    setEditingSession(ses);
    setSelectedSessionBatch(ses?.batch ? String(ses.batch) : '');
    setSelectedSessionBatchDetail(null);
    setError('');
    setShowRecordForm(true);
    try {
      const data = await api('/batches/');
      setLookups(current => ({ ...current, batches: data.results || data }));
    } catch (e) { setError(e.message); }
  }

  async function createRecord(event) {
    event.preventDefault(); setError('');
    const formEl = event.currentTarget;
    if (!validateFormDropdowns(formEl, setError)) return;
    await runLockedAction(async () => {
      const formSection = effectiveFormSection;
      const data = Object.fromEntries(new FormData(formEl));
      if (formSection === 'Courses') {
        data.department = Number(data.department);
        data.duration_months = data.duration_months ? Number(data.duration_months) : null;
        data.standard_fee = Number(data.standard_fee || 0);
        data.is_active = true;
      } else if (formSection === 'Batches') {
        data.module = Number(data.module);
        data.end_date = data.end_date || null;
        if (user?.role === 'ADMIN') {
          data.faculty = Array.from(formEl.elements.faculty?.selectedOptions || [], option => Number(option.value));
        } else {
          delete data.faculty;
        }
        data.enrollment_modules = Array.from(formEl.elements.enrollment_modules?.selectedOptions || [], option => Number(option.value));
        data.schedule = batchDays.length || batchStartTime ? [{ days: WEEK_DAYS.filter(d => batchDays.includes(d)), starts_at: batchStartTime, ends_at: batchEndTime }] : [];
      } else if (formSection === 'Enrollments') {
        data.course = Number(data.course);
        if (user?.role === 'ADMIN') data.student = Number(data.student);
        data.module_ids = data.selection_type === 'CUSTOM' ? Array.from(formEl.elements.module_ids.selectedOptions, option => Number(option.value)) : [];
        if (data.package) data.package = Number(data.package);
      } else if (formSection === 'Modules' && moduleFormMode === 'package') {
        data.course = Number(data.course);
        data.modules = Array.from(formEl.elements.modules.selectedOptions, option => Number(option.value));
        try {
          await api('/module-packages/', { method: 'POST', body: JSON.stringify(data) });
          setShowRecordForm(false);
          const pkgRes = await api('/module-packages/');
          setLookups(current => ({ ...current, 'module-packages': pkgRes.results || pkgRes }));
          notifyToast('Package created', 'The fixed module package was added to the course.');
        } catch (e) { setError(e.message); }
        return;
      } else if (formSection === 'Sessions') {
        data.batch = Number(data.batch);
      } else if (formSection === 'Attendance') {
        data.session = Number(data.session);
        for (const key of ['absent','late','leave']) data[key] = Array.from(formEl.elements[key].selectedOptions, option => Number(option.value));
        try {
          await api('/attendance/mark-session/', { method: 'POST', body: JSON.stringify(data) });
          setShowRecordForm(false);
          const [attRows, batchRows] = await Promise.all([fetchAllPages('/attendance/'), fetchAllPages('/batches/')]);
          setItems(attRows);
          setAttendanceBatches(batchRows);
          notifyToast('Attendance saved', 'The selected session attendance has been recorded.');
        } catch (e) { setError(e.message); }
        return;
      } else if (formSection === 'Fees') {
        data.enrollment = Number(data.enrollment);
      } else if (formSection === 'Payments') {
        data.fee_record = Number(data.fee_record);
      } else if (formSection === 'Modules' && editingModule) {
        const name = String(data.name || '').trim();
        if (!name) { setError('Enter a module name.'); return; }
        try {
          await api(`/modules/${editingModule.id}/`, { method: 'PATCH', body: JSON.stringify({ course: Number(data.course), name, description: data.description || '' }) });
          setShowRecordForm(false);
          setEditingModule(null);
          const [modRes, pkgRes] = await Promise.all([api('/modules/'), api('/module-packages/')]);
          setItems(modRes.results || modRes);
          setLookups(current => ({ ...current, 'module-packages': pkgRes.results || pkgRes }));
          notifyToast('Module updated', `"${name}" was updated.`);
        } catch (e) { setError(e.message); }
        return;
      } else if (formSection === 'Modules') {
        data.course = Number(data.course);
        const names = data.module_names.split(/\r?\n|,/).map(name => name.trim()).filter(Boolean);
        if (!names.length) { setError('Add at least one module name.'); return; }
        try {
          const existing = await api(`/modules/?course=${data.course}`);
          const modules = existing.results || existing;
          const existingNames = new Set(modules.map(module => module.name.trim().toLowerCase()));
          const newNames = [...new Set(names)].filter(name => !existingNames.has(name.toLowerCase()));
          if (!newNames.length) { setError('These modules already exist in this course.'); return; }
          const start = modules.length + 1;
          await Promise.all(newNames.map((name, index) => api('/modules/', { method: 'POST', body: JSON.stringify({ course: data.course, name, position: start + index }) })));
          setShowRecordForm(false);
          const result = await api('/modules/'); setItems(result.results || result);
          notifyToast('Modules created', `${newNames.length} module${newNames.length === 1 ? '' : 's'} added to the course.`);
        } catch (e) { setError(e.message); }
        return;
      }
      try {
        const editing = formSection === 'Departments' && editingDepartment;
        const editingCourseRecord = formSection === 'Courses' && editingCourse;
        const editingBatchRecord = formSection === 'Batches' && editingBatch;
        const editingSessionRecord = formSection === 'Sessions' && editingSession;
        const resource = formSection === 'Sessions' ? 'sessions' : formSection === 'Batches' ? 'batches' : apiResources[section];
        await api(editing ? `/departments/${editingDepartment.id}/` : editingCourseRecord ? `/courses/${editingCourse.id}/` : editingBatchRecord ? `/batches/${editingBatch.id}/` : editingSessionRecord ? `/sessions/${editingSession.id}/` : `/${resource}/`, { method: editing || editingCourseRecord || editingBatchRecord || editingSessionRecord ? 'PATCH' : 'POST', body: JSON.stringify(data) });
        setShowRecordForm(false);
        setEditingDepartment(null);
        setEditingCourse(null);
        setEditingBatch(null);
        setEditingSession(null);
        if (section === 'Batches & Sessions') {
          if (formSection === 'Sessions') {
            const sessionRes = await api('/sessions/');
            setSessionsItems(sessionRes.results || sessionRes);
            if (data.batch && batchSessionsMap[String(data.batch)]) {
              await loadBatchSessions(data.batch);
            }
          } else {
            const batchRes = await api('/batches/');
            setItems(batchRes.results || batchRes);
          }
        } else {
          const result = await api(`/${resource}/`);
          setItems(result.results || result);
        }
        notifyToast(editing ? 'Department updated' : editingCourseRecord ? 'Course updated' : editingBatchRecord ? 'Batch updated' : editingSessionRecord ? 'Session updated' : `${recordLabel[0].toUpperCase()}${recordLabel.slice(1)} created`, editing ? 'Department details were saved.' : editingCourseRecord ? 'Course details were saved.' : editingBatchRecord ? 'Batch details were saved.' : editingSessionRecord ? 'Session details were saved.' : `The ${recordLabel} was created successfully.`);
      } catch (e) { setError(e.message); }
    });
  }

  if (!authenticated) return <><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><main className="login-screen"><form className="login-card" onSubmit={login}>
    <div className="brand-mark login-brand-mark"><picture><source media="(max-width: 700px)" srcSet="/mit-mark-logo.webp?v=20261129" /><img src="/mit-header-logo.webp?v=20261129" alt="Milestone Institute of Technology" /></picture></div><p className="eyebrow">STUDENT MANAGEMENT PORTAL</p><h1>Student ERP</h1><p className="muted">Sign in to continue to your workspace.</p>
    <label className="form-label mt-4">Username</label><input className="form-control" name="username" autoComplete="username" required />
    <label className="form-label mt-3">Password</label><input className="form-control" name="password" type="password" autoComplete="current-password" required />
    <button className="btn btn-primary w-100 mt-4" disabled={submitting}>{submitting ? 'Signing in...' : 'Sign in'}</button>
  </form></main></>;

  return <><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><div ref={shellRef} className="shell" style={{ '--sidebar-width': `${sidebarWidth}px` }}>
    <aside id="primary-sidebar" className={`sidebar ${mobileSidebarOpen ? 'mobile-open' : ''}`}><div className="side-brand"><img className="sidebar-logo" src="/mit-footer-logo.webp" alt="Milestone Institute of Technology" /><span className="mobile-mark-crop"><img src="/mit-footer-logo.webp" alt="MIT" /></span><div><strong>Student ERP</strong><small>Institute workspace</small></div></div>
      <nav>{visibleSections.map(name => <button key={name} className={`nav-item ${section === name ? 'selected' : ''}`} onClick={() => { if (name === 'Batches & Sessions') { setSessionBatchFilter('ALL'); setBatchesViewMode('batches'); } setSection(name); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}><span className="nav-icon"><AppIcon name={name} /></span>{name}</button>)}</nav>
      <div className="side-footer"><span className="online-dot" /> Shared ERP workspace</div>
      <div className="sidebar-resize-handle" role="separator" tabIndex={0} aria-label="Resize sidebar" aria-orientation="vertical" aria-valuemin={SIDEBAR_MIN_WIDTH} aria-valuemax={SIDEBAR_MAX_WIDTH} aria-valuenow={Math.round(sidebarWidth)} onPointerDown={startSidebarResize} onPointerMove={moveSidebarResize} onPointerUp={finishSidebarResize} onPointerCancel={finishSidebarResize} onKeyDown={resizeSidebarWithKeyboard} />
    </aside>
    {mobileSidebarOpen && <button type="button" className="mobile-sidebar-backdrop" aria-label="Close navigation menu" onClick={() => setMobileSidebarOpen(false)} />}
    <main className="main"><header className="topbar"><div className="topbar-heading"><button type="button" className="mobile-menu-button" aria-label={mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileSidebarOpen} aria-controls="primary-sidebar" onClick={() => setMobileSidebarOpen(open => !open)}><span /><span /><span /></button><span className="eyebrow">MILESTONE INSTITUTE OF TECHNOLOGY</span><nav className="crumb" aria-label="Breadcrumb"><button type="button" className="crumb-link" onClick={() => { setSection('Overview'); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}>Workspace</button><span aria-hidden="true">/</span><div className="workspace-switcher" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setWorkspaceMenuOpen(false); }}><button type="button" className="crumb-select" aria-label="Switch workspace page" aria-haspopup="listbox" aria-expanded={workspaceMenuOpen} onClick={() => setWorkspaceMenuOpen(open => !open)} onKeyDown={event => { if (event.key === 'Escape') setWorkspaceMenuOpen(false); }}>{section}</button>{workspaceMenuOpen && <div className="workspace-dropdown" role="listbox" aria-label="Workspace pages">{visibleSections.map(name => <button type="button" role="option" aria-selected={section === name} className={section === name ? 'active' : ''} key={name} onClick={() => { setSection(name); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}>{name}</button>)}</div>}</div></nav></div>
      <div className="user-menu">
        {user?.role === 'ADMIN' && issuedCredentials.length > 0 && (
          <button
            type="button"
            className={`header-cred-btn button-icon ${section === 'Account Credentials' ? 'active' : ''}`}
            onClick={() => { setSection('Account Credentials'); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}
            title="View issued account credentials"
          >
            <AppIcon name="key" size={14} />
            <span className="header-cred-label">Credentials</span>
            <span className="header-cred-count">{issuedCredentials.length}</span>
          </button>
        )}
        <button type="button" className="account-profile-button" aria-label="Open account profile" onClick={() => { setSection('My Profile'); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}><span className={`avatar avatar-${(user?.role || '').toLowerCase()}`}>{user?.profile_picture ? <img src={user.profile_picture} alt="" /> : (user?.display_name || user?.username || user?.email || 'U')[0]?.toUpperCase() || 'U'}</span><span className="account-profile-copy"><span className="d-flex align-items-center gap-2"><strong>{user?.display_name || user?.username || 'Account'}</strong>{user?.role && <RoleBadge role={user.role} />}</span><small>{user?.email || ''}</small></span></button>
      </div>
    </header>
    <div className="content"><div key={section} className="page-stage"><div className="page-title"><div><p className="eyebrow">{section === 'Overview' ? 'YOUR INSTITUTE AT A GLANCE' : section === 'My Profile' ? 'YOUR ACCOUNT' : 'MANAGE RECORDS'}</p><h1>{section}</h1><p className="muted">{section === 'Overview' ? 'A clear view of students, programs, and daily operations.' : section === 'Account Credentials' ? 'Review student and faculty login details from this session.' : section === 'My Profile' ? 'View your account and profile information.' : `Browse ${section.toLowerCase()} available to your account.`}</p></div>
      {section === 'Students' && user?.role === 'ADMIN' && <div className="d-flex gap-2 flex-wrap"><button className={`btn ${studentStatusFilter === 'ARCHIVED' ? 'btn-outline-secondary' : 'btn-outline-primary'}`} onClick={() => { setItems([]); setStudentStatusFilter(current => current === 'ARCHIVED' ? 'ALL' : 'ARCHIVED'); }}>{studentStatusFilter === 'ARCHIVED' ? 'View all students' : 'View archived students'}</button><button className="btn btn-primary" onClick={() => openStudentForm()}>Add student</button></div>}
      {section === 'Faculty' && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={() => openFacultyForm()}>Add faculty</button>}
      {section === 'Modules' && user?.role === 'ADMIN' && <div className="d-flex gap-2 flex-wrap"><button className="btn btn-outline-primary" onClick={() => { setModuleFormMode('package'); openRecordForm(); }}>Add package</button><button className="btn btn-primary" onClick={() => { setModuleFormMode('modules'); openRecordForm(); }}>Add modules</button></div>}
      {['Courses', 'Departments'].includes(section) && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={openRecordForm}>Add {recordLabel}</button>}
      {section === 'Enrollments' && ['ADMIN','STUDENT'].includes(user?.role) && <button className="btn btn-primary" onClick={openRecordForm}>Enroll in course</button>}
      {['Batches & Sessions'].includes(section) && ['ADMIN', 'FACULTY'].includes(user?.role) && <div className="d-flex gap-2 flex-wrap"><button className="btn btn-outline-primary" onClick={() => openRecordForm('session')}>Add session</button><button className="btn btn-primary" onClick={() => openRecordForm('batch')}>Add batch</button></div>}
      {['Attendance'].includes(section) && ['ADMIN', 'FACULTY'].includes(user?.role) && <button className="btn btn-primary" onClick={() => openRecordForm()}>Add {recordLabel}</button>}
      {['Fees', 'Payments'].includes(section) && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={() => openRecordForm()}>Add {recordLabel}</button>}
    </div>
    {section === 'My Profile' ? <><ProfilePage user={user} onSave={saveProfile} saving={profileSaving} onLogout={logout} />{['STUDENT', 'FACULTY'].includes(user?.role) && <CredentialsSettings user={user} onSave={saveCredentials} saving={credentialSaving} />}</> : section === 'Overview' ? <><div className="welcome-panel"><div><span className="welcome-tag">WELCOME BACK</span><h2>Welcome, {user?.display_name || user?.username || 'there'}.</h2><p>Student records and academic operations in one shared workspace.</p></div><div className="welcome-orbit"><i /><i /><i /></div></div>
      <div className="stat-grid"><div className="stat-card"><span className="stat-icon blue"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19v-1.5a5.5 5.5 0 0 1 11 0V19zM16 5.2a3.2 3.2 0 0 1 0 6.2m1.2 2.4a5 5 0 0 1 3.3 4.7V19h-3"/></svg></span><small>Students</small><strong>{overviewStats.students}</strong><span className="stat-note">Active records</span></div><div className="stat-card"><span className="stat-icon green"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3.5v3M16 3.5v3M3.5 9h17M8 13h3m-3 3h7"/></svg></span><small>Active batches</small><strong>{overviewStats.batches}</strong><span className="stat-note">Running now</span></div><div className="stat-card"><span className="stat-icon orange"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V6.8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12.7H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 1 2-2h14M8 9h8m-8 4h8"/></svg></span><small>Courses</small><strong>{overviewStats.courses}</strong><span className="stat-note">Active programs</span></div><div className="stat-card"><span className="stat-icon violet"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0m-3-10 2 2 3-3"/></svg></span><small>My Role</small><strong className="role-value d-inline-flex align-items-center mt-1">{user?.role ? <RoleBadge role={user.role} size="lg" /> : '-'}</strong><span className="stat-note">Access is role based</span></div></div>
      <div className="lower-grid"><section className="panel"><div className="panel-head"><div><h3>Get started</h3><p>Choose a workspace to explore</p></div><span className="panel-badge">PHASE 2</span></div><div className="quick-links">{visibleSections.slice(1).map((name, i) => <button key={name} onClick={() => setSection(name)}><span className={`quick-icon q${i}`}><AppIcon name={name} size={17} /></span><span><strong>{name}</strong><small>View and manage records</small></span><b>&gt;</b></button>)}</div></section><section className="panel note-panel"><div className="note-icon">*</div><p className="eyebrow">CONNECTED SYSTEM</p><h3>One API, every screen.</h3><p>The website and mobile app share the same records, permissions, and business rules through the Django API.</p><div className="api-status"><span className="online-dot" /> API workspace ready</div></section></div></>
      : section === 'Account Credentials' && user?.role === 'ADMIN' ? <CredentialsPage credentials={issuedCredentials} onClear={clearCredentials} />
      : <section className="panel records-panel"><div className="table-toolbar"><div><h3>{section === 'Modules' ? 'Course modules & packages' : section === 'Enrollments' ? 'Enrollments by department' : section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'Sessions by department & batch' : 'Batches by department') : section === 'Attendance' ? (effectiveAttendanceView === 'calendar' ? 'Attendance calendar by batch' : 'Batch attendance registers') : `${section} directory`}</h3><p>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived profiles and reserved admission numbers' : section === 'Attendance' && effectiveAttendanceView === 'calendar' ? 'Monthly calendar showing batches and student attendance on session dates' : section === 'Attendance' ? 'Grouped department-wise and batch-wise with each student’s attendance' : section === 'Modules' ? 'Courses with their included modules and fixed packages' : section === 'Enrollments' ? 'Student course enrollments grouped department-wise' : section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'Grouped department-wise and batch-wise' : 'Grouped department-wise (expand sessions or click any batch for details)') : 'Records visible to your role'}</p></div><div className="d-flex align-items-center gap-2 flex-wrap">{section === 'Batches & Sessions' && <AnimatedTabs ariaLabel="Batches and sessions view" value={batchesViewMode} onChange={setBatchesViewMode} tabs={[{ value: 'batches', label: 'By batch' }, { value: 'sessions', label: 'All sessions' }]} />}{section === 'Attendance' && <AnimatedTabs ariaLabel="Attendance view" value={effectiveAttendanceView} onChange={setAttendanceView} tabs={[{ value: 'calendar', label: 'Calendar' }, { value: 'table', label: 'Table' }]} />}<span className="panel-badge">{section === 'Batches & Sessions' && batchesViewMode === 'sessions' ? `${sessionsItems.length} RECORD${sessionsItems.length === 1 ? '' : 'S'}` : `${items.length} RECORD${items.length === 1 ? '' : 'S'}`}</span></div></div>{loading ? <div className="empty-state">Loading records...</div> : section === 'Modules' ? <CourseModulesView modules={items} packages={lookups['module-packages']} courses={lookups.courses} isAdmin={user?.role === 'ADMIN'} onEditModule={editModule} onDeleteModule={row => deleteRecord('Modules', row)} onDeletePackage={deleteModulePackage} /> : section === 'Batches & Sessions' && batchesViewMode === 'sessions' ? (sessionsItems.length === 0 ? <div key="sessions-empty" className="empty-state ses-tab-panel"><span>?</span><strong>No sessions yet</strong><small>Schedule a class session for any batch to see it here.</small></div> : <div key="sessions-mode" className="ses-tab-panel"><SessionsView items={sessionsItems} canManage={['ADMIN', 'FACULTY'].includes(user?.role)} onEditSession={editSession} onDeleteSession={row => deleteRecord('Sessions', row)} batchFilter={sessionBatchFilter} onBatchFilterChange={setSessionBatchFilter} /></div>) : section === 'Attendance' && (items.length > 0 || attendanceBatches.length > 0) ? (effectiveAttendanceView === 'calendar' ? <div key="att-cal" className="ses-tab-panel"><AttendanceCalendar items={items} batches={attendanceBatches} userRole={user?.role} /></div> : <div key="att-tbl" className="ses-tab-panel"><AttendanceTableView items={items} batches={attendanceBatches} userRole={user?.role} /></div>) : items.length === 0 ? <div className="empty-state"><span>?</span><strong>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'No archived students' : 'No records to show yet'}</strong><small>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived student profiles will appear here, and their admission numbers remain reserved.' : 'Records will appear here when they are added.'}</small></div> : section === 'Departments' ? <DepartmentsView items={items} isAdmin={user?.role === 'ADMIN'} onEdit={row => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }} onToggleActive={setDepartmentActive} onDelete={row => deleteRecord('Departments', row)} /> : section === 'Students' ? <StudentsView items={items} isAdmin={user?.role === 'ADMIN'} onSelectStudent={row => openStudentModal({ student: row })} onIssueCredentials={row => issueCredentials('Students', row)} onEditStudent={openStudentForm} onDeleteStudent={row => deleteRecord('Students', row)} onRestoreStudent={restoreStudent} /> : section === 'Faculty' ? <FacultyView items={items} isAdmin={user?.role === 'ADMIN'} onIssueCredentials={row => issueCredentials('Faculty', row)} onEditFaculty={openFacultyForm} onToggleActive={setFacultyActive} onDeleteFaculty={row => deleteRecord('Faculty', row)} /> : section === 'Courses' ? <CoursesView items={items} isAdmin={user?.role === 'ADMIN'} onEditCourse={editCourse} onDeleteCourse={row => deleteRecord('Courses', row)} /> : section === 'Enrollments' ? <EnrollmentsView items={items} onSelectEnrollment={enr => openStudentModal({ enrollment: enr })} /> : section === 'Batches & Sessions' ? <div key="batches-mode" className="ses-tab-panel"><BatchesView items={items} allSessions={sessionsItems} batchSessionsMap={batchSessionsMap} onToggleBatchSessions={loadBatchSessions} onAddSessionForBatch={batchId => openRecordForm('session', batchId)} onEditSession={editSession} onDeleteSession={row => deleteRecord('Sessions', row)} canManageSessions={['ADMIN', 'FACULTY'].includes(user?.role)} onSelectBatch={setSelectedBatch} canEdit={['ADMIN', 'FACULTY'].includes(user?.role)} canDelete={user?.role === 'ADMIN'} onEditBatch={editBatch} onDeleteBatch={row => deleteRecord('Batches', row)} /></div> : <div className="table-responsive"><table className="table align-middle"><thead><tr>{Object.keys(items[0]).filter(k => !['id','user','schedule','course','package','department','faculty','faculty_names','students'].includes(k) && !(k === 'student' && 'student_name' in items[0]) && !(k === 'module' && 'module_name' in items[0])).slice(0,5).map(k => <th key={k}>{k.replaceAll('_',' ')}</th>)}{['Faculty','Students','Departments','Courses','Modules'].includes(section) && user?.role === 'ADMIN' && <th>Actions</th>}</tr></thead><tbody>{items.map((row,i)=><tr key={row.id || i} className={section === 'Batches' || section === 'Students' ? 'batch-clickable-row' : undefined} onClick={section === 'Batches' ? () => setSelectedBatch(row) : section === 'Students' ? () => setSelectedStudentDetail(row) : undefined} title={section === 'Batches' ? 'Click to view batch details' : section === 'Students' ? 'Click to view student details' : undefined}>{Object.entries(row).filter(([k])=>!['id','user','schedule','course','package','department','faculty','faculty_names','students'].includes(k) && !(k === 'student' && 'student_name' in row) && !(k === 'module' && 'module_name' in row)).slice(0,5).map(([k,v])=>{ if (section === 'Faculty' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-faculty" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>{String(v)[0]?.toUpperCase() || 'F'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="FACULTY" /></div></td>; } if (section === 'Students' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-student" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>{String(v)[0]?.toUpperCase() || 'S'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="STUDENT" /></div></td>; } if (section === 'Batches' && k === 'name') { return <td key={k}><strong className="text-primary">{formatRecordValue(k, v)}</strong></td>; } if (k === 'modules' && Array.isArray(v)) { return <td key={k}>{v.length ? <div className="d-flex flex-wrap gap-1">{v.map((m, idx) => <span key={m.id || idx} className={`mod-assign-pill ${m.batch_name ? 'is-assigned' : 'is-unassigned'}`} title={m.batch_name ? `Assigned to batch: ${m.batch_name}` : 'Not assigned to any batch yet'}>{m.batch_name ? <><b>&#10003;</b> {m.module_name || m.name || m} <small>· Batch: {m.batch_name}</small></> : <>{m.module_name || m.name || m} <small>· Unassigned</small></>}</span>)}</div> : '-'}</td>; } if (k === 'students' && Array.isArray(v)) { return <td key={k}>{v.length ? <div className="d-flex flex-wrap gap-1">{v.map((name, idx) => <span key={idx} className="badge text-bg-light border text-dark">{name}</span>)}</div> : <small className="muted">No students yet</small>}</td>; } return <td key={k}>{v == null ? '-' : Array.isArray(v) ? (v.length ? v.map(x => x?.name || x?.module_name || x).join(', ') : '-') : typeof v === 'object' ? (v.name || v.label || JSON.stringify(v)) : formatRecordValue(k,v)}</td>; })}{['Faculty','Students','Departments','Courses','Modules'].includes(section) && user?.role === 'ADMIN' && <td className="faculty-actions" onClick={e => e.stopPropagation()}>{section === 'Faculty' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openFacultyForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setFacultyActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Courses' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editCourse(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Modules' && <button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button>}{section === 'Departments' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setDepartmentActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Faculty' && <button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button>}{section === 'Students' && row.status === 'ARCHIVED' && <button className="btn btn-sm btn-outline-primary" onClick={() => restoreStudent(row)}>Return to main list</button>}{section === 'Students' && row.status !== 'ARCHIVED' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openStudentForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="archive" size={14} />Archive</button></>}</td>}</tr>)}</tbody></table></div>}</section>}
    </div></div>
    {showFacultyForm && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) { setShowFacultyForm(false); setEditingFaculty(null); } }}><form className="create-card" onSubmit={saveFaculty}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">FACULTY DIRECTORY</p><h2>{editingFaculty ? 'Edit faculty profile' : 'Add faculty'}</h2><p className="muted">Manage faculty contact and department details.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}><AppIcon name="close" size={15} />Close</button></div><label className="form-label mt-3">Faculty name</label><input className="form-control" name="name" defaultValue={editingFaculty?.name || ''} required/><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email" defaultValue={editingFaculty?.email || ''}/><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile" defaultValue={editingFaculty?.mobile || ''}/><label className="form-label mt-3">Department</label><DepartmentSelect value={editingFaculty?.department} options={lookups.departments.map(item => item.name)}/><label className="form-label mt-3">Profile status</label><ThemedSelect className="form-select" name="is_active" defaultValue={editingFaculty?.is_active === false ? 'false' : 'true'}><option value="true">Active</option><option value="false">Inactive</option></ThemedSelect><div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }} disabled={submitting}>Cancel</button><button className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : editingFaculty ? 'Save changes' : 'Create faculty profile'}</button></div></form></div>}
    {showRecordForm && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) setShowRecordForm(false); }}><form className="create-card" style={{ maxHeight: '88vh', overflowY: 'auto' }} onSubmit={createRecord}>
      <div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ACADEMIC RECORDS</p><h2>{editingDepartment ? 'Edit department' : editingCourse ? 'Edit course' : editingModule ? 'Edit module' : editingBatch ? 'Edit batch' : editingSession ? 'Edit session' : section === 'Modules' && moduleFormMode === 'package' ? 'Add module package' : `Add ${recordLabel}`}</h2><p className="muted">Enter the details to {editingDepartment || editingCourse || editingModule || editingBatch || editingSession ? 'update' : 'add'} this record.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowRecordForm(false); setEditingDepartment(null); setEditingCourse(null); setEditingModule(null); setEditingBatch(null); setEditingSession(null); }}><AppIcon name="close" size={15} />Close</button></div>
      {section === 'Modules' && moduleFormMode === 'package' && <><label className="form-label mt-3">Course</label><ThemedSelect className="form-select" name="course" required defaultValue=""><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Package name</label><input className="form-control" name="name" placeholder="Full Data Analytics" required/><label className="form-label mt-3">Included modules</label><ThemedSelect className="form-select" name="modules" multiple size="5" required>{lookups.modules.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.course_name} | {item.name}</option>)}</ThemedSelect><div className="form-check mt-3"><input className="form-check-input" type="checkbox" name="is_default" value="true" id="default-package"/><label className="form-check-label" htmlFor="default-package">Use as the default package</label></div></>}
      {section === 'Modules' && moduleFormMode === 'modules' && editingModule && <><label className="form-label mt-3">Course</label><ThemedSelect className="form-select" name="course" required defaultValue={editingModule.course || ''}><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name && item.department_name !== 'Unassigned' ? `${item.department_name} | ` : ''}{item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Module name</label><input className="form-control" name="name" defaultValue={editingModule.name || ''} required/><label className="form-label mt-3">Description (optional)</label><textarea className="form-control" name="description" rows="3" defaultValue={editingModule.description || ''}/><small className="muted">Renaming a module updates it across linked batches, enrollments, and packages.</small></>}
      {section === 'Modules' && moduleFormMode === 'modules' && !editingModule && <><label className="form-label mt-3">Course</label><ThemedSelect className="form-select" name="course" required defaultValue=""><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name && item.department_name !== 'Unassigned' ? `${item.department_name} | ` : ''}{item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Module names</label><textarea className="form-control" name="module_names" rows="6" placeholder={'Data Analytics example, one module per line:\nPython\nSQL\nAdvanced Excel\nTableau\nPower BI'} required/><small className="muted">Modules inherit the department assigned to their course.</small></>}
      {section === 'Departments' && <><label className="form-label mt-3">Department name</label><input className="form-control" name="name" defaultValue={editingDepartment?.name || ''} required/><label className="form-label mt-3">Description</label><textarea className="form-control" name="description" rows="3" defaultValue={editingDepartment?.description || ''}/></>}
      {section === 'Courses' && <><label className="form-label mt-3">Course name</label><input className="form-control" name="name" defaultValue={editingCourse?.name || ''} required/><label className="form-label mt-3">Department</label><ThemedSelect className="form-select" name="department" required defaultValue={editingCourse?.department || ''}><option value="" disabled>Select a department</option>{lookups.departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Description</label><textarea className="form-control" name="description" rows="3" defaultValue={editingCourse?.description || ''}/><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Duration (months)</label><input className="form-control" name="duration_months" type="number" min="1" defaultValue={editingCourse?.duration_months || ''}/></div><div className="col-sm-6"><label className="form-label mt-3">Standard fee</label><input className="form-control" name="standard_fee" type="number" min="0" step="0.01" defaultValue={editingCourse?.standard_fee || '0'} required/></div></div></>}
      {effectiveFormSection === 'Batches' && (() => {
        const selectedModObj = lookups.modules.find(item => String(item.id) === String(selectedBatchModule));
        const autoName = buildAutoBatchName(selectedModObj?.name || '', batchDays, batchStartTime, batchEndTime, batchStartDate);
        const displayedBatchName = batchNameEdited ? batchName : autoName;
        const toggleBatchDay = day => {
          setBatchDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
        };
        const availableMembers = lookups.enrollments.flatMap(enrollment =>
          enrollment.modules
            .filter(module => String(module.module) === String(selectedBatchModule) && (!module.batch || (editingBatch && Number(module.batch) === Number(editingBatch.id))))
            .map(module => ({ id: module.id, label: `${enrollment.student_name || lookups.students.find(student => student.id === enrollment.student)?.name || `Student ${enrollment.student}`} · ${enrollment.course_name}` }))
        );
        return <React.Fragment key={editingBatch?.id || 'new-batch'}>
          <label className="form-label mt-3">Course module</label>
          <ThemedSelect className="form-select" name="module" required value={selectedBatchModule} onChange={event => setSelectedBatchModule(event.target.value)}><option value="" disabled>Select a module</option>{lookups.modules.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.course_name} | {item.name}</option>)}</ThemedSelect>

          <label className="form-label mt-3">Batch days (Sun – Sat)</label>
          <div className="day-pill-group" role="group" aria-label="Batch days">
            {WEEK_DAYS.map(day => (
              <button
                type="button"
                key={day}
                className={`day-pill ${batchDays.includes(day) ? 'active' : ''}`}
                aria-pressed={batchDays.includes(day)}
                onClick={() => toggleBatchDay(day)}
              >{day}</button>
            ))}
          </div>

          <div className="row">
            <div className="col-6"><label className="form-label mt-3">Start time</label><input className="form-control" type="time" value={batchStartTime} onChange={e => setBatchStartTime(e.target.value)} required/></div>
            <div className="col-6"><label className="form-label mt-3">End time</label><input className="form-control" type="time" value={batchEndTime} onChange={e => setBatchEndTime(e.target.value)} required/></div>
          </div>

          <div className="d-flex align-items-center justify-content-between mt-3">
            <label className="form-label m-0">Batch name</label>
            {batchNameEdited && <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setBatchNameEdited(false)}>Reset to auto</button>}
          </div>
          <input className="form-control mt-1" name="name" value={displayedBatchName} onChange={e => { setBatchName(e.target.value); setBatchNameEdited(true); }} placeholder="Auto-generated from module, days & time" required/>

          <div className="row"><div className="col-sm-6"><label className="form-label mt-3">Start date</label><input className="form-control" name="start_date" type="date" lang="en-IN" value={batchStartDate} onChange={e => setBatchStartDate(e.target.value)} required/></div><div className="col-sm-6"><label className="form-label mt-3">End date</label><input className="form-control" name="end_date" type="date" lang="en-IN" defaultValue={editingBatch?.end_date || ''}/></div></div>
          <label className="form-label mt-3">Students enrolled in this module{selectedBatchModule ? ` (${availableMembers.length} available)` : ''}</label>{!selectedBatchModule ? <div className="alert alert-secondary py-2 px-3 mb-0">Select a course module above to see students waiting for a batch.</div> : availableMembers.length ? <><ThemedSelect className="form-select" name="enrollment_modules" multiple size="5" defaultValue={editingBatch?.enrollment_module_ids || []}>{availableMembers.map(member => <option key={member.id} value={member.id}>{member.label}</option>)}</ThemedSelect><small className="muted">Showing students enrolled in this module who are in this batch or not yet assigned.</small></> : <div className="alert alert-warning py-2 px-3 mb-0">No unassigned students available — either no students are enrolled in this module yet, or all enrolled students are already assigned to a batch. You can still save the batch now.</div>}
          {user?.role === 'ADMIN' && <><label className="form-label mt-3">Faculty (optional)</label><ThemedSelect className="form-select" name="faculty" multiple size="3" defaultValue={editingBatch?.faculty || []}>{lookups.faculty.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect></>}
          <label className="form-label mt-3">Status</label><ThemedSelect className="form-select" name="status" defaultValue={editingBatch?.status || 'PLANNED'}><option value="PLANNED">Planned</option><option value="ACTIVE">Active</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></ThemedSelect>
        </React.Fragment>;
      })()}
      {effectiveFormSection === 'Sessions' && (() => {
        const batchDetail = selectedSessionBatch ? (selectedSessionBatchDetail || lookups.batches.find(item => String(item.id) === String(selectedSessionBatch))) : null;
        const batchFaculty = batchDetail?.faculty_names || [];
        const batchStudents = batchDetail?.students || [];
        const batchSchedule = Array.isArray(batchDetail?.schedule) && batchDetail.schedule[0] ? batchDetail.schedule[0] : null;
        const defaultStart = editingSession?.starts_at ? String(editingSession.starts_at).slice(0, 5) : (batchSchedule?.starts_at ? String(batchSchedule.starts_at).slice(0, 5) : '');
        const defaultEnd = editingSession?.ends_at ? String(editingSession.ends_at).slice(0, 5) : (batchSchedule?.ends_at ? String(batchSchedule.ends_at).slice(0, 5) : '');
        return <React.Fragment key={editingSession?.id || 'new-session'}>
          <label className="form-label mt-3">Batch</label>
          <ThemedSelect
            className="form-select"
            name="batch"
            required
            value={selectedSessionBatch}
            onChange={event => setSelectedSessionBatch(event.target.value)}
          >
            <option value="" disabled>Select a batch</option>
            {lookups.batches.map(item => <option key={item.id} value={item.id}>{item.name}{item.module_name ? ` | ${item.module_name}` : ''}</option>)}
          </ThemedSelect>
          <div className="mt-3 p-3 border rounded bg-light" aria-live="polite">
            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
              <div className="cm-label m-0">Batch details</div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                {sessionBatchLoading && <small className="muted">Refreshing...</small>}
                {batchDetail?.module_name && <span className="cm-subpill">{batchDetail.module_name}</span>}
                {batchDetail?.status && <span className="ses-time">{batchDetail.status}</span>}
              </div>
            </div>
            {!selectedSessionBatch ? (
              <small className="muted d-block">Select a batch above to fetch faculty teaching and enrolled student count.</small>
            ) : batchDetail ? (
              <div className="d-flex flex-column gap-2">
                <div>
                  <small className="d-block fw-semibold mb-1">Faculty teaching ({batchFaculty.length})</small>
                  {batchFaculty.length ? (
                    <div className="d-flex flex-wrap gap-1">
                      {batchFaculty.map((name, idx) => <span key={idx} className="role-badge role-badge-faculty">🎓 {name}</span>)}
                    </div>
                  ) : <small className="muted">No faculty assigned yet.</small>}
                </div>
                <div>
                  <small className="d-block fw-semibold mb-1">Students in batch ({batchStudents.length})</small>
                  {batchStudents.length ? (
                    <div className="d-flex flex-wrap gap-1">
                      {batchStudents.map((name, idx) => <span key={idx} className="role-badge role-badge-student">📚 {name}</span>)}
                    </div>
                  ) : <small className="muted">No students assigned to this batch yet.</small>}
                </div>
                {(batchSchedule || batchDetail.start_date) && (
                  <small className="muted">
                    {batchSchedule?.days?.length ? `${batchSchedule.days.join(', ')} · ` : ''}
                    {batchSchedule?.starts_at && batchSchedule?.ends_at ? `${formatTime12h(batchSchedule.starts_at)} – ${formatTime12h(batchSchedule.ends_at)} · ` : ''}
                    {batchDetail.start_date ? `${formatRecordValue('start_date', batchDetail.start_date)} – ${batchDetail.end_date ? formatRecordValue('end_date', batchDetail.end_date) : 'Ongoing'}` : ''}
                  </small>
                )}
              </div>
            ) : (
              <small className="muted">Loading batch details...</small>
            )}
          </div>
          <label className="form-label mt-3">Class date</label>
          <input className="form-control" name="date" type="date" lang="en-IN" defaultValue={editingSession?.date || indiaTodayIso()} required/>
          <div className="row" key={`session-times-${editingSession?.id || 'new'}-${batchDetail?.id || 'none'}`}>
            <div className="col-6"><label className="form-label mt-3">Starts</label><input className="form-control" name="starts_at" type="time" defaultValue={defaultStart} required/></div>
            <div className="col-6"><label className="form-label mt-3">Ends</label><input className="form-control" name="ends_at" type="time" defaultValue={defaultEnd} required/></div>
          </div>
          <label className="form-label mt-3">Topic</label>
          <input className="form-control" name="topic" defaultValue={editingSession?.topic || ''}/>
          <label className="form-label mt-3">Notes</label>
          <textarea className="form-control" name="notes" rows="2" defaultValue={editingSession?.notes || ''}/>
        </React.Fragment>;
      })()}
      {section === 'Attendance' && <><label className="form-label mt-3">Class session</label><ThemedSelect className="form-select" name="session" required defaultValue="" onChange={event => setSelectedAttendanceSession(event.target.value)}><option value="" disabled>Select a session</option>{lookups.sessions.map(item => <option key={item.id} value={item.id}>{item.date} | {item.topic || `Session ${item.id}`}</option>)}</ThemedSelect>{['absent','late','leave'].map(status => { const session=lookups.sessions.find(item => String(item.id)===String(selectedAttendanceSession)); const roster=lookups.enrollments.flatMap(enrollment => enrollment.modules.filter(module => String(module.batch)===String(session?.batch)).map(module => ({id:module.id,name:lookups.students.find(student => student.id===enrollment.student)?.name || `Student ${enrollment.student}`}))); return <React.Fragment key={status}><label className="form-label mt-3">{status[0].toUpperCase()+status.slice(1)} (optional)</label><ThemedSelect className="form-select" name={status} multiple size="3">{roster.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</ThemedSelect></React.Fragment>; })}<small className="muted">Every assigned student is marked Present unless listed as Absent, Late, or Leave.</small></>}
      {section === 'Fees' && <><label className="form-label mt-3">Enrollment</label><ThemedSelect className="form-select" name="enrollment" required defaultValue=""><option value="" disabled>Select an enrollment</option>{lookups.enrollments.map(item => <option key={item.id} value={item.id}>{item.student} · {item.batch}</option>)}</ThemedSelect><label className="form-label mt-3">Total fee</label><input className="form-control" name="total_fee" type="number" min="0" step="0.01" required/><label className="form-label mt-3">Due date</label><input className="form-control" name="due_date" type="date" lang="en-IN"/></>}
      {section === 'Payments' && <><label className="form-label mt-3">Fee record</label><ThemedSelect className="form-select" name="fee_record" required defaultValue=""><option value="" disabled>Select a fee record</option>{lookups['fee-records'].map(item => <option key={item.id} value={item.id}>Fee #{item.id} · Balance {item.balance}</option>)}</ThemedSelect><label className="form-label mt-3">Amount</label><input className="form-control" name="amount" type="number" min="0.01" step="0.01" required/><label className="form-label mt-3">Payment method</label><ThemedSelect className="form-select" name="method" defaultValue="CASH"><option value="CASH">Cash</option><option value="BANK">Bank transfer</option><option value="CARD">Card</option><option value="OTHER">Other</option></ThemedSelect><label className="form-label mt-3">Reference</label><input className="form-control" name="reference"/></>}
      {section === 'Enrollments' && <>
        {user?.role === 'ADMIN' && <><label className="form-label mt-3">Student</label><ThemedSelect className="form-select" name="student" required defaultValue=""><option value="" disabled>Select a student</option>{lookups.students.map(item => <option key={item.id} value={item.id}>{item.name} ({item.admission_number})</option>)}</ThemedSelect></>}
        <label className="form-label mt-3">Department</label>
        <ThemedSelect className="form-select" required value={selectedEnrollmentDepartment} onChange={event => { setSelectedEnrollmentDepartment(event.target.value); setSelectedEnrollmentCourse(''); }}><option value="" disabled>Select a department</option>{lookups.departments.filter(item => item.is_active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect>
        <label className="form-label mt-3">Course</label>
        <ThemedSelect className="form-select" name="course" required value={selectedEnrollmentCourse} disabled={!selectedEnrollmentDepartment} onChange={event => setSelectedEnrollmentCourse(event.target.value)}><option value="" disabled>Select a course</option>{lookups.courses.filter(item => String(item.department) === String(selectedEnrollmentDepartment) && item.is_active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect>
        <label className="form-label mt-3">Module selection</label>
        <ThemedSelect className="form-select" name="selection_type" value={selectedEnrollmentType} onChange={event => setSelectedEnrollmentType(event.target.value)}><option value="FIXED">All course modules (Fixed)</option><option value="CUSTOM">Customize modules</option></ThemedSelect>
        {selectedEnrollmentType === 'FIXED' ? (() => {
          const courseMods = lookups.modules.filter(item => String(item.course) === String(selectedEnrollmentCourse));
          return selectedEnrollmentCourse ? (
            <div className="mt-3 p-2 border rounded bg-light">
              <small className="d-block fw-semibold mb-1">Modules included automatically ({courseMods.length})</small>
              {courseMods.length ? (
                <div className="d-flex flex-wrap gap-1">{courseMods.map(m => <span key={m.id} className="badge text-bg-light border text-dark">{m.name}</span>)}</div>
              ) : <small className="text-danger">No modules found for this course yet. Add modules first.</small>}
            </div>
          ) : <small className="muted d-block mt-2">Select a course above — all its modules will be enrolled automatically.</small>;
        })() : <><label className="form-label mt-3">Choose course modules</label><ThemedSelect className="form-select" name="module_ids" multiple size={5} required>{lookups.modules.filter(item => String(item.course) === String(selectedEnrollmentCourse)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><small className="muted">Choose one or more modules from this course.</small></>}
        <label className="form-label mt-3">Enrollment date</label><input className="form-control" name="enrolled_on" type="date" lang="en-IN" required defaultValue={indiaTodayIso()}/>
        <label className="form-label mt-3">Status</label><ThemedSelect className="form-select" name="status" defaultValue="ACTIVE"><option value="ACTIVE">Active</option><option value="COMPLETED">Completed</option><option value="PAUSED">Paused</option><option value="CANCELLED">Cancelled</option></ThemedSelect>
      </>}
      <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setShowRecordForm(false)} disabled={submitting}>Cancel</button><button className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : editingDepartment ? 'Save department' : editingCourse ? 'Save course' : editingModule ? 'Save module' : editingBatch ? 'Save batch' : editingSession ? 'Save session' : `Create ${recordLabel}`}</button></div>
    </form></div>}
    {showCreate && (() => {
      const alreadyPaid = editingStudent?.fee_summary ? Number(editingStudent.fee_summary.total_paid || 0) : 0;
      const totalFeeNum = Number(studentFormTotalFee || 0);
      const newPayNum = Number(studentFormPayment || 0);
      const totalPaidLive = alreadyPaid + newPayNum;
      const balanceLive = Math.max(0, totalFeeNum - totalPaidLive);
      const showFeeSection = editingStudent ? Boolean(editingStudent.fee_summary) : Boolean(studentFormCourse);
      const selectedCourseMods = lookups.modules.filter(item => String(item.course) === String(studentFormCourse));
      return <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) { setShowCreate(false); setEditingStudent(null); } }}><form key={editingStudent?.id || 'new-student'} className="create-card" style={{ maxHeight: '88vh', overflowY: 'auto' }} onSubmit={saveStudent}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ADMISSIONS</p><h2>{editingStudent ? 'Edit student profile' : 'Add student'}</h2><p className="muted">Enter student details, course enrollment, and fee summary.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowCreate(false); setEditingStudent(null); }}><AppIcon name="close" size={15} />Close</button></div><label className="form-label mt-3">Admission number</label><input className="form-control" name="admission_number" required defaultValue={editingStudent?.admission_number || ''} readOnly={Boolean(editingStudent)}/><label className="form-label mt-3">Student name</label><input className="form-control" name="name" required defaultValue={editingStudent?.name || ''}/><label className="form-label mt-3">Home department</label><ThemedSelect className="form-select" name="department" required defaultValue={editingStudent?.department || ''}><option value="" disabled>Select a department</option>{lookups.departments.filter(item => item.is_active || String(item.id) === String(editingStudent?.department)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile" defaultValue={editingStudent?.mobile || ''}/></div><div className="col-sm-6"><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email" defaultValue={editingStudent?.email || ''}/></div></div><label className="form-label mt-3">Admission date</label><input className="form-control" name="admission_date" type="date" lang="en-IN" required defaultValue={editingStudent?.admission_date || indiaTodayIso()}/><small className="muted">Defaults to today in India. The exact admission record time is captured automatically.</small>

      {!editingStudent && (
        <div className="mt-3 pt-3 border-top">
          <div className="cm-label mb-1">Course &amp; module enrollment</div>
          <label className="form-label mt-2">Course (optional)</label>
          <ThemedSelect
            className="form-select"
            name="course"
            value={studentFormCourse}
            onChange={e => {
              const cid = e.target.value;
              setStudentFormCourse(cid);
              const cObj = lookups.courses.find(c => String(c.id) === String(cid));
              setStudentFormTotalFee(cObj?.standard_fee != null ? String(cObj.standard_fee) : '');
            }}
          >
            <option value="">Enroll later (no course yet)</option>
            {lookups.courses.filter(c => c.is_active).map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.name}</option>)}
          </ThemedSelect>
          {studentFormCourse && <>
            <label className="form-label mt-2">Module selection</label>
            <ThemedSelect className="form-select" name="selection_type" value={studentFormSelectionType} onChange={e => setStudentFormSelectionType(e.target.value)}>
              <option value="FIXED">All course modules (Fixed)</option>
              <option value="CUSTOM">Customize modules</option>
            </ThemedSelect>
            {studentFormSelectionType === 'FIXED' ? (
              <div className="mt-2 p-2 border rounded bg-light">
                <small className="d-block fw-semibold mb-1">Modules included automatically ({selectedCourseMods.length})</small>
                {selectedCourseMods.length ? (
                  <div className="d-flex flex-wrap gap-1">{selectedCourseMods.map(m => <span key={m.id} className="badge text-bg-light border text-dark">{m.name}</span>)}</div>
                ) : <small className="text-danger">No modules found for this course yet.</small>}
              </div>
            ) : (
              <><label className="form-label mt-2">Choose course modules</label><ThemedSelect className="form-select" name="module_ids" multiple size={4} required>{selectedCourseMods.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect></>
            )}
          </>}
        </div>
      )}

      {showFeeSection ? (
        <div className="mt-3 pt-3 border-top">
          <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
            <div>
              <div className="cm-label m-0">Fee &amp; payment management</div>
              {editingStudent?.fee_summary?.course_name && <small className="muted">{editingStudent.fee_summary.course_name}</small>}
            </div>
            <span className={`mod-assign-pill ${balanceLive <= 0 && totalFeeNum > 0 ? 'is-completed' : 'is-planned'}`}>
              {balanceLive <= 0 && totalFeeNum > 0 ? 'PAID' : 'OPEN'}
            </span>
          </div>
          <div className="enr-fee-grid mb-2">
            <div className="enr-fee-card"><small>Total fee</small><strong>₹{totalFeeNum.toLocaleString('en-IN')}</strong></div>
            <div className="enr-fee-card is-paid"><small>Paid</small><strong>₹{totalPaidLive.toLocaleString('en-IN')}</strong></div>
            <div className="enr-fee-card is-balance"><small>Balance (auto)</small><strong>₹{balanceLive.toLocaleString('en-IN')}</strong></div>
          </div>
          <div className="row">
            <div className="col-sm-6"><label className="form-label mt-2">Total fee (₹)</label><input className="form-control" name="total_fee" type="number" min="0" step="0.01" value={studentFormTotalFee} onChange={e => setStudentFormTotalFee(e.target.value)} required /></div>
            <div className="col-sm-6"><label className="form-label mt-2">Due date</label><input className="form-control" name="fee_due_date" type="date" lang="en-IN" defaultValue={editingStudent?.fee_summary?.due_date || ''} /></div>
          </div>
          <div className="row mt-1">
            <div className="col-sm-4"><label className="form-label mt-2">{editingStudent ? 'Add payment (₹)' : 'Paid amount (₹)'}</label><input className="form-control" name="payment_amount" type="number" min="0" step="0.01" placeholder="0" value={studentFormPayment} onChange={e => setStudentFormPayment(e.target.value)} /></div>
            <div className="col-sm-4"><label className="form-label mt-2">Method</label><ThemedSelect className="form-select" name="payment_method" defaultValue="CASH"><option value="CASH">Cash</option><option value="BANK">Bank transfer</option><option value="CARD">Card</option><option value="OTHER">Other</option></ThemedSelect></div>
            <div className="col-sm-4"><label className="form-label mt-2">Reference</label><input className="form-control" name="payment_reference" placeholder="Receipt / TXN" /></div>
          </div>
        </div>
      ) : editingStudent ? (
        <div className="alert alert-secondary py-2 px-3 mt-3 mb-0">Fee management will appear here once this student is enrolled in a course.</div>
      ) : null}

      <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowCreate(false); setEditingStudent(null); }} disabled={submitting}>Cancel</button><button className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : editingStudent ? 'Save student' : 'Create student'}</button></div></form></div>;
    })()}
    {selectedBatch && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedBatch(null); }}><section className="create-card" role="dialog" aria-modal="true" aria-labelledby="batch-detail-title"><div className="d-flex justify-content-between align-items-start gap-2"><div><p className="eyebrow">BATCH DETAILS</p><h2 id="batch-detail-title">{selectedBatch.name}</h2><p className="muted">{selectedBatch.module_name || 'Module'} · {selectedBatch.status}</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setSelectedBatch(null)}><AppIcon name="close" size={15} />Close</button></div><dl className="profile-details mt-2"><div className="profile-detail"><dt>Module</dt><dd>{selectedBatch.module_name || '-'}</dd></div><div className="profile-detail"><dt>Status</dt><dd>{selectedBatch.status || '-'}</dd></div><div className="profile-detail"><dt>Start date</dt><dd>{formatRecordValue('start_date', selectedBatch.start_date)}</dd></div><div className="profile-detail"><dt>End date</dt><dd>{selectedBatch.end_date ? formatRecordValue('end_date', selectedBatch.end_date) : 'Ongoing'}</dd></div></dl><div className="mt-3"><div className="cm-label mb-2">Assigned faculty</div>{(selectedBatch.faculty_names || []).length ? <div className="d-flex flex-wrap gap-2">{selectedBatch.faculty_names.map((name, idx) => <span key={idx} className="role-badge role-badge-faculty role-badge-lg">🎓 {name}</span>)}</div> : <small className="muted">No faculty assigned yet.</small>}</div><div className="mt-3"><div className="cm-label mb-2">Students in this batch ({(selectedBatch.students || []).length})</div>{(selectedBatch.students || []).length ? <div className="d-flex flex-wrap gap-2">{selectedBatch.students.map((name, idx) => <button type="button" key={idx} className="role-badge role-badge-student role-badge-lg border-0" style={{ cursor: 'pointer' }} title={`Click to view ${name}'s details`} onClick={() => { setSelectedBatch(null); openStudentModal({ studentName: name }); }}>📚 {name}</button>)}</div> : <small className="muted">No students assigned to this batch yet.</small>}</div><div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">{user?.role === 'ADMIN' && <button type="button" className="btn btn-outline-danger button-icon" onClick={() => { const b = selectedBatch; setSelectedBatch(null); deleteRecord('Batches', b); }}><AppIcon name="trash" size={15} />Delete</button>}<button type="button" className="btn btn-outline-secondary button-icon" onClick={() => { const id = String(selectedBatch.id); setSelectedBatch(null); setSessionBatchFilter(id); setBatchesViewMode('sessions'); }}><AppIcon name="Sessions" size={15} />View sessions</button>{['ADMIN', 'FACULTY'].includes(user?.role) && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => { const id = selectedBatch.id; setSelectedBatch(null); openRecordForm('session', id); }}>+ Add session</button>}{['ADMIN', 'FACULTY'].includes(user?.role) && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => editBatch(selectedBatch)}><AppIcon name="edit" size={15} />Edit batch</button>}<button type="button" className="btn btn-primary" onClick={() => setSelectedBatch(null)}>Done</button></div></section></div>}
    {selectedStudentDetail && (() => {
      const st = selectedStudentDetail.student || {};
      const enrs = selectedStudentDetail.enrollments || [];
      return <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedStudentDetail(null); }}><section className="create-card" style={{ maxHeight: '88vh', overflowY: 'auto' }} role="dialog" aria-modal="true" aria-labelledby="student-detail-title">
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div className="d-flex align-items-center gap-3">
            <span className="avatar avatar-student" style={{ width: 46, height: 46, fontSize: 16, flex: '0 0 46px' }}>{(st.name || 'S')[0]?.toUpperCase()}</span>
            <div>
              <p className="eyebrow">STUDENT DETAILS</p>
              <h2 id="student-detail-title">{st.name}</h2>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <RoleBadge role="STUDENT" />
                {st.admission_number && <span className="enr-count-chip">#{st.admission_number}</span>}
                {st.department_name && <span className="cm-subpill">{st.department_name}</span>}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setSelectedStudentDetail(null)}><AppIcon name="close" size={15} />Close</button>
        </div>
        <dl className="profile-details mt-2">
          <div className="profile-detail"><dt>Email</dt><dd>{st.email || 'Not provided'}</dd></div>
          <div className="profile-detail"><dt>Mobile</dt><dd>{st.mobile || 'Not provided'}</dd></div>
          {st.admission_date && <div className="profile-detail"><dt>Admission date</dt><dd>{formatRecordValue('admission_date', st.admission_date)}</dd></div>}
          {st.status && <div className="profile-detail"><dt>Account status</dt><dd>{st.status}</dd></div>}
        </dl>

        {enrs.length === 0 ? (
          <div className="enr-student-row mt-3 text-muted" style={{ fontSize: 13 }}>No course enrollments yet.</div>
        ) : enrs.map(enr => {
          const fee = enr.fee_summary || { total_fee: enr.agreed_fee ?? '0.00', total_paid: '0.00', balance: enr.agreed_fee ?? '0.00', status: 'OPEN' };
          return (
            <div className="mt-3 pt-3 border-top" key={enr.id}>
              <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
                <div>
                  <strong style={{ fontSize: 14 }}>{enr.course_name || 'Course'}</strong>
                  <small className="muted d-block">{enr.package_name || enr.selection_type} · Enrolled {formatRecordValue('enrolled_on', enr.enrolled_on)}</small>
                </div>
                <span className="ses-time">{enr.status}</span>
              </div>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="cm-label m-0">Fee summary</div>
                <span className={`mod-assign-pill ${fee.status === 'PAID' ? 'is-completed' : 'is-planned'}`}>{fee.status || 'OPEN'}{fee.due_date ? ` · Due ${formatRecordValue('due_date', fee.due_date)}` : ''}</span>
              </div>
              <div className="enr-fee-grid mb-3">
                <div className="enr-fee-card"><small>Total fee</small><strong>₹{Number(fee.total_fee || 0).toLocaleString('en-IN')}</strong></div>
                <div className="enr-fee-card is-paid"><small>Paid</small><strong>₹{Number(fee.total_paid || 0).toLocaleString('en-IN')}</strong></div>
                <div className="enr-fee-card is-balance"><small>Balance</small><strong>₹{Number(fee.balance || 0).toLocaleString('en-IN')}</strong></div>
              </div>
              <div className="cm-label mb-2">Enrolled modules &amp; batch status ({(enr.modules || []).length})</div>
              <div className="ses-items">
                {(enr.modules || []).map((m, idx) => {
                  const bst = m.batch_status;
                  const stateClass = !m.batch_name ? 'is-unassigned' : bst === 'COMPLETED' ? 'is-completed' : bst === 'PLANNED' ? 'is-planned' : bst === 'CANCELLED' ? 'is-cancelled' : 'is-ongoing';
                  const stateText = !m.batch_name ? 'Unassigned' : bst === 'COMPLETED' ? 'Completed' : bst === 'PLANNED' ? 'Planned' : bst === 'CANCELLED' ? 'Cancelled' : 'Ongoing';
                  const icon = !m.batch_name ? '○' : bst === 'COMPLETED' ? '✓' : bst === 'PLANNED' ? '◷' : '●';
                  return m.batch ? (
                    <button
                      type="button"
                      className="ses-item batch-clickable-row text-start w-100"
                      key={m.id || idx}
                      onClick={() => { setSelectedStudentDetail(null); openBatchById(m.batch); }}
                      title={`Open batch details: ${m.batch_name}`}
                    >
                      <div className="ses-item-main">
                        <strong>{m.module_name || m.name}</strong>
                        <small className="muted d-block mt-1">Batch: {m.batch_name} · Click to view batch</small>
                      </div>
                      <span className={`mod-assign-pill ${stateClass}`}>{icon} {stateText}</span>
                    </button>
                  ) : (
                    <div className="ses-item" key={m.id || idx}>
                      <div className="ses-item-main">
                        <strong>{m.module_name || m.name}</strong>
                        <small className="muted d-block mt-1">Not assigned to any batch yet</small>
                      </div>
                      <span className={`mod-assign-pill ${stateClass}`}>{icon} {stateText}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <div className="d-flex justify-content-end gap-2 mt-4">
          {user?.role === 'ADMIN' && st.id && st.status !== 'ARCHIVED' && (
            <button type="button" className="btn btn-outline-primary button-icon" onClick={() => { setSelectedStudentDetail(null); openStudentForm(st); }}><AppIcon name="edit" size={15} />Edit student</button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => setSelectedStudentDetail(null)}>Done</button>
        </div>
      </section></div>;
    })()}
    </main>
  </div></>;
}
