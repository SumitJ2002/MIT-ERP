import React, { useEffect, useMemo, useState } from 'react';
import { FilterChipsBar, buildScopeFilterChips } from './UiPatterns';
import {
  ATTENDANCE_META,
  AnimatedTabs,
  AppIcon,
  AttendanceFilterControl,
  buildAttendanceFilterContext,
  compactBatchStatusSummary,
  downloadCsv,
  formatShortSessionDate,
  getAttendanceBatchKey,
  getSessionStatusMeta,
  indiaTodayIso,
  rateHealthClass,
  summarizeAttendanceStatuses,
  useTodayIso,
} from './shared';

function shiftIsoDays(dateIso, deltaDays) {
  const [y, m, d] = String(dateIso || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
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
  const ctx = useMemo(() => buildAttendanceFilterContext({
    items,
    batches,
    sessions,
    selectedDepartment,
    selectedFaculty,
    selectedBatch,
    selectedModule,
    selectedStudent,
  }), [items, batches, sessions, selectedDepartment, selectedFaculty, selectedBatch, selectedModule, selectedStudent]);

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
    downloadCsv(
      `attendance-report-${todayIso}.csv`,
      ['Date', 'Student', 'Batch', 'Department', 'Module', 'Status', 'Topic'],
      scopedAttendance.map(rec => [
        rec.session_date || '',
        rec.student_name || '',
        rec.batch_name || '',
        ctx.getItemDepartment(rec),
        rec.module_name || '',
        rec.status || '',
        rec.session_topic || '',
      ]),
    );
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
  const labelStride = dailySeries.length > 8 ? Math.ceil(dailySeries.length / 7) : 1;
  const shouldShowAxisLabel = (idx, totalLen) => {
    if (labelStride <= 1) return true;
    if (idx === totalLen - 1) return true;
    if (idx % labelStride !== 0) return false;
    return (totalLen - 1) - idx >= Math.max(2, Math.ceil(labelStride * 0.65));
  };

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
    { key: 'PRESENT', label: 'Present', count: counts.PRESENT, color: 'var(--mit-success-solid)', cls: 'att-present' },
    { key: 'LATE', label: 'Late', count: counts.LATE, color: 'var(--mit-warn-solid)', cls: 'att-late' },
    { key: 'LEAVE', label: 'Leave', count: counts.LEAVE, color: 'var(--mit-info-solid)', cls: 'att-leave' },
    { key: 'ABSENT', label: 'Absent', count: counts.ABSENT, color: 'var(--mit-danger-solid)', cls: 'att-absent' },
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

      <FilterChipsBar
        chips={buildScopeFilterChips({
          period,
          setPeriod,
          selectedDepartment,
          setSelectedDepartment,
          selectedFaculty,
          setSelectedFaculty,
          selectedBatch,
          setSelectedBatch,
          batchOptions: ctx.filteredBatchOptions,
          selectedModule,
          setSelectedModule,
          selectedStudent,
          setSelectedStudent,
        })}
        onClearAll={() => {
          setPeriod('ALL');
          setSelectedDepartment('ALL');
          setSelectedFaculty('ALL');
          setSelectedBatch('ALL');
          setSelectedModule('ALL');
          setSelectedStudent('ALL');
        }}
      />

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
                  <stop offset="0%" stopColor="var(--mit-chart-orange)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--mit-chart-orange)" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <line x1="4" y1={5 + 0.25 * (sparkH - 10)} x2={sparkW - 4} y2={5 + 0.25 * (sparkH - 10)} className="att-kpi-target-line" />
              {sparkRateArea && <path d={sparkRateArea} fill="url(#attKpiRateGrad)" />}
              {sparkRatePts.length > 1 && <path d={sparkRateLine} fill="none" stroke="var(--mit-chart-orange)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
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
                    <rect x={x} y={4} width={bw} height={sparkH - 8} rx="2" fill="var(--mit-surface-muted)" />
                    {pH > 0 && <rect x={x} y={sparkH - 4 - pH} width={bw} height={Math.max(2, pH)} rx="2" fill="var(--mit-success-solid)" />}
                    {lH > 0 && <rect x={x} y={sparkH - 4 - pH - lH} width={bw} height={Math.max(2, lH)} rx="1.5" fill="var(--mit-warn-solid)" />}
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
                      fill={d.counts.ABSENT > 0 ? 'var(--mit-danger-solid)' : 'var(--mit-line)'}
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
                    <rect x={x} y={4} width={bw} height={sparkH - 8} rx="3" fill="var(--mit-surface-muted)" />
                    <rect x={x} y={sparkH - 4 - h} width={bw} height={h} rx="3" fill={b.pct >= 75 ? 'var(--mit-ink)' : 'var(--mit-chart-orange)'} />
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
                { label: '≥75% On track', count: onTrackStudents, color: 'var(--mit-success-solid)' },
                { label: '40–74% Watch', count: watchStudents, color: 'var(--mit-chart-orange)' },
                { label: '<40% Critical', count: criticalStudents, color: 'var(--mit-danger-solid)' },
              ].map((tier, idx) => {
                const slot = (sparkW - 12) / 3;
                const bw = 34;
                const x = 6 + idx * slot + (slot - bw) / 2;
                const h = tier.count > 0 ? Math.max(5, (tier.count / maxTierCount) * (sparkH - 14)) : 3;
                return (
                  <g key={tier.label}>
                    <rect x={x} y={4} width={bw} height={sparkH - 14} rx="4" fill="var(--mit-surface-muted)" />
                    <rect x={x} y={sparkH - 10 - h} width={bw} height={h} rx="4" fill={tier.count > 0 ? tier.color : 'var(--mit-line)'} />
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
                    <rect x={x} y={4} width={bw} height={sparkH - 8} rx="3" fill="var(--mit-surface-muted)" />
                    <rect x={x} y={sparkH - 4 - h} width={bw} height={h} rx="3" fill={m.pct >= 75 ? 'var(--mit-success-solid)' : m.pct >= 40 ? 'var(--mit-chart-orange)' : 'var(--mit-danger-solid)'} />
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
                          {pW > 0 && <i style={{ width: `${pW}%`, background: 'var(--mit-success-solid)' }} />}
                          {lW > 0 && <i style={{ width: `${lW}%`, background: 'var(--mit-warn-solid)' }} />}
                          {lvW > 0 && <i style={{ width: `${lvW}%`, background: 'var(--mit-info-solid)' }} />}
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
                  <h4 className="icon-heading"><AppIcon name="barChart" size={15} />Attendance trend over time</h4>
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
                      <stop offset="0%" stopColor="var(--mit-chart-orange)" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="var(--mit-chart-orange)" stopOpacity="0.02" />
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
                      {trendPoints.length > 1 && <path d={linePath} fill="none" stroke="var(--mit-chart-orange)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
                      {activePoint && (
                        <line x1={activePoint.x} y1={padT} x2={activePoint.x} y2={padT + plotH} className="att-hover-guide" />
                      )}
                      {trendPoints.map((pt, idx) => {
                        const isActive = activePoint?.date === pt.date;
                        const colW = dailySeries.length > 1 ? plotW / dailySeries.length : plotW;
                        const hitX = dailySeries.length > 1 ? pt.x - colW / 2 : padL;
                        return (
                          <g key={pt.date}>
                            {shouldShowAxisLabel(idx, trendPoints.length) && (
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
                              className="att-chart-hit"
                              role="button"
                              tabIndex={0}
                              aria-label={`${pt.fullLabel}: ${pt.pct}% (${pt.total} marks)`}
                              onMouseEnter={() => setHoveredDate(pt.date)}
                              onMouseLeave={() => setHoveredDate(null)}
                              onFocus={() => setHoveredDate(pt.date)}
                              onBlur={() => setHoveredDate(null)}
                              onClick={() => setHoveredDate(pt.date)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setHoveredDate(pt.date);
                                }
                              }}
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
                          { key: 'PRESENT', val: d.counts.PRESENT, color: 'var(--mit-success-solid)' },
                          { key: 'LATE', val: d.counts.LATE, color: 'var(--mit-warn-solid)' },
                          { key: 'LEAVE', val: d.counts.LEAVE, color: 'var(--mit-info-solid)' },
                          { key: 'ABSENT', val: d.counts.ABSENT, color: 'var(--mit-danger-solid)' },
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
                            {shouldShowAxisLabel(idx, dailySeries.length) && (
                              <text x={cx} y={chartH - 10} textAnchor="middle" className="att-axis-text">{d.shortLabel}</text>
                            )}
                            <rect
                              x={padL + idx * slotW}
                              y={padT}
                              width={slotW}
                              height={plotH + 22}
                              fill="transparent"
                              className="att-chart-hit"
                              role="button"
                              tabIndex={0}
                              aria-label={`${d.fullLabel}: ${d.counts.PRESENT} present, ${d.counts.ABSENT} absent (${d.total} total)`}
                              onMouseEnter={() => setHoveredDate(d.date)}
                              onMouseLeave={() => setHoveredDate(null)}
                              onFocus={() => setHoveredDate(d.date)}
                              onBlur={() => setHoveredDate(null)}
                              onClick={() => setHoveredDate(d.date)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setHoveredDate(d.date);
                                }
                              }}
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
                  <h4 className="icon-heading"><AppIcon name="checkCircle" size={15} />Status distribution</h4>
                  <p>Share of Present, Late, Leave, and Absent marks</p>
                </div>
              </div>
              <div className="att-donut-layout">
                <div className="att-donut-box">
                  <svg viewBox="0 0 164 164" className="att-donut-svg" role="img" aria-label="Attendance status breakdown donut chart">
                    <circle cx="82" cy="82" r={donutRadius} fill="none" stroke="var(--mit-line)" strokeWidth="18" />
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
                        role="button"
                        tabIndex={0}
                        aria-label={`${slice.label}: ${slice.count} marks (${slice.share}%)`}
                        aria-pressed={hoveredStatus === slice.key}
                        onMouseEnter={() => setHoveredStatus(slice.key)}
                        onMouseLeave={() => setHoveredStatus(null)}
                        onFocus={() => setHoveredStatus(slice.key)}
                        onBlur={() => setHoveredStatus(null)}
                        onClick={() => setHoveredStatus(curr => (curr === slice.key ? null : slice.key))}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setHoveredStatus(curr => (curr === slice.key ? null : slice.key));
                          }
                        }}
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
                    <button
                      type="button"
                      key={slice.key}
                      className={`att-legend-row ${hoveredStatus === slice.key ? 'is-hovered' : ''}`}
                      aria-pressed={hoveredStatus === slice.key}
                      onMouseEnter={() => setHoveredStatus(slice.key)}
                      onMouseLeave={() => setHoveredStatus(null)}
                      onFocus={() => setHoveredStatus(slice.key)}
                      onBlur={() => setHoveredStatus(null)}
                      onClick={() => setHoveredStatus(curr => (curr === slice.key ? null : slice.key))}
                    >
                      <div className="att-legend-top">
                        <span className="att-legend-name"><i style={{ background: slice.color }} />{slice.label}</span>
                        <span className="att-legend-val"><b>{slice.count}</b> <small>({slice.share}%)</small></span>
                      </div>
                      <div className="att-legend-bar"><i style={{ width: `${slice.share}%`, background: slice.color }} /></div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          <div className="att-report-charts">
            <section className="att-chart-card">
              <div className="att-chart-head">
                <div>
                  <h4 className="icon-heading"><AppIcon name="Batches" size={15} />Batch-wise attendance comparison</h4>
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
                  <h4 className="icon-heading"><AppIcon name={studentStats.length > 1 ? 'Students' : 'Sessions'} size={15} />{studentStats.length > 1 ? 'Department & student watchlist' : 'Department & recent session log'}</h4>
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

export default React.memo(AttendanceReportDashboard);
