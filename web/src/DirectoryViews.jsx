import React, { useEffect, useMemo, useState } from 'react';
import { useDebouncedValue } from './timing';
import { BulkActionBar, CopyButton, FilterChipsBar, buildScopeFilterChips, sortStudentsList } from './UiPatterns';
import {
  AppIcon,
  RoleBadge,
  ThemedSelect,
  WindowSentinel,
  cardActionProps,
  downloadCsv,
  formatINR,
  getBatchStatusMeta,
  useWindowedItems,
} from './shared';

export function EnrollmentsView({ items, onSelectEnrollment, canViewFees = true }) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [collapsed, setCollapsed] = useState({});

  const deptGroups = useMemo(() => {
    const groups = new Map();
    for (const enr of items || []) {
      const dept = enr.department_name || 'Unassigned';
      const rawDate = String(enr.enrolled_on || '');
      const match = rawDate.match(/^(\d{4})-(\d{2})/);
      const year = match ? match[1] : 'Unknown year';
      const monthKey = match ? `${match[1]}-${match[2]}` : 'Unknown';
      if (!groups.has(dept)) groups.set(dept, new Map());
      const yearMap = groups.get(dept);
      if (!yearMap.has(year)) yearMap.set(year, new Map());
      const monthMap = yearMap.get(year);
      if (!monthMap.has(monthKey)) monthMap.set(monthKey, []);
      monthMap.get(monthKey).push(enr);
    }
    return groups;
  }, [items]);

  const deptNames = useMemo(() => Array.from(deptGroups.keys()).sort(), [deptGroups]);
  const visibleDepts = deptFilter === 'ALL' ? deptNames : deptNames.filter(name => name === deptFilter);
  const toggleKey = key => setCollapsed(prev => ({ ...prev, [key]: !prev[key] }));

  function formatMonthLabel(monthKey) {
    const m = monthKey.match(/^(\d{4})-(\d{2})$/);
    if (!m) return monthKey;
    return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  }

  return (
    <div className="ses-wrap">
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
    </div>
  );
}

export function CredentialsPage({ credentials, onClear }) {
  return (
    <section className="panel credentials-panel">
      <div className="table-toolbar">
        <div><h3>Account credentials</h3><p>Student, faculty, and managing staff logins issued in this browser session.</p></div>
        <span className="panel-badge">MANAGEMENT</span>
      </div>
      {credentials.length === 0 ? (
        <div className="empty-state"><span className="empty-state-icon"><AppIcon name="key" size={22} /></span><strong>No credentials to show</strong><small>New logins issued for students, faculty, or managing staff will appear here.</small></div>
      ) : (
        <div className="credential-groups">
          {['Student', 'Faculty', 'Managing Staff'].map(type => {
            const group = credentials.filter(credential => credential.type === type);
            const roleKey = type === 'Managing Staff' ? 'STAFF' : type.toUpperCase();
            return (
              <section key={type} className="credential-group">
                <div className="d-flex align-items-center gap-2 mb-2">
                  <h4 className="m-0">{type} logins</h4>
                  <RoleBadge role={roleKey} />
                  <span className="enr-count-chip">{group.length}</span>
                </div>
                {group.length === 0 ? (
                  <p className="muted mb-0">No {type.toLowerCase()} credentials in this session.</p>
                ) : (
                  <div className="ses-items">
                    {group.map(credential => (
                      <div className="ses-item" key={credential.id}>
                        <div className="d-flex align-items-center gap-3 ses-item-main">
                          <span className={`avatar avatar-${roleKey.toLowerCase()}`} style={{ width: 32, height: 32, fontSize: 11, flex: '0 0 32px' }}>{credential.person[0]?.toUpperCase()}</span>
                          <div>
                            <strong>{credential.person}</strong>
                            <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                              <span className="cm-subpill">User: <code>{credential.username}</code></span>
                              <span className="cm-subpill">Pass: <code>{credential.password}</code></span>
                            </div>
                          </div>
                        </div>
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <CopyButton
                            text={`Username: ${credential.username}\nPassword: ${credential.password}`}
                            label="Copy login"
                            copiedLabel="Copied ✓"
                          />
                          <CopyButton
                            text={credential.password}
                            label="Copy pass"
                            copiedLabel="Copied ✓"
                          />
                          <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => onClear(credential.id)}><AppIcon name="trash" size={13} />Clear</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function StudentsView({ items, isAdmin, isArchivedView = false, onSelectStudent, onIssueCredentials, onEditStudent, onDeleteStudent, onRestoreStudent, onAddStudent, onBulkArchive }) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('name');
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [bulkSelectedIds, setBulkSelectedIds] = useState(() => new Set());
  const debouncedSearch = useDebouncedValue(search, 220);
  const depts = useMemo(() => Array.from(new Set(items.map(s => s.department_name).filter(Boolean))).sort(), [items]);
  const q = debouncedSearch.trim().toLowerCase();
  const filtered = useMemo(() => {
    const matched = items.filter(s => {
      if (deptFilter !== 'ALL' && s.department_name !== deptFilter) return false;
      if (!q) return true;
      return [s.name, s.admission_number, s.email, s.mobile, s.department_name].some(v => String(v || '').toLowerCase().includes(q));
    });
    return sortStudentsList(matched, sortBy);
  }, [items, deptFilter, q, sortBy]);
  const stuWindow = useWindowedItems(filtered, 50);

  useEffect(() => {
    const validIds = new Set(items.map(item => item.id));
    setBulkSelectedIds(prev => {
      if (prev.size === 0) return prev;
      const next = new Set(Array.from(prev).filter(id => validIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  const toggleBulkRow = (id, checked) => {
    setBulkSelectedIds(prev => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const selectedRows = useMemo(() => filtered.filter(row => bulkSelectedIds.has(row.id)), [filtered, bulkSelectedIds]);
  const allFilteredSelected = filtered.length > 0 && filtered.every(row => bulkSelectedIds.has(row.id));
  const chips = buildScopeFilterChips({
    search,
    setSearch,
    selectedDepartment: deptFilter,
    setSelectedDepartment: setDeptFilter,
  });

  const exportStudents = rows => downloadCsv(
    'mit-erp-students.csv',
    ['Admission #', 'Name', 'Department', 'Email', 'Mobile', 'Status', 'Admission Date', 'Latest Course', 'Balance'],
    rows.map(s => [s.admission_number, s.name, s.department_name || '', s.email || '', s.mobile || '', s.status, s.admission_date || '', s.fee_summary?.course_name || '', s.fee_summary?.balance || '0.00'])
  );

  return (
    <div className="ses-wrap">
      <div className="enr-top-bar">
        <div className="search-input-wrap" style={{ maxWidth: 290 }}>
          <AppIcon name="search" size={14} className="search-input-icon" />
          <input className="form-control form-control-sm" type="search" placeholder="Search name, admission no., email..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="toolbar-controls-group">
          {depts.length > 1 && (
            <ThemedSelect className="form-select form-select-sm" aria-label="Filter students by department" value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
              <option value="ALL">All departments ({depts.length})</option>
              {depts.map(d => <option key={d} value={d}>{d}</option>)}
            </ThemedSelect>
          )}
          {items.length > 1 && (
            <ThemedSelect className="form-select form-select-sm" aria-label="Sort students" value={sortBy} onChange={e => setSortBy(e.target.value)}>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="recent">Sort: Newest admitted</option>
              <option value="balance">Sort: Highest balance</option>
              <option value="admission">Sort: Admission #</option>
            </ThemedSelect>
          )}
          {filtered.length > 0 && (
            <button
              type="button"
              className={`btn btn-sm button-icon ${allFilteredSelected ? 'btn-outline-primary' : 'btn-outline-secondary'}`}
              onClick={() => {
                if (allFilteredSelected) {
                  setBulkSelectedIds(new Set());
                } else {
                  setBulkSelectedIds(new Set(filtered.map(r => r.id)));
                }
              }}
            >
              <AppIcon name="checkCircle" size={13} />
              {allFilteredSelected ? 'Deselect all' : `Select all (${filtered.length})`}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary button-icon"
            onClick={() => exportStudents(filtered)}
            title="Export filtered students as CSV"
          >
            <AppIcon name="download" size={13} />
            Export CSV
          </button>
        </div>
      </div>
      <FilterChipsBar
        chips={chips}
        onClearAll={() => {
          setSearch('');
          setDeptFilter('ALL');
          setSortBy('name');
        }}
      />
      {filtered.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><AppIcon name="Students" size={22} /></span>
          <strong>{chips.length > 0 ? 'No matching students' : isArchivedView ? 'No archived students' : 'No students yet'}</strong>
          <small>{chips.length > 0 ? 'Try adjusting your search term or department filter.' : 'Admit a student to start managing enrollments, attendance, and fees.'}</small>
          <div className="d-flex gap-2 flex-wrap justify-content-center mt-2">
            {chips.length > 0 && (
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setSearch(''); setDeptFilter('ALL'); setSortBy('name'); }}>
                Clear filters
              </button>
            )}
            {chips.length === 0 && isAdmin && !isArchivedView && onAddStudent && (
              <button type="button" className="btn btn-sm btn-primary button-icon" onClick={onAddStudent}>
                <AppIcon name="plus" size={14} />Add student
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="ses-items">
          {stuWindow.visibleItems.map(row => {
            const isSelected = Boolean(isAdmin && selectedStudentId === row.id);
            const isBulkChecked = bulkSelectedIds.has(row.id);
            const toggleCard = () => setSelectedStudentId(curr => (curr === row.id ? null : row.id));
            return (
              <div
                key={row.id}
                className={`ses-item batch-clickable-row ${isSelected || isBulkChecked ? 'is-selected' : ''}`}
                {...cardActionProps(true, isSelected, toggleCard, 'Click for details, login, edit, and archive actions')}
              >
                <div className="d-flex align-items-start gap-3 ses-item-main" style={{ minWidth: 0, flex: '1 1 240px' }}>
                  <input
                    type="checkbox"
                    className="dir-select-check"
                    aria-label={`Select ${row.name || row.admission_number || 'student'}`}
                    checked={isBulkChecked}
                    onClick={e => e.stopPropagation()}
                    onKeyDown={e => e.stopPropagation()}
                    onChange={e => toggleBulkRow(row.id, e.target.checked)}
                  />
                  <span className="avatar avatar-lg avatar-student">{(row.name || 'S')[0]?.toUpperCase()}</span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <div className="d-flex align-items-center gap-2 flex-wrap" style={{ minWidth: 0 }}>
                        <strong className="text-break">{row.name}</strong>
                        <RoleBadge role="STUDENT" />
                        {row.admission_number && <span className="enr-count-chip">#{row.admission_number}</span>}
                        {row.department_name && <span className="cm-subpill">{row.department_name}</span>}
                        {row.fee_summary && Number(row.fee_summary.discount_amount || 0) > 0 && (
                          <span className="mod-assign-pill is-completed">
                            <AppIcon name="award" size={13} />
                            <span>Discount {formatINR(row.fee_summary.discount_amount)}{row.fee_summary.discount_reason ? ` · ${row.fee_summary.discount_reason}` : ''}</span>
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
                    <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onSelectStudent(row)}><AppIcon name="eye" size={13} />Details</button>
                    {row.status === 'ARCHIVED' ? (
                      <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onRestoreStudent(row)}><AppIcon name="restore" size={13} />Return to main list</button>
                    ) : <>
                      <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onIssueCredentials(row)}><AppIcon name="key" size={13} />Issue login</button>
                      <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit ${row.name}`} title="Edit" onClick={() => onEditStudent(row)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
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
      <BulkActionBar
        count={selectedRows.length}
        itemLabel={selectedRows.length === 1 ? 'student selected' : 'students selected'}
        onClear={() => setBulkSelectedIds(new Set())}
        actions={[
          {
            key: 'export',
            label: 'Export CSV',
            icon: 'download',
            onClick: () => exportStudents(selectedRows),
          },
          ...(isAdmin && !isArchivedView && onBulkArchive
            ? [{
                key: 'archive',
                label: 'Archive',
                icon: 'archive',
                tone: 'danger',
                onClick: () => onBulkArchive(selectedRows, () => setBulkSelectedIds(new Set())),
              }]
            : []),
        ]}
      />
    </div>
  );
}

export function FacultyView({ items, isAdmin, onIssueCredentials, onEditFaculty, onToggleActive, onDeleteFaculty, onAddFaculty }) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [selectedFacultyId, setSelectedFacultyId] = useState(null);
  const debouncedSearch = useDebouncedValue(search, 220);
  const depts = useMemo(() => Array.from(new Set(items.map(f => f.department).filter(Boolean))).sort(), [items]);
  const q = debouncedSearch.trim().toLowerCase();
  const filtered = useMemo(() => items.filter(f => {
    if (deptFilter !== 'ALL' && f.department !== deptFilter) return false;
    if (!q) return true;
    return [f.name, f.email, f.mobile, f.department].some(v => String(v || '').toLowerCase().includes(q));
  }), [items, deptFilter, q]);
  const chips = buildScopeFilterChips({
    search,
    setSearch,
    selectedDepartment: deptFilter,
    setSelectedDepartment: setDeptFilter,
  });

  return (
    <div className="ses-wrap">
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
      <FilterChipsBar chips={chips} onClearAll={() => { setSearch(''); setDeptFilter('ALL'); }} />
      {filtered.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><AppIcon name="Faculty" size={22} /></span>
          <strong>{chips.length > 0 ? 'No matching faculty' : 'No faculty added yet'}</strong>
          <small>{chips.length > 0 ? 'Try a different search term or department filter.' : 'Add faculty profiles to assign batches and teaching schedules.'}</small>
          <div className="d-flex gap-2 flex-wrap justify-content-center mt-2">
            {chips.length > 0 && (
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setSearch(''); setDeptFilter('ALL'); }}>
                Clear filters
              </button>
            )}
            {chips.length === 0 && isAdmin && onAddFaculty && (
              <button type="button" className="btn btn-sm btn-primary button-icon" onClick={onAddFaculty}>
                <AppIcon name="plus" size={14} />Add faculty
              </button>
            )}
          </div>
        </div>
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
                    <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit ${row.name}`} title="Edit" onClick={() => onEditFaculty(row)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onToggleActive(row)}><AppIcon name="power" size={13} />{row.is_active ? 'Deactivate' : 'Activate'}</button>
                    <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete ${row.name}`} title="Delete" onClick={() => onDeleteFaculty(row)}><AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span></button>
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

const parseStaffDesignations = val => String(val || '').split(',').map(s => s.trim()).filter(Boolean);

export function ManagingStaffView({ items, onIssueCredentials, onEditStaff, onToggleActive, onDeleteStaff, onAddStaff }) {
  const [search, setSearch] = useState('');
  const [designationFilter, setDesignationFilter] = useState('ALL');
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const debouncedSearch = useDebouncedValue(search, 220);
  const designations = useMemo(() => Array.from(new Set(items.flatMap(s => parseStaffDesignations(s.designation)))).sort(), [items]);
  const q = debouncedSearch.trim().toLowerCase();
  const filtered = useMemo(() => items.filter(row => {
    if (designationFilter !== 'ALL' && !parseStaffDesignations(row.designation).includes(designationFilter)) return false;
    if (!q) return true;
    return [row.name, row.email, row.mobile, row.designation, row.username].some(v => String(v || '').toLowerCase().includes(q));
  }), [items, designationFilter, q]);
  const chips = buildScopeFilterChips({
    search,
    setSearch,
    extraChips: designationFilter !== 'ALL'
      ? [{ key: 'designation', label: `Role: ${designationFilter}`, onRemove: () => setDesignationFilter('ALL') }]
      : [],
  });

  return (
    <div className="ses-wrap">
      <div className="enr-top-bar">
        <div className="search-input-wrap" style={{ maxWidth: 290 }}>
          <AppIcon name="search" size={14} className="search-input-icon" />
          <input className="form-control form-control-sm" type="search" placeholder="Search staff name, email, role..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {designations.length > 1 && (
          <ThemedSelect className="form-select form-select-sm" aria-label="Filter staff by designation" value={designationFilter} onChange={e => setDesignationFilter(e.target.value)}>
            <option value="ALL">All responsibilities ({designations.length})</option>
            {designations.map(d => <option key={d} value={d}>{d}</option>)}
          </ThemedSelect>
        )}
      </div>
      <FilterChipsBar chips={chips} onClearAll={() => { setSearch(''); setDesignationFilter('ALL'); }} />
      {filtered.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><AppIcon name="Managing Staff" size={22} /></span>
          <strong>{chips.length > 0 ? 'No matching managing staff' : 'No managing staff added yet'}</strong>
          <small>{chips.length > 0 ? 'Try clearing search or responsibility filters.' : 'Add admissions, events, or operations staff to grant full management access (excluding Audit Logs).'}</small>
          <div className="d-flex gap-2 flex-wrap justify-content-center mt-2">
            {chips.length > 0 && (
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setSearch(''); setDesignationFilter('ALL'); }}>
                Clear filters
              </button>
            )}
            {chips.length === 0 && onAddStaff && (
              <button type="button" className="btn btn-sm btn-primary button-icon" onClick={onAddStaff}>
                <AppIcon name="plus" size={14} />Add staff member
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="dir-grid">
          {filtered.map(row => {
            const isSelected = selectedStaffId === row.id;
            const toggleCard = () => setSelectedStaffId(curr => (curr === row.id ? null : row.id));
            const roleTags = parseStaffDesignations(row.designation);
            return (
              <article
                className={`dir-card is-clickable ${isSelected ? 'is-selected' : ''}`}
                key={row.id}
                {...cardActionProps(true, isSelected, toggleCard, 'Click for login, edit, status, and delete actions')}
              >
                <div className="d-flex align-items-start justify-content-between gap-2 flex-wrap">
                  <div className="d-flex align-items-center gap-2" style={{ minWidth: 0, flex: '1 1 180px' }}>
                    <span className="avatar avatar-staff" style={{ width: 38, height: 38, fontSize: 13, flex: '0 0 38px' }}>{(row.name || 'M')[0]?.toUpperCase()}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <h4 className="m-0 text-break">{row.name}</h4>
                        <RoleBadge role="STAFF" />
                      </div>
                      <span className="cm-dept">{row.username ? `@${row.username}` : 'Managing Staff'}</span>
                    </div>
                  </div>
                  <div className="d-flex align-items-center gap-2 flex-shrink-0">
                    <span className={`mod-assign-pill ${row.is_active ? 'is-completed' : 'is-unassigned'}`}>{row.is_active ? '● Active' : '○ Inactive'}</span>
                    <span className={`cm-chevron ${isSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
                  </div>
                </div>
                <div className="d-flex flex-wrap gap-1">
                  {(roleTags.length ? roleTags : ['Operations Coordinator']).map(tag => (
                    <span key={tag} className="cm-subpill">{tag}</span>
                  ))}
                </div>
                <div className="dir-card-desc card-meta-stack">
                  <span className="card-meta-item"><AppIcon name="mail" size={12} />{row.email || 'No email'}</span>
                  <span className="card-meta-item"><AppIcon name="phone" size={12} />{row.mobile || 'No mobile'}</span>
                </div>
                {isSelected && (
                  <div className="dir-card-actions ui-reveal-down" onClick={e => e.stopPropagation()}>
                    <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onIssueCredentials(row)}><AppIcon name="key" size={13} />Issue login</button>
                    <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit ${row.name}`} title="Edit" onClick={() => onEditStaff(row)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
                    <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => onToggleActive(row)}><AppIcon name="power" size={13} />{row.is_active ? 'Deactivate' : 'Activate'}</button>
                    <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete ${row.name}`} title="Delete" onClick={() => onDeleteStaff(row)}><AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span></button>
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
