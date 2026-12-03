import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { api, invalidateApiCache } from './api';
import { usePwa } from './pwa';
import { useDebouncedCallback, useDebouncedValue, useRafThrottle } from './timing';
import {
  ATTENDANCE_META,
  AnimatedTabs,
  AppIcon,
  AppStatusPage,
  AttendanceFilterControl,
  AttendanceStatusControl,
  BATCH_STATUS_META,
  DISCOUNT_OCCASIONS,
  DepartmentSelect,
  FEE_STATUS_META,
  OfflineAppGate,
  PwaBanners,
  RecordsSkeleton,
  RoleBadge,
  SESSION_STATUS_META,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  SwipeModalBackdrop,
  ThemedSelect,
  ToastNotification,
  WEEK_DAYS,
  WindowSentinel,
  batchToneClass,
  buildAttendanceFilterContext,
  buildAutoBatchName,
  buildFeeFilterContext,
  cardActionProps,
  compactBatchStatusSummary,
  computeSelectionBaseFee,
  fetchAllPages,
  formatINR,
  formatRecordValue,
  formatShortSessionDate,
  formatTime12h,
  getAttendanceBatchKey,
  getBatchObjectKey,
  getBatchStatusMeta,
  getFeeStatusMeta,
  getSessionStatusMeta,
  iconPaths,
  indiaTodayIso,
  peekCachedPages,
  randomHex,
  randomId,
  rateHealthClass,
  sections,
  apiResources,
  summarizeAttendanceStatuses,
  useDismissOnOutsideClick,
  useTodayIso,
  useWindowedItems,
  validateFormDropdowns,
  withPageSize,
} from './shared';

const AttendanceReportDashboard = React.lazy(() => import('./AttendanceReportDashboard'));
const AttendanceCalendar = React.lazy(() => import('./AttendanceViews').then(m => ({ default: m.AttendanceCalendar })));
const AttendanceTableView = React.lazy(() => import('./AttendanceViews').then(m => ({ default: m.AttendanceTableView })));
const FeesView = React.lazy(() => import('./FeesViews').then(m => ({ default: m.FeesView })));
const TransactionsView = React.lazy(() => import('./FeesViews').then(m => ({ default: m.TransactionsView })));
const ProfilePage = React.lazy(() => import('./ProfileViews').then(m => ({ default: m.ProfilePage })));
const CredentialsSettings = React.lazy(() => import('./ProfileViews').then(m => ({ default: m.CredentialsSettings })));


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
                  <span className="avatar avatar-faculty" style={{ width: 28, height: 28, fontSize: 11, flex: '0 0 28px' }}><AppIcon name="Courses" size={14} /></span>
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

/** Shared click-to-reveal session card used across By batch and All sessions. */
function SessionRowCard({ ses, isSelected, onToggle, canManage, onSelect, onEdit, onDelete, showFaculty = false }) {
  const sMeta = getSessionStatusMeta(ses);
  const facultySummary = showFaculty
    ? (ses.faculty_status === 'ABSENT'
      ? `Faculty absent${ses.alternate_faculty_name ? ` · Covered by ${ses.alternate_faculty_name}` : ' · No alternate assigned'}`
      : ((ses.faculty_names && ses.faculty_names.length) ? `Faculty: ${ses.faculty_names.join(', ')}` : 'Unassigned faculty'))
    : '';
  return (
    <div
      className={`ses-item batch-clickable-row ${isSelected ? 'is-selected' : ''}`}
      {...cardActionProps(true, isSelected, onToggle, 'Click for session details, edit, and delete actions')}
    >
      <div className="ses-item-main" style={{ minWidth: 0, flex: '1 1 200px' }}>
        <div className="d-flex align-items-start justify-content-between gap-2">
          <div className="d-flex align-items-center gap-2 flex-wrap" style={{ minWidth: 0 }}>
            <strong className="text-break">{ses.topic || 'No topic recorded'}</strong>
            <span className={`mod-assign-pill ${sMeta.cls}`}>{sMeta.icon} {sMeta.label}</span>
            {ses.faculty_status === 'ABSENT' && (
              <span className="mod-assign-pill is-due">
                Faculty absent{ses.alternate_faculty_name ? ` · Alt: ${ses.alternate_faculty_name}` : ''}
              </span>
            )}
            {showFaculty && ses.module_name && <span className="cm-subpill">{ses.module_name}</span>}
          </div>
          <span className={`cm-chevron ${isSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
        </div>
        <small className="muted d-block mt-1 text-break">
          {formatRecordValue('date', ses.date)} · {String(ses.starts_at || '').slice(0, 5)}–{String(ses.ends_at || '').slice(0, 5)}
          {facultySummary ? ` · ${facultySummary}` : ''}
          {ses.notes ? ` · ${ses.notes}` : ''}
        </small>
        {ses.remarks && <small className="ses-remark-line d-block mt-1 text-break"><strong>Remark:</strong> {ses.remarks}</small>}
      </div>
      {isSelected && (
        <div className="dir-card-actions stu-card-actions ui-reveal-down" onClick={e => e.stopPropagation()}>
          <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onSelect?.(ses)}>
            <AppIcon name="Sessions" size={13} />Details
          </button>
          {canManage && (
            <>
              <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEdit?.(ses)}><AppIcon name="edit" size={13} />Edit</button>
              <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDelete?.(ses)}><AppIcon name="trash" size={13} />Delete</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SessionsView({ items, canManage, onSelectSession, onEditSession, onDeleteSession, batchFilter = 'ALL', onBatchFilterChange }) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [selectedSessionId, setSelectedSessionId] = useState(null);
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

  const completedItems = dateFilteredItems.filter(s => getSessionStatusMeta(s).key === 'COMPLETED');
  const ongoingItems = dateFilteredItems.filter(s => getSessionStatusMeta(s).key === 'ONGOING');
  const plannedItems = dateFilteredItems.filter(s => getSessionStatusMeta(s).key === 'PLANNED');
  const [activeTab, setActiveTab] = useState('all');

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

  const tabLists = {
    all: dateFilteredItems,
    completed: completedItems,
    ongoing: ongoingItems,
    planned: plannedItems,
  };
  const currentList = tabLists[activeTab] || dateFilteredItems;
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
          { value: 'completed', label: 'Completed', count: completedItems.length },
          { value: 'ongoing', label: 'Ongoing', count: ongoingItems.length },
          { value: 'planned', label: 'Planned', count: plannedItems.length },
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
        <small>{dateFilterMode !== 'ALL' ? 'Try another calendar date or show all dates.' : ({
          all: 'All batch sessions (completed, ongoing, and planned) will appear here.',
          completed: 'Past sessions will appear here.',
          ongoing: 'Currently running sessions for today will appear here.',
          planned: 'Upcoming scheduled sessions will appear here.',
        }[activeTab] || 'Sessions will appear here.')}</small>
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
                <div className="ses-items">
                  {deptBatches.map(group => {
                    const bKey = `${dKey}:batch:${group.key}`;
                    const batchCollapsed = Boolean(collapsed[bKey]);
                    const groupFaculty = Array.from(group.facultySet).sort();
                    const datedList = group.sessions.map(s => String(s.date || '')).filter(Boolean).sort();
                    const firstDate = datedList[0];
                    const lastDate = datedList[datedList.length - 1];
                    const dateRangeLabel = firstDate
                      ? (firstDate === lastDate ? formatRecordValue('date', firstDate) : `${formatRecordValue('date', firstDate)} – ${formatRecordValue('date', lastDate)}`)
                      : 'Scheduled sessions';
                    return (
                      <div className="w-100" key={bKey}>
                        <button
                          type="button"
                          className={`ses-item batch-clickable-row text-start w-100 ${!batchCollapsed ? 'is-selected' : ''}`}
                          aria-expanded={!batchCollapsed}
                          onClick={() => setCollapsed(prev => ({ ...prev, [bKey]: !batchCollapsed }))}
                        >
                          <div className="ses-item-main" style={{ minWidth: 0, flex: '1 1 220px' }}>
                            <div className="d-flex align-items-start justify-content-between gap-2">
                              <div className="d-flex align-items-center gap-2 flex-wrap" style={{ minWidth: 0 }}>
                                <strong className="text-primary text-break">{group.name}</strong>
                                {group.courseName && <span className="enr-count-chip">{group.courseName}</span>}
                                {group.moduleName && <span className="cm-subpill">{group.moduleName}</span>}
                                {groupFaculty.map(facName => <span key={facName} className="role-badge role-badge-faculty">🎓 {facName}</span>)}
                              </div>
                              <div className="d-flex align-items-center gap-2 flex-shrink-0">
                                <span className="mod-assign-pill is-planned">{group.sessions.length} session{group.sessions.length === 1 ? '' : 's'}</span>
                                <span className={`cm-chevron ${batchCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                              </div>
                            </div>
                            <small className="muted d-block mt-1">{dateRangeLabel}</small>
                          </div>
                        </button>

                        {!batchCollapsed && (
                          <div className="enr-tree batch-inline-sessions mt-2 mb-2 p-2 border rounded bg-light">
                            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
                              <small className="fw-semibold d-inline-flex align-items-center gap-1"><AppIcon name="Sessions" size={13} />Sessions for {group.name}</small>
                              <span className="enr-count-chip">{group.sessions.length}</span>
                            </div>
                            <div className="ses-items">
                              {group.sessions.map(ses => (
                                <SessionRowCard
                                  key={ses.id}
                                  ses={ses}
                                  isSelected={selectedSessionId === ses.id}
                                  onToggle={() => setSelectedSessionId(curr => (curr === ses.id ? null : ses.id))}
                                  canManage={canManage}
                                  onSelect={onSelectSession}
                                  onEdit={onEditSession}
                                  onDelete={onDeleteSession}
                                  showFaculty
                                />
                              ))}
                            </div>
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
  const [selectedBatchId, setSelectedBatchId] = useState(null);
  const [selectedInlineSessionId, setSelectedInlineSessionId] = useState(null);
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
                    const isBatchSelected = selectedBatchId === batch.id;
                    const toggleBatchCard = () => setSelectedBatchId(curr => (curr === batch.id ? null : batch.id));
                    const bMeta = getBatchStatusMeta(batch.status);
                    return (
                      <div key={batch.id} className="w-100">
                        <div
                          className={`ses-item batch-clickable-row text-start w-100 ${isBatchSelected ? 'is-selected' : ''}`}
                          {...cardActionProps(true, isBatchSelected, toggleBatchCard, 'Click for batch details, sessions, and actions')}
                        >
                          <div className="ses-item-main" style={{ minWidth: 0, flex: '1 1 220px' }}>
                            <div className="d-flex align-items-start justify-content-between gap-2">
                              <div className="d-flex align-items-center gap-2 flex-wrap" style={{ minWidth: 0 }}>
                                <strong className="text-primary text-break">{batch.name}</strong>
                                {batch.course_name && <span className="enr-count-chip">{batch.course_name}</span>}
                                {batch.module_name && <span className="cm-subpill">{batch.module_name}</span>}
                                {batchFaculty.map((facName, idx) => <span key={idx} className="role-badge role-badge-faculty">🎓 {facName}</span>)}
                                <span className="role-badge role-badge-student">📚 {studentCount} student{studentCount === 1 ? '' : 's'}</span>
                              </div>
                              <div className="d-flex align-items-center gap-2 flex-shrink-0">
                                <span className={`mod-assign-pill ${bMeta.cls}`}>{bMeta.icon} {bMeta.label}</span>
                                <span className={`cm-chevron ${isBatchSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
                              </div>
                            </div>
                            <small className="muted d-block mt-1">
                              {formatRecordValue('start_date', batch.start_date)} – {batch.end_date ? formatRecordValue('end_date', batch.end_date) : 'Ongoing'}
                            </small>
                          </div>
                          {isBatchSelected && (
                            <div className="dir-card-actions stu-card-actions ui-reveal-down" onClick={e => e.stopPropagation()}>
                              <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onSelectBatch(batch)}>
                                <AppIcon name="Batches" size={14} />Details
                              </button>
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
                                  <AppIcon name="plus" size={14} />Session
                                </button>
                              )}
                              {canEdit && <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditBatch(batch)}><AppIcon name="edit" size={14} />Edit</button>}
                              {canDelete && <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteBatch(batch)}><AppIcon name="trash" size={14} />Delete</button>}
                            </div>
                          )}
                        </div>

                        {sessionsOpen && (
                          <div className="enr-tree batch-inline-sessions mt-2 mb-2 p-2 border rounded bg-light">
                            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
                              <small className="fw-semibold d-inline-flex align-items-center gap-1"><AppIcon name="Sessions" size={13} />Sessions for {batch.name}</small>
                              {canManageSessions && (
                                <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onAddSessionForBatch?.(batch.id)}>
                                  <AppIcon name="plus" size={13} />Add session
                                </button>
                              )}
                            </div>
                            {entry?.loading ? (
                              <small className="muted d-block py-2">Loading sessions...</small>
                            ) : sortedBatchSessions.length === 0 ? (
                              <small className="muted d-block py-2">No class sessions scheduled for this batch yet.</small>
                            ) : (
                              <div className="ses-items">
                                {sortedBatchSessions.map(ses => (
                                  <SessionRowCard
                                    key={ses.id}
                                    ses={ses}
                                    isSelected={selectedInlineSessionId === ses.id}
                                    onToggle={() => setSelectedInlineSessionId(curr => (curr === ses.id ? null : ses.id))}
                                    canManage={canManageSessions}
                                    onSelect={onSelectSession}
                                    onEdit={onEditSession}
                                    onDelete={onDeleteSession}
                                  />
                                ))}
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

function EnrollmentsView({ items, onSelectEnrollment, canViewFees = true }) {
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
                                        title={canViewFees ? 'Click to view student, fee & module details' : 'Click to view student & module details'}
                                      >
                                        <div className="enr-student-head">
                                          <div>
                                            <strong>{enr.student_name || `Student #${enr.student}`}</strong>
                                            <span className="enr-course-meta">
                                              {enr.course_name || '-'} · {enr.package_name || enr.selection_type}
                                              {canViewFees && (enr.fee_summary || enr.agreed_fee !== undefined) && ` · Fee ${formatINR(enr.fee_summary?.total_fee ?? enr.agreed_fee)}`}
                                              {canViewFees && Number(enr.fee_summary?.discount_amount || 0) > 0 && ` (Saved ${formatINR(enr.fee_summary.discount_amount)}${enr.fee_summary.discount_reason ? ` · ${enr.fee_summary.discount_reason}` : ''})`}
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
  const [selectedDeptId, setSelectedDeptId] = useState(null);

  return <div className="dir-grid">
    {items.map(dept => {
      const isSelected = Boolean(isAdmin && selectedDeptId === dept.id);
      const toggleCard = () => setSelectedDeptId(curr => (curr === dept.id ? null : dept.id));
      return (
        <article
          className={`dir-card ${isAdmin ? 'is-clickable' : ''} ${isSelected ? 'is-selected' : ''}`}
          key={dept.id}
          {...cardActionProps(isAdmin, isSelected, toggleCard, 'Click for edit, status, and delete actions')}
        >
          <div className="dir-card-head">
            <div className="d-flex align-items-start gap-2" style={{ minWidth: 0 }}>
              <span className="avatar avatar-faculty" style={{ width: 32, height: 32, fontSize: 12, flex: '0 0 32px' }}><AppIcon name="Departments" size={16} /></span>
              <div style={{ minWidth: 0 }}>
                <h4 className="text-break">{dept.name}</h4>
                <span className={`mod-assign-pill mt-1 ${dept.is_active ? 'is-completed' : 'is-unassigned'}`}>
                  {dept.is_active ? '● Active' : '○ Inactive'}
                </span>
              </div>
            </div>
            {isAdmin && (
              <span className={`cm-chevron ${isSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
            )}
          </div>
          <p className="dir-card-desc">{dept.description || 'No description provided.'}</p>
          {isSelected && (
            <div className="dir-card-actions ui-reveal-down" onClick={e => e.stopPropagation()}>
              <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEdit(dept)}><AppIcon name="edit" size={13} />Edit</button>
              <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onToggleActive(dept)}><AppIcon name="power" size={13} />{dept.is_active ? 'Deactivate' : 'Activate'}</button>
              <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDelete(dept)}><AppIcon name="trash" size={13} />Delete</button>
            </div>
          )}
        </article>
      );
    })}
  </div>;
}

function StudentsView({ items, isAdmin, onSelectStudent, onIssueCredentials, onEditStudent, onDeleteStudent, onRestoreStudent }) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const debouncedSearch = useDebouncedValue(search, 220);
  const depts = useMemo(() => Array.from(new Set(items.map(s => s.department_name).filter(Boolean))).sort(), [items]);
  const q = debouncedSearch.trim().toLowerCase();
  const filtered = useMemo(() => items.filter(s => {
    if (deptFilter !== 'ALL' && s.department_name !== deptFilter) return false;
    if (!q) return true;
    return [s.name, s.admission_number, s.email, s.mobile, s.department_name].some(v => String(v || '').toLowerCase().includes(q));
  }), [items, deptFilter, q]);
  const stuWindow = useWindowedItems(filtered, 50);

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
        {stuWindow.visibleItems.map(row => {
          const isSelected = Boolean(isAdmin && selectedStudentId === row.id);
          const toggleCard = () => setSelectedStudentId(curr => (curr === row.id ? null : row.id));
          return (
            <div
              key={row.id}
              className={`ses-item batch-clickable-row ${isSelected ? 'is-selected' : ''}`}
              {...(isAdmin
                ? cardActionProps(true, isSelected, toggleCard, 'Click for details, login, edit, and archive actions')
                : { onClick: () => onSelectStudent(row), title: 'Click to view student profile' })}
            >
              <div className="d-flex align-items-start gap-3 ses-item-main" style={{ minWidth: 0, flex: '1 1 240px' }}>
                <span className="avatar avatar-student" style={{ width: 36, height: 36, fontSize: 13, flex: '0 0 36px' }}>{(row.name || 'S')[0]?.toUpperCase()}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="d-flex align-items-center justify-content-between gap-2">
                    <div className="d-flex align-items-center gap-2 flex-wrap" style={{ minWidth: 0 }}>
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
                    {isAdmin && (
                      <span className={`cm-chevron flex-shrink-0 ${isSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
                    )}
                  </div>
                  <div className="card-meta-row mt-1">
                    <span className="card-meta-item"><AppIcon name="mail" size={12} />{row.email || 'No email'}</span>
                    <span className="card-meta-item"><AppIcon name="phone" size={12} />{row.mobile || 'No mobile'}</span>
                    {row.fee_summary && <span className="card-meta-item"><AppIcon name="wallet" size={12} />{row.fee_summary.course_name || 'Course'} Fee: {formatINR(row.fee_summary.total_fee)} (Bal {formatINR(row.fee_summary.balance)})</span>}
                  </div>
                </div>
              </div>
              {isSelected && (
                <div className="dir-card-actions stu-card-actions ui-reveal-down" onClick={e => e.stopPropagation()}>
                  <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onSelectStudent(row)}><AppIcon name="Students" size={13} />Details</button>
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
          );
        })}
        <WindowSentinel hasMore={stuWindow.hasMore} remainingCount={stuWindow.remainingCount} batchSize={50} onShowMore={stuWindow.showMore} sentinelRef={stuWindow.sentinelRef} />
      </div>
    )}
  </div>;
}

function FacultyView({ items, isAdmin, onIssueCredentials, onEditFaculty, onToggleActive, onDeleteFaculty }) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [selectedFacultyId, setSelectedFacultyId] = useState(null);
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
        {filtered.map(row => {
          const isSelected = Boolean(isAdmin && selectedFacultyId === row.id);
          const toggleCard = () => setSelectedFacultyId(curr => (curr === row.id ? null : row.id));
          return (
            <article
              className={`dir-card ${isAdmin ? 'is-clickable' : ''} ${isSelected ? 'is-selected' : ''}`}
              key={row.id}
              {...cardActionProps(isAdmin, isSelected, toggleCard, 'Click for login, edit, status, and delete actions')}
            >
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
                <div className="d-flex align-items-center gap-2 flex-shrink-0">
                  <span className={`mod-assign-pill ${row.is_active ? 'is-completed' : 'is-unassigned'}`}>{row.is_active ? '● Active' : '○ Inactive'}</span>
                  {isAdmin && (
                    <span className={`cm-chevron ${isSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
                  )}
                </div>
              </div>
              <div className="dir-card-desc card-meta-stack">
                <span className="card-meta-item"><AppIcon name="mail" size={12} />{row.email || 'No email'}</span>
                <span className="card-meta-item"><AppIcon name="phone" size={12} />{row.mobile || 'No mobile'}</span>
              </div>
              {isSelected && (
                <div className="dir-card-actions ui-reveal-down" onClick={e => e.stopPropagation()}>
                  <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onIssueCredentials(row)}><AppIcon name="key" size={13} />Issue login</button>
                  <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditFaculty(row)}><AppIcon name="edit" size={13} />Edit</button>
                  <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onToggleActive(row)}><AppIcon name="power" size={13} />{row.is_active ? 'Deactivate' : 'Activate'}</button>
                  <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteFaculty(row)}><AppIcon name="trash" size={13} />Delete</button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    )}
  </div>;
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
              <h3 className="icon-heading"><AppIcon name="Attendance" size={16} />Attendance &amp; sessions</h3>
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

        {role !== 'FACULTY' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3 className="icon-heading"><AppIcon name="Fees" size={16} />Fee collection &amp; balances</h3>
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
        )}
      </div>

      <section className="panel records-panel" style={{ marginBottom: 16 }} aria-label="Attendance report & analytics">
        <div className="table-toolbar">
          <div>
            <h3 className="icon-heading"><AppIcon name="barChart" size={16} />Attendance report &amp; analytics</h3>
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
          <Suspense fallback={<RecordsSkeleton />}>
            <AttendanceReportDashboard items={attendance} batches={batches} sessions={sessions} userRole={role} />
          </Suspense>
        )}
      </section>

      <div className="ov-detail-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3 className="icon-heading"><AppIcon name="Departments" size={16} />Departments &amp; catalog</h3>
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
              <h3 className="icon-heading"><AppIcon name="Batches" size={16} />Running &amp; planned batches</h3>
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
              <h3 className="icon-heading"><AppIcon name="Overview" size={16} />Quick workspaces</h3>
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
            <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onNavigate('My Profile')}><AppIcon name="user" size={14} />My Profile</button>
          </div>
        </section>
      </div>
    </>
  );
}

function CoursesView({ items, isAdmin, onEditCourse, onDeleteCourse }) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [collapsed, setCollapsed] = useState({});
  const [selectedCourseId, setSelectedCourseId] = useState(null);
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
              <div className="d-flex align-items-center gap-2 text-start">
                <span className="avatar avatar-faculty" style={{ width: 32, height: 32, fontSize: 12, flex: '0 0 32px' }}><AppIcon name="Departments" size={16} /></span>
                <div>
                  <h4>{dept}</h4>
                  <span className="cm-dept">{list.length} course{list.length === 1 ? '' : 's'}</span>
                </div>
              </div>
              <span className={`cm-chevron ${isCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
            </button>
            {!isCollapsed && (
              <div className="dir-grid">
                {list.map(course => {
                  const isSelected = Boolean(isAdmin && selectedCourseId === course.id);
                  const toggleCard = () => setSelectedCourseId(curr => (curr === course.id ? null : course.id));
                  return (
                    <div
                      className={`dir-card ${isAdmin ? 'is-clickable' : ''} ${isSelected ? 'is-selected' : ''}`}
                      key={course.id}
                      {...cardActionProps(isAdmin, isSelected, toggleCard, 'Click for edit and delete actions')}
                    >
                      <div className="dir-card-head">
                        <div className="d-flex align-items-start gap-2" style={{ minWidth: 0 }}>
                          <span className="avatar avatar-student" style={{ width: 30, height: 30, fontSize: 11, flex: '0 0 30px' }}><AppIcon name="Courses" size={14} /></span>
                          <div style={{ minWidth: 0 }}>
                            <h4 className="text-break">{course.name}</h4>
                            <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                              {course.duration_months && <span className="cm-subpill d-inline-flex align-items-center gap-1"><AppIcon name="clock" size={11} />{course.duration_months} months</span>}
                              <span className="cm-subpill d-inline-flex align-items-center gap-1"><AppIcon name="wallet" size={11} />₹{Number(course.standard_fee || 0).toLocaleString('en-IN')}</span>
                              <span className={`mod-assign-pill ${course.is_active ? 'is-completed' : 'is-unassigned'}`}>{course.is_active ? '● Active' : '○ Inactive'}</span>
                            </div>
                          </div>
                        </div>
                        {isAdmin && (
                          <span className={`cm-chevron ${isSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
                        )}
                      </div>
                      <p className="dir-card-desc">{course.description || 'No description provided.'}</p>
                      {isSelected && (
                        <div className="dir-card-actions ui-reveal-down" onClick={e => e.stopPropagation()}>
                          <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onEditCourse(course)}><AppIcon name="edit" size={13} />Edit</button>
                          <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onDeleteCourse(course)}><AppIcon name="trash" size={13} />Delete</button>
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

function detectRouteNotFound() {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname || '/';
  if (path !== '/' && path !== '/index.html') {
    return `${path}${window.location.search || ''}`;
  }
  const params = new URLSearchParams(window.location.search);
  const sec = params.get('section');
  if (sec && !sections.includes(sec) && sec !== 'My Profile') {
    return `${path}${window.location.search || ''}`;
  }
  return null;
}

export default function App() {
  const [reloadNonce, setReloadNonce] = useState(0);
  const pwa = usePwa({ onReconnect: () => setReloadNonce(n => n + 1) });
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(readAuthHint);
  const [user, setUser] = useState(null);
  const [routeNotFound, setRouteNotFound] = useState(detectRouteNotFound);
  const [isMobileViewport, setIsMobileViewport] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)').matches : false));
  const [loadError, setLoadError] = useState(null);
  const initialSearch = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialSectionParam = initialSearch?.get('section');
  const initialViewParam = initialSearch?.get('view');
  const [section, setSection] = useState(() => {
    if (!initialSectionParam) return 'Overview';
    if (sections.includes(initialSectionParam) && initialSectionParam !== 'Account Credentials') return initialSectionParam;
    if (initialSectionParam === 'My Profile') return 'My Profile';
    return 'Overview';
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
  const [batchesViewMode, setBatchesViewMode] = useState(() => (initialSectionParam === 'Batches & Sessions' && initialViewParam === 'sessions' ? 'sessions' : 'batches'));
  const [studentsViewMode, setStudentsViewMode] = useState(() => (initialSectionParam === 'Students' && initialViewParam === 'enrollments' ? 'enrollments' : 'directory'));
  const [feesViewMode, setFeesViewMode] = useState(() => (initialSectionParam === 'Fees' && initialViewParam === 'transactions' ? 'transactions' : 'fees'));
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
  const [attendanceView, setAttendanceView] = useState(() => (initialSectionParam === 'Attendance' && initialViewParam === 'table' ? 'table' : 'calendar'));
  const navHistoryDepthRef = useRef(0);
  const latestNavRef = useRef({});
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
  const canViewFees = user?.role !== 'FACULTY';
  const visibleSections = sections.filter(name => name !== 'Account Credentials' && (canViewFees || name !== 'Fees'));

  function buildNavSnapshot(overrides = {}) {
    return {
      section: overrides.section ?? section,
      studentsViewMode: overrides.studentsViewMode ?? studentsViewMode,
      batchesViewMode: overrides.batchesViewMode ?? batchesViewMode,
      attendanceView: overrides.attendanceView ?? effectiveAttendanceView,
      feesViewMode: overrides.feesViewMode ?? feesViewMode,
      studentStatusFilter: overrides.studentStatusFilter ?? studentStatusFilter,
    };
  }

  function buildNavUrl(snapshot) {
    if (typeof window === 'undefined') return '/';
    const params = new URLSearchParams();
    if (snapshot.section && snapshot.section !== 'Overview') {
      params.set('section', snapshot.section);
    }
    const nonDefaultView = (
      (snapshot.section === 'Students' && snapshot.studentsViewMode === 'enrollments' && 'enrollments')
      || (snapshot.section === 'Batches & Sessions' && snapshot.batchesViewMode === 'sessions' && 'sessions')
      || (snapshot.section === 'Attendance' && snapshot.attendanceView === 'table' && 'table')
      || (snapshot.section === 'Fees' && snapshot.feesViewMode === 'transactions' && 'transactions')
      || ''
    );
    if (nonDefaultView) params.set('view', nonDefaultView);
    const qs = params.toString();
    return qs ? `/?${qs}` : '/';
  }

  function pushNavHistory(overrides = {}) {
    if (typeof window === 'undefined') return;
    const prev = buildNavSnapshot();
    const next = buildNavSnapshot(overrides);
    const changed = (
      prev.section !== next.section
      || prev.studentsViewMode !== next.studentsViewMode
      || prev.batchesViewMode !== next.batchesViewMode
      || prev.attendanceView !== next.attendanceView
      || prev.feesViewMode !== next.feesViewMode
      || prev.studentStatusFilter !== next.studentStatusFilter
    );
    if (!changed && !routeNotFound) return;
    const nextIdx = (Number(window.history.state?.mitErp ? window.history.state.idx : navHistoryDepthRef.current) || 0) + 1;
    navHistoryDepthRef.current = nextIdx;
    window.history.pushState({ mitErp: true, idx: nextIdx, ...next }, '', buildNavUrl(next));
  }

  latestNavRef.current = {
    authenticated,
    hasOverlay: Boolean(
      selectedStudentDetail
      || selectedBatch
      || selectedSessionDetail
      || showCreate
      || showFacultyForm
      || showRecordForm
      || mobileSidebarOpen
      || workspaceMenuOpen
    ),
  };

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
      if (next.length === 0 && section === 'Account Credentials') navigateToSection('Overview');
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
    if (typeof window !== 'undefined' && !detectRouteNotFound()) {
      const initialNav = buildNavSnapshot();
      const idx = Number(window.history.state?.mitErp ? window.history.state.idx : 0) || 0;
      navHistoryDepthRef.current = idx;
      window.history.replaceState({ mitErp: true, idx, ...initialNav }, '', buildNavUrl(initialNav));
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
    const onPopState = event => {
      const nextNotFound = detectRouteNotFound();
      setRouteNotFound(nextNotFound);
      setLoadError(null);
      if (nextNotFound) return;
      const st = event.state;
      if (!st?.mitErp) return;
      dismissOpenModals();
      setMobileSidebarOpen(false);
      setWorkspaceMenuOpen(false);
      navHistoryDepthRef.current = Number(st.idx || 0);
      if (st.section) setSection(st.section);
      if (st.studentsViewMode) setStudentsViewMode(st.studentsViewMode);
      if (st.batchesViewMode) setBatchesViewMode(st.batchesViewMode);
      if (st.attendanceView) setAttendanceView(st.attendanceView);
      if (st.feesViewMode) setFeesViewMode(st.feesViewMode);
      if (st.studentStatusFilter) setStudentStatusFilter(st.studentStatusFilter);
    };
    const onAuthExpired = () => {
      if (!active) return;
      writeAuthHint(false);
      setAuthenticated(false);
      setUser(null);
      notifyToast('Session expired', 'Please sign in again to continue.', 'error');
    };
    window.addEventListener('mit:auth-expired', onAuthExpired);
    const mq = typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)') : null;
    const onMediaChange = event => setIsMobileViewport(event.matches);
    mq?.addEventListener?.('change', onMediaChange);
    const onBackKeyDown = event => {
      if (event.key !== 'Backspace' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      const snap = latestNavRef.current;
      if (!snap?.authenticated) return;
      if (snap.hasOverlay) {
        event.preventDefault();
        dismissOpenModals();
        setMobileSidebarOpen(false);
        setWorkspaceMenuOpen(false);
        return;
      }
      event.preventDefault();
      if (navHistoryDepthRef.current > 0) {
        window.history.back();
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onBackKeyDown);
    return () => {
      active = false;
      clearTimeout(dismissTimer);
      clearTimeout(removeTimer);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onBackKeyDown);
      window.removeEventListener('mit:auth-expired', onAuthExpired);
      mq?.removeEventListener?.('change', onMediaChange);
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
      } else if (section === 'Fees' && canViewFees) {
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
    if (!authenticated || routeNotFound) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    setLoadError(null);
    const handleSectionLoadError = e => {
      if (e?.name === 'AbortError') return;
      setError(e.message);
      setLoadError({
        status: e?.status,
        message: e.message,
        isOffline: Boolean(e?.isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)),
      });
    };

    if (section === 'Overview') {
      setItems([]);
      const cD = peekCachedPages('/departments/');
      const cC = peekCachedPages('/courses/');
      const cF = peekCachedPages('/faculty/');
      const cS = peekCachedPages('/students/');
      const cB = peekCachedPages('/batches/');
      const cSes = peekCachedPages('/sessions/');
      const cA = peekCachedPages('/attendance/');
      const cFee = canViewFees ? peekCachedPages('/fee-records/') : [];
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
          canViewFees ? fetchAllPages('/fee-records/', { signal }) : Promise.resolve([]),
        ]).then(results => {
          if (signal.aborted) return;
          const [dRes, cRes, fRes, sRes, bRes, sesRes, aRes, feeRes] = results;
          const coreResults = canViewFees ? results : results.slice(0, 7);
          const firstErr = coreResults.every(r => r.status === 'rejected')
            ? coreResults.find(r => r.reason?.name !== 'AbortError')?.reason
            : null;
          if (firstErr && !hasWarm) {
            handleSectionLoadError(firstErr);
          }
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

    if (section === 'Fees' && !canViewFees) {
      setSection('Overview');
      return () => controller.abort();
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
      } else if (section === 'Fees' && canViewFees) {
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
          .catch(handleSectionLoadError)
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
          .catch(handleSectionLoadError)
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
          .catch(handleSectionLoadError)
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
          .catch(handleSectionLoadError)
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
          .catch(handleSectionLoadError)
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      fetchAllPages(`/${resource}/${query}`, { signal })
        .then(data => {
          if (signal.aborted) return;
          setItems(data);
        })
        .catch(handleSectionLoadError)
        .finally(() => { if (!signal.aborted) setLoading(false); });
    }, hasWarmSection ? 0 : 40);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [authenticated, section, studentStatusFilter, user?.role, reloadNonce, routeNotFound]);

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
    finally {
      invalidateApiCache();
      writeAuthHint(false);
      removeSessionValue('issuedCredentials');
      removeSessionValue('mit-sidebar-width');
      setIssuedCredentials([]);
      setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
      sidebarWidthRef.current = SIDEBAR_DEFAULT_WIDTH;
      setMobileSidebarOpen(false);
      setAuthenticated(false);
      setUser(null);
      setItems([]);
      setSection('Overview');
      navHistoryDepthRef.current = 0;
      if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
    }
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
    pushNavHistory({ section: 'Attendance', attendanceView: 'calendar' });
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
    pushNavHistory({ section: 'Batches & Sessions', batchesViewMode: 'batches' });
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

  function navigateToSection(name, options = {}) {
    dismissOpenModals();
    setRouteNotFound(null);
    setLoadError(null);
    const overrides = { section: name };
    if (name === 'Batches & Sessions') {
      const nextMode = options.batchesViewMode || 'batches';
      setSessionBatchFilter(options.batchFilter ?? 'ALL');
      setBatchesViewMode(nextMode);
      overrides.batchesViewMode = nextMode;
    }
    if (name === 'Students') {
      const nextMode = options.studentsViewMode || 'directory';
      setStudentsViewMode(nextMode);
      overrides.studentsViewMode = nextMode;
    }
    if (name === 'Fees') {
      const nextMode = options.feesViewMode || 'fees';
      setFeesViewMode(nextMode);
      overrides.feesViewMode = nextMode;
    }
    if (name === 'Attendance' && options.attendanceView) {
      setAttendanceView(options.attendanceView);
      overrides.attendanceView = options.attendanceView;
    }
    pushNavHistory(overrides);
    setSection(name);
    setWorkspaceMenuOpen(false);
    setMobileSidebarOpen(false);
  }

  if (authChecking) return <><OfflineAppGate pwa={pwa} /><div className="auth-boot-screen" aria-busy="true" aria-label="Restoring session" /></>;

  const keepNavOnNotFound = Boolean(authenticated && (pwa.isStandalone || isMobileViewport));

  if (routeNotFound && !keepNavOnNotFound) {
    return (
      <>
        <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
        <OfflineAppGate pwa={pwa} canContinueOffline={authenticated} />
        <main className="login-screen" style={{ background: 'var(--mit-canvas)' }}>
          <div style={{ width: 'min(480px, 100%)' }}>
            <AppStatusPage
              status={404}
              pathLabel={routeNotFound}
              onHome={() => {
                if (authenticated) {
                  navigateToSection('Overview');
                } else {
                  setRouteNotFound(null);
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({ mitErp: true, idx: 0, section: 'Overview' }, '', '/');
                  }
                }
              }}
              onBack={() => {
                setRouteNotFound(null);
                if (typeof window !== 'undefined') window.history.back();
              }}
            />
          </div>
        </main>
      </>
    );
  }

  if (!authenticated) return <><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><OfflineAppGate pwa={pwa} /><main className="login-screen"><PwaBanners pwa={pwa} /><form className="login-card" onSubmit={login}>
    <div className="brand-mark login-brand-mark"><picture><source media="(max-width: 700px)" srcSet="/mit-mark-logo.webp?v=20261129" /><img src="/mit-header-logo.webp?v=20261129" alt="Milestone Institute of Technology" /></picture></div><p className="eyebrow">STUDENT MANAGEMENT PORTAL</p><h1>MIT-ERP</h1><p className="muted">Sign in to continue to your workspace.</p>
    <label className="form-label mt-4">Username</label><input className="form-control" name="username" autoComplete="username" required />
    <label className="form-label mt-3">Password</label><input className="form-control" name="password" type="password" autoComplete="current-password" required />
    <button className="btn btn-primary w-100 mt-4" disabled={submitting}>{submitting ? 'Signing in...' : 'Sign in'}</button>
    {pwa.canInstall && <button type="button" className="btn btn-outline-secondary w-100 mt-2 button-icon justify-content-center" onClick={() => pwa.promptInstall()}><AppIcon name="download" size={15} />Install MIT-ERP app</button>}
  </form></main></>;

  return <><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><OfflineAppGate pwa={pwa} canContinueOffline={authenticated} /><div ref={shellRef} className="shell" style={{ '--sidebar-width': `${sidebarWidth}px` }}>
    <aside id="primary-sidebar" className={`sidebar ${mobileSidebarOpen ? 'mobile-open' : ''}`}><div className="side-brand"><img className="sidebar-logo" src="/mit-footer-logo.webp" alt="Milestone Institute of Technology" decoding="async" /><span className="mobile-mark-crop"><img src="/mit-footer-logo.webp" alt="MIT" decoding="async" /></span><div><strong>MIT-ERP</strong><small>Institute workspace</small></div></div>
      <nav>{visibleSections.map(name => <button key={name} className={`nav-item ${section === name ? 'selected' : ''}`} onClick={() => navigateToSection(name)}><span className="nav-icon"><AppIcon name={name} /></span>{name}</button>)}</nav>
      <div className="side-footer"><span className={`online-dot ${pwa.isOffline ? 'is-offline' : ''}`} /> {pwa.isOffline ? 'Offline mode' : pwa.isStandalone ? 'Installed PWA' : 'Shared ERP workspace'}</div>
      <div className="sidebar-resize-handle" role="separator" tabIndex={0} aria-label="Resize sidebar" aria-orientation="vertical" aria-valuemin={SIDEBAR_MIN_WIDTH} aria-valuemax={SIDEBAR_MAX_WIDTH} aria-valuenow={Math.round(sidebarWidth)} onPointerDown={startSidebarResize} onPointerMove={moveSidebarResize} onPointerUp={finishSidebarResize} onPointerCancel={finishSidebarResize} onKeyDown={resizeSidebarWithKeyboard} />
    </aside>
    {mobileSidebarOpen && <button type="button" className="mobile-sidebar-backdrop" aria-label="Close navigation menu" onClick={() => setMobileSidebarOpen(false)} />}
    <main className="main"><header className="topbar"><div className="topbar-heading"><button type="button" className="mobile-menu-button" aria-label={mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileSidebarOpen} aria-controls="primary-sidebar" onClick={() => setMobileSidebarOpen(open => !open)}><span /><span /><span /></button><span className="eyebrow">MILESTONE INSTITUTE OF TECHNOLOGY</span><nav className="crumb" aria-label="Breadcrumb"><button type="button" className="crumb-link" onClick={() => navigateToSection('Overview')}>Workspace</button><span aria-hidden="true">/</span><div className="workspace-switcher" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setWorkspaceMenuOpen(false); }}><button type="button" className="crumb-select" aria-label="Switch workspace page" aria-haspopup="listbox" aria-expanded={workspaceMenuOpen} onClick={() => setWorkspaceMenuOpen(open => !open)} onKeyDown={event => { if (event.key === 'Escape') setWorkspaceMenuOpen(false); }}>{routeNotFound ? '404 Not found' : section}</button>{workspaceMenuOpen && <div className="workspace-dropdown" role="listbox" aria-label="Workspace pages">{visibleSections.map(name => <button type="button" role="option" aria-selected={!routeNotFound && section === name} className={`d-flex align-items-center gap-2 ${!routeNotFound && section === name ? 'active' : ''}`} key={name} onClick={() => navigateToSection(name)}><AppIcon name={name} size={14} /><span>{name}</span></button>)}</div>}</div></nav></div>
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
        <button type="button" className="account-profile-button" aria-label="Open account profile" onClick={() => navigateToSection('My Profile')}><span className={`avatar avatar-${(user?.role || '').toLowerCase()}`}>{user?.profile_picture ? <img src={user.profile_picture} alt="" loading="lazy" decoding="async" /> : (user?.display_name || user?.username || user?.email || 'U')[0]?.toUpperCase() || 'U'}</span><span className="account-profile-copy"><span className="d-flex align-items-center gap-2"><strong>{user?.display_name || user?.username || 'Account'}</strong>{user?.role && <RoleBadge role={user.role} />}</span><small>{user?.email || ''}</small></span></button>
      </div>
    </header>
    <PwaBanners pwa={pwa} />
    <div className="content">{routeNotFound ? (
      <div className="page-stage">
        <AppStatusPage
          status={404}
          pathLabel={routeNotFound}
          onHome={() => navigateToSection('Overview')}
          onBack={() => {
            setRouteNotFound(null);
            if (typeof window !== 'undefined') window.history.back();
          }}
        />
      </div>
    ) : loadError && ((section === 'Overview' && overviewData.departments.length === 0) || (section !== 'Overview' && items.length === 0 && (section !== 'Students' || studentEnrollments.length === 0))) ? (
      <div className="page-stage">
        <AppStatusPage
          status={loadError.isOffline ? 'offline' : (loadError.status || 'error')}
          message={loadError.message}
          onRetry={() => setReloadNonce(n => n + 1)}
          onHome={() => navigateToSection('Overview')}
        />
      </div>
    ) : (<div key={section} className="page-stage"><div className="page-title"><div><p className="eyebrow">{section === 'Overview' ? 'YOUR INSTITUTE AT A GLANCE' : section === 'My Profile' ? 'YOUR ACCOUNT' : 'MANAGE RECORDS'}</p><h1>{section}</h1><p className="muted">{section === 'Overview' ? 'A clear view of students, programs, and daily operations.' : section === 'Account Credentials' ? 'Review student and faculty login details from this session.' : section === 'My Profile' ? 'View your account and profile information.' : `Browse ${section.toLowerCase()} available to your account.`}</p></div>
      {section === 'Students' && user?.role === 'ADMIN' && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className={`btn button-icon ${studentStatusFilter === 'ARCHIVED' ? 'btn-outline-secondary' : 'btn-outline-primary'}`} onClick={() => { const nextStatus = studentStatusFilter === 'ARCHIVED' ? 'ALL' : 'ARCHIVED'; setItems([]); setStudentsViewMode('directory'); setStudentStatusFilter(nextStatus); pushNavHistory({ section: 'Students', studentsViewMode: 'directory', studentStatusFilter: nextStatus }); }}><AppIcon name={studentStatusFilter === 'ARCHIVED' ? 'Students' : 'archive'} size={15} />{studentStatusFilter === 'ARCHIVED' ? 'View all students' : 'View archived'}</button><button className="btn btn-primary button-icon" onClick={() => openStudentForm()}><AppIcon name="plus" size={15} />Add student</button></div>}
      {section === 'Faculty' && user?.role === 'ADMIN' && <button className="btn btn-primary button-icon" onClick={() => openFacultyForm()}><AppIcon name="plus" size={15} />Add faculty</button>}
      {section === 'Modules' && user?.role === 'ADMIN' && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className="btn btn-outline-primary button-icon" onClick={() => { setModuleFormMode('package'); openRecordForm(); }}><AppIcon name="Module packages" size={15} />Add package</button><button className="btn btn-primary button-icon" onClick={() => { setModuleFormMode('modules'); openRecordForm(); }}><AppIcon name="plus" size={15} />Add modules</button></div>}
      {['Courses', 'Departments'].includes(section) && user?.role === 'ADMIN' && <button className="btn btn-primary button-icon" onClick={openRecordForm}><AppIcon name="plus" size={15} />Add {recordLabel}</button>}
      {['Batches & Sessions'].includes(section) && ['ADMIN', 'FACULTY'].includes(user?.role) && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className="btn btn-outline-primary button-icon" onClick={() => openRecordForm('session')}><AppIcon name="Sessions" size={15} />Add session</button><button className="btn btn-primary button-icon" onClick={() => openRecordForm('batch')}><AppIcon name="plus" size={15} />Add batch</button></div>}
      {section === 'Fees' && feesViewMode === 'transactions' && user?.role === 'ADMIN' && <button className="btn btn-primary button-icon" onClick={() => openRecordForm('payment')}><AppIcon name="plus" size={15} />Add payment</button>}
    </div>
    {section === 'My Profile' ? <Suspense fallback={<RecordsSkeleton />}><ProfilePage user={user} onSave={saveProfile} saving={profileSaving} onLogout={logout} />{['STUDENT', 'FACULTY'].includes(user?.role) && <CredentialsSettings user={user} onSave={saveCredentials} saving={credentialSaving} />}</Suspense> : section === 'Overview' ? <OverviewDashboard user={user} data={overviewData} visibleSections={visibleSections} pwa={pwa} onNavigate={navigateToSection} onAddStudent={() => openStudentForm()} onSelectSession={openSessionModal} />
      : section === 'Account Credentials' && user?.role === 'ADMIN' ? <CredentialsPage credentials={issuedCredentials} onClear={clearCredentials} />
      : <section className="panel records-panel"><div className="table-toolbar"><div><h3>{section === 'Modules' ? 'Course modules & packages' : section === 'Fees' ? (feesViewMode === 'transactions' ? 'Payment transactions' : 'Fees by department & student') : section === 'Students' ? (studentStatusFilter === 'ARCHIVED' ? 'Archived students' : studentsViewMode === 'enrollments' ? 'Enrollments by department' : 'Students directory') : section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'Sessions by department & batch' : 'Batches by department') : section === 'Attendance' ? (effectiveAttendanceView === 'calendar' ? 'Attendance calendar by batch' : 'Batch attendance registers') : `${section} directory`}</h3><p>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived profiles and reserved admission numbers' : section === 'Fees' && feesViewMode === 'transactions' ? 'Chronological receipt ledger grouped by date · Syncs automatically with fees' : section === 'Fees' ? 'Grouped department-wise, student-wise, and course-wise · Syncs automatically with student fees and payments' : section === 'Students' && studentsViewMode === 'enrollments' ? (user?.role === 'STUDENT' ? 'Your course enrollments · Inform your admin to enroll in a new course' : 'Student course enrollments grouped department-wise') : section === 'Attendance' && effectiveAttendanceView === 'calendar' ? 'Monthly calendar showing batches and student attendance on session dates' : section === 'Attendance' ? 'Grouped department-wise and batch-wise with each student’s attendance' : section === 'Modules' ? 'Courses with their included modules and fixed packages' : section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'Grouped department-wise and batch-wise' : 'Grouped department-wise (expand sessions or click any batch for details)') : 'Records visible to your role'}</p></div><div className="table-toolbar-controls d-flex align-items-center gap-2 flex-wrap">{section === 'Students' && studentStatusFilter !== 'ARCHIVED' && <AnimatedTabs ariaLabel="Students view" value={studentsViewMode} onChange={v => { setStudentsViewMode(v); pushNavHistory({ studentsViewMode: v }); }} tabs={[{ value: 'directory', label: 'Directory', icon: 'Students' }, { value: 'enrollments', label: 'By enrollment', icon: 'Enrollments' }]} />}{section === 'Batches & Sessions' && <AnimatedTabs ariaLabel="Batches and sessions view" value={batchesViewMode} onChange={v => { setBatchesViewMode(v); pushNavHistory({ batchesViewMode: v }); }} tabs={[{ value: 'batches', label: 'By batch', icon: 'Batches' }, { value: 'sessions', label: 'All sessions', icon: 'Sessions' }]} />}{section === 'Attendance' && <AnimatedTabs ariaLabel="Attendance view" value={effectiveAttendanceView} onChange={v => { setAttendanceView(v); pushNavHistory({ attendanceView: v }); }} tabs={[{ value: 'calendar', label: 'Calendar', icon: 'calendar' }, { value: 'table', label: 'Table', icon: 'table' }]} />}{section === 'Fees' && <AnimatedTabs ariaLabel="Fees view" value={feesViewMode} onChange={v => { setFeesViewMode(v); pushNavHistory({ feesViewMode: v }); }} tabs={[{ value: 'fees', label: 'By student', icon: 'Fees' }, { value: 'transactions', label: 'All transactions', icon: 'receipt' }]} />}<span className="panel-badge">{section === 'Students' && studentStatusFilter !== 'ARCHIVED' && studentsViewMode === 'enrollments' ? `${studentEnrollments.length} RECORD${studentEnrollments.length === 1 ? '' : 'S'}` : section === 'Batches & Sessions' && batchesViewMode === 'sessions' ? `${sessionsItems.length} RECORD${sessionsItems.length === 1 ? '' : 'S'}` : section === 'Fees' && feesViewMode === 'transactions' ? `${paymentsItems.length} RECORD${paymentsItems.length === 1 ? '' : 'S'}` : `${items.length} RECORD${items.length === 1 ? '' : 'S'}`}</span></div></div>{loading ? <RecordsSkeleton /> : section === 'Modules' ? <CourseModulesView modules={items} packages={lookups['module-packages']} courses={lookups.courses} isAdmin={user?.role === 'ADMIN'} onEditModule={editModule} onDeleteModule={row => deleteRecord('Modules', row)} onEditPackage={editPackage} onDeletePackage={deleteModulePackage} /> : section === 'Students' && studentStatusFilter !== 'ARCHIVED' && studentsViewMode === 'enrollments' ? (studentEnrollments.length === 0 ? <div key="stu-enr-empty" className="empty-state ses-tab-panel"><span className="empty-state-icon"><AppIcon name="Enrollments" size={22} /></span><strong>No enrollments yet</strong><small>{user?.role === 'STUDENT' ? 'Inform your admin when you want to enroll in a course.' : 'Add a student with a course or enroll an existing student to see enrollments here.'}</small></div> : <div key="stu-enr-mode" className="ses-tab-panel"><EnrollmentsView items={studentEnrollments} canViewFees={canViewFees} onSelectEnrollment={enr => openStudentModal({ enrollment: enr })} /></div>) : section === 'Fees' ? (<Suspense fallback={<RecordsSkeleton />}>{feesViewMode === 'transactions' ? <div key="fees-tx-mode" className="ses-tab-panel"><TransactionsView items={paymentsItems} feeRecords={items} enrollments={feeEnrollments} batches={feeBatches} isAdmin={user?.role === 'ADMIN'} onEditPayment={editPaymentRecord} onDeletePayment={tx => deleteRecord('Payments', tx)} /></div> : <div key="fees-hier-mode" className="ses-tab-panel"><FeesView items={items} enrollments={feeEnrollments} batches={feeBatches} isAdmin={user?.role === 'ADMIN'} onEditFee={editFeeRecord} onEditPayment={editPaymentRecord} onDeletePayment={tx => deleteRecord('Payments', tx)} onSelectStudent={stu => openStudentModal({ student: stu.studentId ? { id: stu.studentId, name: stu.name, department_name: stu.departmentName } : null, studentName: stu.name })} /></div>}</Suspense>) : section === 'Batches & Sessions' && batchesViewMode === 'sessions' ? (sessionsItems.length === 0 ? <div key="sessions-empty" className="empty-state ses-tab-panel"><span className="empty-state-icon"><AppIcon name="Sessions" size={22} /></span><strong>No sessions yet</strong><small>Schedule a class session for any batch to see it here.</small></div> : <div key="sessions-mode" className="ses-tab-panel"><SessionsView items={sessionsItems} canManage={['ADMIN', 'FACULTY'].includes(user?.role)} onSelectSession={openSessionModal} onEditSession={editSession} onDeleteSession={row => deleteRecord('Sessions', row)} batchFilter={sessionBatchFilter} onBatchFilterChange={setSessionBatchFilter} /></div>) : section === 'Attendance' && (items.length > 0 || attendanceBatches.length > 0 || attendanceSessions.length > 0) ? (<Suspense fallback={<RecordsSkeleton />}>{effectiveAttendanceView === 'calendar' ? <div key="att-cal" className="ses-tab-panel"><AttendanceCalendar items={items} batches={attendanceBatches} sessions={attendanceSessions} userRole={user?.role} updatingId={updatingAttendanceId} onUpdateStatus={updateAttendanceStatus} onEditSession={editSession} onSelectSession={openSessionModal} selectedSessionDetail={selectedSessionDetail} savingSessionFaculty={savingSessionFaculty} onSaveFacultyStatus={saveSessionFacultyStatus} onClearSessionDetail={() => { setSelectedSessionDetail(null); setSessionFocusTarget(null); }} sessionFocusTarget={sessionFocusTarget} /></div> : <div key="att-tbl" className="ses-tab-panel"><AttendanceTableView items={items} batches={attendanceBatches} userRole={user?.role} onSelectSession={openSessionModal} /></div>}</Suspense>) : items.length === 0 ? <div className="empty-state"><span className="empty-state-icon"><AppIcon name="inbox" size={22} /></span><strong>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'No archived students' : 'No records to show yet'}</strong><small>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived student profiles will appear here, and their admission numbers remain reserved.' : 'Records will appear here when they are added.'}</small></div> : section === 'Departments' ? <DepartmentsView items={items} isAdmin={user?.role === 'ADMIN'} onEdit={row => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }} onToggleActive={setDepartmentActive} onDelete={row => deleteRecord('Departments', row)} /> : section === 'Students' ? <div key="stu-dir-mode" className="ses-tab-panel"><StudentsView items={items} isAdmin={user?.role === 'ADMIN'} onSelectStudent={row => openStudentModal({ student: row })} onIssueCredentials={row => issueCredentials('Students', row)} onEditStudent={openStudentForm} onDeleteStudent={row => deleteRecord('Students', row)} onRestoreStudent={restoreStudent} /></div> : section === 'Faculty' ? <FacultyView items={items} isAdmin={user?.role === 'ADMIN'} onIssueCredentials={row => issueCredentials('Faculty', row)} onEditFaculty={openFacultyForm} onToggleActive={setFacultyActive} onDeleteFaculty={row => deleteRecord('Faculty', row)} /> : section === 'Courses' ? <CoursesView items={items} isAdmin={user?.role === 'ADMIN'} onEditCourse={editCourse} onDeleteCourse={row => deleteRecord('Courses', row)} /> : section === 'Batches & Sessions' ? <div key="batches-mode" className="ses-tab-panel"><BatchesView items={items} allSessions={sessionsItems} batchSessionsMap={batchSessionsMap} onToggleBatchSessions={loadBatchSessions} onAddSessionForBatch={batchId => openRecordForm('session', batchId)} onSelectSession={openSessionModal} onEditSession={editSession} onDeleteSession={row => deleteRecord('Sessions', row)} canManageSessions={['ADMIN', 'FACULTY'].includes(user?.role)} onSelectBatch={setSelectedBatch} canEdit={['ADMIN', 'FACULTY'].includes(user?.role)} canDelete={user?.role === 'ADMIN'} onEditBatch={editBatch} onDeleteBatch={row => deleteRecord('Batches', row)} /></div> : <div className="table-responsive"><table className="table align-middle"><thead><tr>{(section === 'Fees' ? ['student_name','course_name','base_fee','discount_amount','discount_reason','total_fee','total_paid','balance','status','due_date'] : Object.keys(items[0]).filter(k => !['id','user','schedule','course','package','department','faculty','faculty_names','students'].includes(k) && !(k === 'student' && 'student_name' in items[0]) && !(k === 'module' && 'module_name' in items[0])).slice(0,5)).map(k => <th key={k}>{k.replaceAll('_',' ')}</th>)}{['Faculty','Students','Departments','Courses','Modules','Fees','Payments'].includes(section) && user?.role === 'ADMIN' && <th>Actions</th>}</tr></thead><tbody>{items.map((row,i)=><tr key={row.id || i} className={section === 'Batches' || section === 'Students' ? 'batch-clickable-row' : undefined} onClick={section === 'Batches' ? () => setSelectedBatch(row) : section === 'Students' ? () => setSelectedStudentDetail(row) : undefined} title={section === 'Batches' ? 'Click to view batch details' : section === 'Students' ? 'Click to view student details' : undefined}>{(section === 'Fees' ? ['student_name','course_name','base_fee','discount_amount','discount_reason','total_fee','total_paid','balance','status','due_date'].map(k => [k, row[k]]) : Object.entries(row).filter(([k])=>!['id','user','schedule','course','package','department','faculty','faculty_names','students'].includes(k) && !(k === 'student' && 'student_name' in row) && !(k === 'module' && 'module_name' in row)).slice(0,5)).map(([k,v])=>{ if (section === 'Fees' && ['base_fee','discount_amount','total_fee','total_paid','balance'].includes(k)) { return <td key={k}>{k === 'discount_amount' && Number(v || 0) > 0 ? <span className="text-success fw-semibold">-{formatINR(v)}</span> : formatINR(v)}</td>; } if (section === 'Faculty' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-faculty" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>{String(v)[0]?.toUpperCase() || 'F'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="FACULTY" /></div></td>; } if (section === 'Students' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-student" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>{String(v)[0]?.toUpperCase() || 'S'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="STUDENT" /></div></td>; } if (section === 'Batches' && k === 'name') { return <td key={k}><strong className="text-primary">{formatRecordValue(k, v)}</strong></td>; } if (k === 'modules' && Array.isArray(v)) { return <td key={k}>{v.length ? <div className="d-flex flex-wrap gap-1">{v.map((m, idx) => <span key={m.id || idx} className={`mod-assign-pill ${m.batch_name ? 'is-assigned' : 'is-unassigned'}`} title={m.batch_name ? `Assigned to batch: ${m.batch_name}` : 'Not assigned to any batch yet'}>{m.batch_name ? <><b>&#10003;</b> {m.module_name || m.name || m} <small>· Batch: {m.batch_name}</small></> : <>{m.module_name || m.name || m} <small>· Unassigned</small></>}</span>)}</div> : '-'}</td>; } if (k === 'students' && Array.isArray(v)) { return <td key={k}>{v.length ? <div className="d-flex flex-wrap gap-1">{v.map((name, idx) => <span key={idx} className="badge text-bg-light border text-dark">{name}</span>)}</div> : <small className="muted">No students yet</small>}</td>; } return <td key={k}>{v == null || v === '' ? '-' : Array.isArray(v) ? (v.length ? v.map(x => x?.name || x?.module_name || x).join(', ') : '-') : typeof v === 'object' ? (v.name || v.label || JSON.stringify(v)) : formatRecordValue(k,v)}</td>; })}{['Faculty','Students','Departments','Courses','Modules','Fees','Payments'].includes(section) && user?.role === 'ADMIN' && <td className="faculty-actions" onClick={e => e.stopPropagation()}>{section === 'Fees' && <button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editFeeRecord(row)}><AppIcon name="edit" size={14} />Edit / Discount</button>}{section === 'Payments' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editPaymentRecord(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Faculty' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openFacultyForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setFacultyActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Courses' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editCourse(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Modules' && <button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button>}{section === 'Departments' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setDepartmentActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Faculty' && <button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button>}{section === 'Students' && row.status === 'ARCHIVED' && <button className="btn btn-sm btn-outline-primary" onClick={() => restoreStudent(row)}>Return to main list</button>}{section === 'Students' && row.status !== 'ARCHIVED' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openStudentForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="archive" size={14} />Archive</button></>}</td>}</tr>)}</tbody></table></div>}</section>}
    </div>)}</div>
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
    {selectedBatch && <SwipeModalBackdrop onClose={() => setSelectedBatch(null)}><section className="create-card" role="dialog" aria-modal="true" aria-labelledby="batch-detail-title"><div className="d-flex justify-content-between align-items-start gap-2"><div><p className="eyebrow">BATCH DETAILS</p><h2 id="batch-detail-title">{selectedBatch.name}</h2><p className="muted">{selectedBatch.module_name || 'Module'} · {getBatchStatusMeta(selectedBatch.status).label}</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setSelectedBatch(null)}><AppIcon name="close" size={15} />Close</button></div><dl className="profile-details mt-2"><div className="profile-detail"><dt>Module</dt><dd>{selectedBatch.module_name || '-'}</dd></div><div className="profile-detail"><dt>Status</dt><dd>{getBatchStatusMeta(selectedBatch.status).label}</dd></div><div className="profile-detail"><dt>Start date</dt><dd>{formatRecordValue('start_date', selectedBatch.start_date)}</dd></div><div className="profile-detail"><dt>End date</dt><dd>{selectedBatch.end_date ? formatRecordValue('end_date', selectedBatch.end_date) : 'Ongoing'}</dd></div></dl><div className="mt-3"><div className="cm-label mb-2">Assigned faculty</div>{(selectedBatch.faculty_names || []).length ? <div className="d-flex flex-wrap gap-2">{selectedBatch.faculty_names.map((name, idx) => <span key={idx} className="role-badge role-badge-faculty role-badge-lg">🎓 {name}</span>)}</div> : <small className="muted">No faculty assigned yet.</small>}</div><div className="mt-3"><div className="cm-label mb-2">Students in this batch ({(selectedBatch.students || []).length})</div>{(selectedBatch.students || []).length ? <div className="d-flex flex-wrap gap-2">{selectedBatch.students.map((name, idx) => <button type="button" key={idx} className="role-badge role-badge-student role-badge-lg border-0" style={{ cursor: 'pointer' }} title={`Click to view ${name}'s details`} onClick={() => { setSelectedBatch(null); openStudentModal({ studentName: name }); }}>📚 {name}</button>)}</div> : <small className="muted">No students assigned to this batch yet.</small>}</div><div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">{user?.role === 'ADMIN' && <button type="button" className="btn btn-outline-danger button-icon" onClick={() => { const b = selectedBatch; setSelectedBatch(null); deleteRecord('Batches', b); }}><AppIcon name="trash" size={15} />Delete</button>}<button type="button" className="btn btn-outline-secondary button-icon" onClick={() => { const id = String(selectedBatch.id); navigateToSection('Batches & Sessions', { batchesViewMode: 'sessions', batchFilter: id }); }}><AppIcon name="Sessions" size={15} />View sessions</button>{['ADMIN', 'FACULTY'].includes(user?.role) && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => { const id = selectedBatch.id; setSelectedBatch(null); openRecordForm('session', id); }}><AppIcon name="plus" size={14} />Add session</button>}{['ADMIN', 'FACULTY'].includes(user?.role) && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => editBatch(selectedBatch)}><AppIcon name="edit" size={15} />Edit batch</button>}<button type="button" className="btn btn-primary button-icon" onClick={() => setSelectedBatch(null)}><AppIcon name="checkCircle" size={14} />Done</button></div></section></SwipeModalBackdrop>}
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
                    <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => { setSelectedStudentDetail(null); openStudentForm(st, { targetEnrollmentId: enr.id }); }}><AppIcon name="Fees" size={13} />Manage fee</button>
                  )}
                  <span className="ses-time">{enr.status}</span>
                </div>
              </div>
              {user?.role !== 'FACULTY' && (
                <>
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
                </>
              )}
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
      const isMoreActive = !routeNotFound && !quickTabs.includes(section) && section !== 'My Profile';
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
            const active = !routeNotFound && section === name;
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

