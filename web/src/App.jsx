import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, invalidateApiCache, readApiCache, writeApiCache } from './api';
import { usePwa } from './pwa';
import { useDebouncedCallback, useDebouncedValue, useRafThrottle } from './timing';

const sections = ['Overview', 'Account Credentials', 'Departments', 'Faculty', 'Courses', 'Modules', 'Students', 'Batches & Sessions', 'Attendance', 'Fees'];
const apiResources = { Students: 'students', Faculty: 'faculty', Departments: 'departments', Courses: 'courses', Modules: 'modules', 'Batches & Sessions': 'batches', Attendance: 'attendance', Fees: 'fee-records' };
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
  Fees: ['M4 3h16v18l-3-2-3 2-3-2-3 2-4-2V3z', 'M8 8h8', 'M8 12h8', 'M8 16h4'],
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
  download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm7 10 5 5 5-5', 'M12 15V3'],
  refresh: ['M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5', 'M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16', 'M16 16h5v5'],
  wifiOff: ['M2 2l20 20', 'M8.5 16.5a5 5 0 0 1 7 0', 'M5 12.86a10 10 0 0 1 5.17-2.69', 'M10.71 5.05A16 16 0 0 1 22.58 9', 'M1.42 9a15.91 15.91 0 0 1 4.7-2.88', 'M12 20h.01'],
  plus: ['M12 5v14', 'M5 12h14'],
  search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'm21 21-4.35-4.35'],
  mail: ['M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'],
  phone: ['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'],
  calendar: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
  clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
  wallet: ['M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2', 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'],
  creditCard: ['M2 7h20v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7z', 'M2 7V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1', 'M2 11h20', 'M6 16h4'],
  bank: ['M3 10h18', 'M12 3 2 8h20L12 3z', 'M5 10v8', 'M10 10v8', 'M14 10v8', 'M19 10v8', 'M2 21h20'],
  cash: ['M2 6h20v12H2z', 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M6 12h.01', 'M18 12h.01'],
  checkCircle: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'm9 11 3 3L22 4'],
  alertCircle: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 8v4', 'M12 16h.01'],
  info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 16v-4', 'M12 8h.01'],
  inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'],
  chevronRight: ['m9 18 6-6-6-6'],
  chevronDown: ['m6 9 6 6 6-6'],
  more: ['M12 12h.01', 'M19 12h.01', 'M5 12h.01', 'M4 6h16', 'M4 18h16'],
  graduation: ['M22 10v6', 'M2 10l10-5 10 5-10 5-10-5z', 'M6 12v5c3 3 9 3 12 0v-5'],
  user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
  award: ['M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12z', 'm8.21 13.89-1.21 8.11 5-3 5 3-1.21-8.11'],
  barChart: ['M18 20V10', 'M12 20V4', 'M6 20v-6'],
  table: ['M3 3h18v18H3z', 'M3 9h18', 'M3 15h18', 'M9 3v18'],
  receipt: ['M4 3h16v18l-3-2-3 2-3-2-3 2-4-2V3z', 'M8 9h8', 'M8 13h6'],
  layers: ['m12 2 9 5-9 5-9-5 9-5z', 'm3 12 9 5 9-5', 'm3 17 9 5 9-5'],
  restore: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
};

const AppIcon = React.memo(function AppIcon({ name, size = 18, className = '' }) {
  return <svg className={`app-icon ${className}`} style={{ '--icon-size': `${size}px` }} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{(iconPaths[name] || iconPaths.Overview).map((path, index) => <path d={path} key={`${name}-${index}`} />)}</svg>;
});

const RoleBadge = React.memo(function RoleBadge({ role, size = 'sm' }) {
  if (!role) return null;
  const normalized = String(role).toUpperCase();
  const label = normalized === 'ADMIN' ? 'Admin' : normalized === 'FACULTY' ? 'Faculty' : 'Student';
  const iconName = normalized === 'ADMIN' ? 'shield' : normalized === 'FACULTY' ? 'graduation' : 'user';
  return <span className={`role-badge role-badge-${normalized.toLowerCase()} ${size === 'lg' ? 'role-badge-lg' : ''}`}><AppIcon name={iconName} size={size === 'lg' ? 12 : 10} />{label}</span>;
});

function RecordsSkeleton() {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Loading records">
      {[0, 1, 2].map(idx => (
        <div className="skeleton-card" key={idx}>
          <div className="skeleton-line is-title" />
          <div className="skeleton-line is-sub" />
          <div className="skeleton-pills">
            <span className="skeleton-pill" />
            <span className="skeleton-pill" />
            <span className="skeleton-pill is-short" />
          </div>
        </div>
      ))}
    </div>
  );
}

function indiaTodayIso() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function useTodayIso() {
  const [todayIso, setTodayIso] = useState(indiaTodayIso);
  useEffect(() => {
    const syncToday = () => {
      const next = indiaTodayIso();
      setTodayIso(curr => (curr === next ? curr : next));
    };
    const intervalId = setInterval(syncToday, 30000);
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', syncToday);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', syncToday);
    };
  }, []);
  return todayIso;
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
const DISCOUNT_OCCASIONS = ['Merit Scholarship', 'Festival Offer', 'Early Bird', 'Sibling Discount', 'Financial Aid', "Founder's Day Concession", 'Loyalty Discount'];

function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function computeSelectionBaseFee({ courseObj, selectionType, packageObj }) {
  if (!courseObj) return 0;
  if (selectionType === 'FIXED' && packageObj) {
    if (packageObj.is_default) return Number(courseObj.standard_fee || 0);
    return Number(packageObj.effective_fee ?? packageObj.fee ?? courseObj.standard_fee ?? 0);
  }
  return Number(courseObj.standard_fee || 0);
}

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

const AnimatedTabs = React.memo(function AnimatedTabs({ ariaLabel, tabs, value, onChange }) {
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
            {tab.icon && <AppIcon name={tab.icon} size={14} />}
            <span>{tab.label}</span>
            {tab.count !== undefined && <span className="enr-count-chip">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
});

function withPageSize(path, pageSize = 250) {
  if (!path || /(?:[?&])page_size=/.test(path)) return path;
  return `${path}${path.includes('?') ? '&' : '?'}page_size=${pageSize}`;
}

function peekCachedPages(path) {
  return readApiCache(withPageSize(path), { allowStale: true });
}

async function fetchAllPages(path, { force = false, ...options } = {}) {
  const cacheKey = withPageSize(path);
  if (!force) {
    const cached = readApiCache(cacheKey);
    if (cached !== null) return cached;
  }
  const all = [];
  let nextPath = cacheKey;
  let guard = 0;
  while (nextPath && guard < 30) {
    const data = await api(nextPath, options);
    if (Array.isArray(data)) {
      writeApiCache(cacheKey, data);
      return data;
    }
    if (Array.isArray(data?.results)) all.push(...data.results);
    else {
      writeApiCache(cacheKey, data);
      return data;
    }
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
  writeApiCache(cacheKey, all);
  return all;
}

function getAttendanceBatchKey(rec) {
  return rec.batch_id != null ? `id:${rec.batch_id}` : `name:${rec.batch_name || 'Unassigned batch'}`;
}

function getBatchObjectKey(batch) {
  return batch.id != null ? `id:${batch.id}` : `name:${batch.name || 'Unassigned batch'}`;
}

const BATCH_STATUS_META = {
  ACTIVE: { label: 'Active', cls: 'is-ongoing', icon: '●' },
  PLANNED: { label: 'Planned', cls: 'is-planned', icon: '◷' },
  COMPLETED: { label: 'Completed', cls: 'is-completed', icon: '✓' },
  CANCELLED: { label: 'Cancelled', cls: 'is-cancelled', icon: '×' },
  CROSSES_VALIDATION: { label: 'Crosses validation date', cls: 'is-overdue', icon: '!' },
};

function getBatchStatusMeta(status) {
  return BATCH_STATUS_META[status] || { label: status || '-', cls: 'is-planned', icon: '●' };
}

const SESSION_STATUS_META = {
  PLANNED: { key: 'PLANNED', label: 'Planned', cls: 'is-planned', icon: '◷' },
  ONGOING: { key: 'ONGOING', label: 'Ongoing', cls: 'is-ongoing', icon: '●' },
  COMPLETED: { key: 'COMPLETED', label: 'Completed', cls: 'is-completed', icon: '✓' },
};

const FEE_STATUS_META = {
  OPEN: { label: 'Pending', cls: 'is-planned' },
  PAID: { label: 'Paid', cls: 'is-completed' },
  WAIVED: { label: 'Waived', cls: 'is-ongoing' },
};

function getFeeStatusMeta(status) {
  return FEE_STATUS_META[status] || FEE_STATUS_META.OPEN;
}

function getSessionStatusMeta(session) {
  if (session?.session_status && SESSION_STATUS_META[session.session_status]) {
    return SESSION_STATUS_META[session.session_status];
  }
  const today = indiaTodayIso();
  const d = String(session?.date || '');
  if (d > today) return SESSION_STATUS_META.PLANNED;
  if (d < today) return SESSION_STATUS_META.COMPLETED;
  return SESSION_STATUS_META.ONGOING;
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

function AttendanceStatusControl({ record, userRole, updatingId, onUpdateStatus, compact = false, readOnly = false }) {
  const meta = ATTENDANCE_META[record.status] || { short: '?', label: record.status, cls: '' };
  const isBusy = updatingId === record.id;
  if (record.student_edit_window_status === 'UPCOMING') {
    return <span className="mod-assign-pill is-planned">◷ Planned</span>;
  }
  const canManage = !readOnly && ['ADMIN', 'FACULTY'].includes(userRole);
  const canStudentToggle = !readOnly && userRole === 'STUDENT' && record.is_own && record.can_student_edit;

  if (canManage) {
    const statuses = ['PRESENT', 'ABSENT', 'LATE', 'LEAVE'];
    return (
      <div className={`att-quick-switch ${compact ? 'is-compact' : ''}`} role="group" aria-label={`Update attendance for ${record.student_name || 'student'}`}>
        {statuses.map(st => {
          const itemMeta = ATTENDANCE_META[st];
          const isActive = record.status === st;
          return (
            <button
              key={st}
              type="button"
              disabled={isBusy}
              className={`att-quick-btn ${itemMeta.cls} ${isActive ? 'is-active' : ''}`}
              title={`Mark ${itemMeta.label}`}
              aria-pressed={isActive}
              onClick={() => { if (!isActive) onUpdateStatus?.(record, st); }}
            >
              {itemMeta.short}
            </button>
          );
        })}
      </div>
    );
  }

  if (canStudentToggle) {
    return (
      <div className={`att-quick-switch ${compact ? 'is-compact' : ''}`} role="group" aria-label="Mark your live session attendance">
        {['PRESENT', 'ABSENT'].map(st => {
          const itemMeta = ATTENDANCE_META[st];
          const isActive = record.status === st;
          return (
            <button
              key={st}
              type="button"
              disabled={isBusy}
              className={`att-quick-btn ${itemMeta.cls} ${isActive ? 'is-active' : ''}`}
              title={`Mark yourself ${itemMeta.label}`}
              aria-pressed={isActive}
              onClick={() => { if (!isActive) onUpdateStatus?.(record, st); }}
            >
              {compact ? itemMeta.short : itemMeta.label}
            </button>
          );
        })}
      </div>
    );
  }

  const windowHint = userRole === 'STUDENT' && record.is_own
    ? (record.student_edit_window_status === 'UPCOMING' && record.session_starts_at
      ? `Opens ${String(record.session_starts_at).slice(0, 5)}`
      : 'Session ended')
    : '';

  return (
    <span className="d-inline-flex align-items-center gap-1 flex-wrap">
      <span
        className={`att-status-badge flex-shrink-0 ${meta.cls}`}
        title={[record.student_name, formatRecordValue('date', record.session_date), meta.label, record.session_topic, record.remarks].filter(Boolean).join(' · ')}
      >
        {meta.short} · {meta.label}
      </span>
      {windowHint && !compact && <small className="att-window-hint">{windowHint}</small>}
    </span>
  );
}

function buildAttendanceFilterContext({
  items = [],
  batches = [],
  sessions = [],
  selectedDepartment = 'ALL',
  selectedFaculty = 'ALL',
  selectedBatch = 'ALL',
  selectedModule = 'ALL',
  selectedStudent = 'ALL',
}) {
  const batchMetaByKey = new Map();
  for (const b of batches || []) {
    batchMetaByKey.set(getBatchObjectKey(b), {
      key: getBatchObjectKey(b),
      name: b.name || `Batch #${b.id}`,
      moduleName: b.module_name || '',
      courseName: b.course_name || '',
      departmentName: b.department_name || 'Unassigned',
      facultyNames: b.faculty_names || [],
      students: b.students || [],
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
        students: [],
      });
    }
  }
  for (const ses of sessions || []) {
    const k = ses.batch != null ? `id:${ses.batch}` : `name:${ses.batch_name || 'Unassigned batch'}`;
    if (!batchMetaByKey.has(k)) {
      batchMetaByKey.set(k, {
        key: k,
        name: ses.batch_name || `Batch #${ses.batch}`,
        moduleName: ses.module_name || '',
        courseName: ses.course_name || '',
        departmentName: ses.department_name || 'Unassigned',
        facultyNames: ses.faculty_names || [],
        students: [],
      });
    }
  }
  const getItemDepartment = item =>
    item.department_name || batchMetaByKey.get(getAttendanceBatchKey(item))?.departmentName || 'Unassigned';
  const getItemFaculties = item =>
    batchMetaByKey.get(getAttendanceBatchKey(item))?.facultyNames || [];

  const batchOptions = Array.from(batchMetaByKey.values()).sort((a, b) => a.name.localeCompare(b.name));
  const departments = Array.from(new Set(batchOptions.map(b => b.departmentName || 'Unassigned'))).sort();
  const deptBatches = selectedDepartment === 'ALL'
    ? batchOptions
    : batchOptions.filter(b => b.departmentName === selectedDepartment);
  const faculties = Array.from(new Set(deptBatches.flatMap(b => b.facultyNames || []).filter(Boolean))).sort();
  const filteredBatchOptions = selectedFaculty === 'ALL'
    ? deptBatches
    : deptBatches.filter(b => (b.facultyNames || []).includes(selectedFaculty));
  const batchScopedItems = (items || []).filter(item => {
    if (selectedDepartment !== 'ALL' && getItemDepartment(item) !== selectedDepartment) return false;
    if (selectedFaculty !== 'ALL' && !getItemFaculties(item).includes(selectedFaculty)) return false;
    if (selectedBatch !== 'ALL' && getAttendanceBatchKey(item) !== selectedBatch) return false;
    return true;
  });
  const activeBatchesForModules = selectedBatch === 'ALL'
    ? filteredBatchOptions
    : filteredBatchOptions.filter(b => b.key === selectedBatch);
  const modules = Array.from(new Set([
    ...batchScopedItems.map(item => item.module_name),
    ...activeBatchesForModules.map(b => b.moduleName),
  ].filter(Boolean))).sort();
  const moduleScopedItems = selectedModule === 'ALL'
    ? batchScopedItems
    : batchScopedItems.filter(item => item.module_name === selectedModule);
  const students = Array.from(new Set(moduleScopedItems.map(item => item.student_name).filter(Boolean))).sort();

  const matchesMetadata = ({ deptName, facNames, bKey, modName, stuNames }) => {
    if (selectedDepartment !== 'ALL' && deptName !== selectedDepartment) return false;
    if (selectedFaculty !== 'ALL' && !(facNames || []).includes(selectedFaculty)) return false;
    if (selectedBatch !== 'ALL' && bKey !== selectedBatch) return false;
    if (selectedModule !== 'ALL' && modName !== selectedModule) return false;
    if (selectedStudent !== 'ALL' && !(stuNames || []).includes(selectedStudent)) return false;
    return true;
  };

  const filtered = (items || []).filter(item =>
    matchesMetadata({
      deptName: getItemDepartment(item),
      facNames: getItemFaculties(item),
      bKey: getAttendanceBatchKey(item),
      modName: item.module_name,
      stuNames: [item.student_name],
    })
  );

  const filteredSessions = (sessions || []).filter(ses => {
    const bKey = ses.batch != null ? `id:${ses.batch}` : `name:${ses.batch_name || 'Unassigned batch'}`;
    const meta = batchMetaByKey.get(bKey);
    return matchesMetadata({
      deptName: ses.department_name || meta?.departmentName || 'Unassigned',
      facNames: (ses.faculty_names && ses.faculty_names.length) ? ses.faculty_names : (meta?.facultyNames || []),
      bKey,
      modName: ses.module_name || meta?.moduleName || '',
      stuNames: meta?.students || [],
    });
  });

  const plannedSessions = filteredSessions.filter(ses => getSessionStatusMeta(ses).key === 'PLANNED');

  const activeFilterCount =
    (selectedDepartment !== 'ALL' ? 1 : 0) +
    (selectedFaculty !== 'ALL' ? 1 : 0) +
    (selectedBatch !== 'ALL' ? 1 : 0) +
    (selectedModule !== 'ALL' ? 1 : 0) +
    (selectedStudent !== 'ALL' ? 1 : 0);

  return {
    batchMetaByKey,
    departments,
    faculties,
    filteredBatchOptions,
    modules,
    students,
    filtered,
    filteredSessions,
    plannedSessions,
    activeFilterCount,
    getItemDepartment,
    getItemFaculties,
  };
}

function buildFeeFilterContext({
  items = [],
  feeRecords = [],
  enrollments = [],
  batches = [],
  selectedDepartment = 'ALL',
  selectedFaculty = 'ALL',
  selectedBatch = 'ALL',
  selectedModule = 'ALL',
  selectedStudent = 'ALL',
}) {
  const batchMetaById = new Map();
  const batchMetaByKey = new Map();
  for (const b of batches || []) {
    const key = getBatchObjectKey(b);
    const meta = {
      key,
      name: b.name || `Batch #${b.id}`,
      moduleName: b.module_name || '',
      courseName: b.course_name || '',
      departmentName: b.department_name || 'Unassigned',
      facultyNames: b.faculty_names || [],
      students: b.students || [],
    };
    batchMetaByKey.set(key, meta);
    if (b.id != null) batchMetaById.set(String(b.id), meta);
  }

  const enrollmentById = new Map();
  for (const enr of enrollments || []) {
    if (enr?.id != null) enrollmentById.set(String(enr.id), enr);
  }

  const feeById = new Map();
  for (const fee of feeRecords || []) {
    if (fee?.id != null) feeById.set(String(fee.id), fee);
  }

  const enrichedItems = (items || []).map(item => {
    const parentFee = item?.fee_record != null ? (feeById.get(String(item.fee_record)) || {}) : item;
    const enr = parentFee?.enrollment != null ? enrollmentById.get(String(parentFee.enrollment)) : null;
    const departmentName = parentFee?.department_name || enr?.department_name || 'Unassigned';
    const studentName = item?.student_name || parentFee?.student_name || enr?.student_name || '';
    const courseName = item?.course_name || parentFee?.course_name || enr?.course_name || '';
    const enrModules = Array.isArray(enr?.modules) ? enr.modules : [];
    const batchKeysSet = new Set();
    const moduleNamesSet = new Set();
    const facultyNamesSet = new Set();

    for (const mod of enrModules) {
      if (mod?.module_name) moduleNamesSet.add(mod.module_name);
      if (mod?.batch != null) {
        const meta = batchMetaById.get(String(mod.batch));
        if (meta) {
          batchKeysSet.add(meta.key);
          if (meta.moduleName) moduleNamesSet.add(meta.moduleName);
          for (const fac of meta.facultyNames || []) {
            if (fac) facultyNamesSet.add(fac);
          }
        } else {
          batchKeysSet.add(`id:${mod.batch}`);
        }
      }
    }

    if (batchKeysSet.size === 0 && studentName) {
      for (const meta of batchMetaByKey.values()) {
        if ((meta.students || []).includes(studentName) && (!courseName || meta.courseName === courseName)) {
          batchKeysSet.add(meta.key);
          if (meta.moduleName) moduleNamesSet.add(meta.moduleName);
          for (const fac of meta.facultyNames || []) {
            if (fac) facultyNamesSet.add(fac);
          }
        }
      }
    }

    return {
      item,
      meta: {
        departmentName,
        facultyNames: Array.from(facultyNamesSet),
        batchKeys: Array.from(batchKeysSet),
        moduleNames: Array.from(moduleNamesSet),
        studentName,
      },
    };
  });

  const batchOptions = Array.from(batchMetaByKey.values()).sort((a, b) => a.name.localeCompare(b.name));
  const departments = Array.from(new Set([
    ...batchOptions.map(b => b.departmentName || 'Unassigned'),
    ...enrichedItems.map(entry => entry.meta.departmentName || 'Unassigned'),
  ])).sort();

  const deptBatches = selectedDepartment === 'ALL'
    ? batchOptions
    : batchOptions.filter(b => b.departmentName === selectedDepartment);
  const faculties = Array.from(new Set(deptBatches.flatMap(b => b.facultyNames || []).filter(Boolean))).sort();
  const filteredBatchOptions = selectedFaculty === 'ALL'
    ? deptBatches
    : deptBatches.filter(b => (b.facultyNames || []).includes(selectedFaculty));

  const batchScopedEntries = enrichedItems.filter(({ meta }) => {
    if (selectedDepartment !== 'ALL' && meta.departmentName !== selectedDepartment) return false;
    if (selectedFaculty !== 'ALL' && !meta.facultyNames.includes(selectedFaculty)) return false;
    if (selectedBatch !== 'ALL' && !meta.batchKeys.includes(selectedBatch)) return false;
    return true;
  });

  const activeBatchesForModules = selectedBatch === 'ALL'
    ? filteredBatchOptions
    : filteredBatchOptions.filter(b => b.key === selectedBatch);
  const batchModuleNames = activeBatchesForModules.map(b => b.moduleName).filter(Boolean);
  const modules = Array.from(new Set(
    selectedBatch !== 'ALL' || selectedFaculty !== 'ALL'
      ? (batchModuleNames.length ? batchModuleNames : batchScopedEntries.flatMap(entry => entry.meta.moduleNames))
      : [...batchModuleNames, ...batchScopedEntries.flatMap(entry => entry.meta.moduleNames)]
  )).sort();

  const moduleScopedEntries = selectedModule === 'ALL'
    ? batchScopedEntries
    : batchScopedEntries.filter(({ meta }) => meta.moduleNames.includes(selectedModule));
  const students = Array.from(new Set(moduleScopedEntries.map(({ meta }) => meta.studentName).filter(Boolean))).sort();

  const filtered = moduleScopedEntries
    .filter(({ meta }) => selectedStudent === 'ALL' || meta.studentName === selectedStudent)
    .map(({ item }) => item);

  const activeFilterCount =
    (selectedDepartment !== 'ALL' ? 1 : 0) +
    (selectedFaculty !== 'ALL' ? 1 : 0) +
    (selectedBatch !== 'ALL' ? 1 : 0) +
    (selectedModule !== 'ALL' ? 1 : 0) +
    (selectedStudent !== 'ALL' ? 1 : 0);

  return {
    departments,
    faculties,
    filteredBatchOptions,
    modules,
    students,
    filtered,
    activeFilterCount,
  };
}

function useDismissOnOutsideClick(ref, open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = event => {
      if (event.target?.closest?.('[data-portal-dropdown="true"]')) return;
      if (ref.current && !ref.current.contains(event.target)) {
        onClose();
      }
    };
    const handleKeyDown = event => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, ref, onClose]);
}

function AttendanceFilterControl({
  ariaLabel,
  title,
  departments,
  faculties,
  filteredBatchOptions,
  modules,
  students,
  selectedDepartment,
  setSelectedDepartment,
  selectedFaculty,
  setSelectedFaculty,
  selectedBatch,
  setSelectedBatch,
  selectedModule,
  setSelectedModule,
  selectedStudent,
  setSelectedStudent,
  activeFilterCount,
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const filterWrapRef = useRef(null);

  useDismissOnOutsideClick(filterWrapRef, filterOpen, () => setFilterOpen(false));

  return (
    <div className="ses-filter-wrap" ref={filterWrapRef}>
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
        <div className="ses-filter-popover" role="region" aria-label={ariaLabel}>
          <div className="d-flex align-items-center justify-content-between mb-2">
            <strong style={{ fontSize: 13 }}>{title}</strong>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                onClick={() => {
                  setSelectedDepartment('ALL');
                  setSelectedFaculty('ALL');
                  setSelectedBatch('ALL');
                  setSelectedModule('ALL');
                  setSelectedStudent('ALL');
                }}
              >
                Reset
              </button>
            )}
          </div>
          {departments.length > 0 && (
            <div className="mb-2">
              <label className="form-label mb-1">Department</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by department" value={selectedDepartment} onChange={e => setSelectedDepartment(e.target.value)}>
                <option value="ALL">All departments ({departments.length})</option>
                {departments.map(name => <option key={name} value={name}>{name}</option>)}
              </ThemedSelect>
            </div>
          )}
          {faculties.length > 0 && (
            <div className="mb-2">
              <label className="form-label mb-1">Faculty</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by faculty" value={selectedFaculty} onChange={e => setSelectedFaculty(e.target.value)}>
                <option value="ALL">All faculty ({faculties.length})</option>
                {faculties.map(name => <option key={name} value={name}>{name}</option>)}
              </ThemedSelect>
            </div>
          )}
          {filteredBatchOptions.length > 0 && (
            <div className="mb-2">
              <label className="form-label mb-1">Batch</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by batch" value={selectedBatch} onChange={e => setSelectedBatch(e.target.value)}>
                <option value="ALL">All batches ({filteredBatchOptions.length})</option>
                {filteredBatchOptions.map(b => <option key={b.key} value={b.key}>{b.name}</option>)}
              </ThemedSelect>
            </div>
          )}
          {modules.length > 0 && (
            <div className={students.length > 0 ? 'mb-2' : undefined}>
              <label className="form-label mb-1">Module</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by module" value={selectedModule} onChange={e => setSelectedModule(e.target.value)}>
                <option value="ALL">All modules ({modules.length})</option>
                {modules.map(name => <option key={name} value={name}>{name}</option>)}
              </ThemedSelect>
            </div>
          )}
          {students.length > 0 && (
            <div>
              <label className="form-label mb-1">Student</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by student" value={selectedStudent} onChange={e => setSelectedStudent(e.target.value)}>
                <option value="ALL">All students ({students.length})</option>
                {students.map(name => <option key={name} value={name}>{name}</option>)}
              </ThemedSelect>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function shiftIsoDays(dateIso, deltaDays) {
  const [y, m, d] = String(dateIso || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function rateHealthClass(pct) {
  if (pct >= 75) return 'is-good';
  if (pct >= 40) return 'is-mid';
  return 'is-low';
}

function AttendanceReportDashboard({ items = [], batches = [], sessions = [], userRole }) {
  const [period, setPeriod] = useState('ALL');
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedFaculty, setSelectedFaculty] = useState('ALL');
  const [selectedBatch, setSelectedBatch] = useState('ALL');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [trendMode, setTrendMode] = useState('rate');
  const [hoveredDate, setHoveredDate] = useState(null);
  const [hoveredStatus, setHoveredStatus] = useState(null);
  const [batchSort, setBatchSort] = useState('desc');
  const [studentFilterMode, setStudentFilterMode] = useState('all');
  const [selectedKpi, setSelectedKpi] = useState(null);
  const [presentSubFilter, setPresentSubFilter] = useState('ALL');

  const todayIso = useTodayIso();
  const ctx = buildAttendanceFilterContext({
    items,
    batches,
    sessions,
    selectedDepartment,
    selectedFaculty,
    selectedBatch,
    selectedModule,
    selectedStudent,
  });

  useEffect(() => {
    if (selectedFaculty !== 'ALL' && !ctx.faculties.includes(selectedFaculty)) setSelectedFaculty('ALL');
    if (selectedBatch !== 'ALL' && !ctx.filteredBatchOptions.some(b => b.key === selectedBatch)) setSelectedBatch('ALL');
    if (selectedModule !== 'ALL' && !ctx.modules.includes(selectedModule)) setSelectedModule('ALL');
    if (selectedStudent !== 'ALL' && !ctx.students.includes(selectedStudent)) setSelectedStudent('ALL');
  }, [selectedDepartment, selectedFaculty, selectedBatch, selectedModule]);

  const monthPrefix = todayIso.slice(0, 7);
  const start7D = shiftIsoDays(todayIso, -6);
  const start30D = shiftIsoDays(todayIso, -29);
  const matchesPeriod = dateStr => {
    const d = String(dateStr || '');
    if (!d) return period === 'ALL';
    if (period === 'MONTH') return d.startsWith(monthPrefix);
    if (period === '7D') return d >= start7D && d <= todayIso;
    if (period === '30D') return d >= start30D && d <= todayIso;
    return true;
  };

  const scopedAttendance = ctx.filtered.filter(rec => matchesPeriod(rec.session_date));
  const scopedSessions = ctx.filteredSessions.filter(ses => matchesPeriod(ses.date));
  const plannedCount = scopedSessions.filter(ses => getSessionStatusMeta(ses).key === 'PLANNED').length;
  const recordedSessionIds = new Set(scopedAttendance.map(rec => rec.session).filter(Boolean));
  const heldSessionsCount = recordedSessionIds.size || scopedSessions.filter(ses => getSessionStatusMeta(ses).key !== 'PLANNED').length;

  const { counts, total, pct } = summarizeAttendanceStatuses(scopedAttendance);

  const dateMap = new Map();
  for (const rec of scopedAttendance) {
    const d = rec.session_date;
    if (!d) continue;
    if (!dateMap.has(d)) dateMap.set(d, { date: d, records: [], batches: new Set() });
    const entry = dateMap.get(d);
    entry.records.push(rec);
    entry.batches.add(getAttendanceBatchKey(rec));
  }
  const dailySeries = Array.from(dateMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(entry => ({
      date: entry.date,
      shortLabel: formatShortSessionDate(entry.date),
      fullLabel: new Date(`${entry.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }),
      batchCount: entry.batches.size,
      ...summarizeAttendanceStatuses(entry.records),
    }));

  const batchMap = new Map();
  const deptMap = new Map();
  const studentMap = new Map();

  for (const rec of scopedAttendance) {
    const bKey = getAttendanceBatchKey(rec);
    const meta = ctx.batchMetaByKey.get(bKey);
    const bName = meta?.name || rec.batch_name || 'Unassigned batch';
    const dName = ctx.getItemDepartment(rec);
    const mName = rec.module_name || meta?.moduleName || '';
    if (!batchMap.has(bKey)) {
      batchMap.set(bKey, { key: bKey, name: bName, departmentName: dName, moduleName: mName, records: [], sessions: new Set(), students: new Set() });
    }
    const bEntry = batchMap.get(bKey);
    bEntry.records.push(rec);
    if (rec.session) bEntry.sessions.add(rec.session);
    if (rec.student_name) bEntry.students.add(rec.student_name);

    if (!deptMap.has(dName)) {
      deptMap.set(dName, { name: dName, records: [], batches: new Set(), students: new Set() });
    }
    const dEntry = deptMap.get(dName);
    dEntry.records.push(rec);
    dEntry.batches.add(bKey);
    if (rec.student_name) dEntry.students.add(rec.student_name);

    const sKey = rec.student_name || `Student #${rec.enrollment || rec.id}`;
    if (!studentMap.has(sKey)) {
      studentMap.set(sKey, { name: sKey, batches: new Set(), departmentName: dName, records: [] });
    }
    const sEntry = studentMap.get(sKey);
    sEntry.records.push(rec);
    sEntry.batches.add(bName);
  }

  const batchStats = Array.from(batchMap.values())
    .map(b => ({
      ...b,
      sessionCount: b.sessions.size,
      studentCount: b.students.size,
      ...summarizeAttendanceStatuses(b.records),
    }))
    .sort((a, b) => (batchSort === 'asc' ? a.pct - b.pct : b.pct - a.pct) || a.name.localeCompare(b.name));

  const deptStats = Array.from(deptMap.values())
    .map(d => ({
      ...d,
      batchCount: d.batches.size,
      studentCount: d.students.size,
      ...summarizeAttendanceStatuses(d.records),
    }))
    .sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name));

  const studentStats = Array.from(studentMap.values())
    .map(s => ({
      ...s,
      batchLabels: Array.from(s.batches),
      ...summarizeAttendanceStatuses(s.records),
    }))
    .sort((a, b) => a.pct - b.pct || b.counts.ABSENT - a.counts.ABSENT || a.name.localeCompare(b.name));

  const atRiskStudents = studentStats.filter(s => s.pct < 75);
  const visibleStudents = studentFilterMode === 'risk' ? atRiskStudents : studentStats;
  const recentMarks = [...scopedAttendance]
    .sort((a, b) => String(b.session_date || '').localeCompare(String(a.session_date || '')) || (b.id || 0) - (a.id || 0))
    .slice(0, 8);

  const sortedMarksNewest = [...scopedAttendance].sort(
    (a, b) => String(b.session_date || '').localeCompare(String(a.session_date || '')) || String(a.student_name || '').localeCompare(String(b.student_name || ''))
  );
  const absentMarks = sortedMarksNewest.filter(r => r.status === 'ABSENT');
  const positiveMarks = sortedMarksNewest.filter(r => ['PRESENT', 'LATE', 'LEAVE'].includes(r.status));
  const filteredPositiveMarks = presentSubFilter === 'ALL' ? positiveMarks : positiveMarks.filter(r => r.status === presentSubFilter);

  const absentByBatch = Array.from(
    absentMarks.reduce((map, rec) => {
      const bName = rec.batch_name || ctx.batchMetaByKey.get(getAttendanceBatchKey(rec))?.name || 'Unassigned batch';
      if (!map.has(bName)) map.set(bName, { name: bName, departmentName: ctx.getItemDepartment(rec), count: 0, students: new Set() });
      const row = map.get(bName);
      row.count += 1;
      if (rec.student_name) row.students.add(rec.student_name);
      return map;
    }, new Map()).values()
  ).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const sessionDetailsList = Array.from(
    scopedAttendance.reduce((map, rec) => {
      const bKey = getAttendanceBatchKey(rec);
      const sKey = rec.session ? `ses:${rec.session}` : `${rec.session_date || ''}:${bKey}`;
      if (!map.has(sKey)) {
        map.set(sKey, {
          key: sKey,
          date: rec.session_date || '',
          batchName: rec.batch_name || ctx.batchMetaByKey.get(bKey)?.name || 'Batch',
          moduleName: rec.module_name || '',
          departmentName: ctx.getItemDepartment(rec),
          topic: rec.session_topic || '',
          timeText: rec.session_starts_at ? `${String(rec.session_starts_at).slice(0, 5)}${rec.session_ends_at ? `–${String(rec.session_ends_at).slice(0, 5)}` : ''}` : '',
          records: [],
        });
      }
      map.get(sKey).records.push(rec);
      return map;
    }, new Map()).values()
  )
    .map(ses => ({ ...ses, ...summarizeAttendanceStatuses(ses.records) }))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.batchName.localeCompare(b.batchName));

  const renderMarkDetailRow = rec => {
    const meta = ATTENDANCE_META[rec.status] || { short: '?', label: rec.status, cls: '' };
    return (
      <div key={rec.id} className="att-kpi-detail-row">
        <div className="att-kpi-detail-main">
          <strong>{rec.student_name || 'Student'}</strong>
          <small>
            {[
              rec.batch_name || 'Batch',
              rec.module_name,
              formatShortSessionDate(rec.session_date),
              rec.session_topic,
            ].filter(Boolean).join(' · ')}
          </small>
        </div>
        <span className={`att-status-badge ${meta.cls}`}>{meta.label}</span>
      </div>
    );
  };

  const exportCsv = () => {
    const esc = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Date', 'Student', 'Batch', 'Department', 'Module', 'Status', 'Topic'].map(esc).join(','),
      ...scopedAttendance.map(rec => [
        rec.session_date || '',
        rec.student_name || '',
        rec.batch_name || '',
        ctx.getItemDepartment(rec),
        rec.module_name || '',
        rec.status || '',
        rec.session_topic || '',
      ].map(esc).join(',')),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-report-${todayIso}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  // KPI ring geometry
  const kpiRadius = 21;
  const kpiCirc = 2 * Math.PI * kpiRadius;
  const kpiDash = (Math.min(100, pct) / 100) * kpiCirc;

  // Trend SVG geometry
  const chartW = 640;
  const chartH = 224;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxDailyTotal = Math.max(1, ...dailySeries.map(d => d.total));
  const labelStride = dailySeries.length > 10 ? Math.ceil(dailySeries.length / 8) : 1;

  const trendPoints = dailySeries.map((d, idx) => {
    const x = dailySeries.length === 1
      ? padL + plotW / 2
      : padL + (idx / (dailySeries.length - 1)) * plotW;
    const y = padT + plotH - (d.pct / 100) * plotH;
    return { ...d, idx, x, y };
  });
  const linePath = trendPoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = trendPoints.length > 1
    ? `${linePath} L ${trendPoints[trendPoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${trendPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
    : '';
  const activePoint = trendPoints.find(p => p.date === hoveredDate) || trendPoints[trendPoints.length - 1] || null;
  const target75Y = padT + plotH * 0.25;

  // Status Donut geometry
  const donutRadius = 62;
  const donutCirc = 2 * Math.PI * donutRadius;
  const statusDefs = [
    { key: 'PRESENT', label: 'Present', count: counts.PRESENT, color: '#198754', cls: 'att-present' },
    { key: 'LATE', label: 'Late', count: counts.LATE, color: '#e59400', cls: 'att-late' },
    { key: 'LEAVE', label: 'Leave', count: counts.LEAVE, color: '#2563eb', cls: 'att-leave' },
    { key: 'ABSENT', label: 'Absent', count: counts.ABSENT, color: '#dc3545', cls: 'att-absent' },
  ];
  let donutOffset = 0;
  const donutSlices = statusDefs.map(st => {
    const share = total ? (st.count / total) * 100 : 0;
    const len = total ? (st.count / total) * donutCirc : 0;
    const slice = { ...st, share: Math.round(share), len, offset: donutOffset };
    donutOffset += len;
    return slice;
  });
  const focusedSlice = donutSlices.find(s => s.key === hoveredStatus) || null;

  const presentShare = total ? Math.round((counts.PRESENT / total) * 100) : 0;
  const absentShare = total ? Math.round((counts.ABSENT / total) * 100) : 0;

  // KPI sparkline & elaboration series
  const kpiSparkDates = dailySeries.slice(-12);
  const sparkW = 180;
  const sparkH = 40;
  const rateDelta = kpiSparkDates.length >= 2
    ? kpiSparkDates[kpiSparkDates.length - 1].pct - kpiSparkDates[0].pct
    : 0;
  const sparkRatePts = kpiSparkDates.map((d, idx) => {
    const x = kpiSparkDates.length === 1 ? sparkW / 2 : 6 + (idx / (kpiSparkDates.length - 1)) * (sparkW - 12);
    const y = 5 + (1 - d.pct / 100) * (sparkH - 10);
    return { ...d, x, y };
  });
  const sparkRateLine = sparkRatePts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const sparkRateArea = sparkRatePts.length > 1
    ? `${sparkRateLine} L ${sparkRatePts[sparkRatePts.length - 1].x.toFixed(1)} ${sparkH - 4} L ${sparkRatePts[0].x.toFixed(1)} ${sparkH - 4} Z`
    : '';
  const maxSparkTotal = Math.max(1, ...kpiSparkDates.map(d => d.total));
  const maxSparkAbsent = Math.max(1, ...kpiSparkDates.map(d => d.counts.ABSENT));
  const peakAbsentDay = dailySeries.reduce((best, d) => (d.counts.ABSENT > (best?.counts?.ABSENT || 0) ? d : best), null);
  const sessionMiniBars = batchStats.slice(0, 7);
  const maxMiniSessions = Math.max(1, ...sessionMiniBars.map(b => b.sessionCount || 1));
  const onTrackStudents = studentStats.filter(s => s.pct >= 75).length;
  const watchStudents = studentStats.filter(s => s.pct >= 40 && s.pct < 75).length;
  const criticalStudents = studentStats.filter(s => s.pct < 40).length;
  const maxTierCount = Math.max(1, onTrackStudents, watchStudents, criticalStudents);
  const moduleStats = Array.from(
    scopedAttendance.reduce((map, rec) => {
      const mName = rec.module_name || 'Module';
      if (!map.has(mName)) map.set(mName, []);
      map.get(mName).push(rec);
      return map;
    }, new Map()).entries()
  ).map(([name, recs]) => ({ name, ...summarizeAttendanceStatuses(recs) })).slice(0, 5);

  return (
    <div className="att-report-wrap">
      <div className="att-calendar-controls att-report-controls">
        <div className="att-period-group" role="group" aria-label="Report period">
          {[
            { value: 'ALL', label: 'All time' },
            { value: 'MONTH', label: 'This month' },
            { value: '30D', label: 'Last 30d' },
            { value: '7D', label: 'Last 7d' },
          ].map(opt => (
            <button
              key={opt.value}
              type="button"
              className={`btn btn-sm att-today-btn ${period === opt.value ? 'is-current' : ''}`}
              onClick={() => setPeriod(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="att-report-actions d-flex align-items-center gap-2 flex-wrap">
          <AttendanceFilterControl
            ariaLabel="Attendance report filters"
            title="Filter attendance report"
            departments={ctx.departments}
            faculties={ctx.faculties}
            filteredBatchOptions={ctx.filteredBatchOptions}
            modules={ctx.modules}
            students={ctx.students}
            selectedDepartment={selectedDepartment}
            setSelectedDepartment={setSelectedDepartment}
            selectedFaculty={selectedFaculty}
            setSelectedFaculty={setSelectedFaculty}
            selectedBatch={selectedBatch}
            setSelectedBatch={setSelectedBatch}
            selectedModule={selectedModule}
            setSelectedModule={setSelectedModule}
            selectedStudent={selectedStudent}
            setSelectedStudent={setSelectedStudent}
            activeFilterCount={ctx.activeFilterCount}
          />
          <button
            type="button"
            className="btn btn-sm att-today-btn button-icon"
            disabled={scopedAttendance.length === 0}
            onClick={exportCsv}
            title="Download filtered attendance report as CSV"
          >
            <AppIcon name="download" size={14} />
            Export CSV
          </button>
        </div>
      </div>

      <div className="att-kpi-grid">
        <button
          type="button"
          className={`att-kpi-card att-kpi-primary att-kpi-clickable ${selectedKpi === 'rate' ? 'is-selected' : ''}`}
          aria-expanded={selectedKpi === 'rate'}
          onClick={() => setSelectedKpi(curr => (curr === 'rate' ? null : 'rate'))}
        >
          <div className="att-kpi-top">
            <div>
              <small>ATTENDANCE RATE</small>
              <div className="att-kpi-val-row">
                <strong>{total ? `${pct}%` : '-'}</strong>
                {kpiSparkDates.length >= 2 && (
                  <span className={`att-kpi-delta ${rateDelta >= 0 ? 'is-up' : 'is-down'}`}>
                    {rateDelta >= 0 ? `+${rateDelta}%` : `${rateDelta}%`}
                  </span>
                )}
              </div>
            </div>
            <svg className="att-kpi-ring" viewBox="0 0 54 54" aria-hidden="true">
              <circle cx="27" cy="27" r={kpiRadius} className="att-kpi-ring-bg" />
              <circle
                cx="27"
                cy="27"
                r={kpiRadius}
                className={`att-kpi-ring-fg ${rateHealthClass(pct)}`}
                strokeDasharray={`${kpiDash} ${kpiCirc}`}
                transform="rotate(-90 27 27)"
              />
            </svg>
          </div>
          {sparkRatePts.length > 0 && (
            <svg className="att-kpi-spark" viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none" role="img" aria-label="Attendance rate trend sparkline">
              <defs>
                <linearGradient id="attKpiRateGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef8722" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#ef8722" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <line x1="4" y1={5 + 0.25 * (sparkH - 10)} x2={sparkW - 4} y2={5 + 0.25 * (sparkH - 10)} className="att-kpi-target-line" />
              {sparkRateArea && <path d={sparkRateArea} fill="url(#attKpiRateGrad)" />}
              {sparkRatePts.length > 1 && <path d={sparkRateLine} fill="none" stroke="#ef8722" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
              {sparkRatePts.map(pt => (
                <circle key={pt.date} cx={pt.x} cy={pt.y} r="2.3" className={`att-point ${rateHealthClass(pt.pct)}`}>
                  <title>{pt.shortLabel}: {pt.pct}% ({pt.total} marks)</title>
                </circle>
              ))}
            </svg>
          )}
          <div className="att-kpi-foot">
            <span className="att-kpi-sub">
              {total ? (pct >= 75 ? 'On track · Target ≥ 75%' : 'Below 75% benchmark') : 'No marks in range'}
            </span>
            <span className="att-kpi-hint">{selectedKpi === 'rate' ? 'Hide ▴' : 'Details ▾'}</span>
          </div>
        </button>

        <button
          type="button"
          className={`att-kpi-card att-kpi-clickable ${selectedKpi === 'present' ? 'is-selected' : ''}`}
          aria-expanded={selectedKpi === 'present'}
          onClick={() => setSelectedKpi(curr => (curr === 'present' ? null : 'present'))}
        >
          <div className="att-kpi-top">
            <div>
              <small>PRESENT MARKS</small>
              <div className="att-kpi-val-row">
                <strong className="text-success">{counts.PRESENT}</strong>
                {total > 0 && <span className="att-kpi-pill is-good">{presentShare}%</span>}
              </div>
            </div>
          </div>
          {kpiSparkDates.length > 0 && (
            <svg className="att-kpi-spark" viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none" role="img" aria-label="Daily present and late counts">
              {kpiSparkDates.map((d, idx) => {
                const slot = (sparkW - 8) / kpiSparkDates.length;
                const bw = Math.max(4, Math.min(14, slot * 0.68));
                const x = 4 + idx * slot + (slot - bw) / 2;
                const pH = (d.counts.PRESENT / maxSparkTotal) * (sparkH - 8);
                const lH = (d.counts.LATE / maxSparkTotal) * (sparkH - 8);
                return (
                  <g key={d.date}>
                    <rect x={x} y={4} width={bw} height={sparkH - 8} rx="2" fill="#f3f1ec" />
                    {pH > 0 && <rect x={x} y={sparkH - 4 - pH} width={bw} height={Math.max(2, pH)} rx="2" fill="#198754" />}
                    {lH > 0 && <rect x={x} y={sparkH - 4 - pH - lH} width={bw} height={Math.max(2, lH)} rx="1.5" fill="#e59400" />}
                    <title>{d.shortLabel}: {d.counts.PRESENT} present, {d.counts.LATE} late</title>
                  </g>
                );
              })}
            </svg>
          )}
          <div className="att-kpi-foot">
            <span className="att-kpi-sub">
              {total ? `${counts.LATE} late · ${counts.LEAVE} leave of ${total}` : 'No records'}
            </span>
            <span className="att-kpi-hint">{selectedKpi === 'present' ? 'Hide ▴' : 'Details ▾'}</span>
          </div>
        </button>

        <button
          type="button"
          className={`att-kpi-card att-kpi-clickable ${selectedKpi === 'absent' ? 'is-selected' : ''}`}
          aria-expanded={selectedKpi === 'absent'}
          onClick={() => setSelectedKpi(curr => (curr === 'absent' ? null : 'absent'))}
        >
          <div className="att-kpi-top">
            <div>
              <small>ABSENCES</small>
              <div className="att-kpi-val-row">
                <strong className={counts.ABSENT > 0 ? 'text-danger' : undefined}>{counts.ABSENT}</strong>
                {total > 0 && <span className={`att-kpi-pill ${absentShare > 20 ? 'is-low' : 'is-neutral'}`}>{absentShare}%</span>}
              </div>
            </div>
          </div>
          {kpiSparkDates.length > 0 && (
            <svg className="att-kpi-spark" viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none" role="img" aria-label="Daily absences trend">
              {kpiSparkDates.map((d, idx) => {
                const slot = (sparkW - 8) / kpiSparkDates.length;
                const bw = Math.max(4, Math.min(14, slot * 0.68));
                const x = 4 + idx * slot + (slot - bw) / 2;
                const aH = d.counts.ABSENT > 0 ? Math.max(4, (d.counts.ABSENT / maxSparkAbsent) * (sparkH - 10)) : 2;
                return (
                  <g key={d.date}>
                    <rect
                      x={x}
                      y={sparkH - 4 - aH}
                      width={bw}
                      height={aH}
                      rx="2"
                      fill={d.counts.ABSENT > 0 ? '#dc3545' : '#e7e4dc'}
                    />
                    <title>{d.shortLabel}: {d.counts.ABSENT} absent</title>
                  </g>
                );
              })}
            </svg>
          )}
          <div className="att-kpi-foot">
            <span className="att-kpi-sub">
              {peakAbsentDay && peakAbsentDay.counts.ABSENT > 0
                ? `Peak: ${peakAbsentDay.counts.ABSENT} on ${peakAbsentDay.shortLabel}`
                : (total ? '0 absences in range' : 'No absences')}
            </span>
            <span className="att-kpi-hint">{selectedKpi === 'absent' ? 'Hide ▴' : 'Who & batch ▾'}</span>
          </div>
        </button>

        <button
          type="button"
          className={`att-kpi-card att-kpi-clickable ${selectedKpi === 'classes' ? 'is-selected' : ''}`}
          aria-expanded={selectedKpi === 'classes'}
          onClick={() => setSelectedKpi(curr => (curr === 'classes' ? null : 'classes'))}
        >
          <div className="att-kpi-top">
            <div>
              <small>CLASSES &amp; BATCHES</small>
              <div className="att-kpi-val-row">
                <strong>{heldSessionsCount}</strong>
                <span className="att-kpi-pill is-neutral">{batchStats.length} batch{batchStats.length === 1 ? '' : 'es'}</span>
              </div>
            </div>
          </div>
          {sessionMiniBars.length > 0 && (
            <svg className="att-kpi-spark" viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none" role="img" aria-label="Classes tracked per batch">
              {sessionMiniBars.map((b, idx) => {
                const slot = (sparkW - 8) / sessionMiniBars.length;
                const bw = Math.max(6, Math.min(20, slot * 0.66));
                const x = 4 + idx * slot + (slot - bw) / 2;
                const val = b.sessionCount || 1;
                const h = Math.max(5, (val / maxMiniSessions) * (sparkH - 10));
                return (
                  <g key={b.key}>
                    <rect x={x} y={4} width={bw} height={sparkH - 8} rx="3" fill="#f3f1ec" />
                    <rect x={x} y={sparkH - 4 - h} width={bw} height={h} rx="3" fill={b.pct >= 75 ? '#25282b' : '#ef8722'} />
                    <title>{b.name}: {val} class{val === 1 ? '' : 'es'} ({b.pct}%)</title>
                  </g>
                );
              })}
            </svg>
          )}
          <div className="att-kpi-foot">
            <span className="att-kpi-sub">
              {dailySeries.length} class day{dailySeries.length === 1 ? '' : 's'}{plannedCount > 0 ? ` · ${plannedCount} planned` : ''}
            </span>
            <span className="att-kpi-hint">{selectedKpi === 'classes' ? 'Hide ▴' : 'Sessions ▾'}</span>
          </div>
        </button>

        <button
          type="button"
          className={`att-kpi-card att-kpi-clickable ${selectedKpi === 'risk' ? 'is-selected' : ''}`}
          aria-expanded={selectedKpi === 'risk'}
          onClick={() => setSelectedKpi(curr => (curr === 'risk' ? null : 'risk'))}
        >
          <div className="att-kpi-top">
            <div>
              <small>{studentStats.length > 1 || userRole !== 'STUDENT' ? 'STUDENTS BELOW 75%' : 'MODULES TRACKED'}</small>
              <div className="att-kpi-val-row">
                <strong className={studentStats.length > 1 && atRiskStudents.length > 0 ? 'att-kpi-warn-num' : undefined}>
                  {studentStats.length > 1 || userRole !== 'STUDENT' ? atRiskStudents.length : ctx.modules.length}
                </strong>
                {(studentStats.length > 1 || userRole !== 'STUDENT') && studentStats.length > 0 && (
                  <span className={`att-kpi-pill ${atRiskStudents.length === 0 ? 'is-good' : 'is-mid'}`}>
                    {onTrackStudents}/{studentStats.length} ≥75%
                  </span>
                )}
              </div>
            </div>
          </div>
          {(studentStats.length > 1 || userRole !== 'STUDENT') && studentStats.length > 0 ? (
            <svg className="att-kpi-spark" viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none" role="img" aria-label="Student regularity distribution histogram">
              {[
                { label: '≥75% On track', count: onTrackStudents, color: '#198754' },
                { label: '40–74% Watch', count: watchStudents, color: '#ef8722' },
                { label: '<40% Critical', count: criticalStudents, color: '#dc3545' },
              ].map((tier, idx) => {
                const slot = (sparkW - 12) / 3;
                const bw = 34;
                const x = 6 + idx * slot + (slot - bw) / 2;
                const h = tier.count > 0 ? Math.max(5, (tier.count / maxTierCount) * (sparkH - 14)) : 3;
                return (
                  <g key={tier.label}>
                    <rect x={x} y={4} width={bw} height={sparkH - 14} rx="4" fill="#f3f1ec" />
                    <rect x={x} y={sparkH - 10 - h} width={bw} height={h} rx="4" fill={tier.count > 0 ? tier.color : '#e2dfd7'} />
                    <text x={x + bw / 2} y={sparkH - 1} textAnchor="middle" className="att-kpi-mini-lbl">
                      {idx === 0 ? '≥75%' : idx === 1 ? '40–74' : '<40%'}
                    </text>
                    <title>{tier.label}: {tier.count} student{tier.count === 1 ? '' : 's'}</title>
                  </g>
                );
              })}
            </svg>
          ) : moduleStats.length > 0 ? (
            <svg className="att-kpi-spark" viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none" role="img" aria-label="Module attendance bars">
              {moduleStats.map((m, idx) => {
                const slot = (sparkW - 8) / moduleStats.length;
                const bw = Math.max(10, Math.min(24, slot * 0.65));
                const x = 4 + idx * slot + (slot - bw) / 2;
                const h = Math.max(4, (m.pct / 100) * (sparkH - 8));
                return (
                  <g key={m.name}>
                    <rect x={x} y={4} width={bw} height={sparkH - 8} rx="3" fill="#f3f1ec" />
                    <rect x={x} y={sparkH - 4 - h} width={bw} height={h} rx="3" fill={m.pct >= 75 ? '#198754' : m.pct >= 40 ? '#ef8722' : '#dc3545'} />
                    <title>{m.name}: {m.pct}%</title>
                  </g>
                );
              })}
            </svg>
          ) : null}
          <div className="att-kpi-foot">
            <span className="att-kpi-sub">
              {studentStats.length > 1 || userRole !== 'STUDENT'
                ? (studentStats.length ? `On track: ${onTrackStudents} · Watch: ${watchStudents} · Low: ${criticalStudents}` : 'No evaluated students')
                : `${total} session mark${total === 1 ? '' : 's'} logged`}
            </span>
            <span className="att-kpi-hint">{selectedKpi === 'risk' ? 'Hide ▴' : 'Students ▾'}</span>
          </div>
        </button>
      </div>

      {selectedKpi && (
        <section key={`kpi-detail-${selectedKpi}`} className="att-kpi-detail-panel ses-tab-panel" aria-label="Selected KPI breakdown">
          <div className="att-kpi-detail-head">
            <div>
              <strong>
                {selectedKpi === 'absent' && `Absence Breakdown (${absentMarks.length})`}
                {selectedKpi === 'present' && `Present, Late & Leave Breakdown (${positiveMarks.length})`}
                {selectedKpi === 'rate' && `Attendance Rate by Batch (${pct}% overall)`}
                {selectedKpi === 'classes' && `Classes & Batches Held (${sessionDetailsList.length} sessions)`}
                {selectedKpi === 'risk' && (studentStats.length > 1 || userRole !== 'STUDENT' ? `Students Below 75% (${atRiskStudents.length})` : `Module Attendance Breakdown (${moduleStats.length})`)}
              </strong>
              <p>
                {selectedKpi === 'absent' && 'Students marked absent, grouped by batch and session date'}
                {selectedKpi === 'present' && 'Who attended or took approved leave across each batch'}
                {selectedKpi === 'rate' && 'Batch-wise rate graph compared against the 75% benchmark'}
                {selectedKpi === 'classes' && 'Every recorded class session with attending and absent students'}
                {selectedKpi === 'risk' && (studentStats.length > 1 || userRole !== 'STUDENT' ? 'Students needing attendance recovery along with their missed sessions' : 'Attendance rate per module')}
              </p>
            </div>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              {selectedKpi === 'present' && (
                <div className="att-chart-switch" role="group" aria-label="Filter positive status">
                  {[
                    { value: 'ALL', label: `All (${positiveMarks.length})` },
                    { value: 'PRESENT', label: `Present (${counts.PRESENT})` },
                    { value: 'LATE', label: `Late (${counts.LATE})` },
                    { value: 'LEAVE', label: `Leave (${counts.LEAVE})` },
                  ].map(opt => (
                    <button key={opt.value} type="button" className={presentSubFilter === opt.value ? 'is-active' : ''} onClick={() => setPresentSubFilter(opt.value)}>
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setSelectedKpi(null)}>
                Close
              </button>
            </div>
          </div>

          {selectedKpi === 'absent' && (
            <div className="att-kpi-detail-body">
              <div className="att-kpi-detail-graph">
                <h6>Absences by batch</h6>
                {absentByBatch.length === 0 ? (
                  <div className="att-watchlist-ok">No absences in the selected filter range.</div>
                ) : (
                  <div className="att-kpi-graph-bars">
                    {absentByBatch.map(b => {
                      const w = absentMarks.length ? Math.max(8, (b.count / absentMarks.length) * 100) : 0;
                      return (
                        <div key={b.name} className="att-kpi-graph-row">
                          <div className="att-kpi-graph-lbl">
                            <span>{b.name}</span>
                            <b>{b.count} absent · {b.students.size} student{b.students.size === 1 ? '' : 's'}</b>
                          </div>
                          <div className="att-dept-mini-bar"><i className="is-low" style={{ width: `${w}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="att-kpi-detail-records">
                <h6>Absent student records</h6>
                {absentMarks.length === 0 ? (
                  <div className="att-watchlist-ok">Everyone present or accounted for!</div>
                ) : (
                  <div className="att-kpi-detail-list">{absentMarks.map(renderMarkDetailRow)}</div>
                )}
              </div>
            </div>
          )}

          {selectedKpi === 'present' && (
            <div className="att-kpi-detail-body">
              <div className="att-kpi-detail-graph">
                <h6>Present / Late / Leave by batch</h6>
                <div className="att-kpi-graph-bars">
                  {batchStats.map(b => {
                    const pW = b.total ? (b.counts.PRESENT / b.total) * 100 : 0;
                    const lW = b.total ? (b.counts.LATE / b.total) * 100 : 0;
                    const lvW = b.total ? (b.counts.LEAVE / b.total) * 100 : 0;
                    return (
                      <div key={b.key} className="att-kpi-graph-row">
                        <div className="att-kpi-graph-lbl">
                          <span>{b.name}</span>
                          <b>{b.counts.PRESENT}P · {b.counts.LATE}L · {b.counts.LEAVE}LV</b>
                        </div>
                        <div className="att-stacked-track">
                          {pW > 0 && <i style={{ width: `${pW}%`, background: '#198754' }} />}
                          {lW > 0 && <i style={{ width: `${lW}%`, background: '#e59400' }} />}
                          {lvW > 0 && <i style={{ width: `${lvW}%`, background: '#2563eb' }} />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="att-kpi-detail-records">
                <h6>Matching student marks ({filteredPositiveMarks.length})</h6>
                {filteredPositiveMarks.length === 0 ? (
                  <div className="empty-state" style={{ minHeight: 120 }}>No marks match this status filter.</div>
                ) : (
                  <div className="att-kpi-detail-list">{filteredPositiveMarks.map(renderMarkDetailRow)}</div>
                )}
              </div>
            </div>
          )}

          {selectedKpi === 'rate' && (
            <div className="att-kpi-detail-body">
              <div className="att-kpi-detail-graph">
                <h6>Batch attendance rates vs 75% target</h6>
                <div className="att-kpi-graph-bars">
                  {batchStats.map(b => (
                    <div key={b.key} className="att-kpi-graph-row">
                      <div className="att-kpi-graph-lbl">
                        <span>{b.name}</span>
                        <span className={`att-rate-chip ${rateHealthClass(b.pct)}`}>{b.pct}%</span>
                      </div>
                      <div className="att-dept-mini-bar"><i className={rateHealthClass(b.pct)} style={{ width: `${b.pct}%` }} /></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="att-kpi-detail-records">
                <h6>Batch summary ({batchStats.length})</h6>
                <div className="att-kpi-detail-list">
                  {batchStats.map(b => (
                    <div key={b.key} className="att-kpi-detail-row">
                      <div className="att-kpi-detail-main">
                        <strong>{b.name}</strong>
                        <small>{[b.departmentName, b.moduleName, `${b.studentCount} student${b.studentCount === 1 ? '' : 's'}`, compactBatchStatusSummary(b.counts)].filter(Boolean).join(' · ')}</small>
                      </div>
                      <span className={`att-rate-chip ${rateHealthClass(b.pct)}`}>{b.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {selectedKpi === 'classes' && (
            <div className="att-kpi-detail-body">
              <div className="att-kpi-detail-graph">
                <h6>Sessions &amp; attendance by batch</h6>
                <div className="att-kpi-graph-bars">
                  {batchStats.map(b => {
                    const maxSes = Math.max(1, ...batchStats.map(x => x.sessionCount || 1));
                    const w = Math.max(10, ((b.sessionCount || 1) / maxSes) * 100);
                    return (
                      <div key={b.key} className="att-kpi-graph-row">
                        <div className="att-kpi-graph-lbl">
                          <span>{b.name}</span>
                          <b>{b.sessionCount} session{b.sessionCount === 1 ? '' : 's'} · {b.pct}%</b>
                        </div>
                        <div className="att-dept-mini-bar"><i className={rateHealthClass(b.pct)} style={{ width: `${w}%` }} /></div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="att-kpi-detail-records">
                <h6>Sessions held ({sessionDetailsList.length})</h6>
                <div className="att-kpi-detail-list">
                  {sessionDetailsList.map(ses => (
                    <div key={ses.key} className="att-kpi-session-card">
                      <div className="att-kpi-session-head">
                        <div>
                          <strong>{ses.batchName}{ses.moduleName ? ` · ${ses.moduleName}` : ''}</strong>
                          <small>{[formatShortSessionDate(ses.date), ses.timeText, ses.topic].filter(Boolean).join(' · ')}</small>
                        </div>
                        <span className={`att-rate-chip ${rateHealthClass(ses.pct)}`}>{ses.pct}% · {compactBatchStatusSummary(ses.counts)}</span>
                      </div>
                      <div className="att-kpi-session-students">
                        {ses.records.map(r => {
                          const meta = ATTENDANCE_META[r.status] || { short: '?', cls: '' };
                          return (
                            <span key={r.id} className={`att-stu-chip ${meta.cls}`}>
                              {r.student_name} <b>{meta.short}</b>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {selectedKpi === 'risk' && (
            <div className="att-kpi-detail-body">
              <div className="att-kpi-detail-graph">
                <h6>{studentStats.length > 1 || userRole !== 'STUDENT' ? 'At-risk students vs 75%' : 'Module attendance bars'}</h6>
                <div className="att-kpi-graph-bars">
                  {(studentStats.length > 1 || userRole !== 'STUDENT' ? atRiskStudents : moduleStats).length === 0 ? (
                    <div className="att-watchlist-ok">No students below 75% attendance.</div>
                  ) : (
                    (studentStats.length > 1 || userRole !== 'STUDENT' ? atRiskStudents : moduleStats).map(item => (
                      <div key={item.name} className="att-kpi-graph-row">
                        <div className="att-kpi-graph-lbl">
                          <span>{item.name}</span>
                          <span className={`att-rate-chip ${rateHealthClass(item.pct)}`}>{item.pct}%</span>
                        </div>
                        <div className="att-dept-mini-bar"><i className={rateHealthClass(item.pct)} style={{ width: `${item.pct}%` }} /></div>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="att-kpi-detail-records">
                <h6>{studentStats.length > 1 || userRole !== 'STUDENT' ? 'Student details & missed sessions' : 'Module breakdown'}</h6>
                {studentStats.length > 1 || userRole !== 'STUDENT' ? (
                  atRiskStudents.length === 0 ? (
                    <div className="att-watchlist-ok">All {studentStats.length} students are on track (≥ 75%).</div>
                  ) : (
                    <div className="att-kpi-detail-list">
                      {atRiskStudents.map(stu => {
                        const missed = stu.records.filter(r => r.status === 'ABSENT' || r.status === 'LATE');
                        return (
                          <div key={stu.name} className="att-kpi-session-card">
                            <div className="att-kpi-session-head">
                              <div>
                                <strong>{stu.name}</strong>
                                <small>{stu.batchLabels.join(', ') || stu.departmentName} · {compactBatchStatusSummary(stu.counts)}</small>
                              </div>
                              <span className={`att-rate-chip ${rateHealthClass(stu.pct)}`}>{stu.pct}%</span>
                            </div>
                            {missed.length > 0 && (
                              <div className="att-kpi-session-students">
                                {missed.map(r => (
                                  <span key={r.id} className={`att-stu-chip ${ATTENDANCE_META[r.status]?.cls || ''}`}>
                                    {ATTENDANCE_META[r.status]?.label || r.status} · {formatShortSessionDate(r.session_date)} ({r.batch_name || 'Batch'})
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="att-kpi-detail-list">
                    {moduleStats.map(m => (
                      <div key={m.name} className="att-kpi-detail-row">
                        <div className="att-kpi-detail-main">
                          <strong>{m.name}</strong>
                          <small>{compactBatchStatusSummary(m.counts)} · {m.total} marks</small>
                        </div>
                        <span className={`att-rate-chip ${rateHealthClass(m.pct)}`}>{m.pct}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {scopedAttendance.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><AppIcon name="search" size={22} /></span>
          <strong>No attendance records match this filter</strong>
          <small>Try switching the period to All time or resetting filters to inspect charts and KPIs.</small>
        </div>
      ) : (
        <>
          <div className="att-report-charts">
            <section className="att-chart-card">
              <div className="att-chart-head">
                <div>
                  <h4>Attendance trend over time</h4>
                  <p>{dailySeries.length} active class date{dailySeries.length === 1 ? '' : 's'} · {total} total marks</p>
                </div>
                <div className="att-chart-switch" role="group" aria-label="Trend display mode">
                  <button type="button" className={trendMode === 'rate' ? 'is-active' : ''} onClick={() => setTrendMode('rate')}>Rate %</button>
                  <button type="button" className={trendMode === 'counts' ? 'is-active' : ''} onClick={() => setTrendMode('counts')}>Daily counts</button>
                </div>
              </div>

              {activePoint && (
                <div className="att-trend-readout">
                  <strong>{activePoint.fullLabel}</strong>
                  <span>
                    <b>{activePoint.pct}%</b> · {compactBatchStatusSummary(activePoint.counts) || `${activePoint.total} marks`} · {activePoint.batchCount} batch{activePoint.batchCount === 1 ? '' : 'es'}
                  </span>
                </div>
              )}

              <div className="att-svg-box">
                <svg viewBox={`0 0 ${chartW} ${chartH}`} className="att-trend-svg" role="img" aria-label="Attendance trend graph">
                  <defs>
                    <linearGradient id="attTrendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef8722" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#ef8722" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {trendMode === 'rate' ? (
                    <>
                      {[0, 25, 50, 75, 100].map(val => {
                        const y = padT + plotH - (val / 100) * plotH;
                        return (
                          <g key={val}>
                            <line x1={padL} y1={y} x2={chartW - padR} y2={y} className={val === 75 ? 'att-grid-target' : 'att-grid-line'} />
                            <text x={padL - 8} y={y + 3} textAnchor="end" className="att-axis-text">{val}%</text>
                          </g>
                        );
                      })}
                      <text x={chartW - padR} y={target75Y - 5} textAnchor="end" className="att-target-label">75% target</text>
                      {areaPath && <path d={areaPath} fill="url(#attTrendAreaGrad)" />}
                      {trendPoints.length > 1 && <path d={linePath} fill="none" stroke="#ef8722" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
                      {activePoint && (
                        <line x1={activePoint.x} y1={padT} x2={activePoint.x} y2={padT + plotH} className="att-hover-guide" />
                      )}
                      {trendPoints.map((pt, idx) => {
                        const isActive = activePoint?.date === pt.date;
                        const colW = dailySeries.length > 1 ? plotW / dailySeries.length : plotW;
                        const hitX = dailySeries.length > 1 ? pt.x - colW / 2 : padL;
                        return (
                          <g key={pt.date}>
                            {(idx % labelStride === 0 || idx === trendPoints.length - 1) && (
                              <text x={pt.x} y={chartH - 10} textAnchor="middle" className="att-axis-text">{pt.shortLabel}</text>
                            )}
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isActive ? 5.5 : 3.8}
                              className={`att-point ${rateHealthClass(pt.pct)} ${isActive ? 'is-active' : ''}`}
                            />
                            <rect
                              x={Math.max(padL, hitX)}
                              y={padT}
                              width={Math.max(12, colW)}
                              height={plotH + 22}
                              fill="transparent"
                              onMouseEnter={() => setHoveredDate(pt.date)}
                              onMouseLeave={() => setHoveredDate(null)}
                              onClick={() => setHoveredDate(pt.date)}
                            />
                          </g>
                        );
                      })}
                    </>
                  ) : (
                    <>
                      {[0, 0.5, 1].map(frac => {
                        const val = Math.round(maxDailyTotal * frac);
                        const y = padT + plotH - frac * plotH;
                        return (
                          <g key={frac}>
                            <line x1={padL} y1={y} x2={chartW - padR} y2={y} className="att-grid-line" />
                            <text x={padL - 8} y={y + 3} textAnchor="end" className="att-axis-text">{val}</text>
                          </g>
                        );
                      })}
                      {dailySeries.map((d, idx) => {
                        const slotW = plotW / Math.max(1, dailySeries.length);
                        const barW = Math.min(28, Math.max(8, slotW * 0.56));
                        const cx = padL + idx * slotW + slotW / 2;
                        const bx = cx - barW / 2;
                        const isActive = activePoint?.date === d.date;
                        const segs = [
                          { key: 'PRESENT', val: d.counts.PRESENT, color: '#198754' },
                          { key: 'LATE', val: d.counts.LATE, color: '#e59400' },
                          { key: 'LEAVE', val: d.counts.LEAVE, color: '#2563eb' },
                          { key: 'ABSENT', val: d.counts.ABSENT, color: '#dc3545' },
                        ];
                        let cursorY = padT + plotH;
                        return (
                          <g key={d.date} className={isActive ? 'att-bar-col is-active' : 'att-bar-col'}>
                            {segs.map(seg => {
                              if (!seg.val) return null;
                              const h = (seg.val / maxDailyTotal) * plotH;
                              cursorY -= h;
                              return <rect key={seg.key} x={bx} y={cursorY} width={barW} height={Math.max(2, h)} rx="2" fill={seg.color} />;
                            })}
                            {(idx % labelStride === 0 || idx === dailySeries.length - 1) && (
                              <text x={cx} y={chartH - 10} textAnchor="middle" className="att-axis-text">{d.shortLabel}</text>
                            )}
                            <rect
                              x={padL + idx * slotW}
                              y={padT}
                              width={slotW}
                              height={plotH + 22}
                              fill="transparent"
                              onMouseEnter={() => setHoveredDate(d.date)}
                              onMouseLeave={() => setHoveredDate(null)}
                              onClick={() => setHoveredDate(d.date)}
                            />
                          </g>
                        );
                      })}
                    </>
                  )}
                </svg>
              </div>
            </section>

            <section className="att-chart-card">
              <div className="att-chart-head">
                <div>
                  <h4>Status distribution</h4>
                  <p>Share of Present, Late, Leave, and Absent marks</p>
                </div>
              </div>
              <div className="att-donut-layout">
                <div className="att-donut-box">
                  <svg viewBox="0 0 164 164" className="att-donut-svg" role="img" aria-label="Attendance status breakdown donut chart">
                    <circle cx="82" cy="82" r={donutRadius} fill="none" stroke="#efeae1" strokeWidth="18" />
                    {donutSlices.map(slice => slice.count > 0 && (
                      <circle
                        key={slice.key}
                        cx="82"
                        cy="82"
                        r={donutRadius}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth={hoveredStatus === slice.key ? 22 : 18}
                        strokeDasharray={`${slice.len} ${donutCirc}`}
                        strokeDashoffset={-slice.offset}
                        transform="rotate(-90 82 82)"
                        className="att-donut-slice"
                        onMouseEnter={() => setHoveredStatus(slice.key)}
                        onMouseLeave={() => setHoveredStatus(null)}
                      />
                    ))}
                    <text x="82" y="77" textAnchor="middle" className="att-donut-val">
                      {focusedSlice ? `${focusedSlice.share}%` : `${pct}%`}
                    </text>
                    <text x="82" y="96" textAnchor="middle" className="att-donut-lbl">
                      {focusedSlice ? `${focusedSlice.label} (${focusedSlice.count})` : `${total} marks`}
                    </text>
                  </svg>
                </div>

                <div className="att-donut-legend">
                  {donutSlices.map(slice => (
                    <div
                      key={slice.key}
                      className={`att-legend-row ${hoveredStatus === slice.key ? 'is-hovered' : ''}`}
                      onMouseEnter={() => setHoveredStatus(slice.key)}
                      onMouseLeave={() => setHoveredStatus(null)}
                    >
                      <div className="att-legend-top">
                        <span className="att-legend-name"><i style={{ background: slice.color }} />{slice.label}</span>
                        <span className="att-legend-val"><b>{slice.count}</b> <small>({slice.share}%)</small></span>
                      </div>
                      <div className="att-legend-bar"><i style={{ width: `${slice.share}%`, background: slice.color }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          <div className="att-report-charts">
            <section className="att-chart-card">
              <div className="att-chart-head">
                <div>
                  <h4>Batch-wise attendance comparison</h4>
                  <p>Click any batch bar to filter the report</p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setBatchSort(s => (s === 'desc' ? 'asc' : 'desc'))}
                >
                  {batchSort === 'desc' ? 'Highest first' : 'Lowest first'}
                </button>
              </div>
              <div className="att-bar-list">
                {batchStats.map(b => {
                  const isActive = selectedBatch === b.key;
                  const pW = b.total ? (b.counts.PRESENT / b.total) * 100 : 0;
                  const lW = b.total ? (b.counts.LATE / b.total) * 100 : 0;
                  const lvW = b.total ? (b.counts.LEAVE / b.total) * 100 : 0;
                  const aW = b.total ? (b.counts.ABSENT / b.total) * 100 : 0;
                  return (
                    <button
                      type="button"
                      key={b.key}
                      className={`att-batch-row-btn ${isActive ? 'is-selected' : ''}`}
                      onClick={() => setSelectedBatch(curr => (curr === b.key ? 'ALL' : b.key))}
                      title={`${b.name}: ${compactBatchStatusSummary(b.counts)} (${b.pct}%)`}
                    >
                      <div className="att-batch-row-head">
                        <div>
                          <strong>{b.name}</strong>
                          <small>{[b.departmentName, b.moduleName, `${b.sessionCount} session${b.sessionCount === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</small>
                        </div>
                        <span className={`att-rate-chip ${rateHealthClass(b.pct)}`}>{b.pct}%</span>
                      </div>
                      <div className="att-stacked-track" aria-hidden="true">
                        {pW > 0 && <i style={{ width: `${pW}%`, background: '#198754' }} />}
                        {lW > 0 && <i style={{ width: `${lW}%`, background: '#e59400' }} />}
                        {lvW > 0 && <i style={{ width: `${lvW}%`, background: '#2563eb' }} />}
                        {aW > 0 && <i style={{ width: `${aW}%`, background: '#dc3545' }} />}
                      </div>
                      <div className="att-batch-row-foot">
                        <span>{compactBatchStatusSummary(b.counts)}</span>
                        <span>{b.studentCount} student{b.studentCount === 1 ? '' : 's'} · {b.total} marks</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="att-chart-card">
              <div className="att-chart-head">
                <div>
                  <h4>{studentStats.length > 1 ? 'Department & student watchlist' : 'Department & recent session log'}</h4>
                  <p>{studentStats.length > 1 ? 'Departments and individual regularity against 75% target' : 'Your department overview and latest marked classes'}</p>
                </div>
                {studentStats.length > 1 && (
                  <div className="att-chart-switch" role="group" aria-label="Student watchlist filter">
                    <button type="button" className={studentFilterMode === 'all' ? 'is-active' : ''} onClick={() => setStudentFilterMode('all')}>All ({studentStats.length})</button>
                    <button type="button" className={studentFilterMode === 'risk' ? 'is-active' : ''} onClick={() => setStudentFilterMode('risk')}>Below 75% ({atRiskStudents.length})</button>
                  </div>
                )}
              </div>

              {deptStats.length > 0 && (
                <div className="att-dept-mini-grid">
                  {deptStats.map(d => (
                    <div key={d.name} className="att-dept-mini-card">
                      <div className="d-flex justify-content-between align-items-center gap-2">
                        <strong>{d.name}</strong>
                        <span className={`att-rate-chip ${rateHealthClass(d.pct)}`}>{d.pct}%</span>
                      </div>
                      <div className="att-dept-mini-bar"><i className={rateHealthClass(d.pct)} style={{ width: `${d.pct}%` }} /></div>
                      <small>{d.batchCount} batch{d.batchCount === 1 ? '' : 'es'} · {d.studentCount} student{d.studentCount === 1 ? '' : 's'} · {d.total} marks</small>
                    </div>
                  ))}
                </div>
              )}

              {studentStats.length > 1 ? (
                <div className="att-watchlist">
                  {visibleStudents.length === 0 ? (
                    <div className="att-watchlist-ok">All evaluated students are currently at or above 75% attendance.</div>
                  ) : (
                    visibleStudents.map(stu => (
                      <div key={stu.name} className="att-watch-row">
                        <div className="att-watch-info">
                          <strong>{stu.name}</strong>
                          <small>{stu.batchLabels.join(', ') || stu.departmentName} · {compactBatchStatusSummary(stu.counts)}</small>
                        </div>
                        <div className="att-watch-meter">
                          <div className="att-dept-mini-bar"><i className={rateHealthClass(stu.pct)} style={{ width: `${stu.pct}%` }} /></div>
                          <span className={`att-rate-chip ${rateHealthClass(stu.pct)}`}>{stu.pct}%</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="att-watchlist">
                  {recentMarks.map(rec => {
                    const meta = ATTENDANCE_META[rec.status] || { short: '?', label: rec.status, cls: '' };
                    return (
                      <div key={rec.id} className="att-watch-row">
                        <div className="att-watch-info">
                          <strong>{rec.batch_name || 'Class session'}{rec.module_name ? ` · ${rec.module_name}` : ''}</strong>
                          <small>{formatShortSessionDate(rec.session_date)}{rec.session_topic ? ` · ${rec.session_topic}` : ''}</small>
                        </div>
                        <span className={`att-status-badge ${meta.cls}`}>{meta.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function AttendanceCalendar({
  items,
  batches = [],
  sessions = [],
  userRole,
  updatingId,
  onUpdateStatus,
  onEditSession,
  onSelectSession,
  selectedSessionDetail,
  savingSessionFaculty,
  onSaveFacultyStatus,
  onClearSessionDetail,
  sessionFocusTarget,
}) {
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedFaculty, setSelectedFaculty] = useState('ALL');
  const [selectedBatch, setSelectedBatch] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const [collapsedDayBatches, setCollapsedDayBatches] = useState({});
  const todayIso = useTodayIso();
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);
  const prevTodayRef = useRef(todayIso);

  const {
    batchMetaByKey,
    departments,
    faculties,
    filteredBatchOptions,
    modules,
    students,
    filtered,
    plannedSessions,
    activeFilterCount,
  } = buildAttendanceFilterContext({
    items,
    batches,
    sessions,
    selectedDepartment,
    selectedFaculty,
    selectedBatch,
    selectedModule,
    selectedStudent,
  });

  useEffect(() => {
    if (selectedFaculty !== 'ALL' && !faculties.includes(selectedFaculty)) {
      setSelectedFaculty('ALL');
    }
    if (selectedBatch !== 'ALL' && !filteredBatchOptions.some(b => b.key === selectedBatch)) {
      setSelectedBatch('ALL');
    }
    if (selectedModule !== 'ALL' && !modules.includes(selectedModule)) {
      setSelectedModule('ALL');
    }
    if (selectedStudent !== 'ALL' && !students.includes(selectedStudent)) {
      setSelectedStudent('ALL');
    }
  }, [selectedDepartment, selectedFaculty, selectedBatch, selectedModule]);

  const focusDateParts = String(sessionFocusTarget?.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const [cursor, setCursor] = useState(() => (
    focusDateParts
      ? { year: Number(focusDateParts[1]), month: Number(focusDateParts[2]) }
      : { year: todayYear, month: todayMonth }
  ));
  const [selectedDate, setSelectedDate] = useState(() => (focusDateParts ? sessionFocusTarget.date : todayIso));
  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;
  const detailPanelRef = useRef(null);

  useEffect(() => {
    const parts = String(sessionFocusTarget?.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!parts) return;
    setCursor({ year: Number(parts[1]), month: Number(parts[2]) });
    setSelectedDate(sessionFocusTarget.date);
  }, [sessionFocusTarget?.key, sessionFocusTarget?.date]);

  useEffect(() => {
    if (!selectedSessionDetail?.id) return;
    const timer = setTimeout(() => {
      detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return () => clearTimeout(timer);
  }, [selectedSessionDetail?.id]);

  useEffect(() => {
    const previousToday = prevTodayRef.current;
    if (previousToday !== todayIso) {
      prevTodayRef.current = todayIso;
      if (!selectedDateRef.current || selectedDateRef.current === previousToday) {
        setCursor({ year: todayYear, month: todayMonth });
        setSelectedDate(todayIso);
      }
    }
  }, [todayIso, todayYear, todayMonth]);

  const monthPrefix = `${cursor.year}-${String(cursor.month).padStart(2, '0')}`;
  const monthItems = filtered.filter(item => String(item.session_date || '').startsWith(monthPrefix));
  const monthPlannedSessions = plannedSessions.filter(ses => String(ses.date || '').startsWith(monthPrefix));

  const byDate = {};
  for (const item of monthItems) {
    if (!item.session_date) continue;
    (byDate[item.session_date] ||= []).push(item);
  }
  const plannedByDate = {};
  for (const ses of monthPlannedSessions) {
    if (!ses.date) continue;
    (plannedByDate[ses.date] ||= []).push(ses);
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
          sessionIds: new Set(),
          records: [],
        });
      }
      const group = map.get(key);
      if (rec.session) group.sessionIds.add(rec.session);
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
    const nextYear = next.getFullYear();
    const nextMonth = next.getMonth() + 1;
    setCursor({ year: nextYear, month: nextMonth });
    setSelectedDate(nextYear === todayYear && nextMonth === todayMonth ? todayIso : '');
    onClearSessionDetail?.();
  }

  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);

  const selectedRecords = selectedDate ? (byDate[selectedDate] || []) : [];
  const selectedDayBatches = groupRecordsByBatch(selectedRecords);
  const selectedPlannedSessions = selectedDate ? [...(plannedByDate[selectedDate] || [])].sort((a, b) => String(a.starts_at || '').localeCompare(String(b.starts_at || ''))) : [];
  const isViewingCurrentMonth = cursor.year === todayYear && cursor.month === todayMonth;
  const plannedMonthCount = monthPlannedSessions.length;
  const selectedDateLabel = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' })
    : '';

  return <div className="att-calendar-wrap">
    <div className="att-calendar-controls">
      <div className="att-month-nav">
        <button type="button" className="att-nav-btn" aria-label="Previous month" onClick={() => shiftMonth(-1)}>&lsaquo;</button>
        <strong className="att-month-title">{monthTitle}</strong>
        <button type="button" className="att-nav-btn" aria-label="Next month" onClick={() => shiftMonth(1)}>&rsaquo;</button>
        <button
          type="button"
          className={`btn btn-sm att-today-btn ${isViewingCurrentMonth && selectedDate === todayIso ? 'is-current' : ''}`}
          onClick={() => { setCursor({ year: todayYear, month: todayMonth }); setSelectedDate(todayIso); onClearSessionDetail?.(); }}
        >
          Today
        </button>
      </div>
      <AttendanceFilterControl
        ariaLabel="Attendance calendar filters"
        title="Filter calendar"
        departments={departments}
        faculties={faculties}
        filteredBatchOptions={filteredBatchOptions}
        modules={modules}
        students={students}
        selectedDepartment={selectedDepartment}
        setSelectedDepartment={setSelectedDepartment}
        selectedFaculty={selectedFaculty}
        setSelectedFaculty={setSelectedFaculty}
        selectedBatch={selectedBatch}
        setSelectedBatch={setSelectedBatch}
        selectedModule={selectedModule}
        setSelectedModule={setSelectedModule}
        selectedStudent={selectedStudent}
        setSelectedStudent={setSelectedStudent}
        activeFilterCount={activeFilterCount}
      />
    </div>

    <div className="att-summary-strip">
      <span className="att-stat att-present"><i className="att-stat-dot" aria-hidden="true" />Present <b>{counts.PRESENT}</b></span>
      <span className="att-stat att-absent"><i className="att-stat-dot" aria-hidden="true" />Absent <b>{counts.ABSENT}</b></span>
      <span className="att-stat att-late"><i className="att-stat-dot" aria-hidden="true" />Late <b>{counts.LATE}</b></span>
      <span className="att-stat att-leave"><i className="att-stat-dot" aria-hidden="true" />Leave <b>{counts.LEAVE}</b></span>
      {plannedMonthCount > 0 && <span className="att-stat att-planned"><i className="att-stat-dot" aria-hidden="true" />Planned <b>{plannedMonthCount}</b></span>}
      <div className="att-stat att-rate">
        <span>Attendance</span>
        <strong>{totalMonth ? `${pct}%` : '-'}</strong>
        {totalMonth > 0 && <span className="att-rate-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, pct)}%` }} /></span>}
      </div>
    </div>

    <div className="att-calendar-shell">
      <div className="att-weekday-row" aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, i) => (
          <div className={`att-weekday ${i === 0 || i === 6 ? 'is-weekend' : ''}`} key={day}>{day}</div>
        ))}
      </div>
      <div className="att-calendar-grid" role="grid" aria-label={`Attendance calendar for ${monthTitle}`}>
        {cells.map((day, index) => {
          const isWeekend = index % 7 === 0 || index % 7 === 6;
          if (!day) return <div className={`att-day att-day-empty ${isWeekend ? 'is-weekend' : ''}`} key={`empty-${index}`} />;
          const dateIso = `${monthPrefix}-${String(day).padStart(2, '0')}`;
          const records = byDate[dateIso] || [];
          const daySummary = records.length ? summarizeAttendanceStatuses(records) : null;
          const dayBatches = groupRecordsByBatch(records);
          const dayPlanned = plannedByDate[dateIso] || [];
          const recordedBatchKeys = new Set(dayBatches.map(b => b.key));
          const tileItems = [
            ...dayBatches.map(batch => {
              const isLive = batch.records.some(r => r.session_window_state === 'ACTIVE');
              const firstTime = batch.records.find(r => r.session_starts_at);
              const timeText = firstTime?.session_starts_at
                ? `${String(firstTime.session_starts_at).slice(0, 5)}${firstTime.session_ends_at ? `–${String(firstTime.session_ends_at).slice(0, 5)}` : ''}`
                : '';
              return {
                key: `rec:${batch.key}`,
                name: batch.name,
                moduleName: batch.moduleName || '',
                timeText,
                tone: isLive ? 'att-live' : batchToneClass(batch.counts, batch.total),
                stat: isLive ? `Live · ${compactBatchStatusSummary(batch.counts)}` : compactBatchStatusSummary(batch.counts),
                isLive,
              };
            }),
            ...dayPlanned.map(ses => {
              const bKey = ses.batch != null ? `id:${ses.batch}` : `name:${ses.batch_name || 'Unassigned batch'}`;
              const meta = batchMetaByKey.get(bKey);
              const label = ses.batch_name || meta?.name || ses.topic || 'Session';
              const timeText = ses.starts_at
                ? `${String(ses.starts_at).slice(0, 5)}${ses.ends_at ? `–${String(ses.ends_at).slice(0, 5)}` : ''}`
                : '';
              return {
                key: `plan:${ses.id}`,
                name: label,
                moduleName: ses.module_name || meta?.moduleName || '',
                timeText,
                tone: 'att-planned',
                stat: `${String(ses.starts_at || '').slice(0, 5)} Planned`,
                isLive: false,
              };
            }),
          ];
          const totalBadgeCount = dayBatches.length + dayPlanned.filter(ses => !recordedBatchKeys.has(ses.batch != null ? `id:${ses.batch}` : `name:${ses.batch_name || 'Unassigned batch'}`)).length;
          const isToday = dateIso === todayIso;
          const isSelected = dateIso === selectedDate;
          const hasLive = tileItems.some(item => item.isLive);
          const colIdx = index % 7;
          const rowIdx = Math.floor(index / 7);
          const totalRows = Math.ceil(cells.length / 7);
          const popHClass = colIdx <= 1 ? 'pop-left' : colIdx >= 5 ? 'pop-right' : 'pop-center';
          const popVClass = rowIdx >= totalRows - 1 && totalRows > 1 ? 'pop-above' : 'pop-below';
          const hoverDateLabel = new Date(`${dateIso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
          const dayTooltip = tileItems.length
            ? `${hoverDateLabel}: ${tileItems.map(item => `${item.name} (${item.stat})`).join(', ')}`
            : dateIso;
          return (
            <button
              type="button"
              key={dateIso}
              className={`att-day ${(records.length || dayPlanned.length) ? 'has-records' : ''} ${tileItems.length ? 'has-batches' : ''} ${isWeekend ? 'is-weekend' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${hasLive ? 'has-live' : ''}`}
              onClick={() => { setSelectedDate(dateIso); onClearSessionDetail?.(); }}
              aria-label={dayTooltip}
              title={tileItems.length ? undefined : dateIso}
            >
              <div className="att-day-top">
                <span className="att-day-num">{day}</span>
                {totalBadgeCount > 0 && <span className="att-day-batch-count">{totalBadgeCount}</span>}
              </div>
              {tileItems.length > 0 && (
                <div className="att-day-batches">
                  {tileItems.slice(0, 2).map(chip => (
                    <div key={chip.key} className={`att-day-batch-chip ${chip.tone}`}>
                      <span className="att-day-batch-name">{chip.name}</span>
                      <span className="att-day-batch-stat">{chip.stat}</span>
                    </div>
                  ))}
                  {tileItems.length > 2 && (
                    <span className="att-pill att-more">+{tileItems.length - 2} more</span>
                  )}
                </div>
              )}
              {tileItems.length > 0 && (
                <div className={`att-day-hover-card ${popHClass} ${popVClass}`} aria-hidden="true">
                  <div className="att-hover-head">
                    <strong>{hoverDateLabel}</strong>
                    <span>{totalBadgeCount} batch{totalBadgeCount === 1 ? '' : 'es'}{daySummary && daySummary.total > 0 ? ` · ${daySummary.pct}%` : ''}</span>
                  </div>
                  <div className="att-hover-list">
                    {tileItems.map(chip => (
                      <div key={chip.key} className={`att-hover-item ${chip.tone}`}>
                        <div className="att-hover-item-main">
                          <span className="att-hover-item-name">{chip.name}</span>
                          {(chip.moduleName || chip.timeText) && (
                            <span className="att-hover-item-meta">
                              {[chip.moduleName, chip.timeText].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </div>
                        <span className="att-hover-item-stat">{chip.stat}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {daySummary && daySummary.total > 0 && (
                <div className="att-day-meter" aria-hidden="true">
                  <i style={{ width: `${daySummary.pct}%` }} className={daySummary.pct >= 75 ? 'is-good' : daySummary.pct >= 40 ? 'is-mid' : 'is-low'} />
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>

    {selectedDate && (
      <div key={selectedDate} className="att-day-details ses-tab-panel">
        <div className="att-day-details-head">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <strong>{selectedDateLabel}</strong>
            {selectedDate === todayIso && <span className="att-you-pill">Today</span>}
          </div>
          <span>
            {(selectedDayBatches.length || selectedPlannedSessions.length)
              ? [
                  selectedDayBatches.length ? `${selectedDayBatches.length} batch${selectedDayBatches.length === 1 ? '' : 'es'} · ${selectedRecords.length} record${selectedRecords.length === 1 ? '' : 's'}` : '',
                  selectedPlannedSessions.length ? `${selectedPlannedSessions.length} planned` : '',
                ].filter(Boolean).join(' · ')
              : 'No attendance sessions scheduled'}
          </span>
        </div>
        {selectedSessionDetail && (
          <div ref={detailPanelRef} id="attendance-session-detail-panel" className="att-session-detail-wrap">
            <SessionDetailsPanel
              detailState={selectedSessionDetail}
              userRole={userRole}
              updatingAttendanceId={updatingId}
              savingFaculty={savingSessionFaculty}
              onClose={onClearSessionDetail}
              onSaveFacultyStatus={onSaveFacultyStatus}
              onUpdateStudentAttendance={onUpdateStatus}
              onEditSession={onEditSession}
            />
          </div>
        )}
        {selectedDayBatches.length > 0 && (
          <div className="att-day-batch-list">
            {selectedDayBatches.map(batch => {
              const collapseKey = `${selectedDate}:${batch.key}`;
              const isCollapsed = Boolean(collapsedDayBatches[collapseKey]);
              const sessionList = Array.from(batch.sessions);
              return (
                <div className="att-batch-card" key={batch.key}>
                  <div
                    role="button"
                    tabIndex={0}
                    className="att-batch-head cm-collapse-btn"
                    aria-expanded={!isCollapsed}
                    onClick={() => setCollapsedDayBatches(prev => ({ ...prev, [collapseKey]: !prev[collapseKey] }))}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setCollapsedDayBatches(prev => ({ ...prev, [collapseKey]: !prev[collapseKey] }));
                      }
                    }}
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
                    <div className="att-batch-pills">
                      {Array.from(batch.sessionIds).length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary button-icon py-0 px-2"
                          onClick={e => {
                            e.stopPropagation();
                            onSelectSession?.(Array.from(batch.sessionIds)[0]);
                          }}
                        >
                          <AppIcon name="Sessions" size={12} />Session details
                        </button>
                      )}
                      <span className="enr-count-chip">{batch.total} student{batch.total === 1 ? '' : 's'}</span>
                      {['PRESENT', 'ABSENT', 'LATE', 'LEAVE'].map(st => {
                        if (!batch.counts[st]) return null;
                        const meta = ATTENDANCE_META[st];
                        return <span key={st} className={`att-pill ${meta.cls}`}>{meta.short}: {batch.counts[st]}</span>;
                      })}
                      <span className="att-pill att-more">{batch.pct}%</span>
                    </div>
                  </div>
                  {!isCollapsed && (
                    <div className="att-day-list cm-collapse-body">
                      {batch.records.map(rec => (
                        <div className={`att-day-item ${rec.is_own ? 'is-own-row' : ''}`} key={rec.id}>
                          <div className="d-flex align-items-center gap-2 att-day-item-main">
                            <span className="avatar avatar-student" style={{ width: 28, height: 28, fontSize: 11, flex: '0 0 28px' }}>
                              {(rec.student_name || 'S')[0]?.toUpperCase()}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div className="d-flex align-items-center gap-1 flex-wrap">
                                <strong className="text-break">{rec.student_name || 'Student'}</strong>
                                {rec.is_own && <span className="att-you-pill">You</span>}
                              </div>
                              {(rec.session_topic || rec.remarks || rec.session_starts_at) && (
                                <small className="text-break">
                                  {rec.session_starts_at ? `${String(rec.session_starts_at).slice(0, 5)}–${String(rec.session_ends_at || '').slice(0, 5)}` : ''}
                                  {rec.session_topic ? `${rec.session_starts_at ? ' · ' : ''}${rec.session_topic}` : ''}
                                  {rec.remarks ? ` · Note: ${rec.remarks}` : ''}
                                </small>
                              )}
                            </div>
                          </div>
                          <AttendanceStatusControl record={rec} userRole={userRole} readOnly />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {selectedPlannedSessions.length > 0 && (
          <div className={`att-day-batch-list ${selectedDayBatches.length > 0 ? 'mt-3' : ''}`}>
            {selectedPlannedSessions.map(ses => {
              const bKey = ses.batch != null ? `id:${ses.batch}` : `name:${ses.batch_name || 'Unassigned batch'}`;
              const meta = batchMetaByKey.get(bKey);
              const facNames = (ses.faculty_names && ses.faculty_names.length) ? ses.faculty_names : (meta?.facultyNames || []);
              const canEditSes = ['ADMIN', 'FACULTY'].includes(userRole);
              return (
                <div className="att-batch-card" key={`planned-${ses.id}`}>
                  <div className="att-batch-head" style={{ cursor: 'default' }}>
                    <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <strong style={{ fontSize: 13.5 }}>{ses.batch_name || meta?.name || `Batch #${ses.batch}`}</strong>
                        <span className="mod-assign-pill is-planned">◷ Planned</span>
                        {(ses.department_name || meta?.departmentName) && (ses.department_name || meta?.departmentName) !== 'Unassigned' && (
                          <span className="cm-subpill">{ses.department_name || meta?.departmentName}</span>
                        )}
                        {(ses.module_name || meta?.moduleName) && <span className="cm-subpill">{ses.module_name || meta?.moduleName}</span>}
                      </div>
                      <small className="muted d-block mt-1">
                        <strong>{ses.topic || 'Scheduled session'}</strong>
                        {' · '}
                        {String(ses.starts_at || '').slice(0, 5)}–{String(ses.ends_at || '').slice(0, 5)}
                        {facNames.length > 0 ? ` · Faculty: ${facNames.join(', ')}` : ''}
                        {ses.notes ? ` · ${ses.notes}` : ''}
                      </small>
                      {ses.remarks && <small className="ses-remark-line d-inline-block mt-1 text-break"><strong>Remark:</strong> {ses.remarks}</small>}
                      <small className="att-window-hint d-block mt-1">Future session — attendance cannot be marked until it starts.</small>
                    </div>
                    <div className="stu-actions flex-shrink-0">
                      <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onSelectSession?.(ses)}>
                        <AppIcon name="Sessions" size={13} />Details
                      </button>
                      {canEditSes && (
                        <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditSession?.(ses)}>
                          <AppIcon name="edit" size={13} />Edit session
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    )}
  </div>;
}

function AttendanceTableView({ items, batches = [], userRole, onSelectSession }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [studentFilter, setStudentFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [collapsedDepts, setCollapsedDepts] = useState({});
  const [collapsedBatches, setCollapsedBatches] = useState({});
  const filterWrapRef = useRef(null);
  const debouncedSearch = useDebouncedValue(search, 220);
  const q = debouncedSearch.trim().toLowerCase();

  useDismissOnOutsideClick(filterWrapRef, filterOpen, () => setFilterOpen(false));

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

  const allBatchesList = Array.from(batchGroupMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const allDepts = Array.from(new Set(allBatchesList.map(b => b.departmentName || 'Unassigned'))).sort();
  const deptBatchesList = deptFilter === 'ALL' ? allBatchesList : allBatchesList.filter(b => b.departmentName === deptFilter);
  const allFaculties = Array.from(new Set(deptBatchesList.flatMap(b => b.facultyNames || []).filter(Boolean))).sort();
  const filterBatchesList = facultyFilter === 'ALL'
    ? deptBatchesList
    : deptBatchesList.filter(b => (b.facultyNames || []).includes(facultyFilter));

  const matchesBatchScope = rec => {
    const key = getAttendanceBatchKey(rec);
    const grp = batchGroupMap.get(key);
    const recDept = rec.department_name || grp?.departmentName || 'Unassigned';
    const recFaculties = grp?.facultyNames || [];
    if (deptFilter !== 'ALL' && recDept !== deptFilter) return false;
    if (facultyFilter !== 'ALL' && !recFaculties.includes(facultyFilter)) return false;
    if (batchFilter !== 'ALL' && key !== batchFilter) return false;
    return true;
  };
  const batchScopedItems = (items || []).filter(matchesBatchScope);
  const activeBatchesForModules = batchFilter === 'ALL'
    ? filterBatchesList
    : filterBatchesList.filter(b => b.key === batchFilter);
  const allModules = Array.from(new Set([
    ...batchScopedItems.map(rec => rec.module_name),
    ...activeBatchesForModules.map(b => b.moduleName),
  ].filter(Boolean))).sort();
  const moduleScopedItems = moduleFilter === 'ALL'
    ? batchScopedItems
    : batchScopedItems.filter(rec => rec.module_name === moduleFilter);
  const allStudents = Array.from(new Set(moduleScopedItems.map(rec => rec.student_name).filter(Boolean))).sort();

  const matchesSearch = rec => {
    if (!q) return true;
    const hay = [
      rec.student_name,
      rec.module_name,
      rec.batch_name,
      rec.course_name,
      rec.department_name,
      rec.session_topic,
      rec.session_date,
    ];
    return hay.some(v => String(v || '').toLowerCase().includes(q));
  };
  const preStatusItems = moduleScopedItems.filter(rec => (studentFilter === 'ALL' || rec.student_name === studentFilter) && matchesSearch(rec));

  for (const rec of preStatusItems) {
    if (statusFilter !== 'ALL' && rec.status !== statusFilter) continue;
    const group = batchGroupMap.get(getAttendanceBatchKey(rec));
    if (group) group.records.push(rec);
  }

  useEffect(() => {
    if (facultyFilter !== 'ALL' && !allFaculties.includes(facultyFilter)) {
      setFacultyFilter('ALL');
    }
    if (batchFilter !== 'ALL' && !filterBatchesList.some(b => b.key === batchFilter)) {
      setBatchFilter('ALL');
    }
    if (moduleFilter !== 'ALL' && !allModules.includes(moduleFilter)) {
      setModuleFilter('ALL');
    }
    if (studentFilter !== 'ALL' && !allStudents.includes(studentFilter)) {
      setStudentFilter('ALL');
    }
  }, [deptFilter, facultyFilter, batchFilter, moduleFilter]);

  const statusCounts = {
    ALL: preStatusItems.length,
    PRESENT: preStatusItems.filter(r => r.status === 'PRESENT').length,
    ABSENT: preStatusItems.filter(r => r.status === 'ABSENT').length,
    LATE: preStatusItems.filter(r => r.status === 'LATE').length,
    LEAVE: preStatusItems.filter(r => r.status === 'LEAVE').length,
  };

  useEffect(() => {
    if (statusFilter !== 'ALL' && statusCounts[statusFilter] === 0) {
      setStatusFilter('ALL');
    }
  }, [deptFilter, facultyFilter, batchFilter, moduleFilter, studentFilter, q]);

  const visibleBatches = allBatchesList.filter(group => {
    if (deptFilter !== 'ALL' && group.departmentName !== deptFilter) return false;
    if (facultyFilter !== 'ALL' && !(group.facultyNames || []).includes(facultyFilter)) return false;
    if (batchFilter !== 'ALL' && group.key !== batchFilter) return false;
    if (moduleFilter !== 'ALL' && group.moduleName !== moduleFilter && group.records.length === 0) return false;
    if (studentFilter !== 'ALL') return group.records.length > 0;
    if (statusFilter !== 'ALL' || moduleFilter !== 'ALL' || q) {
      if (q && moduleFilter === 'ALL' && [group.name, group.moduleName, group.courseName, group.departmentName, ...(group.facultyNames || []), ...group.enrolledStudents].some(v => String(v || '').toLowerCase().includes(q))) {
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

  const activeFilterCount =
    (deptFilter !== 'ALL' ? 1 : 0) +
    (facultyFilter !== 'ALL' ? 1 : 0) +
    (batchFilter !== 'ALL' ? 1 : 0) +
    (moduleFilter !== 'ALL' ? 1 : 0) +
    (studentFilter !== 'ALL' ? 1 : 0) +
    (sortOrder !== 'desc' ? 1 : 0);

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      <div className="att-table-bar-left">
        <div className="search-input-wrap att-table-search">
          <AppIcon name="search" size={14} className="search-input-icon" />
          <input className="form-control form-control-sm" type="search" placeholder="Search batch, student, module..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <AnimatedTabs
          ariaLabel="Filter by attendance status"
          value={statusFilter}
          onChange={setStatusFilter}
          tabs={[['ALL', 'All'], ['PRESENT', 'Present'], ['ABSENT', 'Absent'], ['LATE', 'Late'], ['LEAVE', 'Leave']].map(([val, lbl]) => ({ value: val, label: lbl, count: statusCounts[val] }))}
        />
      </div>
      <div className="ses-filter-wrap" ref={filterWrapRef}>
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
                  onClick={() => { setDeptFilter('ALL'); setFacultyFilter('ALL'); setBatchFilter('ALL'); setModuleFilter('ALL'); setStudentFilter('ALL'); setSortOrder('desc'); }}
                >
                  Reset
                </button>
              )}
            </div>
            {allDepts.length > 0 && (
              <div className="mb-2">
                <label className="form-label mb-1">Department</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter attendance by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
                  <option value="ALL">All departments ({allDepts.length})</option>
                  {allDepts.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {allFaculties.length > 0 && (
              <div className="mb-2">
                <label className="form-label mb-1">Faculty</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter attendance by faculty" value={facultyFilter} onChange={e => setFacultyFilter(e.target.value)}>
                  <option value="ALL">All faculty ({allFaculties.length})</option>
                  {allFaculties.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {filterBatchesList.length > 0 && (
              <div className="mb-2">
                <label className="form-label mb-1">Batch</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter attendance by batch" value={batchFilter} onChange={e => setBatchFilter(e.target.value)}>
                  <option value="ALL">All batches ({filterBatchesList.length})</option>
                  {filterBatchesList.map(b => <option key={b.key} value={b.key}>{b.name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {allModules.length > 0 && (
              <div className="mb-2">
                <label className="form-label mb-1">Module</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter attendance by module" value={moduleFilter} onChange={e => setModuleFilter(e.target.value)}>
                  <option value="ALL">All modules ({allModules.length})</option>
                  {allModules.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {allStudents.length > 0 && (
              <div className="mb-2">
                <label className="form-label mb-1">Student</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter attendance by student" value={studentFilter} onChange={e => setStudentFilter(e.target.value)}>
                  <option value="ALL">All students ({allStudents.length})</option>
                  {allStudents.map(name => <option key={name} value={name}>{name}</option>)}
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
      <div key={statusFilter} className="empty-state ses-tab-panel"><span className="empty-state-icon"><AppIcon name="search" size={22} /></span><strong>No matching batch attendance</strong><small>Try a different search or filter.</small></div>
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
                          sessionId: rec.session || null,
                          date: rec.session_date || '',
                          startsAt: rec.session_starts_at ? String(rec.session_starts_at).slice(0, 5) : '',
                          endsAt: rec.session_ends_at ? String(rec.session_ends_at).slice(0, 5) : '',
                          topic: rec.session_topic || '',
                        });
                      } else if (rec.session && !sessionMap.get(sesKey).sessionId) {
                        sessionMap.get(sesKey).sessionId = rec.session;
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
                              {batch.batchStatus && (() => {
                                const bMeta = getBatchStatusMeta(batch.batchStatus);
                                return (
                                  <span className={`mod-assign-pill ${bMeta.cls}`} style={{ fontSize: 10 }}>
                                    {bMeta.icon} {bMeta.label}
                                  </span>
                                );
                              })()}
                              {batch.courseName && <span className="cm-subpill">{batch.courseName}</span>}
                              {batch.moduleName && <span className="cm-subpill">{batch.moduleName}</span>}
                            </div>
                            <small className="muted d-block mt-1">
                              {batch.facultyNames.length > 0 ? `Faculty: ${batch.facultyNames.join(', ')} · ` : ''}
                              {studentNames.length || batch.enrolledStudents.length} student{(studentNames.length || batch.enrolledStudents.length) === 1 ? '' : 's'} · {sessions.length} session{sessions.length === 1 ? '' : 's'}
                            </small>
                          </div>
                          <div className="att-batch-pills">
                            {['PRESENT', 'ABSENT', 'LATE', 'LEAVE'].map(st => {
                              if (!counts[st]) return null;
                              const meta = ATTENDANCE_META[st];
                              return <span key={st} className={`att-pill ${meta.cls}`}>{meta.short}: {counts[st]}</span>;
                            })}
                            {total > 0 && <span className="att-stat att-rate" style={{ padding: '3px 9px', fontSize: 11 }}>{pct}%</span>}
                          </div>
                        </button>

                        {!isBatchCollapsed && (
                          <div className="att-batch-body cm-collapse-body">
                            {sessions.length > 0 ? (
                              <div className="table-responsive">
                                <table className="table align-middle att-matrix-table mb-0">
                                  <thead>
                                    <tr>
                                      <th className="att-sticky-col">{`Students (${studentNames.length})`}</th>
                                      <th>Attendance</th>
                                      {sessions.map(ses => (
                                        <th key={ses.key} title={[formatRecordValue('date', ses.date), ses.startsAt ? `${ses.startsAt}–${ses.endsAt}` : '', ses.topic].filter(Boolean).join(' · ')}>
                                          <div className="att-ses-col-head">
                                            <div className="d-flex align-items-center justify-content-between gap-2">
                                              <span>{formatShortSessionDate(ses.date)}</span>
                                              {ses.startsAt && <small>{ses.startsAt}</small>}
                                            </div>
                                            {ses.topic && <small className="att-ses-col-topic">{ses.topic}</small>}
                                            {ses.sessionId && (
                                              <button
                                                type="button"
                                                className="att-ses-link-btn"
                                                onClick={() => onSelectSession?.({ id: ses.sessionId, date: ses.date })}
                                                title={`Open session details & mark attendance for ${formatShortSessionDate(ses.date)}`}
                                              >
                                                <AppIcon name="Sessions" size={11} />
                                                Session details
                                              </button>
                                            )}
                                          </div>
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {studentNames.map(studentName => {
                                      const stRecords = studentRecordsMap.get(studentName) || [];
                                      const stSummary = summarizeAttendanceStatuses(stRecords);
                                      const isOwnRow = stRecords.some(r => r.is_own);
                                      return (
                                        <tr key={studentName} className={isOwnRow ? 'is-own-row' : undefined}>
                                          <td className="att-sticky-col">
                                            <div className="d-flex align-items-center gap-2">
                                              <span className="avatar avatar-student" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>
                                                {studentName[0]?.toUpperCase() || 'S'}
                                              </span>
                                              <strong>{studentName}</strong>
                                              {isOwnRow && <span className="att-you-pill">You</span>}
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
                                            return (
                                              <td key={ses.key}>
                                                <AttendanceStatusControl record={rec} userRole={userRole} readOnly />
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

function CourseModulesView({ modules, packages, courses, isAdmin, onEditModule, onDeleteModule, onEditPackage, onDeletePackage }) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const filterWrapRef = useRef(null);
  const debouncedSearch = useDebouncedValue(search, 220);
  const q = debouncedSearch.trim().toLowerCase();
  const courseMap = new Map();

  useDismissOnOutsideClick(filterWrapRef, filterOpen, () => setFilterOpen(false));

  for (const c of courses || []) {
    courseMap.set(c.id, { id: c.id, name: c.name, department: c.department_name || 'Unassigned', standard_fee: c.standard_fee, modules: [], packages: [] });
  }
  for (const m of modules || []) {
    if (!courseMap.has(m.course)) {
      courseMap.set(m.course, { id: m.course, name: m.course_name || 'Course', department: m.department_name || 'Unassigned', modules: [], packages: [] });
    }
    courseMap.get(m.course).modules.push(m);
  }
  for (const p of packages || []) {
    const pkgCourseIds = Array.isArray(p.courses) && p.courses.length ? p.courses : [p.course];
    for (const cid of pkgCourseIds) {
      if (!courseMap.has(cid)) {
        courseMap.set(cid, { id: cid, name: p.course_name || 'Course', department: 'Unassigned', modules: [], packages: [] });
      }
      courseMap.get(cid).packages.push(p);
    }
  }

  const allGroups = Array.from(courseMap.values()).filter(g => g.modules.length > 0 || g.packages.length > 0);
  const allDepts = Array.from(new Set(allGroups.map(g => g.department || 'Unassigned'))).sort();
  const deptGroups = deptFilter === 'ALL' ? allGroups : allGroups.filter(g => (g.department || 'Unassigned') === deptFilter);
  const visibleGroups = (courseFilter === 'ALL' ? deptGroups : deptGroups.filter(g => String(g.id) === String(courseFilter)))
    .filter(g => {
      if (!q) return true;
      return [
        g.name,
        g.department,
        ...g.modules.map(m => m.name),
        ...g.packages.map(p => p.name),
      ].some(val => String(val || '').toLowerCase().includes(q));
    });
  const activeFilterCount = (deptFilter !== 'ALL' ? 1 : 0) + (courseFilter !== 'ALL' ? 1 : 0);

  if (!allGroups.length) {
    return <div className="empty-state"><span className="empty-state-icon"><AppIcon name="Modules" size={22} /></span><strong>No course modules yet</strong><small>Add modules or packages to a course to see them here.</small></div>;
  }

  return <div className="cm-wrap">
    <div className="enr-top-bar">
      <input
        className="form-control form-control-sm"
        style={{ maxWidth: 280 }}
        type="search"
        placeholder="Search course, module, package..."
        value={search}
        onChange={e => setSearch(e.target.value)}
      />
      <div className="ses-filter-wrap" ref={filterWrapRef}>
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
          <div className="ses-filter-popover" role="region" aria-label="Modules and packages filters">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <strong style={{ fontSize: 13 }}>Filter modules</strong>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none"
                  onClick={() => { setDeptFilter('ALL'); setCourseFilter('ALL'); }}
                >
                  Reset
                </button>
              )}
            </div>
            {allDepts.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Department</label>
                <ThemedSelect
                  className="form-select form-select-sm"
                  aria-label="Filter modules by department"
                  value={deptFilter}
                  onChange={e => {
                    const nextDept = e.target.value;
                    setDeptFilter(nextDept);
                    if (courseFilter !== 'ALL') {
                      const stillValid = allGroups.some(g => String(g.id) === String(courseFilter) && (nextDept === 'ALL' || (g.department || 'Unassigned') === nextDept));
                      if (!stillValid) setCourseFilter('ALL');
                    }
                  }}
                >
                  <option value="ALL">All departments ({allDepts.length})</option>
                  {allDepts.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            <div>
              <label className="form-label mb-1">Course</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by course" value={courseFilter} onChange={e => setCourseFilter(e.target.value)}>
                <option value="ALL">All courses ({deptGroups.length})</option>
                {deptGroups.map(g => <option key={g.id} value={g.id}>{deptFilter === 'ALL' ? `${g.department} | ${g.name}` : g.name}</option>)}
              </ThemedSelect>
            </div>
          </div>
        )}
      </div>
    </div>
    {visibleGroups.length === 0 ? (
      <div className="empty-state"><span className="empty-state-icon"><AppIcon name="Modules" size={22} /></span><strong>No matching courses or modules</strong><small>Try a different search or filter.</small></div>
    ) : (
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
                  {Number(group.standard_fee || 0) > 0 && <span className="cm-subpill">Course fee {formatINR(group.standard_fee)}</span>}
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
                            <span className="cm-subpill">{pkg.is_default ? `Course fee · ${formatINR(pkg.effective_fee ?? group.standard_fee)}` : formatINR(pkg.effective_fee ?? pkg.fee)}</span>
                            {(pkg.course_names || []).length > 1 && <span className="cm-subpill">{pkg.course_names.join(' + ')}</span>}
                            {pkg.is_default && <span className="role-badge role-badge-faculty">Default</span>}
                          </div>
                          <div className="cm-pkg-mods">
                            {(pkg.module_names || []).length
                              ? pkg.module_names.map((mName, idx) => <span className="cm-subpill" key={`${pkg.id}-${idx}`}>{mName}</span>)
                              : <small className="muted">No modules linked</small>}
                          </div>
                        </div>
                        {isAdmin && (
                          <div className="d-flex gap-2 flex-wrap">
                            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditPackage(pkg)}><AppIcon name="edit" size={14} />Edit</button>
                            <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeletePackage(pkg)}><AppIcon name="trash" size={14} />Delete</button>
                          </div>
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
    )}
  </div>;
}

function SessionsView({ items, canManage, onSelectSession, onEditSession, onDeleteSession, batchFilter = 'ALL', onBatchFilterChange }) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const filterWrapRef = useRef(null);
  const calWrapRef = useRef(null);
  const todayIso = useTodayIso();
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);
  const [dateFilterMode, setDateFilterMode] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('');
  const [calendarCursor, setCalendarCursor] = useState(() => ({ year: todayYear, month: todayMonth }));

  useDismissOnOutsideClick(filterWrapRef, filterOpen, () => setFilterOpen(false));
  useDismissOnOutsideClick(calWrapRef, calendarOpen, () => setCalendarOpen(false));

  const getSessionFaculty = s => ((s.faculty_names && s.faculty_names.length) ? s.faculty_names : ['Unassigned faculty']);
  const allDeptsSet = new Set();
  for (const s of items || []) {
    allDeptsSet.add(s.department_name || 'Unassigned');
  }
  const deptNames = Array.from(allDeptsSet).sort();
  const deptFilteredItems = deptFilter === 'ALL' ? (items || []) : (items || []).filter(s => (s.department_name || 'Unassigned') === deptFilter);

  const scopedBatchesMap = new Map();
  for (const s of deptFilteredItems) {
    if (s.batch && !scopedBatchesMap.has(String(s.batch))) {
      scopedBatchesMap.set(String(s.batch), s.batch_name || `Batch #${s.batch}`);
    }
  }
  const batchOptions = Array.from(scopedBatchesMap.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  const batchFilteredItems = batchFilter === 'ALL' ? deptFilteredItems : deptFilteredItems.filter(s => String(s.batch) === String(batchFilter));

  const scopedFacultySet = new Set();
  for (const session of batchFilteredItems) {
    getSessionFaculty(session).forEach(n => scopedFacultySet.add(n));
  }
  const facultyNames = Array.from(scopedFacultySet).sort();
  const facultyFilteredItems = facultyFilter === 'ALL' ? batchFilteredItems : batchFilteredItems.filter(s => getSessionFaculty(s).includes(facultyFilter));

  const cursorPrefix = `${calendarCursor.year}-${String(calendarCursor.month).padStart(2, '0')}`;
  const sessionCountByDate = {};
  for (const s of facultyFilteredItems) {
    const d = String(s.date || '');
    if (d) sessionCountByDate[d] = (sessionCountByDate[d] || 0) + 1;
  }

  const dateFilteredItems = facultyFilteredItems.filter(s => {
    const d = String(s.date || '');
    if (dateFilterMode === 'DAY' && selectedDate) return d === selectedDate;
    if (dateFilterMode === 'MONTH') return d.startsWith(cursorPrefix);
    return true;
  });

  const ongoingItems = dateFilteredItems.filter(s => getSessionStatusMeta(s).key !== 'COMPLETED');
  const completedItems = dateFilteredItems.filter(s => getSessionStatusMeta(s).key === 'COMPLETED');
  const [activeTab, setActiveTab] = useState('all');

  useEffect(() => {
    if (activeTab === 'ongoing' && ongoingItems.length === 0 && completedItems.length > 0) setActiveTab('completed');
    else if (activeTab === 'completed' && completedItems.length === 0 && ongoingItems.length > 0) setActiveTab('ongoing');
  }, [items?.length, activeTab, deptFilter, batchFilter, facultyFilter, dateFilterMode, selectedDate, calendarCursor.year, calendarCursor.month]);

  function handleDeptFilterChange(nextDept) {
    setDeptFilter(nextDept);
    const nextDeptItems = nextDept === 'ALL' ? (items || []) : (items || []).filter(s => (s.department_name || 'Unassigned') === nextDept);
    let nextBatch = batchFilter;
    if (nextBatch !== 'ALL' && !nextDeptItems.some(s => String(s.batch) === String(nextBatch))) {
      nextBatch = 'ALL';
      onBatchFilterChange?.('ALL');
    }
    const nextBatchItems = nextBatch === 'ALL' ? nextDeptItems : nextDeptItems.filter(s => String(s.batch) === String(nextBatch));
    if (facultyFilter !== 'ALL' && !nextBatchItems.some(s => getSessionFaculty(s).includes(facultyFilter))) {
      setFacultyFilter('ALL');
    }
  }

  function handleBatchFilterChange(nextBatch) {
    onBatchFilterChange?.(nextBatch);
    const nextBatchItems = nextBatch === 'ALL' ? deptFilteredItems : deptFilteredItems.filter(s => String(s.batch) === String(nextBatch));
    if (facultyFilter !== 'ALL' && !nextBatchItems.some(s => getSessionFaculty(s).includes(facultyFilter))) {
      setFacultyFilter('ALL');
    }
  }

  function shiftCalendarMonth(delta) {
    const next = new Date(calendarCursor.year, calendarCursor.month - 1 + delta, 1);
    setCalendarCursor({ year: next.getFullYear(), month: next.getMonth() + 1 });
  }

  function buildBatchHierarchy(list) {
    const deptMap = new Map();
    for (const session of list) {
      const deptName = session.department_name || 'Unassigned';
      const names = getSessionFaculty(session);
      const bKey = String(session.batch || 'unassigned');
      const bName = session.batch_name || (session.batch ? `Batch #${session.batch}` : 'Unassigned batch');
      if (!deptMap.has(deptName)) deptMap.set(deptName, new Map());
      const batchMap = deptMap.get(deptName);
      if (!batchMap.has(bKey)) {
        batchMap.set(bKey, {
          key: bKey,
          name: bName,
          moduleName: session.module_name || '',
          courseName: session.course_name || '',
          facultySet: new Set(),
          sessions: [],
        });
      }
      const group = batchMap.get(bKey);
      if (!group.moduleName && session.module_name) group.moduleName = session.module_name;
      if (!group.courseName && session.course_name) group.courseName = session.course_name;
      for (const facName of names) {
        if (facName !== 'Unassigned faculty') group.facultySet.add(facName);
      }
      group.sessions.push(session);
    }
    return deptMap;
  }

  const ALL_SESSION_STATUS_ORDER = { PLANNED: 0, ONGOING: 1, COMPLETED: 2 };
  const compareSessions = (a, b) => {
    if (activeTab === 'all' && sortOrder === 'desc') {
      const rankDiff = (ALL_SESSION_STATUS_ORDER[getSessionStatusMeta(a).key] ?? 2)
        - (ALL_SESSION_STATUS_ORDER[getSessionStatusMeta(b).key] ?? 2);
      if (rankDiff !== 0) return rankDiff;
    }
    const cmp = String(a.date || '').localeCompare(String(b.date || ''))
      || String(a.starts_at || '').localeCompare(String(b.starts_at || ''))
      || (Number(a.id || 0) - Number(b.id || 0));
    return sortOrder === 'asc' ? cmp : -cmp;
  };

  const currentList = activeTab === 'all'
    ? dateFilteredItems
    : activeTab === 'ongoing'
      ? ongoingItems
      : completedItems;
  const deptMap = buildBatchHierarchy(currentList);
  const bucketDepts = Array.from(deptMap.keys()).sort();
  const activeFilterCount = (deptFilter !== 'ALL' ? 1 : 0) + (batchFilter !== 'ALL' ? 1 : 0) + (facultyFilter !== 'ALL' ? 1 : 0) + (sortOrder !== 'desc' ? 1 : 0);

  const calendarTitle = new Date(calendarCursor.year, calendarCursor.month - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const firstWeekday = new Date(calendarCursor.year, calendarCursor.month - 1, 1).getDay();
  const daysInMonth = new Date(calendarCursor.year, calendarCursor.month, 0).getDate();
  const calCells = [];
  for (let i = 0; i < firstWeekday; i++) calCells.push(null);
  for (let day = 1; day <= daysInMonth; day++) calCells.push(day);
  while (calCells.length % 7 !== 0) calCells.push(null);

  const calendarButtonLabel = dateFilterMode === 'DAY' && selectedDate
    ? formatShortSessionDate(selectedDate)
    : dateFilterMode === 'MONTH'
      ? new Date(calendarCursor.year, calendarCursor.month - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' })
      : 'All dates';

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      <AnimatedTabs
        ariaLabel="Session status"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          { value: 'all', label: 'All sessions', count: dateFilteredItems.length },
          { value: 'ongoing', label: 'Ongoing', count: ongoingItems.length },
          { value: 'completed', label: 'Completed', count: completedItems.length },
        ]}
      />
      <div className="ses-toolbar-actions">
        <div className="ses-filter-wrap" ref={calWrapRef}>
          <button
            type="button"
            className={`btn btn-sm ${dateFilterMode !== 'ALL' ? 'btn-outline-primary' : 'btn-outline-secondary'} button-icon`}
            aria-expanded={calendarOpen}
            onClick={() => { setCalendarOpen(open => !open); setFilterOpen(false); }}
          >
            <AppIcon name="calendar" size={14} />
            {calendarButtonLabel}
          </button>
          {calendarOpen && (
            <div className="ses-filter-popover ses-cal-popover" role="region" aria-label="Calendar session filter">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <strong style={{ fontSize: 13 }}>Calendar filter</strong>
                {dateFilterMode !== 'ALL' && (
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-decoration-none"
                    onClick={() => { setDateFilterMode('ALL'); setSelectedDate(''); }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="d-flex gap-1 mb-2 flex-wrap">
                <button
                  type="button"
                  className={`btn btn-sm flex-fill ${dateFilterMode === 'ALL' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => { setDateFilterMode('ALL'); setSelectedDate(''); setCalendarOpen(false); }}
                >
                  All dates
                </button>
                <button
                  type="button"
                  className={`btn btn-sm flex-fill ${dateFilterMode === 'MONTH' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => { setDateFilterMode('MONTH'); setSelectedDate(''); }}
                >
                  Selected month
                </button>
                <button
                  type="button"
                  className={`btn btn-sm flex-fill ${dateFilterMode === 'DAY' && selectedDate === todayIso ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => { setCalendarCursor({ year: todayYear, month: todayMonth }); setSelectedDate(todayIso); setDateFilterMode('DAY'); setCalendarOpen(false); }}
                >
                  Today
                </button>
              </div>
              <div className="ses-cal-head">
                <button type="button" className="btn btn-sm btn-outline-secondary ses-cal-nav" aria-label="Previous calendar month" onClick={() => shiftCalendarMonth(-1)}>&lsaquo;</button>
                <strong>{calendarTitle}</strong>
                <button type="button" className="btn btn-sm btn-outline-secondary ses-cal-nav" aria-label="Next calendar month" onClick={() => shiftCalendarMonth(1)}>&rsaquo;</button>
              </div>
              <div className="ses-cal-grid" role="grid" aria-label={`Filter sessions by date (${calendarTitle})`}>
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(lbl => (
                  <span key={lbl} className="ses-cal-weekday">{lbl}</span>
                ))}
                {calCells.map((day, idx) => {
                  if (!day) return <span key={`pad-${idx}`} className="ses-cal-pad" aria-hidden="true" />;
                  const dateIso = `${calendarCursor.year}-${String(calendarCursor.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const dayCount = sessionCountByDate[dateIso] || 0;
                  const isSelected = dateFilterMode === 'DAY' && selectedDate === dateIso;
                  const isToday = dateIso === todayIso;
                  return (
                    <button
                      key={dateIso}
                      type="button"
                      className={`ses-cal-day ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${dayCount > 0 ? 'has-sessions' : ''}`}
                      aria-label={`${dateIso}${dayCount ? `, ${dayCount} session${dayCount === 1 ? '' : 's'}` : ''}`}
                      aria-pressed={isSelected}
                      title={dayCount ? `${dayCount} session${dayCount === 1 ? '' : 's'}` : dateIso}
                      onClick={() => {
                        if (isSelected) {
                          setDateFilterMode('ALL');
                          setSelectedDate('');
                        } else {
                          setSelectedDate(dateIso);
                          setDateFilterMode('DAY');
                          setCalendarOpen(false);
                        }
                      }}
                    >
                      <span>{day}</span>
                      {dayCount > 0 && <i className="ses-cal-dot" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <div className="ses-filter-wrap" ref={filterWrapRef}>
          <button
            type="button"
            className={`btn btn-sm ${activeFilterCount ? 'btn-outline-primary' : 'btn-outline-secondary'} button-icon`}
            aria-expanded={filterOpen}
            onClick={() => { setFilterOpen(open => !open); setCalendarOpen(false); }}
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
                    onClick={() => { setDeptFilter('ALL'); onBatchFilterChange?.('ALL'); setFacultyFilter('ALL'); setSortOrder('desc'); }}
                  >
                    Reset
                  </button>
                )}
              </div>
              {deptNames.length > 1 && (
                <div className="mb-2">
                  <label className="form-label mb-1">Department</label>
                  <ThemedSelect className="form-select form-select-sm" aria-label="Filter by department" value={deptFilter} onChange={e => handleDeptFilterChange(e.target.value)}>
                    <option value="ALL">All departments ({deptNames.length})</option>
                    {deptNames.map(name => <option key={name} value={name}>{name}</option>)}
                  </ThemedSelect>
                </div>
              )}
              {batchOptions.length > 0 && (
                <div className="mb-2">
                  <label className="form-label mb-1">Batch</label>
                  <ThemedSelect className="form-select form-select-sm" aria-label="Filter by batch" value={batchFilter} onChange={e => handleBatchFilterChange(e.target.value)}>
                    <option value="ALL">All batches ({batchOptions.length})</option>
                    {batchOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                  </ThemedSelect>
                </div>
              )}
              {facultyNames.length > 0 && (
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
                  <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'desc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('desc')}>Newest first ↓</button>
                  <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'asc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('asc')}>Oldest first ↑</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>

    {bucketDepts.length === 0 ? (
      <div key={`${activeTab}-${dateFilterMode}-${selectedDate}`} className="empty-state ses-tab-panel">
        <span className="empty-state-icon"><AppIcon name="Sessions" size={22} /></span>
        <strong>No {activeTab === 'all' ? 'sessions' : `${activeTab} sessions`}{dateFilterMode !== 'ALL' ? ` for ${calendarButtonLabel}` : ''}</strong>
        <small>{dateFilterMode !== 'ALL' ? 'Try another calendar date or show all dates.' : activeTab === 'all' ? 'All batch sessions (planned, ongoing, and completed) will appear here.' : activeTab === 'ongoing' ? 'Sessions scheduled for today or future dates will appear here.' : 'Past sessions will appear here.'}</small>
        {dateFilterMode !== 'ALL' && (
          <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={() => { setDateFilterMode('ALL'); setSelectedDate(''); }}>
            Show all dates
          </button>
        )}
      </div>
    ) : (
      <div key={`${activeTab}-${sortOrder}-${dateFilterMode}-${selectedDate}`} className="ses-faculty-list ses-tab-panel">
        {bucketDepts.map(deptName => {
          const batchMap = deptMap.get(deptName);
          const deptBatches = Array.from(batchMap.values())
            .map(group => {
              const sortedSessions = [...group.sessions].sort(compareSessions);
              return { ...group, sessions: sortedSessions };
            })
            .sort((a, b) => {
              const leadA = a.sessions[0];
              const leadB = b.sessions[0];
              const dateCmp = String(leadA?.date || '').localeCompare(String(leadB?.date || ''))
                || String(leadA?.starts_at || '').localeCompare(String(leadB?.starts_at || ''));
              const ordered = sortOrder === 'asc' ? dateCmp : -dateCmp;
              return ordered || a.name.localeCompare(b.name);
            });
          const deptTotal = deptBatches.reduce((sum, g) => sum + g.sessions.length, 0);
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
                            <small className="muted">{group.sessions.length} session{group.sessions.length === 1 ? '' : 's'}</small>
                          </div>
                          <span className={`cm-chevron ${batchCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                        </button>

                        {!batchCollapsed && (
                          <div className="ses-items mt-2">
                            {group.sessions.map(ses => (
                              <div
                                className="ses-item batch-clickable-row"
                                key={ses.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => onSelectSession?.(ses)}
                                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectSession?.(ses); } }}
                                title="Click to view session details, attendance & faculty status"
                              >
                                <div className="ses-item-main" style={{ minWidth: 0, width: '100%' }}>
                                  <div className="d-flex align-items-start justify-content-between gap-2 flex-wrap">
                                    <div className="d-flex align-items-center gap-2 flex-wrap" style={{ minWidth: 0, flex: '1 1 180px' }}>
                                      <strong className="text-break">{ses.topic || 'No topic recorded'}</strong>
                                      {(() => {
                                        const sMeta = getSessionStatusMeta(ses);
                                        return <span className={`mod-assign-pill ${sMeta.cls}`}>{sMeta.icon} {sMeta.label}</span>;
                                      })()}
                                      {ses.faculty_status === 'ABSENT' && (
                                        <span className="mod-assign-pill is-due">
                                          Faculty absent{ses.alternate_faculty_name ? ` · Alt: ${ses.alternate_faculty_name}` : ''}
                                        </span>
                                      )}
                                      {ses.module_name && <span className="cm-subpill">{ses.module_name}</span>}
                                    </div>
                                    <span className="ses-time">{formatRecordValue('date', ses.date)} · {String(ses.starts_at || '').slice(0, 5)}–{String(ses.ends_at || '').slice(0, 5)}</span>
                                  </div>
                                  <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mt-2">
                                    <div className="d-flex flex-column gap-1" style={{ minWidth: 0, flex: '1 1 180px' }}>
                                      <small className="muted text-break">
                                        {ses.faculty_status === 'ABSENT'
                                          ? `Faculty absent${ses.alternate_faculty_name ? ` · Covered by ${ses.alternate_faculty_name}` : ' · No alternate assigned'}`
                                          : ((ses.faculty_names && ses.faculty_names.length) ? `Faculty: ${ses.faculty_names.join(', ')}` : 'Unassigned faculty')}
                                        {ses.notes ? ` · ${ses.notes}` : ''}
                                      </small>
                                      {ses.remarks && <small className="ses-remark-line text-break"><strong>Remark:</strong> {ses.remarks}</small>}
                                    </div>
                                    <div className="stu-actions" onClick={e => e.stopPropagation()}>
                                      <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onSelectSession?.(ses)}>
                                        <AppIcon name="Sessions" size={13} />Details
                                      </button>
                                      {canManage && (
                                        <>
                                          <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditSession(ses)}><AppIcon name="edit" size={13} />Edit</button>
                                          <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteSession(ses)}><AppIcon name="trash" size={13} />Delete</button>
                                        </>
                                      )}
                                    </div>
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
            </article>
          );
        })}
      </div>
    )}
  </div>;
}

function SessionDetailsPanel({
  detailState,
  userRole,
  updatingAttendanceId,
  savingFaculty,
  onClose,
  onSaveFacultyStatus,
  onUpdateStudentAttendance,
  onEditSession,
}) {
  const data = detailState?.data || null;
  const ses = data?.session || null;
  const attendanceRows = Array.isArray(data?.attendance) ? data.attendance : [];
  const availableAlternates = Array.isArray(data?.available_alternate_faculty) ? data.available_alternate_faculty : [];
  const perms = data?.permissions || {};
  const summary = data?.summary || { total: 0, present: 0, absent: 0, late: 0, leave: 0 };

  const [facultyDraftStatus, setFacultyDraftStatus] = useState(ses?.faculty_status || 'PRESENT');
  const [alternateDraftId, setAlternateDraftId] = useState(ses?.alternate_faculty ? String(ses.alternate_faculty) : '');
  const [rosterFilter, setRosterFilter] = useState('ALL');

  useEffect(() => {
    setFacultyDraftStatus(ses?.faculty_status || 'PRESENT');
    setAlternateDraftId(ses?.alternate_faculty ? String(ses.alternate_faculty) : '');
    setRosterFilter('ALL');
  }, [ses?.id, ses?.faculty_status, ses?.alternate_faculty]);

  if (!detailState) return null;

  const sMeta = ses ? getSessionStatusMeta(ses) : null;
  const regularFacultyLabel = ses?.faculty_names?.length ? ses.faculty_names.join(', ') : 'Unassigned faculty';
  const filteredRoster = rosterFilter === 'ALL'
    ? attendanceRows
    : attendanceRows.filter(row => row.status === rosterFilter);
  const canEditSessionMeta = ['ADMIN', 'FACULTY'].includes(userRole);
  const isStudent = userRole === 'STUDENT';

  return (
    <section className="att-session-detail-card ses-tab-panel" aria-labelledby="session-detail-title">
      <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow">CLASS SESSION DETAILS</p>
          <h4 id="session-detail-title" className="text-break m-0">{ses?.topic || 'Class session'}</h4>
          {ses && (
            <div className="d-flex align-items-center gap-2 flex-wrap mt-2">
              {sMeta && <span className={`mod-assign-pill ${sMeta.cls}`}>{sMeta.icon} {sMeta.label}</span>}
              {ses.batch_name && <span className="enr-count-chip">{ses.batch_name}</span>}
              {ses.module_name && <span className="cm-subpill">{ses.module_name}</span>}
            </div>
          )}
        </div>
        <div className="d-flex align-items-center gap-2 flex-shrink-0">
          {canEditSessionMeta && ses && (
            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditSession?.(ses)}>
              <AppIcon name="edit" size={14} />Edit
            </button>
          )}
          <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={onClose}>
            <AppIcon name="close" size={14} />Hide details
          </button>
        </div>
      </div>

        {detailState.loading ? (
          <div className="mt-3"><RecordsSkeleton /></div>
        ) : detailState.error ? (
          <div className="alert alert-danger mt-3 mb-0">{detailState.error}</div>
        ) : ses && (
          <>
            <dl className="profile-details mt-3">
              <div className="profile-detail"><dt>Date</dt><dd>{formatRecordValue('date', ses.date)}</dd></div>
              <div className="profile-detail"><dt>Time</dt><dd>{String(ses.starts_at || '').slice(0, 5)} – {String(ses.ends_at || '').slice(0, 5)}</dd></div>
              <div className="profile-detail"><dt>Department</dt><dd>{ses.department_name || 'Unassigned'}</dd></div>
              <div className="profile-detail"><dt>Assigned faculty</dt><dd>{regularFacultyLabel}</dd></div>
              {ses.notes && <div className="profile-detail"><dt>Notes</dt><dd>{ses.notes}</dd></div>}
              {ses.remarks && <div className="profile-detail"><dt>Remarks</dt><dd>{ses.remarks}</dd></div>}
            </dl>

            <div className="ses-faculty-box mt-3">
              <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap">
                <div>
                  <div className="cm-label m-0">Faculty availability &amp; alternate</div>
                  <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                    <span className={`mod-assign-pill ${ses.faculty_status === 'ABSENT' ? 'is-due' : 'is-assigned'}`}>
                      {ses.faculty_status === 'ABSENT' ? 'Faculty Absent' : 'Faculty Present'}
                    </span>
                    {ses.faculty_status === 'ABSENT' && (
                      <span className={`cm-subpill ${ses.alternate_faculty_name ? 'is-alt-assigned' : ''}`}>
                        {ses.alternate_faculty_name ? `Alternate: ${ses.alternate_faculty_name}` : 'No alternate faculty assigned'}
                      </span>
                    )}
                    {ses.faculty_marked_by_name && (
                      <small className="muted">Updated by {ses.faculty_marked_by_name}</small>
                    )}
                  </div>
                </div>
              </div>

              {perms.can_mark_faculty ? (
                <div className="mt-3 pt-2 border-top">
                  <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap">
                    <div className="btn-group btn-group-sm" role="group" aria-label="Faculty status">
                      <button
                        type="button"
                        className={`btn ${facultyDraftStatus === 'PRESENT' ? 'btn-success' : 'btn-outline-secondary'}`}
                        onClick={() => { setFacultyDraftStatus('PRESENT'); setAlternateDraftId(''); }}
                      >
                        Faculty Present
                      </button>
                      <button
                        type="button"
                        className={`btn ${facultyDraftStatus === 'ABSENT' ? 'btn-danger' : 'btn-outline-secondary'}`}
                        onClick={() => setFacultyDraftStatus('ABSENT')}
                      >
                        Faculty Absent
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={savingFaculty}
                      onClick={() => onSaveFacultyStatus?.(ses.id, {
                        faculty_status: facultyDraftStatus,
                        alternate_faculty: facultyDraftStatus === 'ABSENT' && alternateDraftId ? Number(alternateDraftId) : null,
                      })}
                    >
                      {savingFaculty ? 'Saving...' : 'Save faculty status'}
                    </button>
                  </div>

                  {facultyDraftStatus === 'ABSENT' && (
                    <div className="mt-2">
                      <label className="form-label mb-1">Alternate available faculty at this time ({availableAlternates.length} available)</label>
                      {availableAlternates.length > 0 ? (
                        <ThemedSelect
                          className="form-select form-select-sm"
                          aria-label="Choose alternate available faculty"
                          value={alternateDraftId}
                          onChange={e => setAlternateDraftId(e.target.value)}
                        >
                          <option value="">No alternate faculty selected</option>
                          {availableAlternates.map(fac => (
                            <option key={fac.id} value={String(fac.id)}>
                              {fac.name} · {fac.department}{fac.same_department ? ' (Same dept)' : ''}
                            </option>
                          ))}
                        </ThemedSelect>
                      ) : (
                        <small className="muted d-block">No alternate faculty members are available during this session time.</small>
                      )}
                    </div>
                  )}
                </div>
              ) : isStudent && (
                <small className="att-window-hint d-block mt-2">
                  {perms.window_state === 'UPCOMING'
                    ? 'Faculty status and your attendance can be marked once this session starts.'
                    : 'Session window ended — only faculty or admin can update faculty status now.'}
                </small>
              )}
            </div>

            <div className="mt-3 pt-3 border-top">
              <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
                <div>
                  <div className="cm-label m-0">Student attendance ({summary.total})</div>
                  {isStudent && (
                    <small className="muted">
                      {perms.can_mark_own_attendance
                        ? 'You can mark your own attendance below; classmates remain read-only.'
                        : 'Only your own attendance can be updated during the live session window.'}
                    </small>
                  )}
                </div>
                <div className="d-flex gap-1 flex-wrap" role="group" aria-label="Filter session attendance roster">
                  {[
                    { key: 'ALL', label: `All (${summary.total})`, cls: 'att-more' },
                    { key: 'PRESENT', label: `Present (${summary.present})`, cls: 'att-present' },
                    { key: 'ABSENT', label: `Absent (${summary.absent})`, cls: 'att-absent' },
                    ...(summary.late > 0 ? [{ key: 'LATE', label: `Late (${summary.late})`, cls: 'att-late' }] : []),
                    ...(summary.leave > 0 ? [{ key: 'LEAVE', label: `Leave (${summary.leave})`, cls: 'att-leave' }] : []),
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`att-pill ${tab.cls} ${rosterFilter === tab.key ? 'is-selected-pill' : ''}`}
                      style={{ cursor: 'pointer', border: rosterFilter === tab.key ? '1.5px solid var(--mit-orange)' : undefined }}
                      onClick={() => setRosterFilter(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {perms.window_state === 'UPCOMING' ? (
                <div className="empty-state py-3">
                  <strong>Session has not started yet</strong>
                  <small>Student attendance records become active once the session starts.</small>
                </div>
              ) : filteredRoster.length === 0 ? (
                <div className="enr-student-row text-muted" style={{ fontSize: 13 }}>
                  No students match this attendance filter.
                </div>
              ) : (
                <div className="att-day-list">
                  {filteredRoster.map(rec => (
                    <div className={`att-day-item ${rec.is_own ? 'is-own-row' : ''}`} key={rec.id}>
                      <div className="d-flex align-items-center gap-2 att-day-item-main">
                        <span className="avatar avatar-student" style={{ width: 28, height: 28, fontSize: 11, flex: '0 0 28px' }}>
                          {(rec.student_name || 'S')[0]?.toUpperCase()}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div className="d-flex align-items-center gap-1 flex-wrap">
                            <strong className="text-break">{rec.student_name || 'Student'}</strong>
                            {rec.is_own && <span className="att-you-pill">You</span>}
                          </div>
                          {rec.remarks && <small className="muted d-block text-break">Note: {rec.remarks}</small>}
                        </div>
                      </div>
                      <AttendanceStatusControl
                        record={rec}
                        userRole={userRole}
                        updatingId={updatingAttendanceId}
                        onUpdateStatus={onUpdateStudentAttendance}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
  );
}

function BatchesView({
  items,
  allSessions = [],
  batchSessionsMap = {},
  onToggleBatchSessions,
  onAddSessionForBatch,
  onSelectSession,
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
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [expandedSessions, setExpandedSessions] = useState({});
  const filterWrapRef = useRef(null);
  const todayIso = useTodayIso();

  useDismissOnOutsideClick(filterWrapRef, filterOpen, () => setFilterOpen(false));

  const getBatchFaculty = batch => ((batch.faculty_names && batch.faculty_names.length) ? batch.faculty_names : ['Unassigned faculty']);
  const allBatches = items || [];
  const allDepts = Array.from(new Set(allBatches.map(batch => batch.department_name || 'Unassigned'))).sort();
  const deptScopedBatches = deptFilter === 'ALL' ? allBatches : allBatches.filter(b => (b.department_name || 'Unassigned') === deptFilter);
  const courseNames = Array.from(new Set(deptScopedBatches.map(b => b.course_name).filter(Boolean))).sort();
  const courseScopedBatches = courseFilter === 'ALL' ? deptScopedBatches : deptScopedBatches.filter(b => b.course_name === courseFilter);
  const moduleNames = Array.from(new Set(courseScopedBatches.map(b => b.module_name).filter(Boolean))).sort();
  const moduleScopedBatches = moduleFilter === 'ALL' ? courseScopedBatches : courseScopedBatches.filter(b => b.module_name === moduleFilter);

  const facultySet = new Set();
  for (const batch of moduleScopedBatches) {
    getBatchFaculty(batch).forEach(name => facultySet.add(name));
  }
  const facultyNames = Array.from(facultySet).sort();
  const popoverFilteredBatches = facultyFilter === 'ALL' ? moduleScopedBatches : moduleScopedBatches.filter(b => getBatchFaculty(b).includes(facultyFilter));

  const deptGroups = new Map();
  for (const batch of popoverFilteredBatches) {
    if (statusFilter !== 'ALL' && batch.status !== statusFilter) continue;
    const deptName = batch.department_name || 'Unassigned';
    if (!deptGroups.has(deptName)) deptGroups.set(deptName, []);
    deptGroups.get(deptName).push(batch);
  }

  const visibleDepts = Array.from(deptGroups.keys()).sort();
  const activeCount = popoverFilteredBatches.filter(b => b.status === 'ACTIVE').length;
  const plannedCount = popoverFilteredBatches.filter(b => b.status === 'PLANNED').length;
  const completedCount = popoverFilteredBatches.filter(b => b.status === 'COMPLETED').length;
  const overdueCount = popoverFilteredBatches.filter(b => b.status === 'CROSSES_VALIDATION').length;
  const activeFilterCount = (deptFilter !== 'ALL' ? 1 : 0) + (courseFilter !== 'ALL' ? 1 : 0) + (moduleFilter !== 'ALL' ? 1 : 0) + (facultyFilter !== 'ALL' ? 1 : 0) + (sortOrder !== 'desc' ? 1 : 0);

  function handleDeptFilterChange(nextDept) {
    setDeptFilter(nextDept);
    const nextDeptBatches = nextDept === 'ALL' ? allBatches : allBatches.filter(b => (b.department_name || 'Unassigned') === nextDept);
    const nextCourse = (courseFilter !== 'ALL' && nextDeptBatches.some(b => b.course_name === courseFilter)) ? courseFilter : 'ALL';
    if (nextCourse !== courseFilter) setCourseFilter(nextCourse);
    const nextCourseBatches = nextCourse === 'ALL' ? nextDeptBatches : nextDeptBatches.filter(b => b.course_name === nextCourse);
    const nextModule = (moduleFilter !== 'ALL' && nextCourseBatches.some(b => b.module_name === moduleFilter)) ? moduleFilter : 'ALL';
    if (nextModule !== moduleFilter) setModuleFilter(nextModule);
    const nextModuleBatches = nextModule === 'ALL' ? nextCourseBatches : nextCourseBatches.filter(b => b.module_name === nextModule);
    if (facultyFilter !== 'ALL' && !nextModuleBatches.some(b => getBatchFaculty(b).includes(facultyFilter))) {
      setFacultyFilter('ALL');
    }
  }

  function handleCourseFilterChange(nextCourse) {
    setCourseFilter(nextCourse);
    const nextCourseBatches = nextCourse === 'ALL' ? deptScopedBatches : deptScopedBatches.filter(b => b.course_name === nextCourse);
    const nextModule = (moduleFilter !== 'ALL' && nextCourseBatches.some(b => b.module_name === moduleFilter)) ? moduleFilter : 'ALL';
    if (nextModule !== moduleFilter) setModuleFilter(nextModule);
    const nextModuleBatches = nextModule === 'ALL' ? nextCourseBatches : nextCourseBatches.filter(b => b.module_name === nextModule);
    if (facultyFilter !== 'ALL' && !nextModuleBatches.some(b => getBatchFaculty(b).includes(facultyFilter))) {
      setFacultyFilter('ALL');
    }
  }

  function handleModuleFilterChange(nextModule) {
    setModuleFilter(nextModule);
    const nextModuleBatches = nextModule === 'ALL' ? courseScopedBatches : courseScopedBatches.filter(b => b.module_name === nextModule);
    if (facultyFilter !== 'ALL' && !nextModuleBatches.some(b => getBatchFaculty(b).includes(facultyFilter))) {
      setFacultyFilter('ALL');
    }
  }

  useEffect(() => {
    if (statusFilter !== 'ALL' && !popoverFilteredBatches.some(b => b.status === statusFilter)) {
      setStatusFilter('ALL');
    }
  }, [deptFilter, courseFilter, moduleFilter, facultyFilter]);

  function toggleBatchSessionsPanel(batchId) {
    const key = String(batchId);
    const willOpen = !expandedSessions[key];
    setExpandedSessions(prev => ({ ...prev, [key]: willOpen }));
    if (willOpen) onToggleBatchSessions?.(batchId);
  }

  const batchTabs = [
    { value: 'ALL', label: 'All', count: popoverFilteredBatches.length },
    { value: 'ACTIVE', label: 'Active', count: activeCount },
    { value: 'PLANNED', label: 'Planned', count: plannedCount },
    ...(overdueCount > 0 ? [{ value: 'CROSSES_VALIDATION', label: 'Crosses validation date', count: overdueCount }] : []),
    ...(completedCount > 0 ? [{ value: 'COMPLETED', label: 'Completed', count: completedCount }] : []),
  ];

  return <div className="ses-wrap">
    <div className="enr-top-bar">
      <AnimatedTabs ariaLabel="Batch status" value={statusFilter} onChange={setStatusFilter} tabs={batchTabs} />
      <div className="ses-filter-wrap" ref={filterWrapRef}>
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
                  onClick={() => { setDeptFilter('ALL'); setCourseFilter('ALL'); setModuleFilter('ALL'); setFacultyFilter('ALL'); setSortOrder('desc'); }}
                >
                  Reset
                </button>
              )}
            </div>
            {allDepts.length > 1 && (
              <div className="mb-2">
                <label className="form-label mb-1">Department</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter batches by department" value={deptFilter} onChange={e => handleDeptFilterChange(e.target.value)}>
                  <option value="ALL">All departments ({allDepts.length})</option>
                  {allDepts.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {courseNames.length > 0 && (
              <div className="mb-2">
                <label className="form-label mb-1">Course</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter batches by course" value={courseFilter} onChange={e => handleCourseFilterChange(e.target.value)}>
                  <option value="ALL">All courses ({courseNames.length})</option>
                  {courseNames.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {moduleNames.length > 0 && (
              <div className="mb-2">
                <label className="form-label mb-1">Module</label>
                <ThemedSelect className="form-select form-select-sm" aria-label="Filter batches by module" value={moduleFilter} onChange={e => handleModuleFilterChange(e.target.value)}>
                  <option value="ALL">All modules ({moduleNames.length})</option>
                  {moduleNames.map(name => <option key={name} value={name}>{name}</option>)}
                </ThemedSelect>
              </div>
            )}
            {facultyNames.length > 0 && (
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
      <div key={statusFilter} className="empty-state ses-tab-panel"><span className="empty-state-icon"><AppIcon name="Batches" size={22} /></span><strong>No matching batches</strong><small>Try a different status, department, course, or faculty filter.</small></div>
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
                      String(b.date || '').localeCompare(String(a.date || ''))
                      || String(b.starts_at || '').localeCompare(String(a.starts_at || ''))
                      || (Number(b.id || 0) - Number(a.id || 0))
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
                            {(() => {
                              const bMeta = getBatchStatusMeta(batch.status);
                              return <span className={`mod-assign-pill ${bMeta.cls}`}>{bMeta.icon} {bMeta.label}</span>;
                            })()}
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
                                  const sMeta = getSessionStatusMeta(ses);
                                  return (
                                    <div
                                      className="ses-item batch-clickable-row"
                                      key={ses.id}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => onSelectSession?.(ses)}
                                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectSession?.(ses); } }}
                                      title="Click to view session details, attendance & faculty status"
                                    >
                                      <div className="ses-item-main" style={{ minWidth: 0, flex: '1 1 200px' }}>
                                        <div className="d-flex align-items-center gap-2 flex-wrap">
                                          <strong className="text-break">{ses.topic || 'No topic recorded'}</strong>
                                          <span className={`mod-assign-pill ${sMeta.cls}`}>
                                            {sMeta.icon} {sMeta.label}
                                          </span>
                                          {ses.faculty_status === 'ABSENT' && (
                                            <span className="mod-assign-pill is-due">
                                              Faculty absent{ses.alternate_faculty_name ? ` · Alt: ${ses.alternate_faculty_name}` : ''}
                                            </span>
                                          )}
                                        </div>
                                        <small className="muted d-block mt-1 text-break">
                                          {formatRecordValue('date', ses.date)} · {String(ses.starts_at || '').slice(0, 5)}–{String(ses.ends_at || '').slice(0, 5)}
                                          {ses.notes ? ` · ${ses.notes}` : ''}
                                        </small>
                                        {ses.remarks && <small className="ses-remark-line d-block mt-1 text-break"><strong>Remark:</strong> {ses.remarks}</small>}
                                      </div>
                                      <div className="stu-actions" onClick={e => e.stopPropagation()}>
                                        <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onSelectSession?.(ses)}>
                                          <AppIcon name="Sessions" size={13} />Details
                                        </button>
                                        {canManageSessions && (
                                          <>
                                            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditSession?.(ses)}><AppIcon name="edit" size={13} />Edit</button>
                                            <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteSession?.(ses)}><AppIcon name="trash" size={13} />Delete</button>
                                          </>
                                        )}
                                      </div>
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
                                            <span className="enr-course-meta">
                                              {enr.course_name || '-'} · {enr.package_name || enr.selection_type} · Fee {formatINR(enr.fee_summary?.total_fee ?? enr.agreed_fee)}
                                              {Number(enr.fee_summary?.discount_amount || 0) > 0 && ` (Saved ${formatINR(enr.fee_summary.discount_amount)}${enr.fee_summary.discount_reason ? ` · ${enr.fee_summary.discount_reason}` : ''})`}
                                            </span>
                                          </div>
                                          <span className="ses-time">{enr.status}</span>
                                        </div>
                                        {(enr.modules || []).length > 0 && (
                                          <div className="enr-mod-chips">
                                              {enr.modules.map((m, idx) => {
                                                const bMeta = m.batch_name ? getBatchStatusMeta(m.batch_status) : { label: 'Unassigned', cls: 'is-unassigned', icon: '○' };
                                                return (
                                                  <span key={m.id || idx} className={`mod-assign-pill ${bMeta.cls}`} title={m.batch_name ? `${bMeta.label} · Batch: ${m.batch_name}` : 'Unassigned'}>
                                                    {bMeta.icon} {m.module_name || m.name}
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

function readAuthHint() {
  try { return localStorage.getItem('mit-has-session') === '1'; }
  catch { return false; }
}

function writeAuthHint(hasSession) {
  try {
    if (hasSession) localStorage.setItem('mit-has-session', '1');
    else localStorage.removeItem('mit-has-session');
  } catch { /* Storage may be disabled in private browser contexts. */ }
}

function SwipeModalBackdrop({ className = 'modal-backdrop-custom', role, onClose, children }) {
  const backdropRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const backdrop = backdropRef.current;
    const sheet = backdrop?.firstElementChild;
    if (!backdrop || !sheet) return undefined;

    let dragging = false;
    let lockedAxis = '';
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let currentDy = 0;
    let pointerId = null;
    let closeTimer = null;

    const isMobileSheet = () => typeof window !== 'undefined' && window.innerWidth <= 768;
    const isTopGrabZone = clientY => {
      const rect = sheet.getBoundingClientRect();
      return (clientY - rect.top) <= 52;
    };
    const isInteractiveTarget = (target, inTopZone) => {
      if (!target || typeof target.closest !== 'function') return false;
      if (target.closest('.crop-frame, .form-dropdown-menu, input, textarea, select, option')) return true;
      if (!inTopZone && target.closest('button, a, label')) return true;
      return false;
    };

    const resetStyles = animate => {
      sheet.style.willChange = '';
      if (animate) {
        sheet.style.transition = 'transform .24s cubic-bezier(.22,1,.36,1)';
        backdrop.style.transition = 'opacity .2s ease';
      } else {
        sheet.style.transition = '';
        backdrop.style.transition = '';
      }
      sheet.style.transform = '';
      backdrop.style.opacity = '';
      if (animate) {
        setTimeout(() => {
          sheet.style.transition = '';
          backdrop.style.transition = '';
        }, 250);
      }
    };

    const beginDrag = (x, y, target, pId = null) => {
      if (!isMobileSheet() || target === backdrop) return;
      const topZone = isTopGrabZone(y);
      if (isInteractiveTarget(target, topZone)) return;
      if (!topZone && sheet.scrollTop > 2) return;
      dragging = true;
      lockedAxis = topZone ? 'y' : '';
      startX = x;
      startY = y;
      startTime = Date.now();
      currentDy = 0;
      pointerId = pId;
    };

    const updateDrag = (x, y, prevent) => {
      if (!dragging) return;
      const dx = x - startX;
      const dy = y - startY;
      if (!lockedAxis) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          dragging = false;
          return;
        }
        if (dy > 6 && (sheet.scrollTop <= 1 || isTopGrabZone(startY))) {
          lockedAxis = 'y';
        } else if (dy < -4) {
          dragging = false;
          return;
        } else {
          return;
        }
      }
      const clampedDy = Math.max(0, dy);
      currentDy = clampedDy;
      if (clampedDy > 0 && prevent) prevent();
      sheet.style.willChange = 'transform';
      sheet.style.transition = 'none';
      backdrop.style.transition = 'none';
      sheet.style.transform = `translateY(${clampedDy}px)`;
      backdrop.style.opacity = String(Math.max(0.25, 1 - clampedDy / 360));
    };

    const finishDrag = () => {
      if (!dragging) return;
      dragging = false;
      const elapsed = Math.max(16, Date.now() - startTime);
      const velocity = currentDy / elapsed;
      const shouldDismiss = lockedAxis === 'y' && (currentDy >= 90 || (currentDy >= 36 && velocity >= 0.42));
      lockedAxis = '';
      pointerId = null;

      if (shouldDismiss) {
        sheet.style.transition = 'transform .2s cubic-bezier(.32,.72,0,1)';
        backdrop.style.transition = 'opacity .2s ease';
        sheet.style.transform = 'translateY(105%)';
        backdrop.style.opacity = '0';
        closeTimer = setTimeout(() => closeRef.current?.(), 185);
      } else if (currentDy > 0) {
        resetStyles(true);
      } else {
        resetStyles(false);
      }
      currentDy = 0;
    };

    const onTouchStart = e => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      beginDrag(t.clientX, t.clientY, e.target, null);
    };
    const onTouchMove = e => {
      if (!dragging || e.touches.length !== 1) return;
      const t = e.touches[0];
      updateDrag(t.clientX, t.clientY, () => { if (e.cancelable) e.preventDefault(); });
    };
    const onTouchEnd = () => finishDrag();

    const onPointerDown = e => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      beginDrag(e.clientX, e.clientY, e.target, e.pointerId);
    };
    const onPointerMove = e => {
      if (e.pointerType === 'touch' || !dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
      updateDrag(e.clientX, e.clientY, null);
    };
    const onPointerUp = e => {
      if (e.pointerType === 'touch') return;
      finishDrag();
    };

    sheet.addEventListener('touchstart', onTouchStart, { passive: true });
    sheet.addEventListener('touchmove', onTouchMove, { passive: false });
    sheet.addEventListener('touchend', onTouchEnd, { passive: true });
    sheet.addEventListener('touchcancel', onTouchEnd, { passive: true });
    sheet.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      clearTimeout(closeTimer);
      sheet.removeEventListener('touchstart', onTouchStart);
      sheet.removeEventListener('touchmove', onTouchMove);
      sheet.removeEventListener('touchend', onTouchEnd);
      sheet.removeEventListener('touchcancel', onTouchEnd);
      sheet.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, []);

  return (
    <div
      ref={backdropRef}
      className={className}
      role={role}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      {children}
    </div>
  );
}

function ToastNotification({ toast, onDismiss }) {
  if (!toast) return null;
  return <div className="toast-viewport" aria-live={toast.type === 'error' ? 'assertive' : 'polite'}>
    <section className={`app-toast app-toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
      <span className="app-toast-icon" aria-hidden="true"><AppIcon name={toast.type === 'error' ? 'alertCircle' : 'checkCircle'} size={15} /></span>
      <div className="app-toast-copy"><strong>{toast.title}</strong><p>{toast.message}</p></div>
      <button type="button" className="app-toast-close" aria-label="Dismiss notification" onClick={onDismiss}><AppIcon name="close" size={14} /></button>
    </section>
  </div>;
}

function PwaBanners({ pwa }) {
  if (!pwa.isOffline && !pwa.needRefresh && !pwa.showIosGuide) return null;
  return <div className="pwa-banner-stack">
    {pwa.isOffline && (
      <div className="pwa-banner pwa-banner-offline" role="status">
        <span className="pwa-banner-copy"><AppIcon name="wifiOff" size={15} /><strong>Offline mode</strong><span>Reconnect to sync or save ERP records.</span></span>
      </div>
    )}
    {pwa.needRefresh && (
      <div className="pwa-banner pwa-banner-update" role="status">
        <span className="pwa-banner-copy"><AppIcon name="refresh" size={15} /><strong>App update ready</strong><span>Reload to get the latest MIT-ERP features.</span></span>
        <span className="pwa-banner-actions">
          <button type="button" className="btn btn-sm btn-primary" onClick={() => pwa.applyUpdate()}>Update</button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => pwa.setNeedRefresh(false)}>Later</button>
        </span>
      </div>
    )}
    {pwa.showIosGuide && !pwa.isStandalone && (
      <div className="pwa-banner pwa-banner-ios" role="status">
        <span className="pwa-banner-copy"><AppIcon name="download" size={15} /><strong>Install on iPhone / iPad</strong><span>Tap Safari’s Share button, then choose <em>Add to Home Screen</em>.</span></span>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => pwa.setShowIosGuide(false)}>Got it</button>
      </div>
    )}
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
      <div className="empty-state"><span className="empty-state-icon"><AppIcon name="key" size={22} /></span><strong>No credentials to show</strong><small>New student and faculty credentials will appear here after their accounts are issued.</small></div>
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
      <div className="search-input-wrap" style={{ maxWidth: 290 }}>
        <AppIcon name="search" size={14} className="search-input-icon" />
        <input className="form-control form-control-sm" type="search" placeholder="Search name, admission no., email..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      {depts.length > 1 && (
        <ThemedSelect className="form-select form-select-sm" aria-label="Filter students by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
          <option value="ALL">All departments ({depts.length})</option>
          {depts.map(d => <option key={d} value={d}>{d}</option>)}
        </ThemedSelect>
      )}
    </div>
    {filtered.length === 0 ? (
      <div className="empty-state"><span className="empty-state-icon"><AppIcon name="Students" size={22} /></span><strong>No matching students</strong><small>Try a different search term or department filter.</small></div>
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
                  {row.fee_summary && Number(row.fee_summary.discount_amount || 0) > 0 && (
                    <span className="mod-assign-pill is-completed">
                      <AppIcon name="award" size={11} />
                      Discount {formatINR(row.fee_summary.discount_amount)}{row.fee_summary.discount_reason ? ` · ${row.fee_summary.discount_reason}` : ''}
                    </span>
                  )}
                </div>
                <div className="card-meta-row mt-1">
                  <span className="card-meta-item"><AppIcon name="mail" size={12} />{row.email || 'No email'}</span>
                  <span className="card-meta-item"><AppIcon name="phone" size={12} />{row.mobile || 'No mobile'}</span>
                  {row.fee_summary && <span className="card-meta-item"><AppIcon name="wallet" size={12} />{row.fee_summary.course_name || 'Course'} Fee: {formatINR(row.fee_summary.total_fee)} (Bal {formatINR(row.fee_summary.balance)})</span>}
                </div>
              </div>
            </div>
            {isAdmin && (
              <div className="stu-actions" onClick={e => e.stopPropagation()}>
                {row.status === 'ARCHIVED' ? (
                  <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onRestoreStudent(row)}><AppIcon name="restore" size={13} />Return to main list</button>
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
      <div className="search-input-wrap" style={{ maxWidth: 290 }}>
        <AppIcon name="search" size={14} className="search-input-icon" />
        <input className="form-control form-control-sm" type="search" placeholder="Search faculty name, email..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      {depts.length > 1 && (
        <ThemedSelect className="form-select form-select-sm" aria-label="Filter faculty by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
          <option value="ALL">All departments ({depts.length})</option>
          {depts.map(d => <option key={d} value={d}>{d}</option>)}
        </ThemedSelect>
      )}
    </div>
    {filtered.length === 0 ? (
      <div className="empty-state"><span className="empty-state-icon"><AppIcon name="Faculty" size={22} /></span><strong>No matching faculty</strong><small>Try a different search term or department filter.</small></div>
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
            <div className="dir-card-desc card-meta-stack">
              <span className="card-meta-item"><AppIcon name="mail" size={12} />{row.email || 'No email'}</span>
              <span className="card-meta-item"><AppIcon name="phone" size={12} />{row.mobile || 'No mobile'}</span>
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

function groupPaymentsByDate(payments = []) {
  const groups = new Map();
  for (const p of payments) {
    const dt = p.paid_at ? new Date(p.paid_at) : null;
    const valid = dt && !Number.isNaN(dt.getTime());
    const dateKey = valid ? dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : 'Unknown';
    const dateLabel = valid
      ? dt.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
      : 'Unknown date';
    const timeLabel = valid
      ? dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
      : '';
    if (!groups.has(dateKey)) groups.set(dateKey, { dateKey, dateLabel, rows: [], subtotal: 0 });
    const grp = groups.get(dateKey);
    grp.rows.push({ ...p, timeLabel });
    grp.subtotal += Number(p.amount || 0);
  }
  return Array.from(groups.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

const PAYMENT_METHOD_META = {
  CASH: { label: 'Cash', cls: 'is-cash', icon: 'cash' },
  BANK: { label: 'Bank transfer', cls: 'is-bank', icon: 'bank' },
  CARD: { label: 'Card', cls: 'is-card', icon: 'creditCard' },
  OTHER: { label: 'Other', cls: 'is-other', icon: 'wallet' },
};

function FeesView({ items = [], enrollments = [], batches = [], isAdmin, onEditFee, onEditPayment, onDeletePayment, onSelectStudent }) {
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedFaculty, setSelectedFaculty] = useState('ALL');
  const [selectedBatch, setSelectedBatch] = useState('ALL');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState({});
  const [expandedFeePayments, setExpandedFeePayments] = useState({});
  const debouncedSearch = useDebouncedValue(search, 200);
  const toggleFeePayments = feeId => setExpandedFeePayments(prev => ({ ...prev, [feeId]: !prev[feeId] }));
  const q = debouncedSearch.trim().toLowerCase();

  const filterCtx = buildFeeFilterContext({
    items,
    feeRecords: items,
    enrollments,
    batches,
    selectedDepartment,
    selectedFaculty,
    selectedBatch,
    selectedModule,
    selectedStudent,
  });

  useEffect(() => {
    if (selectedFaculty !== 'ALL' && !filterCtx.faculties.includes(selectedFaculty)) setSelectedFaculty('ALL');
    if (selectedBatch !== 'ALL' && !filterCtx.filteredBatchOptions.some(b => b.key === selectedBatch)) setSelectedBatch('ALL');
    if (selectedModule !== 'ALL' && !filterCtx.modules.includes(selectedModule)) setSelectedModule('ALL');
    if (selectedStudent !== 'ALL' && !filterCtx.students.includes(selectedStudent)) setSelectedStudent('ALL');
  }, [selectedDepartment, selectedFaculty, selectedBatch, selectedModule]);

  const preStatusFiltered = filterCtx.filtered.filter(fee => {
    if (!q) return true;
    const dept = fee.department_name || 'Unassigned';
    const hay = [fee.student_name, fee.admission_number, fee.course_name, dept, fee.discount_reason];
    return hay.some(v => String(v || '').toLowerCase().includes(q));
  });

  const filtered = statusFilter === 'ALL'
    ? preStatusFiltered
    : preStatusFiltered.filter(fee => fee.status === statusFilter);

  const totals = filtered.reduce(
    (acc, f) => {
      acc.totalFee += Number(f.total_fee || 0);
      acc.totalPaid += Number(f.total_paid || 0);
      acc.balance += Number(f.balance || 0);
      if (f.status === 'PAID') acc.paidCount += 1;
      else if (f.status === 'WAIVED') acc.waivedCount += 1;
      else acc.openCount += 1;
      return acc;
    },
    { totalFee: 0, totalPaid: 0, balance: 0, paidCount: 0, waivedCount: 0, openCount: 0 }
  );

  // Group Department -> Student -> Courses
  const deptMap = new Map();
  for (const fee of filtered) {
    const deptName = fee.department_name || 'Unassigned';
    if (!deptMap.has(deptName)) deptMap.set(deptName, new Map());
    const studentMap = deptMap.get(deptName);
    const stuKey = fee.student_id ? `id:${fee.student_id}` : `adm:${fee.admission_number || fee.student_name || fee.enrollment}`;
    if (!studentMap.has(stuKey)) {
      studentMap.set(stuKey, {
        key: stuKey,
        studentId: fee.student_id || null,
        name: fee.student_name || 'Student',
        admissionNumber: fee.admission_number || '',
        departmentName: deptName,
        courses: [],
      });
    }
    studentMap.get(stuKey).courses.push(fee);
  }

  const deptList = Array.from(deptMap.entries())
    .map(([deptName, studentMap]) => {
      const students = Array.from(studentMap.values())
        .map(stu => {
          const courses = [...stu.courses].sort((a, b) => String(a.course_name || '').localeCompare(String(b.course_name || '')) || (a.id - b.id));
          const stuTotalFee = courses.reduce((s, c) => s + Number(c.total_fee || 0), 0);
          const stuPaid = courses.reduce((s, c) => s + Number(c.total_paid || 0), 0);
          const stuBal = courses.reduce((s, c) => s + Number(c.balance || 0), 0);
          return { ...stu, courses, totalFee: stuTotalFee, totalPaid: stuPaid, balance: stuBal };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      const deptTotalFee = students.reduce((s, st) => s + st.totalFee, 0);
      const deptPaid = students.reduce((s, st) => s + st.totalPaid, 0);
      const deptBal = students.reduce((s, st) => s + st.balance, 0);
      const courseCount = students.reduce((s, st) => s + st.courses.length, 0);
      return { name: deptName, students, courseCount, totalFee: deptTotalFee, totalPaid: deptPaid, balance: deptBal };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="fees-wrap">
      <div className="fees-toolbar">
        <div className="fees-filters">
          <div className="search-input-wrap fees-search">
            <AppIcon name="search" size={14} className="search-input-icon" />
            <input
              type="search"
              className="form-control form-control-sm"
              placeholder="Search student, admission #, or course..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search fee records"
            />
          </div>
          <div className="fees-status-pills" role="group" aria-label="Filter fees by status">
            {[
              { value: 'ALL', label: `All (${preStatusFiltered.length})`, icon: 'Fees' },
              { value: 'OPEN', label: 'Pending', icon: 'clock' },
              { value: 'PAID', label: 'Paid', icon: 'checkCircle' },
              { value: 'WAIVED', label: 'Waived', icon: 'award' },
            ].map(opt => (
              <button
                key={opt.value}
                type="button"
                className={`btn btn-sm button-icon ${statusFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setStatusFilter(opt.value)}
              >
                <AppIcon name={opt.icon} size={12} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <AttendanceFilterControl
          ariaLabel="Fee filters"
          title="Filter fees"
          departments={filterCtx.departments}
          faculties={filterCtx.faculties}
          filteredBatchOptions={filterCtx.filteredBatchOptions}
          modules={filterCtx.modules}
          students={filterCtx.students}
          selectedDepartment={selectedDepartment}
          setSelectedDepartment={setSelectedDepartment}
          selectedFaculty={selectedFaculty}
          setSelectedFaculty={setSelectedFaculty}
          selectedBatch={selectedBatch}
          setSelectedBatch={setSelectedBatch}
          selectedModule={selectedModule}
          setSelectedModule={setSelectedModule}
          selectedStudent={selectedStudent}
          setSelectedStudent={setSelectedStudent}
          activeFilterCount={filterCtx.activeFilterCount}
        />
      </div>

      <div className="fees-summary-strip">
        <div className="fees-summary-pill">
          <small>Total payable</small>
          <strong>{formatINR(totals.totalFee)}</strong>
        </div>
        <div className="fees-summary-pill is-paid">
          <small>Collected</small>
          <strong>{formatINR(totals.totalPaid)}</strong>
        </div>
        <div className={`fees-summary-pill ${totals.balance > 0 ? 'is-due' : 'is-paid'}`}>
          <small>Pending balance</small>
          <strong>{formatINR(totals.balance)}</strong>
        </div>
        <div className="fees-summary-pill">
          <small>Records</small>
          <strong>{totals.paidCount} paid · {totals.openCount} pending</strong>
        </div>
      </div>

      {deptList.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><AppIcon name="Fees" size={22} /></span>
          <strong>No fee records match this filter</strong>
          <small>Adjust the search, department, or status filter above.</small>
        </div>
      ) : (
        <div className="fees-dept-list">
          {deptList.map(dept => {
            const deptCollapsed = Boolean(collapsed[dept.name]);
            return (
              <article className="cm-card" key={dept.name}>
                <button
                  type="button"
                  className="cm-card-head cm-collapse-btn"
                  aria-expanded={!deptCollapsed}
                  onClick={() => setCollapsed(prev => ({ ...prev, [dept.name]: !prev[dept.name] }))}
                  style={deptCollapsed ? { borderBottom: 0, paddingBottom: 0 } : undefined}
                >
                  <div className="text-start">
                    <h4>{dept.name}</h4>
                    <span className="cm-dept">
                      {dept.students.length} student{dept.students.length === 1 ? '' : 's'} · {dept.courseCount} course{dept.courseCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="fees-dept-rollup">
                    <span className="fees-mini-chip">Payable {formatINR(dept.totalFee)}</span>
                    <span className="fees-mini-chip is-paid">Paid {formatINR(dept.totalPaid)}</span>
                    <span className={`fees-mini-chip ${dept.balance > 0 ? 'is-due' : 'is-paid'}`}>
                      Due {formatINR(dept.balance)}
                    </span>
                    <span className={`cm-chevron ${deptCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                  </div>
                </button>

                {!deptCollapsed && (
                  <div className="fees-student-list">
                    {dept.students.map(stu => (
                      <section className="fees-student-card" key={stu.key}>
                        <div className="fees-student-head">
                          <div className="fees-student-ident">
                            <span className="avatar avatar-student" style={{ width: 30, height: 30, fontSize: 11, flex: '0 0 30px' }}>
                              {String(stu.name || 'S')[0]?.toUpperCase() || 'S'}
                            </span>
                            <div>
                              <button
                                type="button"
                                className="fees-student-link"
                                onClick={() => onSelectStudent?.(stu)}
                                title="View student details & enrollments"
                              >
                                {stu.name}
                              </button>
                              <small className="d-block muted">
                                {stu.admissionNumber ? `${stu.admissionNumber} · ` : ''}{stu.courses.length} course{stu.courses.length === 1 ? '' : 's'}
                              </small>
                            </div>
                          </div>
                          <div className="fees-student-totals">
                            <span>Paid: <b>{formatINR(stu.totalPaid)}</b></span>
                            <span className={stu.balance > 0 ? 'text-danger fw-bold' : 'text-success fw-bold'}>
                              {stu.balance > 0 ? `Balance: ${formatINR(stu.balance)}` : 'Settled'}
                            </span>
                          </div>
                        </div>

                        <div className="fees-course-list">
                          {stu.courses.map(fee => {
                            const feeMeta = getFeeStatusMeta(fee.status);
                            const bal = Number(fee.balance || 0);
                            const disc = Number(fee.discount_amount || 0);
                            const paymentsList = Array.isArray(fee.payments) ? fee.payments : [];
                            const payCount = Number(fee.payment_count ?? paymentsList.length);
                            const isPayOpen = Boolean(expandedFeePayments[fee.id]);
                            const paymentsByDate = isPayOpen ? groupPaymentsByDate(paymentsList) : [];
                            return (
                              <div className="fees-course-block" key={fee.id}>
                                <div className="fees-course-row">
                                  <div className="fees-course-main">
                                    <div className="fees-course-title">
                                      <strong>{fee.course_name || 'Course enrollment'}</strong>
                                      <span className={`mod-assign-pill ${feeMeta.cls}`}>{feeMeta.label}</span>
                                      {fee.due_date && <small className="muted">Due {formatRecordValue('due_date', fee.due_date)}</small>}
                                    </div>
                                    <div className="fees-course-math">
                                      <span>Base <b>{formatINR(fee.base_fee ?? fee.total_fee)}</b></span>
                                      {disc > 0 && (
                                        <span className="text-success">
                                          Discount <b>-{formatINR(disc)}</b>{fee.discount_reason ? ` (${fee.discount_reason})` : ''}
                                        </span>
                                      )}
                                      <span>Payable <b>{formatINR(fee.total_fee)}</b></span>
                                      <span>Paid <b className="text-success">{formatINR(fee.total_paid)}</b></span>
                                      <span className={bal > 0 ? 'text-danger' : 'text-success'}>
                                        Balance <b>{formatINR(bal)}</b>
                                      </span>
                                    </div>
                                  </div>
                                  <div className="fees-course-actions">
                                    <button
                                      type="button"
                                      className={`btn btn-sm fees-pay-record-btn button-icon ${isPayOpen ? 'is-open' : ''}`}
                                      aria-expanded={isPayOpen}
                                      onClick={() => toggleFeePayments(fee.id)}
                                    >
                                      <AppIcon name="receipt" size={13} />
                                      Payment record ({payCount}) <span aria-hidden="true">{isPayOpen ? '▴' : '▾'}</span>
                                    </button>
                                    {isAdmin && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary button-icon"
                                        onClick={() => onEditFee?.(fee)}
                                      >
                                        <AppIcon name="edit" size={13} />
                                        Edit / Discount
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isPayOpen && (
                                  <div className="fees-payment-history ses-tab-panel" role="region" aria-label={`Payment records for ${stu.name} - ${fee.course_name || 'Course'}`}>
                                    <div className="fees-pay-history-head">
                                      <strong>Payment records by date</strong>
                                      <span>{payCount} payment{payCount === 1 ? '' : 's'} · Total paid {formatINR(fee.total_paid)}</span>
                                    </div>
                                    {paymentsByDate.length === 0 ? (
                                      <div className="fees-pay-empty">
                                        <span>No payments have been recorded for this course fee yet.</span>
                                      </div>
                                    ) : (
                                      <div className="fees-pay-date-list">
                                        {paymentsByDate.map(dayGroup => (
                                            <div className="fees-pay-date-group" key={dayGroup.dateKey}>
                                              <div className="fees-pay-date-head">
                                                <span className="d-inline-flex align-items-center gap-1"><AppIcon name="calendar" size={12} />{dayGroup.dateLabel}</span>
                                                <b>{formatINR(dayGroup.subtotal)}</b>
                                              </div>
                                              <div className="fees-pay-tx-list">
                                                {dayGroup.rows.map(tx => {
                                                  const mMeta = PAYMENT_METHOD_META[tx.method] || { label: tx.method || 'PAYMENT', cls: 'is-other', icon: 'wallet' };
                                                  return (
                                                    <div className="fees-pay-tx-row" key={tx.id}>
                                                      <div className="fees-pay-tx-meta">
                                                        <span className={`fees-method-pill ${mMeta.cls}`}><AppIcon name={mMeta.icon} size={11} />{mMeta.label}</span>
                                                        {tx.timeLabel && <small className="muted">{tx.timeLabel}</small>}
                                                        {tx.reference && <span className="fees-ref-text">Ref: {tx.reference}</span>}
                                                        {tx.remarks && <small className="muted">· {tx.remarks}</small>}
                                                      </div>
                                                      <div className="d-inline-flex align-items-center gap-2">
                                                        <strong className="text-success">+{formatINR(tx.amount)}</strong>
                                                        {isAdmin && (
                                                          <>
                                                            <button
                                                              type="button"
                                                              className="btn btn-sm btn-outline-primary button-icon py-0 px-2"
                                                              onClick={() => onEditPayment?.(tx, fee)}
                                                              title="Edit payment details"
                                                            >
                                                              <AppIcon name="edit" size={12} />
                                                              Edit
                                                            </button>
                                                            <button
                                                              type="button"
                                                              className="btn btn-sm btn-outline-danger button-icon py-0 px-2"
                                                              onClick={() => onDeletePayment?.(tx, fee)}
                                                              title="Delete payment entry"
                                                            >
                                                              <AppIcon name="trash" size={12} />
                                                            </button>
                                                          </>
                                                        )}
                                                      </div>
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TransactionsView({ items = [], feeRecords = [], enrollments = [], batches = [], isAdmin, onEditPayment, onDeletePayment }) {
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedFaculty, setSelectedFaculty] = useState('ALL');
  const [selectedBatch, setSelectedBatch] = useState('ALL');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const q = debouncedSearch.trim().toLowerCase();

  const activeItems = (items || []).filter(p => !p.reversed_at);
  const filterCtx = buildFeeFilterContext({
    items: activeItems,
    feeRecords,
    enrollments,
    batches,
    selectedDepartment,
    selectedFaculty,
    selectedBatch,
    selectedModule,
    selectedStudent,
  });

  useEffect(() => {
    if (selectedFaculty !== 'ALL' && !filterCtx.faculties.includes(selectedFaculty)) setSelectedFaculty('ALL');
    if (selectedBatch !== 'ALL' && !filterCtx.filteredBatchOptions.some(b => b.key === selectedBatch)) setSelectedBatch('ALL');
    if (selectedModule !== 'ALL' && !filterCtx.modules.includes(selectedModule)) setSelectedModule('ALL');
    if (selectedStudent !== 'ALL' && !filterCtx.students.includes(selectedStudent)) setSelectedStudent('ALL');
  }, [selectedDepartment, selectedFaculty, selectedBatch, selectedModule]);

  const preMethodFiltered = filterCtx.filtered.filter(tx => {
    if (!q) return true;
    const hay = [tx.student_name, tx.course_name, tx.reference, tx.remarks, tx.method];
    return hay.some(v => String(v || '').toLowerCase().includes(q));
  });

  const filtered = methodFilter === 'ALL'
    ? preMethodFiltered
    : preMethodFiltered.filter(tx => tx.method === methodFilter);

  const totals = filtered.reduce(
    (acc, tx) => {
      const amt = Number(tx.amount || 0);
      acc.total += amt;
      if (tx.method === 'CASH') acc.cash += amt;
      else acc.digital += amt;
      return acc;
    },
    { total: 0, cash: 0, digital: 0 }
  );

  const dateGroups = groupPaymentsByDate(filtered);

  return (
    <div className="fees-wrap">
      <div className="fees-toolbar">
        <div className="fees-filters">
          <div className="search-input-wrap fees-search">
            <AppIcon name="search" size={14} className="search-input-icon" />
            <input
              type="search"
              className="form-control form-control-sm"
              placeholder="Search student, course, or receipt ref..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search payment transactions"
            />
          </div>
          <div className="fees-status-pills" role="group" aria-label="Filter transactions by payment method">
            {[
              { value: 'ALL', label: `All (${preMethodFiltered.length})`, icon: 'receipt' },
              { value: 'CASH', label: 'Cash', icon: 'cash' },
              { value: 'BANK', label: 'Bank', icon: 'bank' },
              { value: 'CARD', label: 'Card', icon: 'creditCard' },
              { value: 'OTHER', label: 'Other', icon: 'wallet' },
            ].map(opt => (
              <button
                key={opt.value}
                type="button"
                className={`btn btn-sm button-icon ${methodFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setMethodFilter(opt.value)}
              >
                <AppIcon name={opt.icon} size={12} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <AttendanceFilterControl
          ariaLabel="Transaction filters"
          title="Filter transactions"
          departments={filterCtx.departments}
          faculties={filterCtx.faculties}
          filteredBatchOptions={filterCtx.filteredBatchOptions}
          modules={filterCtx.modules}
          students={filterCtx.students}
          selectedDepartment={selectedDepartment}
          setSelectedDepartment={setSelectedDepartment}
          selectedFaculty={selectedFaculty}
          setSelectedFaculty={setSelectedFaculty}
          selectedBatch={selectedBatch}
          setSelectedBatch={setSelectedBatch}
          selectedModule={selectedModule}
          setSelectedModule={setSelectedModule}
          selectedStudent={selectedStudent}
          setSelectedStudent={setSelectedStudent}
          activeFilterCount={filterCtx.activeFilterCount}
        />
      </div>

      <div className="fees-summary-strip tx-summary-strip">
        <div className="fees-summary-pill is-paid">
          <small>Total collected</small>
          <strong>{formatINR(totals.total)}</strong>
        </div>
        <div className="fees-summary-pill">
          <small>Transactions</small>
          <strong>{filtered.length} receipt{filtered.length === 1 ? '' : 's'}</strong>
        </div>
        <div className="fees-summary-pill">
          <small>Cash vs Bank / Card</small>
          <strong>{formatINR(totals.cash)} · {formatINR(totals.digital)}</strong>
        </div>
      </div>

      {dateGroups.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><AppIcon name="receipt" size={22} /></span>
          <strong>No payment transactions found</strong>
          <small>Payments logged during student enrollment or fee updates appear here automatically.</small>
        </div>
      ) : (
        <div className="tx-date-groups">
          {dateGroups.map(dayGroup => (
            <article className="cm-card tx-date-card" key={dayGroup.dateKey}>
              <div className="tx-date-card-head">
                <div>
                  <h4 className="d-inline-flex align-items-center gap-2"><AppIcon name="calendar" size={14} />{dayGroup.dateLabel}</h4>
                  <small className="d-block">{dayGroup.rows.length} payment{dayGroup.rows.length === 1 ? '' : 's'}</small>
                </div>
                <span className="fees-mini-chip is-paid">Total {formatINR(dayGroup.subtotal)}</span>
              </div>
              <div className="tx-card-rows">
                {dayGroup.rows.map(tx => {
                  const mMeta = PAYMENT_METHOD_META[tx.method] || { label: tx.method || 'Payment', cls: 'is-other', icon: 'wallet' };
                  return (
                    <div className="tx-row" key={tx.id}>
                      <div className="tx-row-left">
                        <span className="avatar avatar-student" style={{ width: 30, height: 30, fontSize: 11, flex: '0 0 30px' }}>
                          {String(tx.student_name || 'S')[0]?.toUpperCase() || 'S'}
                        </span>
                        <div className="tx-row-info">
                          <div className="tx-row-title">
                            <strong>{tx.student_name || `Fee #${tx.fee_record}`}</strong>
                            {tx.course_name && <small className="muted">· {tx.course_name}</small>}
                          </div>
                          <div className="fees-pay-tx-meta mt-1">
                            <span className={`fees-method-pill ${mMeta.cls}`}><AppIcon name={mMeta.icon} size={11} />{mMeta.label}</span>
                            {tx.timeLabel && <small className="muted">{tx.timeLabel}</small>}
                            {tx.reference && <span className="fees-ref-text">Ref: {tx.reference}</span>}
                            {tx.remarks && <small className="muted">· {tx.remarks}</small>}
                          </div>
                        </div>
                      </div>
                      <div className="tx-row-right">
                        <strong className="tx-amount text-success">+{formatINR(tx.amount)}</strong>
                        {isAdmin && (
                          <div className="d-inline-flex align-items-center gap-1">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary button-icon"
                              onClick={() => onEditPayment?.(tx)}
                            >
                              <AppIcon name="edit" size={13} />
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger button-icon"
                              onClick={() => onDeletePayment?.(tx)}
                              title="Delete payment"
                            >
                              <AppIcon name="trash" size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function OverviewDashboard({ user, data, visibleSections, pwa, onNavigate, onAddStudent, onSelectSession }) {
  const role = String(user?.role || '').toUpperCase();
  const loading = Boolean(data?.loading);
  const departments = data?.departments || [];
  const courses = data?.courses || [];
  const faculty = data?.faculty || [];
  const students = data?.students || [];
  const batches = data?.batches || [];
  const sessions = data?.sessions || [];
  const attendance = data?.attendance || [];
  const fees = data?.fees || [];

  const todayIso = useTodayIso();
  const todayLabel = new Date(`${todayIso}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const activeDepts = departments.filter(d => d.is_active !== false);
  const activeCourses = courses.filter(c => c.is_active !== false);
  const activeFaculty = faculty.filter(f => f.is_active !== false);
  const activeBatches = batches.filter(b => b.status === 'ACTIVE');
  const plannedBatches = batches.filter(b => b.status === 'PLANNED');
  const completedBatches = batches.filter(b => b.status === 'COMPLETED');

  const attSummary = summarizeAttendanceStatuses(attendance);
  const sessionStats = sessions.reduce((acc, ses) => {
    const key = getSessionStatusMeta(ses).key;
    if (key === 'LIVE') acc.live += 1;
    else if (key === 'PLANNED') acc.planned += 1;
    else acc.completed += 1;
    return acc;
  }, { live: 0, planned: 0, completed: 0 });

  const prioritizedSessions = [...sessions].sort((a, b) => {
    const rank = ses => {
      const k = getSessionStatusMeta(ses).key;
      if (k === 'LIVE') return 0;
      if (k === 'PLANNED') return 1;
      return 2;
    };
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    const keyA = rank(a) === 2 ? -String(a.date || '').localeCompare(String(b.date || '')) : String(a.date || '').localeCompare(String(b.date || ''));
    return keyA || String(a.starts_at || '').localeCompare(String(b.starts_at || ''));
  }).slice(0, 5);

  const feeTotals = fees.reduce((acc, row) => {
    acc.billed += Number(row.total_fee || 0);
    acc.paid += Number(row.total_paid || 0);
    acc.balance += Number(row.balance || 0);
    acc.discount += Number(row.discount_amount || 0);
    if (row.status === 'PAID') acc.paidCount += 1;
    else if (row.status === 'WAIVED') acc.waivedCount += 1;
    else acc.openCount += 1;
    return acc;
  }, { billed: 0, paid: 0, balance: 0, discount: 0, paidCount: 0, openCount: 0, waivedCount: 0 });
  const collectedPct = feeTotals.billed > 0 ? Math.min(100, Math.round((feeTotals.paid / feeTotals.billed) * 100)) : 0;

  const pendingFees = fees
    .filter(f => Number(f.balance || 0) > 0 && f.status !== 'WAIVED')
    .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0) || String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')))
    .slice(0, 4);

  const attByBatch = new Map();
  for (const rec of attendance) {
    const k = getAttendanceBatchKey(rec);
    if (!attByBatch.has(k)) attByBatch.set(k, []);
    attByBatch.get(k).push(rec);
  }

  const deptSummaryMap = new Map();
  for (const d of activeDepts) {
    deptSummaryMap.set(d.name, { name: d.name, courses: 0, activeBatches: 0, students: 0 });
  }
  const ensureDept = name => {
    const key = name || 'Unassigned';
    if (!deptSummaryMap.has(key)) deptSummaryMap.set(key, { name: key, courses: 0, activeBatches: 0, students: 0 });
    return deptSummaryMap.get(key);
  };
  for (const c of activeCourses) ensureDept(c.department_name).courses += 1;
  for (const b of activeBatches) ensureDept(b.department_name).activeBatches += 1;
  for (const s of students) ensureDept(s.department_name).students += 1;
  const deptSummaries = Array.from(deptSummaryMap.values())
    .sort((a, b) => (b.activeBatches - a.activeBatches) || (b.courses - a.courses) || a.name.localeCompare(b.name));

  const runningBatches = [...activeBatches, ...plannedBatches].slice(0, 6);

  const roleMeta = {
    ADMIN: {
      title: 'Administrator',
      summary: 'Full catalog, admissions, batches, attendance & fee controls',
      capabilities: [
        'Create & organize departments, courses, modules, and fee packages',
        'Admit students, enroll across departments, and issue account credentials',
        'Schedule batch sessions, record attendance, apply fee discounts & payments',
      ],
    },
    FACULTY: {
      title: 'Faculty Instructor',
      summary: 'Assigned batches, class sessions & student attendance registers',
      capabilities: [
        'Manage teaching batches and schedule daily or upcoming sessions',
        'Mark Present, Absent, Late, or Leave across batch rosters',
        'Track batch attendance trends and student regularity on Overview',
      ],
    },
    STUDENT: {
      title: 'Student Learner',
      summary: 'Personal course modules, class schedule, attendance & fees',
      capabilities: [
        'Track upcoming class sessions and view batch attendance calendar',
        'Update self-attendance during live scheduled session windows',
        'Review course fees, scholarships, payment history, and due balances',
      ],
    },
  }[role] || {
    title: 'Member',
    summary: 'Role-scoped workspace access',
    capabilities: ['View records assigned to your account role'],
  };

  const sectionNotes = {
    Departments: `${departments.length} departments · Institute structure`,
    Faculty: `${activeFaculty.length} active instructor${activeFaculty.length === 1 ? '' : 's'}`,
    Courses: `${activeCourses.length} courses · Durations & standard fees`,
    Modules: 'Course modules & fixed / dual-track packages',
    Students: `${students.length} active student${students.length === 1 ? '' : 's'} & enrollments`,
    'Batches & Sessions': `${activeBatches.length} active · ${sessions.length} scheduled sessions`,
    Attendance: `${attendance.length} records · ${attendance.length ? `${attSummary.pct}% rate` : 'Calendar & Table'}`,
    Fees: fees.length ? `${formatINR(feeTotals.balance)} pending · ${feeTotals.openCount} open` : 'Tuition ledgers, discounts & payments',
  };

  return (
    <>
      <div className="welcome-panel ov-welcome">
        <div className="ov-welcome-copy">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <span className="welcome-tag">WELCOME BACK · {todayLabel.toUpperCase()}</span>
            {user?.role && <RoleBadge role={user.role} />}
          </div>
          <h2>Welcome, {user?.display_name || user?.username || 'there'}.</h2>
          <p>{roleMeta.summary}. Track academic activity, batch schedules, attendance health, and fee status from one view.</p>
          <div className="ov-welcome-actions">
            {role === 'ADMIN' && (
              <button type="button" className="btn btn-sm ov-cta-primary button-icon" onClick={onAddStudent}>
                <AppIcon name="plus" size={14} />
                Add student
              </button>
            )}
            <button type="button" className="btn btn-sm ov-cta-ghost button-icon" onClick={() => onNavigate('Batches & Sessions')}>
              <AppIcon name="Batches & Sessions" size={14} />
              Batches &amp; Sessions
            </button>
            <button type="button" className="btn btn-sm ov-cta-ghost button-icon" onClick={() => onNavigate('Attendance')}>
              <AppIcon name="Attendance" size={14} />
              Attendance
            </button>
          </div>
        </div>
        <div className="welcome-orbit"><i /><i /><i /></div>
      </div>

      <div className="stat-grid">
        <button
          type="button"
          className="stat-card stat-card-role text-start"
          onClick={() => onNavigate('My Profile')}
          title="Open My Profile & account settings"
        >
          <span className="stat-icon violet"><AppIcon name="shield" size={18} /></span>
          <small>My Role</small>
          <strong className="role-value d-inline-flex align-items-center mt-1">
            {user?.role ? <RoleBadge role={user.role} size="lg" /> : '-'}
          </strong>
          <span className="stat-note">{roleMeta.title}{user?.username ? ` · @${user.username}` : ''}</span>
        </button>

        {role === 'STUDENT' ? (
          <button type="button" className="stat-card text-start" onClick={() => onNavigate('Attendance')}>
            <span className="stat-icon blue"><AppIcon name="Attendance" size={18} /></span>
            <small>My Attendance</small>
            <strong>{loading ? '-' : `${attSummary.pct}%`}</strong>
            <span className="stat-note">{attSummary.counts.PRESENT} present · {attSummary.total} sessions</span>
          </button>
        ) : (
          <button type="button" className="stat-card text-start" onClick={() => onNavigate('Students')}>
            <span className="stat-icon blue"><AppIcon name="Students" size={18} /></span>
            <small>Students</small>
            <strong>{loading ? '-' : students.length}</strong>
            <span className="stat-note">{activeFaculty.length} faculty · {activeDepts.length} departments</span>
          </button>
        )}

        <button type="button" className="stat-card text-start" onClick={() => onNavigate('Batches & Sessions')}>
          <span className="stat-icon green"><AppIcon name="Sessions" size={18} /></span>
          <small>Active batches</small>
          <strong>{loading ? '-' : activeBatches.length}</strong>
          <span className="stat-note">{batches.length} total · {plannedBatches.length} planned · {sessions.length} sessions</span>
        </button>

        {role === 'STUDENT' ? (
          <button type="button" className="stat-card text-start" onClick={() => onNavigate('Fees')}>
            <span className="stat-icon orange"><AppIcon name="wallet" size={18} /></span>
            <small>Fee balance</small>
            <strong>{loading ? '-' : formatINR(feeTotals.balance)}</strong>
            <span className="stat-note">of {formatINR(feeTotals.billed)} billed</span>
          </button>
        ) : (
          <button type="button" className="stat-card text-start" onClick={() => onNavigate('Courses')}>
            <span className="stat-icon orange"><AppIcon name="Courses" size={18} /></span>
            <small>Courses</small>
            <strong>{loading ? '-' : activeCourses.length}</strong>
            <span className="stat-note">Across {activeDepts.length} departments</span>
          </button>
        )}
      </div>

      <div className="ov-detail-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Attendance &amp; sessions</h3>
              <p>Regularity overview and upcoming class schedule</p>
            </div>
            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onNavigate('Attendance')}>
              Open <AppIcon name="chevronRight" size={13} />
            </button>
          </div>
          <div className="ov-att-bar-wrap">
            <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
              <strong style={{ fontSize: 13 }}>Overall attendance rate</strong>
              <span className={`att-pill ${rateHealthClass(attSummary.pct)}`} style={{ minWidth: 46 }}>
                {attSummary.total ? `${attSummary.pct}%` : '-'}
              </span>
            </div>
            <div className="ov-progress-track" aria-hidden="true">
              <i className={rateHealthClass(attSummary.pct)} style={{ width: `${attSummary.total ? attSummary.pct : 0}%` }} />
            </div>
            <div className="d-flex gap-1 flex-wrap mt-2">
              <span className="att-pill att-present">P: {attSummary.counts.PRESENT}</span>
              <span className="att-pill att-absent">A: {attSummary.counts.ABSENT}</span>
              <span className="att-pill att-late">L: {attSummary.counts.LATE}</span>
              <span className="att-pill att-leave">LV: {attSummary.counts.LEAVE}</span>
              {sessionStats.live > 0 && <span className="att-pill att-live">Live: {sessionStats.live}</span>}
              {sessionStats.planned > 0 && <span className="att-pill att-planned">Planned: {sessionStats.planned}</span>}
            </div>
          </div>

          <div className="ov-subhead mt-3 mb-2">Recent &amp; upcoming sessions ({sessions.length})</div>
          {prioritizedSessions.length === 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>No sessions scheduled yet.</div>
          ) : (
            <div className="ov-list">
              {prioritizedSessions.map(ses => {
                const st = getSessionStatusMeta(ses);
                return (
                  <button type="button" className="ov-list-row" key={ses.id} onClick={() => (onSelectSession ? onSelectSession(ses) : onNavigate('Batches & Sessions'))}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <strong className="text-break">{ses.batch_name || `Batch #${ses.batch}`}</strong>
                        {ses.department_name && <span className="cm-subpill">{ses.department_name}</span>}
                      </div>
                      <small className="muted d-block mt-1 text-break">
                        {formatRecordValue('date', ses.date)} · {String(ses.starts_at || '').slice(0, 5)}–{String(ses.ends_at || '').slice(0, 5)}
                        {ses.topic ? ` · ${ses.topic}` : ''}
                      </small>
                    </div>
                    <span className={`att-status-badge flex-shrink-0 ${st.badgeCls}`}>{st.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Fee collection &amp; balances</h3>
              <p>Billed tuition, receipts, scholarships &amp; due balances</p>
            </div>
            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onNavigate('Fees')}>
              Open <AppIcon name="chevronRight" size={13} />
            </button>
          </div>
          <div className="enr-fee-grid mt-3">
            <div className="enr-fee-card">
              <small>Total billed</small>
              <strong>{formatINR(feeTotals.billed)}</strong>
            </div>
            <div className="enr-fee-card is-paid">
              <small>Collected ({collectedPct}%)</small>
              <strong>{formatINR(feeTotals.paid)}</strong>
            </div>
            <div className="enr-fee-card is-balance">
              <small>Pending balance</small>
              <strong>{formatINR(feeTotals.balance)}</strong>
            </div>
          </div>
          <div className="ov-progress-track mt-2" aria-hidden="true">
            <i className="is-good" style={{ width: `${collectedPct}%` }} />
          </div>
          <div className="d-flex gap-2 flex-wrap mt-2">
            <span className="cm-subpill">Paid: {feeTotals.paidCount}</span>
            <span className="cm-subpill">Open: {feeTotals.openCount}</span>
            {feeTotals.waivedCount > 0 && <span className="cm-subpill">Waived: {feeTotals.waivedCount}</span>}
            {feeTotals.discount > 0 && <span className="cm-subpill text-success">Discounts: {formatINR(feeTotals.discount)}</span>}
          </div>

          <div className="ov-subhead mt-3 mb-2">Top pending balances ({pendingFees.length})</div>
          {pendingFees.length === 0 ? (
            <div className="muted" style={{ fontSize: 12 }}>All billed fees are cleared or waived.</div>
          ) : (
            <div className="ov-list">
              {pendingFees.map(f => (
                <button type="button" className="ov-list-row" key={f.id} onClick={() => onNavigate('Fees')}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <strong className="text-break">{f.student_name || 'Student'}</strong>
                      {f.course_name && <span className="cm-subpill">{f.course_name}</span>}
                    </div>
                    <small className="muted d-block mt-1">
                      {f.department_name || 'Unassigned'}
                      {f.due_date ? ` · Due ${formatRecordValue('date', f.due_date)}` : ''}
                    </small>
                  </div>
                  <strong className="text-nowrap" style={{ color: '#c2410c', fontSize: 13 }}>{formatINR(f.balance)}</strong>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="panel records-panel" style={{ marginBottom: 16 }} aria-label="Attendance report & analytics">
        <div className="table-toolbar">
          <div>
            <h3>Attendance report &amp; analytics</h3>
            <p>KPIs, attendance trends, batch comparisons, and student regularity</p>
          </div>
          <div className="table-toolbar-controls d-flex align-items-center gap-2 flex-wrap">
            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onNavigate('Attendance')}>
              Open attendance <AppIcon name="chevronRight" size={13} />
            </button>
            <span className="panel-badge">{attendance.length} RECORD{attendance.length === 1 ? '' : 'S'}</span>
          </div>
        </div>
        {loading && attendance.length === 0 && batches.length === 0 && sessions.length === 0 ? (
          <RecordsSkeleton />
        ) : (
          <AttendanceReportDashboard items={attendance} batches={batches} sessions={sessions} userRole={role} />
        )}
      </section>

      <div className="ov-detail-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Departments &amp; catalog</h3>
              <p>{activeDepts.length} departments · {activeCourses.length} active courses</p>
            </div>
            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onNavigate('Departments')}>
              View all <AppIcon name="chevronRight" size={13} />
            </button>
          </div>
          {deptSummaries.length === 0 ? (
            <div className="muted mt-3" style={{ fontSize: 12 }}>No departments loaded yet.</div>
          ) : (
            <div className="ov-dept-list mt-3">
              {deptSummaries.map(d => (
                <button type="button" className="ov-dept-row" key={d.name} onClick={() => onNavigate('Courses')}>
                  <strong className="text-break">{d.name}</strong>
                  <div className="d-flex gap-1 flex-wrap justify-content-end">
                    <span className="cm-subpill">{d.courses} course{d.courses === 1 ? '' : 's'}</span>
                    <span className="cm-subpill">{d.activeBatches} active batch{d.activeBatches === 1 ? '' : 'es'}</span>
                    {role !== 'STUDENT' && <span className="enr-count-chip">{d.students} student{d.students === 1 ? '' : 's'}</span>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Running &amp; planned batches</h3>
              <p>{activeBatches.length} active · {plannedBatches.length} planned · {completedBatches.length} completed</p>
            </div>
            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onNavigate('Batches & Sessions')}>
              View all <AppIcon name="chevronRight" size={13} />
            </button>
          </div>
          {runningBatches.length === 0 ? (
            <div className="muted mt-3" style={{ fontSize: 12 }}>No active or planned batches right now.</div>
          ) : (
            <div className="ov-list mt-3">
              {runningBatches.map(b => {
                const bAtt = attByBatch.get(getBatchObjectKey(b)) || [];
                const bPct = bAtt.length ? `${summarizeAttendanceStatuses(bAtt).pct}%` : null;
                return (
                  <button type="button" className="ov-list-row" key={b.id} onClick={() => onNavigate('Batches & Sessions')}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <strong className="text-break">{b.name}</strong>
                        <span className={`mod-assign-pill ${b.status === 'ACTIVE' ? 'is-ongoing' : 'is-planned'}`}>{b.status}</span>
                      </div>
                      <small className="muted d-block mt-1 text-break">
                        {b.department_name || 'Unassigned'} · {b.module_name || b.course_name || ''}
                        {b.faculty_names?.length ? ` · ${b.faculty_names.join(', ')}` : ''}
                      </small>
                    </div>
                    <div className="d-flex align-items-center gap-1 flex-shrink-0">
                      <span className="enr-count-chip">{(b.students || []).length} stu</span>
                      {bPct && <span className="att-pill att-present">{bPct}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="lower-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Quick workspaces</h3>
              <p>Jump directly to any module</p>
            </div>
            <span className="panel-badge">WORKSPACES</span>
          </div>
          <div className="quick-links">
            {visibleSections.slice(1).map((name, i) => (
              <button key={name} onClick={() => onNavigate(name)}>
                <span className={`quick-icon q${i % 4}`}><AppIcon name={name} size={17} /></span>
                <span>
                  <strong>{name}</strong>
                  <small>{sectionNotes[name] || 'View and manage records'}</small>
                </span>
                <span className="quick-arrow" aria-hidden="true"><AppIcon name="chevronRight" size={14} /></span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel note-panel">
          <div className="note-icon"><AppIcon name="shield" size={17} /></div>
          <p className="eyebrow">ROLE ACCESS &amp; SYSTEM</p>
          <h3>{roleMeta.title} permissions</h3>
          <ul className="ov-cap-list">
            {roleMeta.capabilities.map((cap, idx) => (
              <li key={idx}><AppIcon name="checkCircle" size={13} /> <span>{cap}</span></li>
            ))}
          </ul>
          <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mt-3">
            <div className="api-status m-0"><span className={`online-dot ${pwa.isOffline ? 'is-offline' : ''}`} /> {pwa.isOffline ? 'Offline mode' : 'API workspace ready'}</div>
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => onNavigate('My Profile')}>My Profile</button>
          </div>
        </section>
      </div>
    </>
  );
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
                          {course.duration_months && <span className="cm-subpill d-inline-flex align-items-center gap-1"><AppIcon name="clock" size={11} />{course.duration_months} months</span>}
                          <span className="cm-subpill d-inline-flex align-items-center gap-1"><AppIcon name="wallet" size={11} />₹{Number(course.standard_fee || 0).toLocaleString('en-IN')}</span>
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
  return <SwipeModalBackdrop className="crop-modal-backdrop" role="presentation" onClose={onCancel}><section className="crop-modal" role="dialog" aria-modal="true" aria-labelledby="crop-title"><div className="crop-modal-heading"><div><h3 id="crop-title">Crop profile picture</h3><p>Drag the image and adjust zoom to frame your photo.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={onCancel}><AppIcon name="close" size={15} />Close</button></div><div className="crop-frame" ref={frameRef} onPointerDown={event => { if (!crop) return; event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { clientX: event.clientX, clientY: event.clientY }; }} onPointerMove={moveCrop} onPointerUp={endCropDrag} onPointerCancel={endCropDrag}>
    <img ref={imageRef} src={imageUrl} alt="Crop preview" onLoad={initializeCrop} draggable="false" style={crop ? { left: crop.x, top: crop.y, width: crop.naturalWidth * crop.baseScale * crop.zoom, height: crop.naturalHeight * crop.baseScale * crop.zoom } : undefined} />
  </div><label className="crop-zoom-label">Zoom<input type="range" min="1" max="3" step="0.01" value={crop?.zoom || 1} disabled={!crop} onChange={event => changeZoom(event.target.value)} /></label><div className="crop-actions"><button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button><button type="button" className="btn btn-primary" disabled={!crop} onClick={applyCrop}>Use cropped photo</button></div></section></SwipeModalBackdrop>;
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
    <div className="profile-heading"><div className="profile-avatar-wrapper"><div className={`avatar profile-avatar avatar-${(user?.role || '').toLowerCase()}`}>{user?.profile_picture ? <img src={user.profile_picture} alt="Profile" /> : initials}</div>{user?.role === 'ADMIN' && <span className="avatar-corner-badge badge-admin" title="Administrator"><AppIcon name="shield" size={12} /></span>}{user?.role === 'FACULTY' && <span className="avatar-corner-badge badge-faculty" title="Faculty"><AppIcon name="graduation" size={12} /></span>}{user?.role === 'STUDENT' && <span className="avatar-corner-badge badge-student" title="Student"><AppIcon name="user" size={12} /></span>}</div><div className="profile-heading-copy"><div className="d-flex align-items-center gap-2 flex-wrap"><h3 className="m-0">{user?.display_name || 'Profile information'}</h3>{user?.role && <RoleBadge role={user.role} size="lg" />}</div><p className="mt-1 mb-0">{user?.role ? `${user.role === 'ADMIN' ? 'Administrator' : user.role === 'FACULTY' ? 'Faculty Member' : 'Student'} account` : 'User account'}</p></div><div className="profile-action-group"><button type="button" className="btn btn-primary button-icon" onClick={() => setEditing(true)}><AppIcon name="edit" size={16} />Edit profile</button><button type="button" className="btn btn-outline-secondary button-icon profile-signout-btn" onClick={onLogout}><AppIcon name="logout" size={16} />Sign out</button></div></div>
    <dl className="profile-details">{details.map(([label, value]) => <div className="profile-detail" key={label}><dt>{label}</dt><dd>{value ? formatRecordValue(label, value) : 'Not provided'}</dd></div>)}</dl>
  </section>;
  return <form className="panel profile-panel" onSubmit={submit}>
    <div className="profile-heading"><div className="profile-avatar-wrapper"><div className={`avatar profile-avatar avatar-${(user?.role || '').toLowerCase()}`}>{photoPreview ? <img src={photoPreview} alt="Profile preview" /> : initials}</div>{user?.role === 'ADMIN' && <span className="avatar-corner-badge badge-admin" title="Administrator"><AppIcon name="shield" size={12} /></span>}{user?.role === 'FACULTY' && <span className="avatar-corner-badge badge-faculty" title="Faculty"><AppIcon name="graduation" size={12} /></span>}{user?.role === 'STUDENT' && <span className="avatar-corner-badge badge-student" title="Student"><AppIcon name="user" size={12} /></span>}</div><div className="profile-heading-copy"><div className="d-flex align-items-center gap-2 flex-wrap"><h3 className="m-0">Edit profile</h3>{user?.role && <RoleBadge role={user.role} size="lg" />}</div><p className="mt-1 mb-0">{user?.role ? `${user.role === 'ADMIN' ? 'Administrator' : user.role === 'FACULTY' ? 'Faculty Member' : 'Student'} account` : 'User account'}</p></div></div>
    <div className="profile-photo-control"><span className="form-label">Profile picture</span><input ref={galleryInput} className="visually-hidden" type="file" accept="image/*" onChange={choosePhoto} /><input ref={cameraInput} className="visually-hidden" type="file" accept="image/*" capture="user" onChange={choosePhoto} /><div className="profile-photo-actions"><button type="button" className="btn btn-outline-primary button-icon" onClick={openCamera}><AppIcon name="camera" size={16} />Use camera</button><button type="button" className="btn btn-outline-secondary button-icon" onClick={() => galleryInput.current?.click()}><AppIcon name="image" size={16} />Choose from gallery</button>{photoPreview && <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => { setPhotoPreview(''); setPhotoFile(null); setClearPicture(true); }}><AppIcon name="trash" size={15} />Remove picture</button>}</div><small>PNG, JPG, GIF, or WebP. Up to 5 MB.</small></div>
    {profileError && <div className="alert alert-danger mt-3 mb-0" role="alert">{profileError}</div>}
    <div className="profile-form-grid"><label className="profile-field"><span className="form-label">Full name</span><input className="form-control" value={name} onChange={event => setName(event.target.value)} autoComplete="name" maxLength={200} required /></label><label className="profile-field"><span className="form-label">Email</span><input className="form-control" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></label>{['STUDENT', 'FACULTY'].includes(user?.role) && <label className="profile-field"><span className="form-label">Mobile</span><input className="form-control" type="tel" value={mobile} onChange={event => { setMobile(event.target.value); setProfileError(''); }} autoComplete="tel" maxLength={30} aria-invalid={Boolean(profileError)} /></label>}<label className="profile-field"><span className="form-label">Username</span><input className="form-control" value={user?.username || ''} readOnly aria-readonly="true" /></label></div>
    <div className="profile-save-row"><button type="button" className="btn btn-outline-secondary" onClick={cancelEdit} disabled={saving}>Cancel</button><button className="btn btn-primary button-icon" disabled={saving}><AppIcon name="save" size={16} />{saving ? 'Saving...' : 'Save profile'}</button></div>
    {cameraOpen && <SwipeModalBackdrop className="camera-modal-backdrop" role="presentation" onClose={stopCamera}><section className="camera-modal" role="dialog" aria-modal="true" aria-labelledby="camera-title"><div className="crop-modal-heading"><div><h3 id="camera-title">Take profile photo</h3><p>Position yourself in the camera preview.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={stopCamera}><AppIcon name="close" size={15} />Close</button></div>{cameraError && <div className="alert alert-warning mt-3 mb-0" role="alert"><div>{cameraError}</div><div className="mt-2"><button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { stopCamera(); cameraInput.current?.click(); }}><AppIcon name="camera" size={15} />Take photo with device camera</button></div></div>}{cameraStream.current && <video ref={videoRef} className="camera-preview" autoPlay playsInline muted />}{cameraStream.current && <div className="crop-actions"><button type="button" className="btn btn-outline-secondary" onClick={stopCamera}>Cancel</button><button type="button" className="btn btn-primary" onClick={captureCameraPhoto}>Capture photo</button></div>}</section></SwipeModalBackdrop>}    {cropSource && <ProfileImageCropper imageUrl={cropSource} onCancel={() => setCropSource('')} onApply={(file, preview) => { setPhotoFile(file); setPhotoPreview(preview); setClearPicture(false); setCropSource(''); }} />}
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

function useFloatingMenuStyle(open, triggerRef, menuRef) {
  const [menuStyle, setMenuStyle] = useState(null);

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') {
      setMenuStyle(null);
      return undefined;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const inModal = Boolean(trigger.closest('.modal-backdrop-custom, .crop-modal-backdrop, .camera-modal-backdrop'));
      const topbarRect = inModal ? null : document.querySelector('.topbar')?.getBoundingClientRect();
      const topFloor = topbarRect ? Math.max(12, Math.round(topbarRect.bottom) + 6) : 12;
      const viewportH = window.innerHeight;
      const viewportW = window.innerWidth;
      const spaceBelow = viewportH - rect.bottom - 12;
      const spaceAbove = rect.top - topFloor - 6;
      const placeAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
      const availableHeight = placeAbove ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(110, Math.min(340, Math.floor(availableHeight)));
      const menuWidth = Math.min(Math.max(Math.round(rect.width), 190), viewportW - 24);
      const left = Math.max(12, Math.min(Math.round(rect.left), viewportW - menuWidth - 12));
      const baseTop = Math.round(rect.bottom + 6);

      setMenuStyle({
        position: 'fixed',
        top: placeAbove ? 'auto' : Math.max(inModal ? 12 : Math.max(12, Math.round(topbarRect?.bottom || 0)), baseTop),
        bottom: placeAbove ? Math.max(12, Math.round(viewportH - rect.top + 6)) : 'auto',
        left,
        right: 'auto',
        width: menuWidth,
        minWidth: menuWidth,
        maxWidth: viewportW - 24,
        maxHeight,
        zIndex: inModal ? 1090 : 80,
        margin: 0,
        transformOrigin: placeAbove ? 'bottom left' : 'top left',
      });
    };

    updatePosition();
    const handleScroll = event => {
      if (menuRef.current && menuRef.current.contains(event.target)) return;
      updatePosition();
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, triggerRef, menuRef]);

  return menuStyle;
}

function ThemedSelect({ name, value, defaultValue, onChange, required = false, multiple = false, disabled = false, children }) {
  const [open, setOpen] = useState(false);
  const [localValue, setLocalValue] = useState(() => multiple ? (Array.isArray(defaultValue) ? defaultValue.map(String) : []) : String(defaultValue ?? ''));
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const menuStyle = useFloatingMenuStyle(open, triggerRef, menuRef);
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

  useEffect(() => {
    if (!open) return undefined;
    const handleOutsideMouseDown = event => {
      if (wrapperRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const handleEscape = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [open]);

  function changeSelection(optionValue) {
    if (multiple) {
      const next = selectedValues.includes(optionValue)
        ? selectedValues.filter(selected => selected !== optionValue)
        : [...selectedValues, optionValue];
      if (value === undefined) setLocalValue(next);
      onChange?.({ target: { name, value: next, selectedOptions: next.map(val => ({ value: val })) } });
      return;
    }
    if (value === undefined) setLocalValue(optionValue);
    onChange?.({ target: { name, value: optionValue } });
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  }

  const menuNode = open ? (
    <div
      ref={menuRef}
      data-portal-dropdown="true"
      className="workspace-dropdown department-dropdown form-dropdown-menu is-portal"
      style={menuStyle || { visibility: 'hidden' }}
      role="listbox"
      aria-label={placeholderOption?.props.children || name || 'Options'}
      aria-multiselectable={multiple || undefined}
    >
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
    </div>
  ) : null;

  return <div
    ref={wrapperRef}
    className="form-dropdown"
    data-form-dropdown="true"
    data-required={required ? 'true' : 'false'}
    data-selected={hasSelection ? 'true' : 'false'}
    data-field-label={placeholderOption?.props.children || name || 'option'}
    onBlur={event => {
      if (wrapperRef.current?.contains(event.relatedTarget) || menuRef.current?.contains(event.relatedTarget)) return;
      setOpen(false);
    }}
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
    {menuNode && typeof document !== 'undefined' ? createPortal(menuNode, document.body) : menuNode}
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
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const menuStyle = useFloatingMenuStyle(open, triggerRef, menuRef);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutsideMouseDown = event => {
      if (wrapperRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const handleEscape = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [open]);

  const menuNode = open ? (
    <div
      ref={menuRef}
      data-portal-dropdown="true"
      className="workspace-dropdown department-dropdown form-dropdown-menu is-portal"
      style={menuStyle || { visibility: 'hidden' }}
      role="listbox"
      aria-label="Departments"
    >
      <button type="button" role="option" aria-selected={!selected} className={!selected ? 'active' : ''} onClick={() => { setSelected(''); setOpen(false); }}>No department</button>
      {options.map(name => <button type="button" role="option" aria-selected={selected === name} className={selected === name ? 'active' : ''} key={name} onClick={() => { setSelected(name); setOpen(false); }}>{name}</button>)}
    </div>
  ) : null;

  return <div
    ref={wrapperRef}
    className="workspace-switcher department-switcher"
    onBlur={event => {
      if (wrapperRef.current?.contains(event.relatedTarget) || menuRef.current?.contains(event.relatedTarget)) return;
      setOpen(false);
    }}
  >
    <input type="hidden" name="department" value={selected} />
    <button ref={triggerRef} type="button" className="crumb-select department-select" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>{selected || 'Select department'}</button>
    {menuNode && typeof document !== 'undefined' ? createPortal(menuNode, document.body) : menuNode}
  </div>;
}

export default function App() {
  const pwa = usePwa();
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(readAuthHint);
  const [user, setUser] = useState(null);
  const [section, setSection] = useState(() => {
    if (typeof window === 'undefined') return 'Overview';
    const requested = new URLSearchParams(window.location.search).get('section');
    return requested && sections.includes(requested) && requested !== 'Account Credentials' ? requested : 'Overview';
  });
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
  const [editingStudentEnrollments, setEditingStudentEnrollments] = useState([]);
  const [studentFormTargetEnrollmentId, setStudentFormTargetEnrollmentId] = useState('');
  const [studentFormEnrolling, setStudentFormEnrolling] = useState(true);
  const [studentFormCourseDept, setStudentFormCourseDept] = useState('');
  const [studentFormCourse, setStudentFormCourse] = useState('');
  const [studentFormPackage, setStudentFormPackage] = useState('');
  const [studentFormSelectionType, setStudentFormSelectionType] = useState('FIXED');
  const [studentFormSelectedMods, setStudentFormSelectedMods] = useState([]);
  const [studentFormBaseFee, setStudentFormBaseFee] = useState('');
  const [studentFormDiscount, setStudentFormDiscount] = useState('0');
  const [studentFormDiscountReason, setStudentFormDiscountReason] = useState('');
  const [studentFormPayment, setStudentFormPayment] = useState('');
  const [showFacultyForm, setShowFacultyForm] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState(null);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [recordFormKind, setRecordFormKind] = useState(null);
  const [batchesViewMode, setBatchesViewMode] = useState('batches');
  const [studentsViewMode, setStudentsViewMode] = useState('directory');
  const [feesViewMode, setFeesViewMode] = useState('fees');
  const [paymentsItems, setPaymentsItems] = useState([]);
  const [feeEnrollments, setFeeEnrollments] = useState([]);
  const [feeBatches, setFeeBatches] = useState([]);
  const [studentEnrollments, setStudentEnrollments] = useState([]);
  const [sessionsItems, setSessionsItems] = useState([]);
  const [batchSessionsMap, setBatchSessionsMap] = useState({});
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);
  const [editingModule, setEditingModule] = useState(null);
  const [editingPackage, setEditingPackage] = useState(null);
  const [editingBatch, setEditingBatch] = useState(null);
  const [editingSession, setEditingSession] = useState(null);
  const [editingFeeRecord, setEditingFeeRecord] = useState(null);
  const [editingPayment, setEditingPayment] = useState(null);
  const [packageFormCourses, setPackageFormCourses] = useState([]);
  const [packageFormModules, setPackageFormModules] = useState([]);
  const [packageFormIsDefault, setPackageFormIsDefault] = useState(false);
  const [packageFormFee, setPackageFormFee] = useState('');
  const [selectedBatchModule, setSelectedBatchModule] = useState('');
  const [batchDays, setBatchDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [batchStartTime, setBatchStartTime] = useState('12:00');
  const [batchEndTime, setBatchEndTime] = useState('13:30');
  const [batchStartDate, setBatchStartDate] = useState('');
  const [batchName, setBatchName] = useState('');
  const [batchNameEdited, setBatchNameEdited] = useState(false);
  const [selectedSessionBatch, setSelectedSessionBatch] = useState('');
  const [selectedSessionBatchDetail, setSelectedSessionBatchDetail] = useState(null);
  const [sessionBatchLoading, setSessionBatchLoading] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [selectedSessionDetail, setSelectedSessionDetail] = useState(null);
  const [sessionFocusTarget, setSessionFocusTarget] = useState(null);
  const [savingSessionFaculty, setSavingSessionFaculty] = useState(false);
  const [sessionBatchFilter, setSessionBatchFilter] = useState('ALL');
  const [selectedStudentDetail, setSelectedStudentDetail] = useState(null);
  const [overviewData, setOverviewData] = useState({ loading: false, departments: [], courses: [], faculty: [], students: [], batches: [], sessions: [], attendance: [], fees: [] });
  const [moduleFormMode, setModuleFormMode] = useState('modules');
  const [attendanceView, setAttendanceView] = useState('calendar');
  const [attendanceBatches, setAttendanceBatches] = useState([]);
  const [attendanceSessions, setAttendanceSessions] = useState([]);
  const [updatingAttendanceId, setUpdatingAttendanceId] = useState(null);
  const effectiveAttendanceView = attendanceView === 'table' ? 'table' : 'calendar';
  const [lookups, setLookups] = useState({ courses: [], modules: [], 'module-packages': [], enrollments: [], sessions: [], 'fee-records': [], faculty: [], students: [], batches: [], departments: [] });
  const effectiveFormSection = recordFormKind === 'session' ? 'Sessions' : recordFormKind === 'batch' ? 'Batches' : recordFormKind === 'payment' ? 'Payments' : section;
  const recordLabel = { Courses: 'course', Modules: 'course module', 'Module packages': 'module package', Batches: 'batch', Departments: 'department', Sessions: 'class session', Fees: 'fee record', Payments: 'payment' }[effectiveFormSection] || 'record';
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

  async function updateAttendanceStatus(record, nextStatus) {
    if (!record?.id || updatingAttendanceId) return;
    setUpdatingAttendanceId(record.id);
    try {
      const updated = await api(`/attendance/${record.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setItems(current => current.map(item => (item.id === updated.id ? updated : item)));
      setSelectedSessionDetail(current => {
        if (!current?.data) return current;
        const nextRows = (current.data.attendance || []).map(row => (row.id === updated.id ? updated : row));
        const nextSummary = {
          total: nextRows.length,
          present: nextRows.filter(r => r.status === 'PRESENT').length,
          absent: nextRows.filter(r => r.status === 'ABSENT').length,
          late: nextRows.filter(r => r.status === 'LATE').length,
          leave: nextRows.filter(r => r.status === 'LEAVE').length,
        };
        return { ...current, data: { ...current.data, attendance: nextRows, summary: nextSummary } };
      });
      notifyToast('Attendance updated', `${record.student_name || 'Student'} marked ${ATTENDANCE_META[nextStatus]?.label || nextStatus}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setUpdatingAttendanceId(null);
    }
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
    if (typeof window !== 'undefined' && window.location.search.includes('section=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('section');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
    let active = true;
    let dismissTimer;
    let removeTimer;
    const hideSplash = () => {
      if (!active || typeof document === 'undefined') return;
      const splash = document.getElementById('app-launch-splash');
      if (!splash) return;
      if (!document.documentElement.classList.contains('is-pwa-standalone')) {
        splash.remove();
        return;
      }
      if (window.__mitSplashSafetyTimer) clearTimeout(window.__mitSplashSafetyTimer);
      const elapsed = Date.now() - (window.__mitSplashStartedAt || Date.now());
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      const waitMs = reducedMotion ? 0 : Math.max(0, 680 - elapsed);
      dismissTimer = setTimeout(() => {
        if (!active) return;
        splash.classList.add('is-leaving');
        removeTimer = setTimeout(() => splash.remove(), 380);
      }, waitMs);
    };
    api('/auth/csrf/').catch(() => {});
    api('/auth/me/')
      .then(data => {
        if (!active) return;
        writeAuthHint(true);
        setUser(data);
        setAuthenticated(true);
      })
      .catch(() => {
        if (!active) return;
        writeAuthHint(false);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
        hideSplash();
      });
    return () => {
      active = false;
      clearTimeout(dismissTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  useEffect(() => {
    if (!authenticated || !['Batches & Sessions', 'Attendance', 'Fees'].includes(section)) return undefined;
    let disposed = false;
    let activeController = null;
    const syncLive = () => {
      if (disposed || document.visibilityState === 'hidden' || showRecordForm || showCreate) return;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      const { signal } = controller;
      if (section === 'Batches & Sessions') {
        Promise.all([fetchAllPages('/batches/', { signal }), fetchAllPages('/sessions/', { signal })])
          .then(([batchData, sessionData]) => {
            if (disposed || signal.aborted) return;
            setItems(batchData);
            setSessionsItems(sessionData);
          })
          .catch(() => {});
      } else if (section === 'Attendance') {
        Promise.all([fetchAllPages('/attendance/', { signal }), fetchAllPages('/batches/', { signal }), fetchAllPages('/sessions/', { signal })])
          .then(([attRows, batchRows, sesRows]) => {
            if (disposed || signal.aborted) return;
            setItems(attRows);
            setAttendanceBatches(batchRows);
            setAttendanceSessions(sesRows);
          })
          .catch(() => {});
      } else if (section === 'Fees') {
        Promise.all([
          fetchAllPages('/fee-records/', { signal }),
          fetchAllPages('/payments/', { signal }),
          fetchAllPages('/enrollments/', { signal }),
          fetchAllPages('/batches/', { signal }),
        ])
          .then(([feeRows, payRows, enrRows, batchRows]) => {
            if (disposed || signal.aborted) return;
            setItems(feeRows);
            setPaymentsItems(payRows);
            setFeeEnrollments(enrRows);
            setFeeBatches(batchRows);
            setLookups(current => ({ ...current, 'fee-records': feeRows, enrollments: enrRows, batches: batchRows }));
          })
          .catch(() => {});
      }
    };
    const intervalId = setInterval(syncLive, 30000);
    window.addEventListener('focus', syncLive);
    return () => {
      disposed = true;
      clearInterval(intervalId);
      window.removeEventListener('focus', syncLive);
      activeController?.abort();
    };
  }, [authenticated, section, showRecordForm, showCreate]);

  useEffect(() => {
    if (!authenticated) return undefined;
    const controller = new AbortController();
    const { signal } = controller;

    if (section === 'Overview') {
      setItems([]);
      const cD = peekCachedPages('/departments/');
      const cC = peekCachedPages('/courses/');
      const cF = peekCachedPages('/faculty/');
      const cS = peekCachedPages('/students/');
      const cB = peekCachedPages('/batches/');
      const cSes = peekCachedPages('/sessions/');
      const cA = peekCachedPages('/attendance/');
      const cFee = peekCachedPages('/fee-records/');
      const hasWarm = Boolean(cD && cC && cF && cS && cB && cSes && cA && cFee);
      if (hasWarm) {
        setOverviewData({
          loading: false,
          departments: cD,
          courses: cC,
          faculty: cF,
          students: visibleStudentRecords(cS, false),
          batches: cB,
          sessions: cSes,
          attendance: cA,
          fees: cFee,
        });
      } else {
        setOverviewData(prev => ({ ...prev, loading: true }));
      }
      const timer = setTimeout(() => {
        Promise.allSettled([
          fetchAllPages('/departments/', { signal }),
          fetchAllPages('/courses/', { signal }),
          fetchAllPages('/faculty/', { signal }),
          fetchAllPages('/students/', { signal }),
          fetchAllPages('/batches/', { signal }),
          fetchAllPages('/sessions/', { signal }),
          fetchAllPages('/attendance/', { signal }),
          fetchAllPages('/fee-records/', { signal }),
        ]).then(([dRes, cRes, fRes, sRes, bRes, sesRes, aRes, feeRes]) => {
          if (signal.aborted) return;
          setOverviewData({
            loading: false,
            departments: dRes.status === 'fulfilled' ? dRes.value : [],
            courses: cRes.status === 'fulfilled' ? cRes.value : [],
            faculty: fRes.status === 'fulfilled' ? fRes.value : [],
            students: sRes.status === 'fulfilled' ? visibleStudentRecords(sRes.value, false) : [],
            batches: bRes.status === 'fulfilled' ? bRes.value : [],
            sessions: sesRes.status === 'fulfilled' ? sesRes.value : [],
            attendance: aRes.status === 'fulfilled' ? aRes.value : [],
            fees: feeRes.status === 'fulfilled' ? feeRes.value : [],
          });
        });
      }, hasWarm ? 0 : 40);
      return () => {
        clearTimeout(timer);
        controller.abort();
      };
    }

    if (['Account Credentials', 'My Profile'].includes(section)) {
      setItems([]);
      return () => controller.abort();
    }

    const resource = apiResources[section];
    const query = section === 'Students' && user?.role === 'ADMIN' && studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';

    const applyWarmCache = () => {
      if (section === 'Batches & Sessions') {
        const b = peekCachedPages('/batches/');
        const s = peekCachedPages('/sessions/');
        if (b && s) { setItems(b); setSessionsItems(s); return true; }
      } else if (section === 'Modules') {
        const m = peekCachedPages('/modules/');
        const p = peekCachedPages('/module-packages/');
        const c = peekCachedPages('/courses/');
        if (m && p && c) { setItems(m); setLookups(curr => ({ ...curr, 'module-packages': p, courses: c })); return true; }
      } else if (section === 'Attendance') {
        const a = peekCachedPages('/attendance/');
        const b = peekCachedPages('/batches/');
        const s = peekCachedPages('/sessions/');
        if (a && b && s) { setItems(a); setAttendanceBatches(b); setAttendanceSessions(s); return true; }
      } else if (section === 'Students') {
        const st = peekCachedPages(`/students/${query}`);
        const enr = peekCachedPages('/enrollments/');
        if (st && enr) { setItems(visibleStudentRecords(st, studentStatusFilter === 'ARCHIVED')); setStudentEnrollments(enr); return true; }
      } else if (section === 'Fees') {
        const fee = peekCachedPages('/fee-records/');
        const pay = peekCachedPages('/payments/');
        const enr = peekCachedPages('/enrollments/');
        const bat = peekCachedPages('/batches/');
        if (fee && pay && enr && bat) {
          setItems(fee);
          setPaymentsItems(pay);
          setFeeEnrollments(enr);
          setFeeBatches(bat);
          setLookups(curr => ({ ...curr, 'fee-records': fee, enrollments: enr, batches: bat }));
          return true;
        }
      } else if (resource) {
        const rows = peekCachedPages(`/${resource}/${query}`);
        if (rows) { setItems(rows); return true; }
      }
      return false;
    };

    const hasWarmSection = applyWarmCache();
    setError('');
    if (!hasWarmSection) {
      setLoading(true);
      setItems([]);
    } else {
      setLoading(false);
    }

    const timer = setTimeout(() => {
      if (section === 'Batches & Sessions') {
        Promise.all([fetchAllPages('/batches/', { signal }), fetchAllPages('/sessions/', { signal })])
          .then(([batchData, sessionData]) => {
            if (signal.aborted) return;
            setItems(batchData);
            setSessionsItems(sessionData);
          })
          .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Modules') {
        Promise.all([fetchAllPages('/modules/', { signal }), fetchAllPages('/module-packages/', { signal }), fetchAllPages('/courses/', { signal })])
          .then(([modData, pkgData, courseData]) => {
            if (signal.aborted) return;
            setItems(modData);
            setLookups(current => ({ ...current, 'module-packages': pkgData, courses: courseData }));
          })
          .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Attendance') {
        Promise.all([fetchAllPages('/attendance/', { signal }), fetchAllPages('/batches/', { signal }), fetchAllPages('/sessions/', { signal })])
          .then(([attRows, batchRows, sesRows]) => {
            if (signal.aborted) return;
            setItems(attRows);
            setAttendanceBatches(batchRows);
            setAttendanceSessions(sesRows);
          })
          .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Students') {
        Promise.all([fetchAllPages(`/students/${query}`, { signal }), fetchAllPages('/enrollments/', { signal })])
          .then(([stuData, enrData]) => {
            if (signal.aborted) return;
            setItems(visibleStudentRecords(stuData, studentStatusFilter === 'ARCHIVED'));
            setStudentEnrollments(enrData);
          })
          .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Fees') {
        Promise.all([
          fetchAllPages('/fee-records/', { signal }),
          fetchAllPages('/payments/', { signal }),
          fetchAllPages('/enrollments/', { signal }),
          fetchAllPages('/batches/', { signal }),
        ])
          .then(([feeRows, payRows, enrRows, batchRows]) => {
            if (signal.aborted) return;
            setItems(feeRows);
            setPaymentsItems(payRows);
            setFeeEnrollments(enrRows);
            setFeeBatches(batchRows);
            setLookups(current => ({ ...current, 'fee-records': feeRows, enrollments: enrRows, batches: batchRows }));
          })
          .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      fetchAllPages(`/${resource}/${query}`, { signal })
        .then(data => {
          if (signal.aborted) return;
          setItems(data);
        })
        .catch(e => { if (e?.name !== 'AbortError') setError(e.message); })
        .finally(() => { if (!signal.aborted) setLoading(false); });
    }, hasWarmSection ? 0 : 40);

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
        writeAuthHint(true);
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
    finally { invalidateApiCache(); writeAuthHint(false); removeSessionValue('issuedCredentials'); removeSessionValue('mit-sidebar-width'); setIssuedCredentials([]); setSidebarWidth(SIDEBAR_DEFAULT_WIDTH); sidebarWidthRef.current = SIDEBAR_DEFAULT_WIDTH; setMobileSidebarOpen(false); setAuthenticated(false); setUser(null); setItems([]); }
  }

  function syncStudentFeeFromEnrollment(enr) {
    const fee = enr?.fee_summary;
    setStudentFormTargetEnrollmentId(enr?.id ? String(enr.id) : '');
    setStudentFormBaseFee(fee ? String(fee.base_fee ?? fee.total_fee ?? '') : '');
    setStudentFormDiscount(fee?.discount_amount != null ? String(fee.discount_amount) : '0');
    setStudentFormDiscountReason(fee?.discount_reason || '');
    setStudentFormPayment('');
  }

  async function openStudentForm(student = null, options = {}) {
    const { enrollNew = false, targetEnrollmentId = '' } = options || {};
    const enrollMode = !student || Boolean(enrollNew);
    setEditingStudent(student);
    setEditingStudentEnrollments([]);
    setStudentFormEnrolling(enrollMode);
    setStudentFormCourseDept('');
    setStudentFormCourse('');
    setStudentFormPackage('');
    setStudentFormSelectionType('FIXED');
    setStudentFormSelectedMods([]);
    if (enrollMode) {
      setStudentFormTargetEnrollmentId('');
      setStudentFormBaseFee('');
      setStudentFormDiscount('0');
      setStudentFormDiscountReason('');
      setStudentFormPayment('');
    } else {
      syncStudentFeeFromEnrollment({ id: student?.fee_summary?.enrollment_id || '', fee_summary: student?.fee_summary });
    }
    setError('');
    setShowCreate(true);
    try {
      const requests = [fetchAllPages('/departments/'), fetchAllPages('/courses/'), fetchAllPages('/modules/'), fetchAllPages('/module-packages/')];
      if (student?.id) requests.push(fetchAllPages(`/enrollments/?student=${student.id}`));
      const [deptRes, courseRes, modRes, pkgRes, enrRes] = await Promise.all(requests);
      setLookups(current => ({
        ...current,
        departments: deptRes,
        courses: courseRes,
        modules: modRes,
        'module-packages': pkgRes,
      }));
      if (enrRes) {
        const stuEnrs = enrRes;
        setEditingStudentEnrollments(stuEnrs);
        if (!enrollMode && stuEnrs.length > 0) {
          const picked = stuEnrs.find(e => String(e.id) === String(targetEnrollmentId)) || stuEnrs[0];
          syncStudentFeeFromEnrollment(picked);
        }
      }
    } catch (e) { setError(e.message); }
  }

  async function saveStudent(event) {
    event.preventDefault(); setError('');
    const formEl = event.currentTarget;
    if (!validateFormDropdowns(formEl, setError)) return;
    await runLockedAction(async () => {
      const data = Object.fromEntries(new FormData(formEl));
      data.department = Number(data.department);
      const isAddingCourse = (!editingStudent || studentFormEnrolling) && Boolean(data.course);
      const activeExistingEnrollment = editingStudent && !studentFormEnrolling
        ? (editingStudentEnrollments.find(e => String(e.id) === String(studentFormTargetEnrollmentId)) || (editingStudent.fee_summary ? { id: editingStudent.fee_summary.enrollment_id, fee_summary: editingStudent.fee_summary } : null))
        : null;
      const hasEnrollmentInForm = isAddingCourse || Boolean(activeExistingEnrollment);
      if (isAddingCourse) {
        data.course = Number(data.course);
        const coursePkgs = lookups['module-packages'].filter(item => String(item.course) === String(data.course) || (Array.isArray(item.courses) && item.courses.map(String).includes(String(data.course))));
        const defaultPkg = coursePkgs.find(p => p.is_default);
        if (studentFormSelectionType === 'FIXED') {
          data.selection_type = 'FIXED';
          if (defaultPkg) data.package = Number(defaultPkg.id);
          else delete data.package;
        } else if (studentFormPackage) {
          data.selection_type = 'FIXED';
          data.package = Number(studentFormPackage);
        } else {
          data.selection_type = 'CUSTOM';
          data.module_ids = studentFormSelectedMods.map(Number);
          delete data.package;
        }
        delete data.enrollment_id;
      } else {
        delete data.course;
        delete data.package;
        delete data.selection_type;
        delete data.enrolled_on;
        if (activeExistingEnrollment?.id) data.enrollment_id = Number(activeExistingEnrollment.id);
        else delete data.enrollment_id;
      }
      if (hasEnrollmentInForm) {
        if (data.base_fee !== undefined && data.base_fee !== '') data.base_fee = Number(data.base_fee);
        else delete data.base_fee;
        data.discount_amount = data.discount_amount !== undefined && data.discount_amount !== '' ? Number(data.discount_amount) : 0;
        data.discount_reason = String(data.discount_reason || '').trim();
        data.fee_due_date = data.fee_due_date || null;
        if (data.payment_amount && Number(data.payment_amount) > 0) {
          data.payment_amount = Number(data.payment_amount);
        } else {
          delete data.payment_amount;
          delete data.payment_method;
          delete data.payment_reference;
        }
      } else {
        delete data.base_fee;
        delete data.discount_amount;
        delete data.discount_reason;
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
        notifyToast(
          editingStudent ? (isAddingCourse ? 'Student enrolled in course' : 'Student updated') : 'Student added',
          editingStudent
            ? (isAddingCourse ? `${data.name} was enrolled in the additional course.` : `${data.name} has been updated.`)
            : `${data.name} was added to the student list.`
        );
        setShowCreate(false);
        setEditingStudent(null);
        const query = studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';
        const [result, enrResult, feeResult, payResult] = await Promise.all([api(`/students/${query}`), api('/enrollments/'), api('/fee-records/'), api('/payments/')]);
        setItems(visibleStudentRecords(result, studentStatusFilter === 'ARCHIVED'));
        setStudentEnrollments(enrResult.results || enrResult);
        setPaymentsItems(payResult.results || payResult);
        setLookups(current => ({ ...current, 'fee-records': feeResult.results || feeResult }));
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
        if (isStudent) {
          const [result, enrResult, feeResult, payResult] = await Promise.all([api(`/students/${query}`), api('/enrollments/'), api('/fee-records/'), api('/payments/')]);
          setItems(visibleStudentRecords(result, studentStatusFilter === 'ARCHIVED'));
          setStudentEnrollments(enrResult.results || enrResult);
          setPaymentsItems(payResult.results || payResult);
          setLookups(current => ({ ...current, 'fee-records': feeResult.results || feeResult }));
          notifyToast('Student archived', `${record.name || record.admission_number} moved to the archive. Their admission number remains reserved.`);
        } else if (sectionName === 'Payments') {
          const [feeResult, payResult] = await Promise.all([api('/fee-records/'), api('/payments/')]);
          const feeRows = feeResult.results || feeResult;
          setPaymentsItems(payResult.results || payResult);
          setLookups(current => ({ ...current, 'fee-records': feeRows }));
          setItems(feeRows);
          notifyToast('Payment deleted', `${displayLabel} was removed and the fee balance was updated.`);
        } else {
          const result = await api(`/${sectionName.toLowerCase()}/${query}`); setItems(result.results || result);
          notifyToast('Record deleted', `${displayLabel} was deleted.`);
        }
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
        const [result, enrResult] = await Promise.all([api('/students/?status=ARCHIVED'), api('/enrollments/')]);
        setItems(result.results || result);
        setStudentEnrollments(enrResult.results || enrResult);
        notifyToast('Student restored', `${student.name || student.admission_number} returned to the main student list.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function openRecordForm(kindOverride = null, presetBatchId = '') {
    const targetKind = section === 'Batches & Sessions'
      ? (typeof kindOverride === 'string' ? kindOverride : (batchesViewMode === 'sessions' ? 'session' : 'batch'))
      : (kindOverride === 'payment' ? 'payment' : null);
    const formSection = section === 'Batches & Sessions'
      ? (targetKind === 'session' ? 'Sessions' : 'Batches')
      : (targetKind === 'payment' ? 'Payments' : section);
    setRecordFormKind(targetKind);
    setEditingPayment(null);
    setError('');
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingModule(null);
    setEditingPackage(null);
    setEditingBatch(null);
    setEditingSession(null);
    setEditingFeeRecord(null);
    setPackageFormCourses([]);
    setPackageFormModules([]);
    setPackageFormIsDefault(false);
    setPackageFormFee('');
    setSelectedBatchModule('');
    setBatchDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    setBatchStartTime('12:00');
    setBatchEndTime('13:30');
    setBatchStartDate('');
    setBatchName('');
    setBatchNameEdited(false);
    setSelectedSessionBatch(formSection === 'Sessions' ? (presetBatchId ? String(presetBatchId) : (sessionBatchFilter !== 'ALL' ? String(sessionBatchFilter) : '')) : '');
    setSelectedSessionBatchDetail(null);
    setShowRecordForm(true);
    const resourcesBySection = { Courses: ['departments'], Modules: ['courses', 'modules'], Batches: ['modules', 'faculty','enrollments','students'], Sessions: ['batches'], Fees: ['enrollments'], Payments: ['fee-records'] };
    const resources = resourcesBySection[formSection] || [];
    try {
      const entries = await Promise.all(resources.map(async resource => {
        const data = await fetchAllPages(`/${resource}/`);
        return [resource, data];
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
      const data = await fetchAllPages('/departments/?is_active=true');
      setLookups(current => ({ ...current, departments: data }));
    } catch (e) { setError(e.message); }
  }

  async function editModule(mod) {
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingBatch(null);
    setEditingFeeRecord(null);
    setEditingPackage(null);
    setEditingModule(mod);
    setModuleFormMode('modules');
    setError('');
    setShowRecordForm(true);
    try {
      const data = await fetchAllPages('/courses/');
      setLookups(current => ({ ...current, courses: data }));
    } catch (e) { setError(e.message); }
  }

  async function editPackage(pkg) {
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingModule(null);
    setEditingBatch(null);
    setEditingSession(null);
    setEditingFeeRecord(null);
    setEditingPackage(pkg);
    setModuleFormMode('package');
    setPackageFormCourses(Array.isArray(pkg.courses) && pkg.courses.length ? pkg.courses.map(String) : (pkg.course ? [String(pkg.course)] : []));
    setPackageFormModules((pkg.modules || []).map(String));
    setPackageFormIsDefault(Boolean(pkg.is_default));
    setPackageFormFee(pkg.fee != null ? String(pkg.fee) : '');
    setError('');
    setShowRecordForm(true);
    try {
      const [courseRes, modRes] = await Promise.all([fetchAllPages('/courses/'), fetchAllPages('/modules/')]);
      setLookups(current => ({ ...current, courses: courseRes, modules: modRes }));
    } catch (e) { setError(e.message); }
  }

  async function editFeeRecord(feeRow) {
    setRecordFormKind(null);
    setEditingPayment(null);
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingModule(null);
    setEditingBatch(null);
    setEditingSession(null);
    setEditingFeeRecord(feeRow);
    setError('');
    setShowRecordForm(true);
  }

  async function editPaymentRecord(paymentRow, feeRow = null) {
    setRecordFormKind('payment');
    setEditingDepartment(null);
    setEditingCourse(null);
    setEditingModule(null);
    setEditingBatch(null);
    setEditingSession(null);
    setEditingFeeRecord(null);
    setEditingPayment({
      ...paymentRow,
      fee_record: paymentRow.fee_record || feeRow?.id || '',
      student_name: paymentRow.student_name || feeRow?.student_name || '',
      course_name: paymentRow.course_name || feeRow?.course_name || '',
    });
    setError('');
    setShowRecordForm(true);
    try {
      const feeRes = await api('/fee-records/');
      setLookups(current => ({ ...current, 'fee-records': feeRes.results || feeRes }));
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

  async function openSessionModal(sessionOrId) {
    const id = typeof sessionOrId === 'object' ? sessionOrId?.id : sessionOrId;
    if (!id) return;
    const knownDate = typeof sessionOrId === 'object' ? (sessionOrId?.date || '') : '';
    setError('');
    dismissOpenModals();
    setSection('Attendance');
    setAttendanceView('calendar');
    if (knownDate) {
      setSessionFocusTarget({ id, date: knownDate, key: Date.now() });
    }
    setSelectedSessionDetail({ id, loading: true, data: null, error: '' });
    try {
      const data = await api(`/sessions/${id}/details/`);
      const resolvedDate = data?.session?.date || knownDate;
      if (resolvedDate && resolvedDate !== knownDate) {
        setSessionFocusTarget({ id, date: resolvedDate, key: Date.now() });
      } else if (resolvedDate && !knownDate) {
        setSessionFocusTarget({ id, date: resolvedDate, key: Date.now() });
      }
      setSelectedSessionDetail({ id, loading: false, data, error: '' });
    } catch (e) {
      setSelectedSessionDetail({ id, loading: false, data: null, error: e.message || 'Could not load session details.' });
    }
  }

  async function saveSessionFacultyStatus(sessionId, payload) {
    if (!sessionId || savingSessionFaculty) return;
    setSavingSessionFaculty(true);
    try {
      const updated = await api(`/sessions/${sessionId}/faculty-attendance/`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSelectedSessionDetail({ id: sessionId, loading: false, data: updated, error: '' });
      const updatedSes = updated?.session;
      if (updatedSes) {
        setSessionsItems(curr => curr.map(s => (s.id === updatedSes.id ? updatedSes : s)));
        setAttendanceSessions(curr => curr.map(s => (s.id === updatedSes.id ? updatedSes : s)));
        if (updatedSes.batch != null) {
          setBatchSessionsMap(curr => {
            const key = String(updatedSes.batch);
            const entry = curr[key];
            if (!entry?.items) return curr;
            return { ...curr, [key]: { ...entry, items: entry.items.map(s => (s.id === updatedSes.id ? updatedSes : s)) } };
          });
        }
      }
      const label = payload.faculty_status === 'ABSENT'
        ? (updatedSes?.alternate_faculty_name ? `Faculty marked absent · Alternate: ${updatedSes.alternate_faculty_name}` : 'Faculty marked absent.')
        : 'Faculty marked present.';
      notifyToast('Session faculty updated', label);
    } catch (e) {
      setError(e.message);
    } finally {
      setSavingSessionFaculty(false);
    }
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
      } else if (formSection === 'Modules' && moduleFormMode === 'package') {
        if (!packageFormCourses.length) { setError('Select at least one course.'); return; }
        data.courses = packageFormCourses.map(Number);
        data.course = Number(packageFormCourses[0]);
        data.modules = packageFormModules.map(Number);
        data.is_default = packageFormIsDefault;
        if (packageFormIsDefault) delete data.fee;
        else data.fee = data.fee !== undefined && data.fee !== '' ? Number(data.fee) : 0;
        try {
          await api(editingPackage ? `/module-packages/${editingPackage.id}/` : '/module-packages/', { method: editingPackage ? 'PATCH' : 'POST', body: JSON.stringify(data) });
          setShowRecordForm(false);
          setEditingPackage(null);
          const pkgRes = await api('/module-packages/');
          setLookups(current => ({ ...current, 'module-packages': pkgRes.results || pkgRes }));
          notifyToast(editingPackage ? 'Package updated' : 'Package created', editingPackage ? 'Package details were saved.' : 'The module package was added to the course.');
        } catch (e) { setError(e.message); }
        return;
      } else if (formSection === 'Sessions') {
        data.batch = Number(data.batch);
      } else if (formSection === 'Fees') {
        if (!editingFeeRecord) data.enrollment = Number(data.enrollment);
        else delete data.enrollment;
        if (data.base_fee !== undefined && data.base_fee !== '') data.base_fee = Number(data.base_fee);
        else delete data.base_fee;
        data.discount_amount = data.discount_amount !== undefined && data.discount_amount !== '' ? Number(data.discount_amount) : 0;
        data.discount_reason = String(data.discount_reason || '').trim();
        data.due_date = data.due_date || null;
      } else if (formSection === 'Payments') {
        data.fee_record = Number(data.fee_record);
      } else if (formSection === 'Modules' && editingModule) {
        const name = String(data.name || '').trim();
        if (!name) { setError('Enter a module name.'); return; }
        try {
          await api(`/modules/${editingModule.id}/`, { method: 'PATCH', body: JSON.stringify({ course: Number(data.course), name, description: data.description || '' }) });
          setShowRecordForm(false);
          setEditingModule(null);
          const [modRes, pkgRes] = await Promise.all([fetchAllPages('/modules/'), fetchAllPages('/module-packages/')]);
          setItems(modRes);
          setLookups(current => ({ ...current, 'module-packages': pkgRes }));
          notifyToast('Module updated', `"${name}" was updated.`);
        } catch (e) { setError(e.message); }
        return;
      } else if (formSection === 'Modules') {
        data.course = Number(data.course);
        const names = data.module_names.split(/\r?\n|,/).map(name => name.trim()).filter(Boolean);
        if (!names.length) { setError('Add at least one module name.'); return; }
        try {
          const modules = await fetchAllPages(`/modules/?course=${data.course}`);
          const existingNames = new Set(modules.map(module => module.name.trim().toLowerCase()));
          const newNames = [...new Set(names)].filter(name => !existingNames.has(name.toLowerCase()));
          if (!newNames.length) { setError('These modules already exist in this course.'); return; }
          const start = modules.length + 1;
          await Promise.all(newNames.map((name, index) => api('/modules/', { method: 'POST', body: JSON.stringify({ course: data.course, name, position: start + index }) })));
          setShowRecordForm(false);
          const result = await fetchAllPages('/modules/'); setItems(result);
          notifyToast('Modules created', `${newNames.length} module${newNames.length === 1 ? '' : 's'} added to the course.`);
        } catch (e) { setError(e.message); }
        return;
      }
      try {
        const editing = formSection === 'Departments' && editingDepartment;
        const editingCourseRecord = formSection === 'Courses' && editingCourse;
        const editingBatchRecord = formSection === 'Batches' && editingBatch;
        const editingSessionRecord = formSection === 'Sessions' && editingSession;
        const editingFee = formSection === 'Fees' && editingFeeRecord;
        const editingPay = formSection === 'Payments' && editingPayment;
        const resource = formSection === 'Sessions' ? 'sessions' : formSection === 'Batches' ? 'batches' : formSection === 'Payments' ? 'payments' : apiResources[section];
        await api(editing ? `/departments/${editingDepartment.id}/` : editingCourseRecord ? `/courses/${editingCourse.id}/` : editingBatchRecord ? `/batches/${editingBatch.id}/` : editingSessionRecord ? `/sessions/${editingSession.id}/` : editingFee ? `/fee-records/${editingFeeRecord.id}/` : editingPay ? `/payments/${editingPayment.id}/` : `/${resource}/`, { method: editing || editingCourseRecord || editingBatchRecord || editingSessionRecord || editingFee || editingPay ? 'PATCH' : 'POST', body: JSON.stringify(data) });
        setShowRecordForm(false);
        setRecordFormKind(null);
        setEditingPayment(null);
        setEditingDepartment(null);
        setEditingCourse(null);
        setEditingBatch(null);
        setEditingSession(null);
        setEditingFeeRecord(null);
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
        } else if (section === 'Attendance') {
          const [attRows, batchRows, sesRows] = await Promise.all([fetchAllPages('/attendance/'), fetchAllPages('/batches/'), fetchAllPages('/sessions/')]);
          setItems(attRows);
          setAttendanceBatches(batchRows);
          setAttendanceSessions(sesRows);
        } else if (formSection === 'Payments' || formSection === 'Fees') {
          const [feeRes, payRes] = await Promise.all([api('/fee-records/'), api('/payments/')]);
          const feeRows = feeRes.results || feeRes;
          setLookups(current => ({ ...current, 'fee-records': feeRows }));
          setPaymentsItems(payRes.results || payRes);
          setItems(feeRows);
        } else {
          const result = await api(`/${resource}/`);
          setItems(result.results || result);
        }
        notifyToast(editing ? 'Department updated' : editingCourseRecord ? 'Course updated' : editingBatchRecord ? 'Batch updated' : editingSessionRecord ? 'Session updated' : editingFee ? 'Fee record updated' : editingPay ? 'Payment updated' : `${recordLabel[0].toUpperCase()}${recordLabel.slice(1)} created`, editing ? 'Department details were saved.' : editingCourseRecord ? 'Course details were saved.' : editingBatchRecord ? 'Batch details were saved.' : editingSessionRecord ? 'Session details were saved.' : editingFee ? 'Fee details and balance were updated.' : editingPay ? 'Payment amount and fee balance were updated.' : `The ${recordLabel} was created successfully.`);
      } catch (e) { setError(e.message); }
    });
  }

  if (authChecking) return <div className="auth-boot-screen" aria-busy="true" aria-label="Restoring session" />;

  if (!authenticated) return <><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><main className="login-screen"><PwaBanners pwa={pwa} /><form className="login-card" onSubmit={login}>
    <div className="brand-mark login-brand-mark"><picture><source media="(max-width: 700px)" srcSet="/mit-mark-logo.webp?v=20261129" /><img src="/mit-header-logo.webp?v=20261129" alt="Milestone Institute of Technology" /></picture></div><p className="eyebrow">STUDENT MANAGEMENT PORTAL</p><h1>MIT-ERP</h1><p className="muted">Sign in to continue to your workspace.</p>
    <label className="form-label mt-4">Username</label><input className="form-control" name="username" autoComplete="username" required />
    <label className="form-label mt-3">Password</label><input className="form-control" name="password" type="password" autoComplete="current-password" required />
    <button className="btn btn-primary w-100 mt-4" disabled={submitting}>{submitting ? 'Signing in...' : 'Sign in'}</button>
    {pwa.canInstall && <button type="button" className="btn btn-outline-secondary w-100 mt-2 button-icon justify-content-center" onClick={() => pwa.promptInstall()}><AppIcon name="download" size={15} />Install MIT-ERP app</button>}
  </form></main></>;

  function dismissOpenModals() {
    setSelectedStudentDetail(null);
    setSelectedBatch(null);
    setSelectedSessionDetail(null);
    setSessionFocusTarget(null);
    setShowCreate(false);
    setEditingStudent(null);
    setShowFacultyForm(false);
    setEditingFaculty(null);
    setShowRecordForm(false);
    setRecordFormKind(null);
    setEditingPayment(null);
  }

  function navigateToSection(name) {
    dismissOpenModals();
    if (name === 'Batches & Sessions') { setSessionBatchFilter('ALL'); setBatchesViewMode('batches'); }
    if (name === 'Students') { setStudentsViewMode('directory'); }
    if (name === 'Fees') { setFeesViewMode('fees'); }
    setSection(name);
    setWorkspaceMenuOpen(false);
    setMobileSidebarOpen(false);
  }

  return <><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><div ref={shellRef} className="shell" style={{ '--sidebar-width': `${sidebarWidth}px` }}>
    <aside id="primary-sidebar" className={`sidebar ${mobileSidebarOpen ? 'mobile-open' : ''}`}><div className="side-brand"><img className="sidebar-logo" src="/mit-footer-logo.webp" alt="Milestone Institute of Technology" /><span className="mobile-mark-crop"><img src="/mit-footer-logo.webp" alt="MIT" /></span><div><strong>MIT-ERP</strong><small>Institute workspace</small></div></div>
      <nav>{visibleSections.map(name => <button key={name} className={`nav-item ${section === name ? 'selected' : ''}`} onClick={() => navigateToSection(name)}><span className="nav-icon"><AppIcon name={name} /></span>{name}</button>)}</nav>
      <div className="side-footer"><span className={`online-dot ${pwa.isOffline ? 'is-offline' : ''}`} /> {pwa.isOffline ? 'Offline mode' : pwa.isStandalone ? 'Installed PWA' : 'Shared ERP workspace'}</div>
      <div className="sidebar-resize-handle" role="separator" tabIndex={0} aria-label="Resize sidebar" aria-orientation="vertical" aria-valuemin={SIDEBAR_MIN_WIDTH} aria-valuemax={SIDEBAR_MAX_WIDTH} aria-valuenow={Math.round(sidebarWidth)} onPointerDown={startSidebarResize} onPointerMove={moveSidebarResize} onPointerUp={finishSidebarResize} onPointerCancel={finishSidebarResize} onKeyDown={resizeSidebarWithKeyboard} />
    </aside>
    {mobileSidebarOpen && <button type="button" className="mobile-sidebar-backdrop" aria-label="Close navigation menu" onClick={() => setMobileSidebarOpen(false)} />}
    <main className="main"><header className="topbar"><div className="topbar-heading"><button type="button" className="mobile-menu-button" aria-label={mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileSidebarOpen} aria-controls="primary-sidebar" onClick={() => setMobileSidebarOpen(open => !open)}><span /><span /><span /></button><span className="eyebrow">MILESTONE INSTITUTE OF TECHNOLOGY</span><nav className="crumb" aria-label="Breadcrumb"><button type="button" className="crumb-link" onClick={() => navigateToSection('Overview')}>Workspace</button><span aria-hidden="true">/</span><div className="workspace-switcher" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setWorkspaceMenuOpen(false); }}><button type="button" className="crumb-select" aria-label="Switch workspace page" aria-haspopup="listbox" aria-expanded={workspaceMenuOpen} onClick={() => setWorkspaceMenuOpen(open => !open)} onKeyDown={event => { if (event.key === 'Escape') setWorkspaceMenuOpen(false); }}>{section}</button>{workspaceMenuOpen && <div className="workspace-dropdown" role="listbox" aria-label="Workspace pages">{visibleSections.map(name => <button type="button" role="option" aria-selected={section === name} className={`d-flex align-items-center gap-2 ${section === name ? 'active' : ''}`} key={name} onClick={() => navigateToSection(name)}><AppIcon name={name} size={14} /><span>{name}</span></button>)}</div>}</div></nav></div>
      <div className="user-menu">
        {pwa.canInstall && (
          <button
            type="button"
            className="header-install-btn button-icon"
            onClick={() => pwa.promptInstall()}
            title="Install MIT-ERP as an app"
          >
            <AppIcon name="download" size={14} />
            <span className="header-install-label">Install app</span>
          </button>
        )}
        {user?.role === 'ADMIN' && issuedCredentials.length > 0 && (
          <button
            type="button"
            className={`header-cred-btn button-icon ${section === 'Account Credentials' ? 'active' : ''}`}
            onClick={() => navigateToSection('Account Credentials')}
            title="View issued account credentials"
          >
            <AppIcon name="key" size={14} />
            <span className="header-cred-label">Credentials</span>
            <span className="header-cred-count">{issuedCredentials.length}</span>
          </button>
        )}
        <button type="button" className="account-profile-button" aria-label="Open account profile" onClick={() => navigateToSection('My Profile')}><span className={`avatar avatar-${(user?.role || '').toLowerCase()}`}>{user?.profile_picture ? <img src={user.profile_picture} alt="" /> : (user?.display_name || user?.username || user?.email || 'U')[0]?.toUpperCase() || 'U'}</span><span className="account-profile-copy"><span className="d-flex align-items-center gap-2"><strong>{user?.display_name || user?.username || 'Account'}</strong>{user?.role && <RoleBadge role={user.role} />}</span><small>{user?.email || ''}</small></span></button>
      </div>
    </header>
    <PwaBanners pwa={pwa} />
    <div className="content"><div key={section} className="page-stage"><div className="page-title"><div><p className="eyebrow">{section === 'Overview' ? 'YOUR INSTITUTE AT A GLANCE' : section === 'My Profile' ? 'YOUR ACCOUNT' : 'MANAGE RECORDS'}</p><h1>{section}</h1><p className="muted">{section === 'Overview' ? 'A clear view of students, programs, and daily operations.' : section === 'Account Credentials' ? 'Review student and faculty login details from this session.' : section === 'My Profile' ? 'View your account and profile information.' : `Browse ${section.toLowerCase()} available to your account.`}</p></div>
      {section === 'Students' && user?.role === 'ADMIN' && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className={`btn button-icon ${studentStatusFilter === 'ARCHIVED' ? 'btn-outline-secondary' : 'btn-outline-primary'}`} onClick={() => { setItems([]); setStudentsViewMode('directory'); setStudentStatusFilter(current => current === 'ARCHIVED' ? 'ALL' : 'ARCHIVED'); }}><AppIcon name={studentStatusFilter === 'ARCHIVED' ? 'Students' : 'archive'} size={15} />{studentStatusFilter === 'ARCHIVED' ? 'View all students' : 'View archived'}</button><button className="btn btn-primary button-icon" onClick={() => openStudentForm()}><AppIcon name="plus" size={15} />Add student</button></div>}
      {section === 'Faculty' && user?.role === 'ADMIN' && <button className="btn btn-primary button-icon" onClick={() => openFacultyForm()}><AppIcon name="plus" size={15} />Add faculty</button>}
      {section === 'Modules' && user?.role === 'ADMIN' && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className="btn btn-outline-primary button-icon" onClick={() => { setModuleFormMode('package'); openRecordForm(); }}><AppIcon name="Module packages" size={15} />Add package</button><button className="btn btn-primary button-icon" onClick={() => { setModuleFormMode('modules'); openRecordForm(); }}><AppIcon name="plus" size={15} />Add modules</button></div>}
      {['Courses', 'Departments'].includes(section) && user?.role === 'ADMIN' && <button className="btn btn-primary button-icon" onClick={openRecordForm}><AppIcon name="plus" size={15} />Add {recordLabel}</button>}
      {['Batches & Sessions'].includes(section) && ['ADMIN', 'FACULTY'].includes(user?.role) && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className="btn btn-outline-primary button-icon" onClick={() => openRecordForm('session')}><AppIcon name="Sessions" size={15} />Add session</button><button className="btn btn-primary button-icon" onClick={() => openRecordForm('batch')}><AppIcon name="plus" size={15} />Add batch</button></div>}
      {section === 'Fees' && feesViewMode === 'transactions' && user?.role === 'ADMIN' && <button className="btn btn-primary button-icon" onClick={() => openRecordForm('payment')}><AppIcon name="plus" size={15} />Add payment</button>}
    </div>
    {section === 'My Profile' ? <><ProfilePage user={user} onSave={saveProfile} saving={profileSaving} onLogout={logout} />{['STUDENT', 'FACULTY'].includes(user?.role) && <CredentialsSettings user={user} onSave={saveCredentials} saving={credentialSaving} />}</> : section === 'Overview' ? <OverviewDashboard user={user} data={overviewData} visibleSections={visibleSections} pwa={pwa} onNavigate={navigateToSection} onAddStudent={() => openStudentForm()} onSelectSession={openSessionModal} />
      : section === 'Account Credentials' && user?.role === 'ADMIN' ? <CredentialsPage credentials={issuedCredentials} onClear={clearCredentials} />
      : <section className="panel records-panel"><div className="table-toolbar"><div><h3>{section === 'Modules' ? 'Course modules & packages' : section === 'Fees' ? (feesViewMode === 'transactions' ? 'Payment transactions' : 'Fees by department & student') : section === 'Students' ? (studentStatusFilter === 'ARCHIVED' ? 'Archived students' : studentsViewMode === 'enrollments' ? 'Enrollments by department' : 'Students directory') : section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'Sessions by department & batch' : 'Batches by department') : section === 'Attendance' ? (effectiveAttendanceView === 'calendar' ? 'Attendance calendar by batch' : 'Batch attendance registers') : `${section} directory`}</h3><p>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived profiles and reserved admission numbers' : section === 'Fees' && feesViewMode === 'transactions' ? 'Chronological receipt ledger grouped by date · Syncs automatically with fees' : section === 'Fees' ? 'Grouped department-wise, student-wise, and course-wise · Syncs automatically with student fees and payments' : section === 'Students' && studentsViewMode === 'enrollments' ? (user?.role === 'STUDENT' ? 'Your course enrollments · Inform your admin to enroll in a new course' : 'Student course enrollments grouped department-wise') : section === 'Attendance' && effectiveAttendanceView === 'calendar' ? 'Monthly calendar showing batches and student attendance on session dates' : section === 'Attendance' ? 'Grouped department-wise and batch-wise with each student’s attendance' : section === 'Modules' ? 'Courses with their included modules and fixed packages' : section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'Grouped department-wise and batch-wise' : 'Grouped department-wise (expand sessions or click any batch for details)') : 'Records visible to your role'}</p></div><div className="table-toolbar-controls d-flex align-items-center gap-2 flex-wrap">{section === 'Students' && studentStatusFilter !== 'ARCHIVED' && <AnimatedTabs ariaLabel="Students view" value={studentsViewMode} onChange={setStudentsViewMode} tabs={[{ value: 'directory', label: 'Directory', icon: 'Students' }, { value: 'enrollments', label: 'By enrollment', icon: 'Enrollments' }]} />}{section === 'Batches & Sessions' && <AnimatedTabs ariaLabel="Batches and sessions view" value={batchesViewMode} onChange={setBatchesViewMode} tabs={[{ value: 'batches', label: 'By batch', icon: 'Batches' }, { value: 'sessions', label: 'All sessions', icon: 'Sessions' }]} />}{section === 'Attendance' && <AnimatedTabs ariaLabel="Attendance view" value={effectiveAttendanceView} onChange={setAttendanceView} tabs={[{ value: 'calendar', label: 'Calendar', icon: 'calendar' }, { value: 'table', label: 'Table', icon: 'table' }]} />}{section === 'Fees' && <AnimatedTabs ariaLabel="Fees view" value={feesViewMode} onChange={setFeesViewMode} tabs={[{ value: 'fees', label: 'By student', icon: 'Fees' }, { value: 'transactions', label: 'All transactions', icon: 'receipt' }]} />}<span className="panel-badge">{section === 'Students' && studentStatusFilter !== 'ARCHIVED' && studentsViewMode === 'enrollments' ? `${studentEnrollments.length} RECORD${studentEnrollments.length === 1 ? '' : 'S'}` : section === 'Batches & Sessions' && batchesViewMode === 'sessions' ? `${sessionsItems.length} RECORD${sessionsItems.length === 1 ? '' : 'S'}` : section === 'Fees' && feesViewMode === 'transactions' ? `${paymentsItems.length} RECORD${paymentsItems.length === 1 ? '' : 'S'}` : `${items.length} RECORD${items.length === 1 ? '' : 'S'}`}</span></div></div>{loading ? <RecordsSkeleton /> : section === 'Modules' ? <CourseModulesView modules={items} packages={lookups['module-packages']} courses={lookups.courses} isAdmin={user?.role === 'ADMIN'} onEditModule={editModule} onDeleteModule={row => deleteRecord('Modules', row)} onEditPackage={editPackage} onDeletePackage={deleteModulePackage} /> : section === 'Students' && studentStatusFilter !== 'ARCHIVED' && studentsViewMode === 'enrollments' ? (studentEnrollments.length === 0 ? <div key="stu-enr-empty" className="empty-state ses-tab-panel"><span className="empty-state-icon"><AppIcon name="Enrollments" size={22} /></span><strong>No enrollments yet</strong><small>{user?.role === 'STUDENT' ? 'Inform your admin when you want to enroll in a course.' : 'Add a student with a course or enroll an existing student to see enrollments here.'}</small></div> : <div key="stu-enr-mode" className="ses-tab-panel"><EnrollmentsView items={studentEnrollments} onSelectEnrollment={enr => openStudentModal({ enrollment: enr })} /></div>) : section === 'Fees' ? (feesViewMode === 'transactions' ? <div key="fees-tx-mode" className="ses-tab-panel"><TransactionsView items={paymentsItems} feeRecords={items} enrollments={feeEnrollments} batches={feeBatches} isAdmin={user?.role === 'ADMIN'} onEditPayment={editPaymentRecord} onDeletePayment={tx => deleteRecord('Payments', tx)} /></div> : <div key="fees-hier-mode" className="ses-tab-panel"><FeesView items={items} enrollments={feeEnrollments} batches={feeBatches} isAdmin={user?.role === 'ADMIN'} onEditFee={editFeeRecord} onEditPayment={editPaymentRecord} onDeletePayment={tx => deleteRecord('Payments', tx)} onSelectStudent={stu => openStudentModal({ student: stu.studentId ? { id: stu.studentId, name: stu.name, department_name: stu.departmentName } : null, studentName: stu.name })} /></div>) : section === 'Batches & Sessions' && batchesViewMode === 'sessions' ? (sessionsItems.length === 0 ? <div key="sessions-empty" className="empty-state ses-tab-panel"><span className="empty-state-icon"><AppIcon name="Sessions" size={22} /></span><strong>No sessions yet</strong><small>Schedule a class session for any batch to see it here.</small></div> : <div key="sessions-mode" className="ses-tab-panel"><SessionsView items={sessionsItems} canManage={['ADMIN', 'FACULTY'].includes(user?.role)} onSelectSession={openSessionModal} onEditSession={editSession} onDeleteSession={row => deleteRecord('Sessions', row)} batchFilter={sessionBatchFilter} onBatchFilterChange={setSessionBatchFilter} /></div>) : section === 'Attendance' && (items.length > 0 || attendanceBatches.length > 0 || attendanceSessions.length > 0) ? (effectiveAttendanceView === 'calendar' ? <div key="att-cal" className="ses-tab-panel"><AttendanceCalendar items={items} batches={attendanceBatches} sessions={attendanceSessions} userRole={user?.role} updatingId={updatingAttendanceId} onUpdateStatus={updateAttendanceStatus} onEditSession={editSession} onSelectSession={openSessionModal} selectedSessionDetail={selectedSessionDetail} savingSessionFaculty={savingSessionFaculty} onSaveFacultyStatus={saveSessionFacultyStatus} onClearSessionDetail={() => { setSelectedSessionDetail(null); setSessionFocusTarget(null); }} sessionFocusTarget={sessionFocusTarget} /></div> : <div key="att-tbl" className="ses-tab-panel"><AttendanceTableView items={items} batches={attendanceBatches} userRole={user?.role} onSelectSession={openSessionModal} /></div>) : items.length === 0 ? <div className="empty-state"><span className="empty-state-icon"><AppIcon name="inbox" size={22} /></span><strong>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'No archived students' : 'No records to show yet'}</strong><small>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived student profiles will appear here, and their admission numbers remain reserved.' : 'Records will appear here when they are added.'}</small></div> : section === 'Departments' ? <DepartmentsView items={items} isAdmin={user?.role === 'ADMIN'} onEdit={row => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }} onToggleActive={setDepartmentActive} onDelete={row => deleteRecord('Departments', row)} /> : section === 'Students' ? <div key="stu-dir-mode" className="ses-tab-panel"><StudentsView items={items} isAdmin={user?.role === 'ADMIN'} onSelectStudent={row => openStudentModal({ student: row })} onIssueCredentials={row => issueCredentials('Students', row)} onEditStudent={openStudentForm} onDeleteStudent={row => deleteRecord('Students', row)} onRestoreStudent={restoreStudent} /></div> : section === 'Faculty' ? <FacultyView items={items} isAdmin={user?.role === 'ADMIN'} onIssueCredentials={row => issueCredentials('Faculty', row)} onEditFaculty={openFacultyForm} onToggleActive={setFacultyActive} onDeleteFaculty={row => deleteRecord('Faculty', row)} /> : section === 'Courses' ? <CoursesView items={items} isAdmin={user?.role === 'ADMIN'} onEditCourse={editCourse} onDeleteCourse={row => deleteRecord('Courses', row)} /> : section === 'Batches & Sessions' ? <div key="batches-mode" className="ses-tab-panel"><BatchesView items={items} allSessions={sessionsItems} batchSessionsMap={batchSessionsMap} onToggleBatchSessions={loadBatchSessions} onAddSessionForBatch={batchId => openRecordForm('session', batchId)} onSelectSession={openSessionModal} onEditSession={editSession} onDeleteSession={row => deleteRecord('Sessions', row)} canManageSessions={['ADMIN', 'FACULTY'].includes(user?.role)} onSelectBatch={setSelectedBatch} canEdit={['ADMIN', 'FACULTY'].includes(user?.role)} canDelete={user?.role === 'ADMIN'} onEditBatch={editBatch} onDeleteBatch={row => deleteRecord('Batches', row)} /></div> : <div className="table-responsive"><table className="table align-middle"><thead><tr>{(section === 'Fees' ? ['student_name','course_name','base_fee','discount_amount','discount_reason','total_fee','total_paid','balance','status','due_date'] : Object.keys(items[0]).filter(k => !['id','user','schedule','course','package','department','faculty','faculty_names','students'].includes(k) && !(k === 'student' && 'student_name' in items[0]) && !(k === 'module' && 'module_name' in items[0])).slice(0,5)).map(k => <th key={k}>{k.replaceAll('_',' ')}</th>)}{['Faculty','Students','Departments','Courses','Modules','Fees','Payments'].includes(section) && user?.role === 'ADMIN' && <th>Actions</th>}</tr></thead><tbody>{items.map((row,i)=><tr key={row.id || i} className={section === 'Batches' || section === 'Students' ? 'batch-clickable-row' : undefined} onClick={section === 'Batches' ? () => setSelectedBatch(row) : section === 'Students' ? () => setSelectedStudentDetail(row) : undefined} title={section === 'Batches' ? 'Click to view batch details' : section === 'Students' ? 'Click to view student details' : undefined}>{(section === 'Fees' ? ['student_name','course_name','base_fee','discount_amount','discount_reason','total_fee','total_paid','balance','status','due_date'].map(k => [k, row[k]]) : Object.entries(row).filter(([k])=>!['id','user','schedule','course','package','department','faculty','faculty_names','students'].includes(k) && !(k === 'student' && 'student_name' in row) && !(k === 'module' && 'module_name' in row)).slice(0,5)).map(([k,v])=>{ if (section === 'Fees' && ['base_fee','discount_amount','total_fee','total_paid','balance'].includes(k)) { return <td key={k}>{k === 'discount_amount' && Number(v || 0) > 0 ? <span className="text-success fw-semibold">-{formatINR(v)}</span> : formatINR(v)}</td>; } if (section === 'Faculty' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-faculty" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>{String(v)[0]?.toUpperCase() || 'F'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="FACULTY" /></div></td>; } if (section === 'Students' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-student" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>{String(v)[0]?.toUpperCase() || 'S'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="STUDENT" /></div></td>; } if (section === 'Batches' && k === 'name') { return <td key={k}><strong className="text-primary">{formatRecordValue(k, v)}</strong></td>; } if (k === 'modules' && Array.isArray(v)) { return <td key={k}>{v.length ? <div className="d-flex flex-wrap gap-1">{v.map((m, idx) => <span key={m.id || idx} className={`mod-assign-pill ${m.batch_name ? 'is-assigned' : 'is-unassigned'}`} title={m.batch_name ? `Assigned to batch: ${m.batch_name}` : 'Not assigned to any batch yet'}>{m.batch_name ? <><b>&#10003;</b> {m.module_name || m.name || m} <small>· Batch: {m.batch_name}</small></> : <>{m.module_name || m.name || m} <small>· Unassigned</small></>}</span>)}</div> : '-'}</td>; } if (k === 'students' && Array.isArray(v)) { return <td key={k}>{v.length ? <div className="d-flex flex-wrap gap-1">{v.map((name, idx) => <span key={idx} className="badge text-bg-light border text-dark">{name}</span>)}</div> : <small className="muted">No students yet</small>}</td>; } return <td key={k}>{v == null || v === '' ? '-' : Array.isArray(v) ? (v.length ? v.map(x => x?.name || x?.module_name || x).join(', ') : '-') : typeof v === 'object' ? (v.name || v.label || JSON.stringify(v)) : formatRecordValue(k,v)}</td>; })}{['Faculty','Students','Departments','Courses','Modules','Fees','Payments'].includes(section) && user?.role === 'ADMIN' && <td className="faculty-actions" onClick={e => e.stopPropagation()}>{section === 'Fees' && <button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editFeeRecord(row)}><AppIcon name="edit" size={14} />Edit / Discount</button>}{section === 'Payments' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editPaymentRecord(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Faculty' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openFacultyForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setFacultyActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Courses' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editCourse(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Modules' && <button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button>}{section === 'Departments' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setDepartmentActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Faculty' && <button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button>}{section === 'Students' && row.status === 'ARCHIVED' && <button className="btn btn-sm btn-outline-primary" onClick={() => restoreStudent(row)}>Return to main list</button>}{section === 'Students' && row.status !== 'ARCHIVED' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openStudentForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="archive" size={14} />Archive</button></>}</td>}</tr>)}</tbody></table></div>}</section>}
    </div></div>
    {showFacultyForm && <SwipeModalBackdrop onClose={() => { setShowFacultyForm(false); setEditingFaculty(null); }}><form className="create-card" onSubmit={saveFaculty}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">FACULTY DIRECTORY</p><h2>{editingFaculty ? 'Edit faculty profile' : 'Add faculty'}</h2><p className="muted">Manage faculty contact and department details.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}><AppIcon name="close" size={15} />Close</button></div><label className="form-label mt-3">Faculty name</label><input className="form-control" name="name" defaultValue={editingFaculty?.name || ''} required/><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email" defaultValue={editingFaculty?.email || ''}/><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile" defaultValue={editingFaculty?.mobile || ''}/><label className="form-label mt-3">Department</label><DepartmentSelect value={editingFaculty?.department} options={lookups.departments.map(item => item.name)}/><label className="form-label mt-3">Profile status</label><ThemedSelect className="form-select" name="is_active" defaultValue={editingFaculty?.is_active === false ? 'false' : 'true'}><option value="true">Active</option><option value="false">Inactive</option></ThemedSelect><div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }} disabled={submitting}>Cancel</button><button className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : editingFaculty ? 'Save changes' : 'Create faculty profile'}</button></div></form></SwipeModalBackdrop>}
    {showRecordForm && <SwipeModalBackdrop onClose={() => { setShowRecordForm(false); setRecordFormKind(null); setEditingPayment(null); }}><form className="create-card" style={{ maxHeight: '88vh', overflowY: 'auto' }} onSubmit={createRecord}>
      <div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ACADEMIC RECORDS</p><h2>{editingDepartment ? 'Edit department' : editingCourse ? 'Edit course' : editingModule ? 'Edit module' : editingPackage ? 'Edit package' : editingBatch ? 'Edit batch' : editingSession ? 'Edit session' : editingFeeRecord ? 'Edit fee & discount' : editingPayment ? 'Edit payment' : section === 'Modules' && moduleFormMode === 'package' ? 'Add module package' : `Add ${recordLabel}`}</h2><p className="muted">Enter the details to {editingDepartment || editingCourse || editingModule || editingPackage || editingBatch || editingSession || editingFeeRecord || editingPayment ? 'update' : 'add'} this record.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowRecordForm(false); setRecordFormKind(null); setEditingPayment(null); setEditingDepartment(null); setEditingCourse(null); setEditingModule(null); setEditingPackage(null); setEditingBatch(null); setEditingSession(null); setEditingFeeRecord(null); }}><AppIcon name="close" size={15} />Close</button></div>
      {section === 'Modules' && moduleFormMode === 'package' && (() => {
        const selectedCourseSet = new Set(packageFormCourses.map(String));
        const selectedCourseObjs = lookups.courses.filter(c => selectedCourseSet.has(String(c.id)));
        const defaultFeeTotal = selectedCourseObjs.reduce((acc, c) => acc + Number(c.standard_fee || 0), 0);
        const availableModules = lookups.modules.length ? lookups.modules : items;
        const courseModules = selectedCourseSet.size
          ? availableModules.filter(item => selectedCourseSet.has(String(item.course)))
          : [];
        return <React.Fragment key={editingPackage?.id || 'new-pkg'}>
          <label className="form-label mt-3">Courses</label>
          <ThemedSelect
            className="form-select"
            name="courses"
            multiple
            size="4"
            required
            value={packageFormCourses}
            onChange={e => {
              const nextCourses = Array.isArray(e.target.value) ? e.target.value.map(String) : [];
              setPackageFormCourses(nextCourses);
              const allowedSet = new Set(nextCourses);
              setPackageFormModules(prev => prev.filter(mid => {
                const mod = availableModules.find(m => String(m.id) === String(mid));
                return mod && allowedSet.has(String(mod.course));
              }));
            }}
          >
            {lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.name}{Number(item.standard_fee || 0) > 0 ? ` (${formatINR(item.standard_fee)})` : ''}</option>)}
          </ThemedSelect>
          <small className="muted">Choose one or more courses; modules from those courses will appear below.</small>
          <label className="form-label mt-3">Package name</label>
          <input className="form-control" name="name" placeholder="Full Data Analytics / Multi-Course Track" defaultValue={editingPackage?.name || ''} required/>
          <label className="form-label mt-3">Included modules</label>
          {packageFormCourses.length === 0 ? (
            <div className="alert alert-secondary py-2 px-3 mb-0">Select at least one course above to choose included modules.</div>
          ) : courseModules.length === 0 ? (
            <div className="alert alert-warning py-2 px-3 mb-0">The selected course(s) do not have any modules yet.</div>
          ) : (
            <ThemedSelect className="form-select" name="modules" multiple size="5" required value={packageFormModules} onChange={e => setPackageFormModules(Array.isArray(e.target.value) ? e.target.value.map(String) : [])}>
              {courseModules.map(item => <option key={item.id} value={item.id}>{item.course_name} | {item.name}</option>)}
            </ThemedSelect>
          )}
          <div className="form-check mt-3">
            <input className="form-check-input" type="checkbox" id="default-package" checked={packageFormIsDefault} onChange={e => setPackageFormIsDefault(e.target.checked)}/>
            <label className="form-check-label" htmlFor="default-package">Default package (takes fee from selected course{selectedCourseObjs.length > 1 ? 's' : ''})</label>
          </div>
          {packageFormIsDefault ? (
            <div className="alert alert-secondary py-2 px-3 mt-2 mb-0">
              Fee automatically taken from {selectedCourseObjs.length ? `selected course${selectedCourseObjs.length > 1 ? 's' : ''}: ${formatINR(defaultFeeTotal)}` : 'the selected course(s)'}.
            </div>
          ) : <>
            <label className="form-label mt-3">Customized package fee (₹)</label>
            <input className="form-control" name="fee" type="number" min="0" step="0.01" placeholder="Enter custom fee for this package" value={packageFormFee} onChange={e => setPackageFormFee(e.target.value)} required/>
            <small className="muted">Customized packages use this fee instead of the course standard fee.</small>
          </>}
        </React.Fragment>;
      })()}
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
          <label className="form-label mt-3">Status</label><ThemedSelect className="form-select" name="status" defaultValue={editingBatch?.status || 'PLANNED'}><option value="PLANNED">Planned</option><option value="ACTIVE">Active</option><option value="CROSSES_VALIDATION">Crosses validation date</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></ThemedSelect>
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
          <label className="form-label mt-3">Remarks (optional)</label>
          <textarea className="form-control" name="remarks" rows="2" placeholder="Optional remarks, follow-ups, or observations..." defaultValue={editingSession?.remarks || ''}/>
        </React.Fragment>;
      })()}
      {effectiveFormSection === 'Fees' && <>
        {!editingFeeRecord ? (
          <><label className="form-label mt-3">Enrollment</label><ThemedSelect className="form-select" name="enrollment" required defaultValue=""><option value="" disabled>Select an enrollment</option>{lookups.enrollments.map(item => <option key={item.id} value={item.id}>{item.student_name || `Student #${item.student}`} · {item.course_name || 'Course'} ({formatINR(item.agreed_fee)})</option>)}</ThemedSelect></>
        ) : (
          <div className="mt-3 p-2 border rounded bg-light"><small className="d-block fw-semibold">{editingFeeRecord.student_name || `Enrollment #${editingFeeRecord.enrollment}`}</small><small className="muted">{editingFeeRecord.course_name || 'Course'}</small></div>
        )}
        <div className="row">
          <div className="col-sm-6"><label className="form-label mt-3">Base fee (₹)</label><input className="form-control" name="base_fee" type="number" min="0" step="0.01" defaultValue={editingFeeRecord?.base_fee ?? ''} required={!editingFeeRecord}/></div>
          <div className="col-sm-6"><label className="form-label mt-3">Due date</label><input className="form-control" name="due_date" type="date" lang="en-IN" defaultValue={editingFeeRecord?.due_date || ''}/></div>
        </div>
        <div className="row">
          <div className="col-sm-5"><label className="form-label mt-3">Occasion discount (₹)</label><input className="form-control" name="discount_amount" type="number" min="0" step="0.01" defaultValue={editingFeeRecord?.discount_amount ?? '0'}/></div>
          <div className="col-sm-7"><label className="form-label mt-3">Occasion / reason</label><input className="form-control" name="discount_reason" list="discount-occasion-list" placeholder="e.g. Festival Offer, Scholarship" defaultValue={editingFeeRecord?.discount_reason || ''}/></div>
        </div>
        {editingFeeRecord && <><label className="form-label mt-3">Status</label><ThemedSelect className="form-select" name="status" defaultValue={editingFeeRecord.status || 'OPEN'}><option value="OPEN">Pending</option><option value="PAID">Paid</option><option value="WAIVED">Waived</option></ThemedSelect></>}
      </>}
      {effectiveFormSection === 'Payments' && <React.Fragment key={`pay-modal-${editingPayment?.id || 'new'}`}>
        {editingPayment ? (
          <>
            <input type="hidden" name="fee_record" value={editingPayment.fee_record || ''} />
            <div className="mt-3 p-2 border rounded bg-light">
              <small className="d-block fw-semibold">{editingPayment.student_name || `Fee #${editingPayment.fee_record}`}</small>
              <small className="muted">{editingPayment.course_name || 'Course payment'}</small>
            </div>
          </>
        ) : (
          <>
            <label className="form-label mt-3">Fee record</label>
            <ThemedSelect className="form-select" name="fee_record" required defaultValue="">
              <option value="" disabled>Select a fee record</option>
              {lookups['fee-records'].map(item => (
                <option key={item.id} value={item.id}>
                  {item.student_name || `Fee #${item.id}`}{item.course_name ? ` · ${item.course_name}` : ''} · Balance {formatINR(item.balance)}
                </option>
              ))}
            </ThemedSelect>
          </>
        )}
        <label className="form-label mt-3">Amount (₹)</label>
        <input className="form-control" name="amount" type="number" min="0.01" step="0.01" defaultValue={editingPayment?.amount ?? ''} required/>
        <label className="form-label mt-3">Payment method</label>
        <ThemedSelect className="form-select" name="method" defaultValue={editingPayment?.method || 'CASH'}><option value="CASH">Cash</option><option value="BANK">Bank transfer</option><option value="CARD">Card</option><option value="OTHER">Other</option></ThemedSelect>
        <label className="form-label mt-3">Reference</label>
        <input className="form-control" name="reference" placeholder="Receipt / transaction ref" defaultValue={editingPayment?.reference || ''}/>
        <label className="form-label mt-3">Remarks (optional)</label>
        <input className="form-control" name="remarks" placeholder="Note about correction or payment" defaultValue={editingPayment?.remarks || ''}/>
      </React.Fragment>}
      <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowRecordForm(false); setRecordFormKind(null); setEditingPayment(null); setEditingPackage(null); setEditingFeeRecord(null); }} disabled={submitting}>Cancel</button><button className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : editingDepartment ? 'Save department' : editingCourse ? 'Save course' : editingModule ? 'Save module' : editingPackage ? 'Save package' : editingBatch ? 'Save batch' : editingSession ? 'Save session' : editingFeeRecord ? 'Save fee' : editingPayment ? 'Save payment' : `Create ${recordLabel}`}</button></div>
    </form></SwipeModalBackdrop>}
    {showCreate && (() => {
      const isAddingNewCourse = !editingStudent || studentFormEnrolling;
      const activeExistingEnrollment = editingStudent && !studentFormEnrolling
        ? (editingStudentEnrollments.find(e => String(e.id) === String(studentFormTargetEnrollmentId)) || (editingStudent.fee_summary ? { id: editingStudent.fee_summary.enrollment_id, course_name: editingStudent.fee_summary.course_name, fee_summary: editingStudent.fee_summary } : null))
        : null;
      const alreadyPaid = !isAddingNewCourse && activeExistingEnrollment?.fee_summary ? Number(activeExistingEnrollment.fee_summary.total_paid || 0) : 0;
      const baseFeeNum = Number(studentFormBaseFee || 0);
      const discountNum = Math.max(0, Number(studentFormDiscount || 0));
      const totalFeeNum = Math.max(0, baseFeeNum - discountNum);
      const newPayNum = Number(studentFormPayment || 0);
      const totalPaidLive = alreadyPaid + newPayNum;
      const balanceLive = Math.max(0, totalFeeNum - totalPaidLive);
      const showFeeSection = isAddingNewCourse ? Boolean(studentFormCourse) : Boolean(activeExistingEnrollment);
      const filteredStudentCourses = lookups.courses.filter(c => c.is_active && (!studentFormCourseDept || String(c.department) === String(studentFormCourseDept)));
      const selectedCourseObj = lookups.courses.find(c => String(c.id) === String(studentFormCourse));
      const selectedCourseMods = lookups.modules.filter(item => String(item.course) === String(studentFormCourse));
      const selectedCoursePkgs = lookups['module-packages'].filter(item => String(item.course) === String(studentFormCourse) || (Array.isArray(item.courses) && item.courses.map(String).includes(String(studentFormCourse))));
      const defaultStudentPkg = selectedCoursePkgs.find(p => p.is_default) || null;
      const customStudentPkgs = selectedCoursePkgs.filter(p => !p.is_default);
      const selectedPkgObj = studentFormSelectionType === 'FIXED' ? defaultStudentPkg : customStudentPkgs.find(item => String(item.id) === String(studentFormPackage));
      const refreshStudentBaseFee = (cid, selType, pkgId) => {
        const c = lookups.courses.find(item => String(item.id) === String(cid));
        const allPkgs = lookups['module-packages'].filter(item => String(item.course) === String(cid) || (Array.isArray(item.courses) && item.courses.map(String).includes(String(cid))));
        const p = selType === 'FIXED' ? (allPkgs.find(item => item.is_default) || null) : allPkgs.find(item => !item.is_default && String(item.id) === String(pkgId));
        const base = computeSelectionBaseFee({ courseObj: c, selectionType: selType === 'CUSTOM' && !p ? 'CUSTOM' : 'FIXED', packageObj: p });
        setStudentFormBaseFee(c ? String(base) : '');
      };
      const startNewEnrollmentForExisting = () => {
        setStudentFormEnrolling(true);
        setStudentFormCourseDept('');
        setStudentFormCourse('');
        setStudentFormPackage('');
        setStudentFormSelectionType('FIXED');
        setStudentFormSelectedMods([]);
        setStudentFormBaseFee('');
        setStudentFormDiscount('0');
        setStudentFormDiscountReason('');
        setStudentFormPayment('');
      };
      const cancelNewEnrollmentForExisting = () => {
        setStudentFormEnrolling(false);
        setStudentFormCourse('');
        setStudentFormPackage('');
        setStudentFormSelectedMods([]);
        const fallbackEnr = editingStudentEnrollments.find(e => String(e.id) === String(studentFormTargetEnrollmentId)) || editingStudentEnrollments[0] || (editingStudent?.fee_summary ? { id: editingStudent.fee_summary.enrollment_id, fee_summary: editingStudent.fee_summary } : null);
        syncStudentFeeFromEnrollment(fallbackEnr);
      };
      const activeDueDate = !isAddingNewCourse ? (activeExistingEnrollment?.fee_summary?.due_date || '') : '';
      return <SwipeModalBackdrop onClose={() => { setShowCreate(false); setEditingStudent(null); }}><form key={editingStudent?.id || 'new-student'} className="create-card" style={{ maxHeight: '88vh', overflowY: 'auto' }} onSubmit={saveStudent}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ADMISSIONS</p><h2>{editingStudent ? 'Edit student profile' : 'Add student'}</h2><p className="muted">Enter student details, course enrollments, and fee summary.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowCreate(false); setEditingStudent(null); }}><AppIcon name="close" size={15} />Close</button></div><label className="form-label mt-3">Admission number</label><input className="form-control" name="admission_number" required defaultValue={editingStudent?.admission_number || ''} readOnly={Boolean(editingStudent)}/><label className="form-label mt-3">Student name</label><input className="form-control" name="name" required defaultValue={editingStudent?.name || ''}/><label className="form-label mt-3">Home department</label><ThemedSelect className="form-select" name="department" required defaultValue={editingStudent?.department || ''}><option value="" disabled>Select a department</option>{lookups.departments.filter(item => item.is_active || String(item.id) === String(editingStudent?.department)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile" defaultValue={editingStudent?.mobile || ''}/></div><div className="col-sm-6"><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email" defaultValue={editingStudent?.email || ''}/></div></div><label className="form-label mt-3">Admission date</label><input className="form-control" name="admission_date" type="date" lang="en-IN" required defaultValue={editingStudent?.admission_date || indiaTodayIso()}/><small className="muted">Defaults to today in India. The exact admission record time is captured automatically.</small>

      {editingStudent && (
        <div className="mt-3 pt-3 border-top">
          <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap">
            <div>
              <div className="cm-label m-0">Enrolled courses ({editingStudentEnrollments.length || (editingStudent.fee_summary ? 1 : 0)})</div>
              <small className="muted">Manage existing course fees or enroll this student in another course.</small>
            </div>
            {!studentFormEnrolling ? (
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={startNewEnrollmentForExisting}>
                + {editingStudentEnrollments.length || editingStudent.fee_summary ? 'Enroll in another course' : 'Enroll in a course'}
              </button>
            ) : (
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={cancelNewEnrollmentForExisting}>
                Back to profile / existing fees
              </button>
            )}
          </div>
          {!studentFormEnrolling && editingStudentEnrollments.length > 1 && (
            <>
              <label className="form-label mt-2">Select course enrollment to manage fees</label>
              <ThemedSelect
                className="form-select"
                value={studentFormTargetEnrollmentId}
                onChange={e => {
                  const chosen = editingStudentEnrollments.find(item => String(item.id) === String(e.target.value));
                  syncStudentFeeFromEnrollment(chosen);
                }}
              >
                {editingStudentEnrollments.map(enr => (
                  <option key={enr.id} value={enr.id}>
                    {enr.course_name || 'Course'} ({enr.department_name || 'Department'}) — Fee {formatINR(enr.fee_summary?.total_fee ?? enr.agreed_fee)} · Bal {formatINR(enr.fee_summary?.balance ?? 0)}
                  </option>
                ))}
              </ThemedSelect>
            </>
          )}
        </div>
      )}

      {isAddingNewCourse && (
        <div className="mt-3 pt-3 border-top">
          <div className="cm-label mb-1">{editingStudent ? 'Enroll in new course' : 'Course & module enrollment'}</div>
          <div className="row">
            <div className="col-sm-5">
              <label className="form-label mt-2">Course department</label>
              <ThemedSelect
                className="form-select"
                value={studentFormCourseDept}
                onChange={e => {
                  setStudentFormCourseDept(e.target.value);
                  setStudentFormCourse('');
                  setStudentFormPackage('');
                  setStudentFormSelectedMods([]);
                  setStudentFormBaseFee('');
                }}
              >
                <option value="">All departments</option>
                {lookups.departments.filter(item => item.is_active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </ThemedSelect>
            </div>
            <div className="col-sm-7">
              <label className="form-label mt-2">{editingStudent ? 'Course to add' : 'Course (optional)'}</label>
              <ThemedSelect
                className="form-select"
                name="course"
                required={Boolean(editingStudent)}
                value={studentFormCourse}
                onChange={e => {
                  const cid = e.target.value;
                  setStudentFormCourse(cid);
                  setStudentFormPackage('');
                  setStudentFormSelectedMods([]);
                  refreshStudentBaseFee(cid, studentFormSelectionType, '');
                }}
              >
                <option value="">{editingStudent ? 'Select a course to enroll' : 'Enroll later (no course yet)'}</option>
                {filteredStudentCourses.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.name}{Number(item.standard_fee || 0) > 0 ? ` (${formatINR(item.standard_fee)})` : ''}</option>)}
              </ThemedSelect>
            </div>
          </div>
          {studentFormCourse && <>
            <div className="row">
              <div className={editingStudent ? 'col-sm-7' : 'col-12'}>
                <label className="form-label mt-2">Module selection</label>
                <ThemedSelect className="form-select" name="selection_type" value={studentFormSelectionType} onChange={e => { const st = e.target.value; setStudentFormSelectionType(st); setStudentFormPackage(''); setStudentFormSelectedMods([]); refreshStudentBaseFee(studentFormCourse, st, ''); }}>
                  <option value="FIXED">Default modules</option>
                  <option value="CUSTOM">Customize pack</option>
                </ThemedSelect>
              </div>
              {editingStudent && (
                <div className="col-sm-5">
                  <label className="form-label mt-2">Enrollment date</label>
                  <input className="form-control" name="enrolled_on" type="date" lang="en-IN" defaultValue={indiaTodayIso()} required />
                </div>
              )}
            </div>
            {studentFormSelectionType === 'FIXED' ? (
              <div className="mt-2 p-2 border rounded bg-light">
                <small className="d-block fw-semibold mb-1">{defaultStudentPkg ? `Default package: ${defaultStudentPkg.name}` : 'Default course modules'} ({defaultStudentPkg ? (defaultStudentPkg.module_names || []).length : selectedCourseMods.length})</small>
                {(defaultStudentPkg ? (defaultStudentPkg.module_names || []) : selectedCourseMods.map(m => m.name)).length ? (
                  <div className="d-flex flex-wrap gap-1">{defaultStudentPkg ? defaultStudentPkg.module_names.map((name, idx) => <span key={idx} className="badge text-bg-light border text-dark">{name}</span>) : selectedCourseMods.map(m => <span key={m.id} className="badge text-bg-light border text-dark">{m.name}</span>)}</div>
                ) : <small className="text-danger">No modules found for this course yet.</small>}
              </div>
            ) : <>
              {customStudentPkgs.length > 0 && <>
                <label className="form-label mt-2">Customized package (optional)</label>
                <ThemedSelect className="form-select" name="package" value={studentFormPackage} onChange={e => { const pid = e.target.value; setStudentFormPackage(pid); setStudentFormSelectedMods([]); refreshStudentBaseFee(studentFormCourse, 'CUSTOM', pid); }}>
                  <option value="">Pick modules manually (custom selection)</option>
                  {customStudentPkgs.map(pkg => <option key={pkg.id} value={pkg.id}>{pkg.name} ({formatINR(pkg.effective_fee ?? pkg.fee)})</option>)}
                </ThemedSelect>
              </>}
              {selectedPkgObj ? (
                <div className="mt-2 p-2 border rounded bg-light">
                  <small className="d-block fw-semibold mb-1">{selectedPkgObj.name} — Included modules ({(selectedPkgObj.module_names || []).length})</small>
                  {(selectedPkgObj.module_names || []).length ? (
                    <div className="d-flex flex-wrap gap-1">{selectedPkgObj.module_names.map((name, idx) => <span key={idx} className="badge text-bg-light border text-dark">{name}</span>)}</div>
                  ) : <small className="text-muted">No modules linked to this package.</small>}
                </div>
              ) : (
                <><label className="form-label mt-2">Choose customized modules</label><ThemedSelect className="form-select" name="module_ids" multiple size={4} required value={studentFormSelectedMods} onChange={e => { const ids = Array.isArray(e.target.value) ? e.target.value.map(String) : []; setStudentFormSelectedMods(ids); }}>{selectedCourseMods.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><small className="muted">Adjust Base fee below if this custom module selection has a customized fee.</small></>
              )}
            </>}
          </>}
        </div>
      )}

      {showFeeSection ? (
        <div className="mt-3 pt-3 border-top">
          <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
            <div>
              <div className="cm-label m-0">Fee, discount &amp; payment management</div>
              {(isAddingNewCourse ? selectedCourseObj?.name : activeExistingEnrollment?.course_name) && (
                <small className="muted">{isAddingNewCourse ? selectedCourseObj?.name : activeExistingEnrollment?.course_name}</small>
              )}
            </div>
            <span className={`mod-assign-pill ${balanceLive <= 0 && totalFeeNum >= 0 ? 'is-completed' : 'is-planned'}`}>
              {balanceLive <= 0 ? 'Paid' : 'Pending'}
            </span>
          </div>
          <div className="enr-fee-grid mb-2">
            <div className="enr-fee-card"><small>Base fee</small><strong>{formatINR(baseFeeNum)}</strong></div>
            <div className="enr-fee-card"><small>Discount</small><strong>-{formatINR(discountNum)}</strong></div>
            <div className="enr-fee-card"><small>Net payable</small><strong>{formatINR(totalFeeNum)}</strong></div>
            <div className="enr-fee-card is-paid"><small>Paid</small><strong>{formatINR(totalPaidLive)}</strong></div>
            <div className="enr-fee-card is-balance"><small>Balance (auto)</small><strong>{formatINR(balanceLive)}</strong></div>
          </div>
          <div className="row">
            <div className="col-sm-4"><label className="form-label mt-2">Base fee (₹)</label><input className="form-control" name="base_fee" type="number" min="0" step="0.01" value={studentFormBaseFee} onChange={e => setStudentFormBaseFee(e.target.value)} required /></div>
            <div className="col-sm-4"><label className="form-label mt-2">Discount (₹)</label><input className="form-control" name="discount_amount" type="number" min="0" step="0.01" value={studentFormDiscount} onChange={e => setStudentFormDiscount(e.target.value)} /></div>
            <div className="col-sm-4"><label className="form-label mt-2">Occasion / reason</label><input className="form-control" name="discount_reason" list="discount-occasion-list" placeholder="e.g. Scholarship" value={studentFormDiscountReason} onChange={e => setStudentFormDiscountReason(e.target.value)} /></div>
          </div>
          <div className="row mt-1">
            <div className="col-sm-3"><label className="form-label mt-2">Due date</label><input key={`due-${studentFormTargetEnrollmentId || 'new'}-${studentFormEnrolling}`} className="form-control" name="fee_due_date" type="date" lang="en-IN" defaultValue={activeDueDate} /></div>
            <div className="col-sm-3"><label className="form-label mt-2">{!isAddingNewCourse ? 'Add payment (₹)' : 'Paid (₹)'}</label><input className="form-control" name="payment_amount" type="number" min="0" step="0.01" placeholder="0" value={studentFormPayment} onChange={e => setStudentFormPayment(e.target.value)} /></div>
            <div className="col-sm-3"><label className="form-label mt-2">Method</label><ThemedSelect className="form-select" name="payment_method" defaultValue="CASH"><option value="CASH">Cash</option><option value="BANK">Bank transfer</option><option value="CARD">Card</option><option value="OTHER">Other</option></ThemedSelect></div>
            <div className="col-sm-3"><label className="form-label mt-2">Reference</label><input className="form-control" name="payment_reference" placeholder="Receipt / TXN" /></div>
          </div>
        </div>
      ) : editingStudent && !studentFormEnrolling ? (
        <div className="alert alert-secondary py-2 px-3 mt-3 mb-0">No active course enrollment yet — click <strong>+ Enroll in a course</strong> above to enroll this student and manage fees.</div>
      ) : null}

      <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowCreate(false); setEditingStudent(null); }} disabled={submitting}>Cancel</button><button className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : editingStudent ? (studentFormEnrolling ? 'Save & enroll in course' : 'Save student') : 'Create student'}</button></div></form></SwipeModalBackdrop>;
    })()}
    {selectedBatch && <SwipeModalBackdrop onClose={() => setSelectedBatch(null)}><section className="create-card" role="dialog" aria-modal="true" aria-labelledby="batch-detail-title"><div className="d-flex justify-content-between align-items-start gap-2"><div><p className="eyebrow">BATCH DETAILS</p><h2 id="batch-detail-title">{selectedBatch.name}</h2><p className="muted">{selectedBatch.module_name || 'Module'} · {getBatchStatusMeta(selectedBatch.status).label}</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setSelectedBatch(null)}><AppIcon name="close" size={15} />Close</button></div><dl className="profile-details mt-2"><div className="profile-detail"><dt>Module</dt><dd>{selectedBatch.module_name || '-'}</dd></div><div className="profile-detail"><dt>Status</dt><dd>{getBatchStatusMeta(selectedBatch.status).label}</dd></div><div className="profile-detail"><dt>Start date</dt><dd>{formatRecordValue('start_date', selectedBatch.start_date)}</dd></div><div className="profile-detail"><dt>End date</dt><dd>{selectedBatch.end_date ? formatRecordValue('end_date', selectedBatch.end_date) : 'Ongoing'}</dd></div></dl><div className="mt-3"><div className="cm-label mb-2">Assigned faculty</div>{(selectedBatch.faculty_names || []).length ? <div className="d-flex flex-wrap gap-2">{selectedBatch.faculty_names.map((name, idx) => <span key={idx} className="role-badge role-badge-faculty role-badge-lg">🎓 {name}</span>)}</div> : <small className="muted">No faculty assigned yet.</small>}</div><div className="mt-3"><div className="cm-label mb-2">Students in this batch ({(selectedBatch.students || []).length})</div>{(selectedBatch.students || []).length ? <div className="d-flex flex-wrap gap-2">{selectedBatch.students.map((name, idx) => <button type="button" key={idx} className="role-badge role-badge-student role-badge-lg border-0" style={{ cursor: 'pointer' }} title={`Click to view ${name}'s details`} onClick={() => { setSelectedBatch(null); openStudentModal({ studentName: name }); }}>📚 {name}</button>)}</div> : <small className="muted">No students assigned to this batch yet.</small>}</div><div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">{user?.role === 'ADMIN' && <button type="button" className="btn btn-outline-danger button-icon" onClick={() => { const b = selectedBatch; setSelectedBatch(null); deleteRecord('Batches', b); }}><AppIcon name="trash" size={15} />Delete</button>}<button type="button" className="btn btn-outline-secondary button-icon" onClick={() => { const id = String(selectedBatch.id); setSelectedBatch(null); setSessionBatchFilter(id); setBatchesViewMode('sessions'); }}><AppIcon name="Sessions" size={15} />View sessions</button>{['ADMIN', 'FACULTY'].includes(user?.role) && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => { const id = selectedBatch.id; setSelectedBatch(null); openRecordForm('session', id); }}>+ Add session</button>}{['ADMIN', 'FACULTY'].includes(user?.role) && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => editBatch(selectedBatch)}><AppIcon name="edit" size={15} />Edit batch</button>}<button type="button" className="btn btn-primary" onClick={() => setSelectedBatch(null)}>Done</button></div></section></SwipeModalBackdrop>}
    {selectedStudentDetail && (() => {
      const st = selectedStudentDetail.student || {};
      const enrs = selectedStudentDetail.enrollments || [];
      return <SwipeModalBackdrop onClose={() => setSelectedStudentDetail(null)}><section className="create-card" style={{ maxHeight: '88vh', overflowY: 'auto' }} role="dialog" aria-modal="true" aria-labelledby="student-detail-title">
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
                <div className="d-flex align-items-center gap-2">
                  {user?.role === 'ADMIN' && st.id && st.status !== 'ARCHIVED' && (
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setSelectedStudentDetail(null); openStudentForm(st, { targetEnrollmentId: enr.id }); }}>Manage fee</button>
                  )}
                  <span className="ses-time">{enr.status}</span>
                </div>
              </div>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="cm-label m-0">Fee summary</div>
                {(() => {
                  const feeMeta = getFeeStatusMeta(fee.status);
                  return (
                    <span className={`mod-assign-pill ${feeMeta.cls}`}>
                      {feeMeta.label}{fee.due_date ? ` · Due ${formatRecordValue('due_date', fee.due_date)}` : ''}
                    </span>
                  );
                })()}
              </div>
              {Number(fee.discount_amount || 0) > 0 && (
                <div className="mb-2">
                  <span className="mod-assign-pill is-completed">
                    Occasion discount: -{formatINR(fee.discount_amount)}{fee.discount_reason ? ` (${fee.discount_reason})` : ''}
                  </span>
                </div>
              )}
              <div className="enr-fee-grid mb-3">
                <div className="enr-fee-card"><small>Base fee</small><strong>{formatINR(fee.base_fee ?? fee.total_fee)}</strong></div>
                <div className="enr-fee-card"><small>Net payable</small><strong>{formatINR(fee.total_fee)}</strong></div>
                <div className="enr-fee-card is-paid"><small>Paid</small><strong>{formatINR(fee.total_paid)}</strong></div>
                <div className="enr-fee-card is-balance"><small>Balance</small><strong>{formatINR(fee.balance)}</strong></div>
              </div>
              <div className="cm-label mb-2">Enrolled modules &amp; batch status ({(enr.modules || []).length})</div>
              <div className="ses-items">
                {(enr.modules || []).map((m, idx) => {
                  const bMeta = m.batch_name ? getBatchStatusMeta(m.batch_status) : { label: 'Unassigned', cls: 'is-unassigned', icon: '○' };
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
                      <span className={`mod-assign-pill ${bMeta.cls}`}>{bMeta.icon} {bMeta.label}</span>
                    </button>
                  ) : (
                    <div className="ses-item" key={m.id || idx}>
                      <div className="ses-item-main">
                        <strong>{m.module_name || m.name}</strong>
                        <small className="muted d-block mt-1">Not assigned to any batch yet</small>
                      </div>
                      <span className={`mod-assign-pill ${bMeta.cls}`}>{bMeta.icon} {bMeta.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">
          {user?.role === 'ADMIN' && st.id && st.status !== 'ARCHIVED' && (
            <>
              <button type="button" className="btn btn-outline-primary button-icon" onClick={() => { setSelectedStudentDetail(null); openStudentForm(st, { enrollNew: true }); }}><AppIcon name="plus" size={14} />Enroll in course</button>
              <button type="button" className="btn btn-outline-primary button-icon" onClick={() => { setSelectedStudentDetail(null); openStudentForm(st); }}><AppIcon name="edit" size={15} />Edit student</button>
            </>
          )}
          <button type="button" className="btn btn-primary button-icon" onClick={() => setSelectedStudentDetail(null)}><AppIcon name="checkCircle" size={14} />Done</button>
        </div>
      </section></SwipeModalBackdrop>;
    })()}
    <datalist id="discount-occasion-list">
      {DISCOUNT_OCCASIONS.map(occasion => <option key={occasion} value={occasion} />)}
    </datalist>
    </main>
    {(() => {
      const preferredOrder = ['Overview', 'Students', 'Attendance', 'Fees', 'Batches & Sessions'];
      const quickTabs = preferredOrder.filter(name => visibleSections.includes(name)).slice(0, 4);
      const isMoreActive = !quickTabs.includes(section) && section !== 'My Profile';
      const shortLabels = {
        Overview: 'Home',
        Students: 'Students',
        Attendance: 'Attend',
        Fees: 'Fees',
        'Batches & Sessions': 'Batches',
      };
      return (
        <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
          {quickTabs.map(name => {
            const active = section === name;
            return (
              <button
                key={name}
                type="button"
                className={`mobile-bottom-nav-item ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => navigateToSection(name)}
              >
                <span className="mobile-bottom-nav-icon"><AppIcon name={name} size={18} /></span>
                <span className="mobile-bottom-nav-label">{shortLabels[name] || name}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`mobile-bottom-nav-item ${isMoreActive || mobileSidebarOpen ? 'is-active' : ''}`}
            aria-expanded={mobileSidebarOpen}
            aria-controls="primary-sidebar"
            onClick={() => setMobileSidebarOpen(open => !open)}
          >
            <span className="mobile-bottom-nav-icon"><AppIcon name="more" size={18} /></span>
            <span className="mobile-bottom-nav-label">Menu</span>
          </button>
        </nav>
      );
    })()}
  </div></>;
}
