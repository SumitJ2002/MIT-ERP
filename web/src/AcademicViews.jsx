import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedValue } from './timing';
import { FilterChipsBar, buildScopeFilterChips } from './UiPatterns';
import {
  AnimatedTabs,
  AppIcon,
  FloatingPopover,
  ThemedSelect,
  cardActionProps,
  formatINR,
  formatRecordValue,
  formatShortSessionDate,
  getBatchStatusMeta,
  getSessionStatusMeta,
  useTodayIso,
} from './shared';

export function DepartmentsView({ items, isAdmin, onEdit, onToggleActive, onDelete }) {
  const [selectedDeptId, setSelectedDeptId] = useState(null);

  return (
    <div className="dir-grid">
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
                <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit ${dept.name}`} title="Edit" onClick={() => onEdit(dept)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
                <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onToggleActive(dept)}><AppIcon name="power" size={13} />{dept.is_active ? 'Deactivate' : 'Activate'}</button>
                <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete ${dept.name}`} title="Delete" onClick={() => onDelete(dept)}><AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span></button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function CoursesView({ items, isAdmin, onEditCourse, onDeleteCourse }) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [collapsed, setCollapsed] = useState({});
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const deptGroups = useMemo(() => {
    const groups = new Map();
    for (const c of items || []) {
      const dept = c.department_name || 'Unassigned';
      if (!groups.has(dept)) groups.set(dept, []);
      groups.get(dept).push(c);
    }
    return groups;
  }, [items]);
  const deptNames = useMemo(() => Array.from(deptGroups.keys()).sort(), [deptGroups]);
  const visibleDepts = deptFilter === 'ALL' ? deptNames : deptNames.filter(d => d === deptFilter);

  return (
    <div className="ses-wrap">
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
                            <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit ${course.name}`} title="Edit" onClick={() => onEditCourse(course)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
                            <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete ${course.name}`} title="Delete" onClick={() => onDeleteCourse(course)}><AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span></button>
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
    </div>
  );
}

export function CourseModulesView({ modules, packages, courses, isAdmin, onEditModule, onDeleteModule, onEditPackage, onDeletePackage }) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const filterWrapRef = useRef(null);
  const debouncedSearch = useDebouncedValue(search, 220);
  const q = debouncedSearch.trim().toLowerCase();

  const allGroups = useMemo(() => {
    const courseMap = new Map();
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
    return Array.from(courseMap.values()).filter(g => g.modules.length > 0 || g.packages.length > 0);
  }, [courses, modules, packages]);

  const allDepts = useMemo(() => Array.from(new Set(allGroups.map(g => g.department || 'Unassigned'))).sort(), [allGroups]);
  const deptGroups = useMemo(() => (deptFilter === 'ALL' ? allGroups : allGroups.filter(g => (g.department || 'Unassigned') === deptFilter)), [allGroups, deptFilter]);
  const visibleGroups = useMemo(() => (courseFilter === 'ALL' ? deptGroups : deptGroups.filter(g => String(g.id) === String(courseFilter)))
    .filter(g => {
      if (!q) return true;
      return [
        g.name,
        g.department,
        ...g.modules.map(m => m.name),
        ...g.packages.map(p => p.name),
      ].some(val => String(val || '').toLowerCase().includes(q));
    }), [deptGroups, courseFilter, q]);
  const activeFilterCount = (deptFilter !== 'ALL' ? 1 : 0) + (courseFilter !== 'ALL' ? 1 : 0);

  if (!allGroups.length) {
    return <div className="empty-state"><span className="empty-state-icon"><AppIcon name="Modules" size={22} /></span><strong>No course modules yet</strong><small>Add modules or packages to a course to see them here.</small></div>;
  }

  return (
    <div className="cm-wrap">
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
          <FloatingPopover
            open={filterOpen}
            anchorRef={filterWrapRef}
            onClose={() => setFilterOpen(false)}
            ariaLabel="Modules and packages filters"
            width={290}
          >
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
          </FloatingPopover>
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
                                <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit ${pkg.name}`} title="Edit" onClick={() => onEditPackage(pkg)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
                                <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete ${pkg.name}`} title="Delete" onClick={() => onDeletePackage(pkg)}><AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span></button>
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
    </div>
  );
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
            <AppIcon name="eye" size={13} />Details
          </button>
          {canManage && (
            <>
              <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit session ${ses.topic || ''}`} title="Edit" onClick={() => onEdit?.(ses)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
              <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete session ${ses.topic || ''}`} title="Delete" onClick={() => onDelete?.(ses)}><AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span></button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function SessionsView({ items, canManage, onSelectSession, onEditSession, onDeleteSession, batchFilter = 'ALL', onBatchFilterChange }) {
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

  const getSessionFaculty = s => ((s.faculty_names && s.faculty_names.length) ? s.faculty_names : ['Unassigned faculty']);
  const deptNames = useMemo(() => {
    const allDeptsSet = new Set();
    for (const s of items || []) allDeptsSet.add(s.department_name || 'Unassigned');
    return Array.from(allDeptsSet).sort();
  }, [items]);
  const deptFilteredItems = useMemo(() => (deptFilter === 'ALL' ? (items || []) : (items || []).filter(s => (s.department_name || 'Unassigned') === deptFilter)), [items, deptFilter]);

  const batchOptions = useMemo(() => {
    const scopedBatchesMap = new Map();
    for (const s of deptFilteredItems) {
      if (s.batch && !scopedBatchesMap.has(String(s.batch))) {
        scopedBatchesMap.set(String(s.batch), s.batch_name || `Batch #${s.batch}`);
      }
    }
    return Array.from(scopedBatchesMap.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [deptFilteredItems]);
  const batchFilteredItems = useMemo(() => (batchFilter === 'ALL' ? deptFilteredItems : deptFilteredItems.filter(s => String(s.batch) === String(batchFilter))), [deptFilteredItems, batchFilter]);

  const facultyNames = useMemo(() => {
    const scopedFacultySet = new Set();
    for (const session of batchFilteredItems) {
      getSessionFaculty(session).forEach(n => scopedFacultySet.add(n));
    }
    return Array.from(scopedFacultySet).sort();
  }, [batchFilteredItems]);
  const facultyFilteredItems = useMemo(() => (facultyFilter === 'ALL' ? batchFilteredItems : batchFilteredItems.filter(s => getSessionFaculty(s).includes(facultyFilter))), [batchFilteredItems, facultyFilter]);

  const cursorPrefix = `${calendarCursor.year}-${String(calendarCursor.month).padStart(2, '0')}`;
  const sessionCountByDate = useMemo(() => {
    const counts = {};
    for (const s of facultyFilteredItems) {
      const d = String(s.date || '');
      if (d) counts[d] = (counts[d] || 0) + 1;
    }
    return counts;
  }, [facultyFilteredItems]);

  const dateFilteredItems = useMemo(() => facultyFilteredItems.filter(s => {
    const d = String(s.date || '');
    if (dateFilterMode === 'DAY' && selectedDate) return d === selectedDate;
    if (dateFilterMode === 'MONTH') return d.startsWith(cursorPrefix);
    return true;
  }), [facultyFilteredItems, dateFilterMode, selectedDate, cursorPrefix]);

  const { completedItems, ongoingItems, plannedItems } = useMemo(() => ({
    completedItems: dateFilteredItems.filter(s => getSessionStatusMeta(s).key === 'COMPLETED'),
    ongoingItems: dateFilteredItems.filter(s => getSessionStatusMeta(s).key === 'ONGOING'),
    plannedItems: dateFilteredItems.filter(s => getSessionStatusMeta(s).key === 'PLANNED'),
  }), [dateFilteredItems]);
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
  const deptMap = useMemo(() => buildBatchHierarchy(currentList), [currentList]);
  const bucketDepts = useMemo(() => Array.from(deptMap.keys()).sort(), [deptMap]);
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

  return (
    <div className="ses-wrap">
      <div className="enr-top-bar">
        <AnimatedTabs
          ariaLabel="Session status"
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { value: 'all', label: 'All', count: dateFilteredItems.length },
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
            <FloatingPopover
              open={calendarOpen}
              anchorRef={calWrapRef}
              onClose={() => setCalendarOpen(false)}
              className="ses-cal-popover"
              ariaLabel="Calendar session filter"
              width={308}
            >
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
            </FloatingPopover>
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
            <FloatingPopover
              open={filterOpen}
              anchorRef={filterWrapRef}
              onClose={() => setFilterOpen(false)}
              ariaLabel="Session filters"
              width={290}
            >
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
            </FloatingPopover>
          </div>
        </div>
      </div>

      <FilterChipsBar
        chips={buildScopeFilterChips({
          selectedDepartment: deptFilter,
          setSelectedDepartment: handleDeptFilterChange,
          selectedFaculty: facultyFilter,
          setSelectedFaculty: setFacultyFilter,
          extraChips: [
            batchFilter !== 'ALL'
              ? { key: 'batch', label: `Batch: ${batchOptions.find(([id]) => String(id) === String(batchFilter))?.[1] || batchFilter}`, onRemove: () => handleBatchFilterChange('ALL') }
              : null,
            dateFilterMode !== 'ALL'
              ? { key: 'date', label: `Date: ${calendarButtonLabel}`, onRemove: () => { setDateFilterMode('ALL'); setSelectedDate(''); } }
              : null,
            sortOrder !== 'desc'
              ? { key: 'sort', label: 'Sort: Oldest first', onRemove: () => setSortOrder('desc') }
              : null,
          ].filter(Boolean),
        })}
        onClearAll={() => {
          handleDeptFilterChange('ALL');
          handleBatchFilterChange('ALL');
          setFacultyFilter('ALL');
          setDateFilterMode('ALL');
          setSelectedDate('');
          setSortOrder('desc');
        }}
      />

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
          {(deptFilter !== 'ALL' || batchFilter !== 'ALL' || facultyFilter !== 'ALL' || dateFilterMode !== 'ALL' || sortOrder !== 'desc') && (
            <button
              type="button"
              className="btn btn-sm btn-outline-primary mt-2"
              onClick={() => {
                handleDeptFilterChange('ALL');
                handleBatchFilterChange('ALL');
                setFacultyFilter('ALL');
                setDateFilterMode('ALL');
                setSelectedDate('');
                setSortOrder('desc');
              }}
            >
              Clear filters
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
                        <div className={`batch-session-group w-100 ${!batchCollapsed ? 'is-expanded' : ''}`} key={bKey}>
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
                                  {groupFaculty.map(facName => <span key={facName} className="role-badge role-badge-faculty"><AppIcon name="Faculty" size={10} />{facName}</span>)}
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
                            <div className="batch-inline-sessions ui-reveal-down">
                              <div className="batch-inline-sessions-head">
                                <small className="batch-inline-sessions-label">
                                  <AppIcon name="Sessions" size={13} />
                                  <span>Sessions for</span>
                                  <span className="batch-inline-owner-chip">{group.name}</span>
                                </small>
                                <span className="enr-count-chip">{group.sessions.length}</span>
                              </div>
                              <div className="ses-items batch-inline-sessions-list">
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
    </div>
  );
}

export function BatchesView({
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

  const getBatchFaculty = batch => ((batch.faculty_names && batch.faculty_names.length) ? batch.faculty_names : ['Unassigned faculty']);
  const allBatches = items || [];
  const allDepts = useMemo(() => Array.from(new Set(allBatches.map(batch => batch.department_name || 'Unassigned'))).sort(), [allBatches]);
  const deptScopedBatches = useMemo(() => (deptFilter === 'ALL' ? allBatches : allBatches.filter(b => (b.department_name || 'Unassigned') === deptFilter)), [allBatches, deptFilter]);
  const courseNames = useMemo(() => Array.from(new Set(deptScopedBatches.map(b => b.course_name).filter(Boolean))).sort(), [deptScopedBatches]);
  const courseScopedBatches = useMemo(() => (courseFilter === 'ALL' ? deptScopedBatches : deptScopedBatches.filter(b => b.course_name === courseFilter)), [deptScopedBatches, courseFilter]);
  const moduleNames = useMemo(() => Array.from(new Set(courseScopedBatches.map(b => b.module_name).filter(Boolean))).sort(), [courseScopedBatches]);
  const moduleScopedBatches = useMemo(() => (moduleFilter === 'ALL' ? courseScopedBatches : courseScopedBatches.filter(b => b.module_name === moduleFilter)), [courseScopedBatches, moduleFilter]);

  const facultyNames = useMemo(() => {
    const facultySet = new Set();
    for (const batch of moduleScopedBatches) getBatchFaculty(batch).forEach(name => facultySet.add(name));
    return Array.from(facultySet).sort();
  }, [moduleScopedBatches]);
  const popoverFilteredBatches = useMemo(() => (facultyFilter === 'ALL' ? moduleScopedBatches : moduleScopedBatches.filter(b => getBatchFaculty(b).includes(facultyFilter))), [moduleScopedBatches, facultyFilter]);

  const deptGroups = useMemo(() => {
    const groups = new Map();
    for (const batch of popoverFilteredBatches) {
      if (statusFilter !== 'ALL' && batch.status !== statusFilter) continue;
      const deptName = batch.department_name || 'Unassigned';
      if (!groups.has(deptName)) groups.set(deptName, []);
      groups.get(deptName).push(batch);
    }
    return groups;
  }, [popoverFilteredBatches, statusFilter]);

  const visibleDepts = useMemo(() => Array.from(deptGroups.keys()).sort(), [deptGroups]);
  const { activeCount, plannedCount, completedCount, overdueCount } = useMemo(() => ({
    activeCount: popoverFilteredBatches.filter(b => b.status === 'ACTIVE').length,
    plannedCount: popoverFilteredBatches.filter(b => b.status === 'PLANNED').length,
    completedCount: popoverFilteredBatches.filter(b => b.status === 'COMPLETED').length,
    overdueCount: popoverFilteredBatches.filter(b => b.status === 'CROSSES_VALIDATION').length,
  }), [popoverFilteredBatches]);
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

  return (
    <div className="ses-wrap">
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
          <FloatingPopover
            open={filterOpen}
            anchorRef={filterWrapRef}
            onClose={() => setFilterOpen(false)}
            ariaLabel="Batch filters"
            width={290}
          >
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
          </FloatingPopover>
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
                        <div key={batch.id} className={`batch-session-group w-100 ${sessionsOpen ? 'is-expanded' : ''}`}>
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
                                  {batchFaculty.map((facName, idx) => <span key={idx} className="role-badge role-badge-faculty"><AppIcon name="Faculty" size={10} />{facName}</span>)}
                                  <span className="role-badge role-badge-student"><AppIcon name="graduation" size={10} />{studentCount} student{studentCount === 1 ? '' : 's'}</span>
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
                                  <AppIcon name="eye" size={14} />Details
                                </button>
                                <button
                                  type="button"
                                  className={`btn btn-sm ${sessionsOpen ? 'btn-primary' : 'btn-outline-secondary'} button-icon`}
                                  aria-expanded={sessionsOpen}
                                  onClick={() => toggleBatchSessionsPanel(batch.id)}
                                >
                                  <AppIcon name="Sessions" size={14} />Sessions ({sortedBatchSessions.length})
                                </button>
                                {canEdit && <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit ${batch.name}`} title="Edit" onClick={() => onEditBatch(batch)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>}
                                {canDelete && <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete ${batch.name}`} title="Delete" onClick={() => onDeleteBatch(batch)}><AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span></button>}
                              </div>
                            )}
                          </div>

                          {sessionsOpen && (
                            <div className="batch-inline-sessions ui-reveal-down">
                              <div className="batch-inline-sessions-head">
                                <small className="batch-inline-sessions-label">
                                  <AppIcon name="Sessions" size={13} />
                                  <span>Sessions for</span>
                                  <span className="batch-inline-owner-chip">{batch.name}</span>
                                </small>
                                {canManageSessions && (
                                  <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onAddSessionForBatch?.(batch.id)}>
                                    <AppIcon name="calendarPlus" size={13} />Add session
                                  </button>
                                )}
                              </div>
                              {entry?.loading ? (
                                <small className="muted d-block py-2">Loading sessions...</small>
                              ) : sortedBatchSessions.length === 0 ? (
                                <small className="muted d-block py-2">No class sessions scheduled for this batch yet.</small>
                              ) : (
                                <div className="ses-items batch-inline-sessions-list">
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
    </div>
  );
}
