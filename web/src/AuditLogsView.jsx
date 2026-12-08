import React, { useMemo, useRef, useState } from 'react';
import { useDebouncedValue } from './timing';
import { FilterChipsBar, buildScopeFilterChips } from './UiPatterns';
import {
  AnimatedTabs,
  AppIcon,
  CalendarDateFilter,
  FloatingPopover,
  RoleBadge,
  ThemedSelect,
  WindowSentinel,
  cardActionProps,
  matchesDateFilter,
  toIstDateIso,
  useWindowedItems,
} from './shared';

const ACTION_META = {
  CREATE: { label: 'Created', cls: 'is-completed' },
  UPDATE: { label: 'Updated', cls: 'is-ongoing' },
  DELETE: { label: 'Deleted', cls: 'is-due' },
  ARCHIVE: { label: 'Archived', cls: 'is-planned' },
  RESTORE: { label: 'Restored', cls: 'is-completed' },
  MARK_ATTENDANCE: { label: 'Attendance', cls: 'is-ongoing' },
  FACULTY_STATUS: { label: 'Faculty status', cls: 'is-planned' },
  PROFILE_UPDATE: { label: 'Profile updated', cls: 'is-ongoing' },
  CREDENTIAL_RESET: { label: 'Credential reset', cls: 'is-planned' },
  CREDENTIAL_UPDATE: { label: 'Credential change', cls: 'is-planned' },
  LOGIN_SUCCESS: { label: 'Sign in', cls: 'is-completed' },
  TOKEN_ISSUED: { label: 'Token login', cls: 'is-completed' },
  LOGOUT: { label: 'Sign out', cls: 'is-unassigned' },
  LOGIN_FAILED: { label: 'Login failed', cls: 'is-due' },
  ACCESS_DENIED: { label: 'Access blocked', cls: 'is-due' },
  ADMIN_LOGIN_SUCCESS: { label: 'Admin sign in', cls: 'is-completed' },
  ADMIN_LOGIN_FAILED: { label: 'Admin login fail', cls: 'is-due' },
  ADMIN_LOGIN_BLOCKED: { label: 'Admin locked', cls: 'is-due' },
  PASSWORD_RESET_REQUEST: { label: 'Reset request', cls: 'is-planned' },
  PASSWORD_RESET_CONFIRM: { label: 'Password reset', cls: 'is-completed' },
  REPORT_VIEWED: { label: 'Report viewed', cls: 'is-unassigned' },
};

const ROLE_LABELS = {
  ALL: 'All roles',
  STAFF: 'Managing Staff',
  FACULTY: 'Faculty',
  STUDENT: 'Student',
  ADMIN: 'Admin',
  SYSTEM: 'System / Guest',
};

function formatLogTimestamp(iso) {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function formatDetailValue(val) {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export default function AuditLogsView({ items = [], onRefresh, serverPagination = null }) {
  const [scope, setScope] = useState('mine');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [objectFilter, setObjectFilter] = useState('ALL');
  const [actorFilter, setActorFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [dateFilter, setDateFilter] = useState({ mode: 'ALL', year: new Date().getFullYear(), month: new Date().getMonth() + 1, date: '' });
  const filterWrapRef = useRef(null);
  const debouncedSearch = useDebouncedValue(search, 180);
  const q = debouncedSearch.trim().toLowerCase();

  const { myLogs, otherLogs } = useMemo(() => {
    const mine = [];
    const others = [];
    for (const row of items || []) {
      if (row.is_own) mine.push(row);
      else others.push(row);
    }
    return { myLogs: mine, otherLogs: others };
  }, [items]);

  const scopedBase = useMemo(() => {
    if (scope === 'mine') return myLogs;
    if (scope === 'others') return otherLogs;
    return items || [];
  }, [scope, myLogs, otherLogs, items]);

  const roleCounts = useMemo(() => {
    const counts = { ALL: scopedBase.length, STAFF: 0, FACULTY: 0, STUDENT: 0, ADMIN: 0, SYSTEM: 0 };
    for (const row of scopedBase) {
      const r = String(row.actor_role || 'SYSTEM').toUpperCase();
      if (counts[r] !== undefined) counts[r] += 1;
      else counts.SYSTEM += 1;
    }
    return counts;
  }, [scopedBase]);

  const roleScoped = useMemo(() => {
    if (scope === 'mine' || roleFilter === 'ALL') return scopedBase;
    return scopedBase.filter(row => String(row.actor_role || 'SYSTEM').toUpperCase() === roleFilter);
  }, [scopedBase, scope, roleFilter]);

  const calendarDates = useMemo(
    () => roleScoped.map(row => toIstDateIso(row.created_at)).filter(Boolean),
    [roleScoped]
  );

  const actionOptions = useMemo(
    () => Array.from(new Set(roleScoped.map(r => r.action).filter(Boolean))).sort(),
    [roleScoped]
  );
  const objectOptions = useMemo(
    () => Array.from(new Set(roleScoped.map(r => r.object_type).filter(Boolean))).sort(),
    [roleScoped]
  );
  const actorOptions = useMemo(() => {
    const map = new Map();
    for (const r of roleScoped) {
      const key = r.actor_id ? `id:${r.actor_id}` : `sys:${r.actor_name || 'Guest / System'}`;
      if (!map.has(key)) {
        const label = r.actor_username
          ? `${r.actor_name || r.actor_username} (@${r.actor_username})`
          : (r.actor_name || 'Guest / System');
        map.set(key, label);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [roleScoped]);

  const filtered = useMemo(() => {
    const out = roleScoped.filter(row => {
      if (categoryFilter !== 'ALL' && row.category !== categoryFilter) return false;
      if (actionFilter !== 'ALL' && row.action !== actionFilter) return false;
      if (objectFilter !== 'ALL' && row.object_type !== objectFilter) return false;
      if (actorFilter !== 'ALL') {
        const key = row.actor_id ? `id:${row.actor_id}` : `sys:${row.actor_name || 'Guest / System'}`;
        if (key !== actorFilter) return false;
      }
      const rowDate = toIstDateIso(row.created_at);
      if (!matchesDateFilter(rowDate ? [rowDate] : [], dateFilter)) return false;
      if (!q) return true;
      const d = row.details || {};
      const hay = [
        row.summary,
        row.action,
        row.object_type,
        row.object_id,
        row.actor_name,
        row.actor_username,
        row.actor_role,
        row.ip,
        d.path,
        d.attempted_username,
        d.target_username,
        ...(Array.isArray(d.changed_fields) ? d.changed_fields : []),
      ];
      return hay.some(v => String(v || '').toLowerCase().includes(q));
    });
    out.sort((a, b) => {
      const ta = new Date(a.created_at || 0).getTime();
      const tb = new Date(b.created_at || 0).getTime();
      return sortOrder === 'asc' ? (ta - tb || a.id - b.id) : (tb - ta || b.id - a.id);
    });
    return out;
  }, [roleScoped, categoryFilter, actionFilter, objectFilter, actorFilter, dateFilter, q, sortOrder]);

  const summaryStats = useMemo(() => {
    let dataCount = 0;
    let accessCount = 0;
    let alertCount = 0;
    for (const row of filtered) {
      if (row.category === 'ACCESS') accessCount += 1;
      else dataCount += 1;
      if (['DELETE', 'LOGIN_FAILED', 'ACCESS_DENIED', 'ADMIN_LOGIN_FAILED', 'ADMIN_LOGIN_BLOCKED'].includes(row.action)) {
        alertCount += 1;
      }
    }
    return { total: filtered.length, dataCount, accessCount, alertCount };
  }, [filtered]);

  const logWindow = useWindowedItems(filtered, 50);
  const activeFilterCount = (actionFilter !== 'ALL' ? 1 : 0) + (objectFilter !== 'ALL' ? 1 : 0) + (actorFilter !== 'ALL' ? 1 : 0) + (sortOrder !== 'desc' ? 1 : 0);

  async function handleRefresh() {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try { await onRefresh(); }
    finally { setRefreshing(false); }
  }

  function handleScopeChange(nextScope) {
    setScope(nextScope);
    setRoleFilter('ALL');
    setActorFilter('ALL');
    setSelectedId(null);
  }

  return (
    <div className="ses-wrap">
      <div className="enr-top-bar">
        <AnimatedTabs
          ariaLabel="Audit log scope"
          value={scope}
          onChange={handleScopeChange}
          tabs={[
            { value: 'mine', label: 'My logs', count: myLogs.length },
            { value: 'others', label: 'Other users', count: otherLogs.length },
            { value: 'all', label: 'All logs', count: (items || []).length },
          ]}
        />
        <div className="ses-toolbar-actions">
          <CalendarDateFilter
            value={dateFilter}
            onChange={setDateFilter}
            dates={calendarDates}
            ariaLabel="Filter logs by date"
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
              ariaLabel="Audit log filters"
              width={290}
            >
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <strong style={{ fontSize: 13 }}>Filter audit logs</strong>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-decoration-none"
                      onClick={() => { setActionFilter('ALL'); setObjectFilter('ALL'); setActorFilter('ALL'); setSortOrder('desc'); }}
                    >
                      Reset
                    </button>
                  )}
                </div>
                {actionOptions.length > 0 && (
                  <div className="mb-2">
                    <label className="form-label mb-1">Action</label>
                    <ThemedSelect className="form-select form-select-sm" aria-label="Filter by action" value={actionFilter} onChange={e => setActionFilter(e.target.value)}>
                      <option value="ALL">All actions ({actionOptions.length})</option>
                      {actionOptions.map(act => <option key={act} value={act}>{ACTION_META[act]?.label || act} ({act})</option>)}
                    </ThemedSelect>
                  </div>
                )}
                {objectOptions.length > 0 && (
                  <div className="mb-2">
                    <label className="form-label mb-1">Record / module</label>
                    <ThemedSelect className="form-select form-select-sm" aria-label="Filter by record type" value={objectFilter} onChange={e => setObjectFilter(e.target.value)}>
                      <option value="ALL">All record types ({objectOptions.length})</option>
                      {objectOptions.map(obj => <option key={obj} value={obj}>{obj}</option>)}
                    </ThemedSelect>
                  </div>
                )}
                {actorOptions.length > 1 && (
                  <div className="mb-2">
                    <label className="form-label mb-1">User / actor</label>
                    <ThemedSelect className="form-select form-select-sm" aria-label="Filter by user" value={actorFilter} onChange={e => setActorFilter(e.target.value)}>
                      <option value="ALL">All users ({actorOptions.length})</option>
                      {actorOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </ThemedSelect>
                  </div>
                )}
                <div>
                  <label className="form-label mb-1">Log order</label>
                  <div className="d-flex gap-2">
                    <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'desc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('desc')}>Newest first ↓</button>
                    <button type="button" className={`btn btn-sm flex-fill ${sortOrder === 'asc' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setSortOrder('asc')}>Oldest first ↑</button>
                  </div>
                </div>
            </FloatingPopover>
          </div>
          {onRefresh && (
            <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={handleRefresh} disabled={refreshing}>
              <AppIcon name="refresh" size={14} />
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>
          )}
        </div>
      </div>

      <div className="audit-controls-row">
        <div className="search-input-wrap" style={{ maxWidth: 320 }}>
          <AppIcon name="search" size={14} className="search-input-icon" />
          <input
            type="search"
            className="form-control form-control-sm"
            placeholder="Search user, action, target, IP..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label="Search audit logs"
          />
        </div>

        <div className="d-flex gap-2 flex-wrap align-items-center">
          <div className="fees-status-pills" role="group" aria-label="Filter by log category">
            {[
              { value: 'ALL', label: `All events (${roleScoped.length})` },
              { value: 'DATA', label: 'Data changes' },
              { value: 'ACCESS', label: 'Access & security' },
            ].map(opt => (
              <button
                key={opt.value}
                type="button"
                className={`btn btn-sm ${categoryFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setCategoryFilter(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {scope !== 'mine' && (
        <div className="audit-role-bar" role="group" aria-label="Filter other logs by user role">
          <small className="muted fw-semibold">Filter by role:</small>
          {['ALL', 'STAFF', 'FACULTY', 'STUDENT', 'ADMIN', 'SYSTEM']
            .filter(r => r === 'ALL' || r === 'STAFF' || r === 'FACULTY' || r === 'STUDENT' || roleCounts[r] > 0)
            .map(r => (
              <button
                key={r}
                type="button"
                className={`btn btn-sm button-icon ${roleFilter === r ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => { setRoleFilter(r); setActorFilter('ALL'); }}
              >
                {ROLE_LABELS[r]} ({roleCounts[r] || 0})
              </button>
            ))}
        </div>
      )}

      {(() => {
        const auditChips = buildScopeFilterChips({
          search,
          setSearch,
          extraChips: [
            categoryFilter !== 'ALL' ? { key: 'category', label: `Category: ${categoryFilter === 'DATA' ? 'Data changes' : 'Access'}`, onRemove: () => setCategoryFilter('ALL') } : null,
            roleFilter !== 'ALL' ? { key: 'role', label: `Role: ${ROLE_LABELS[roleFilter] || roleFilter}`, onRemove: () => setRoleFilter('ALL') } : null,
            actionFilter !== 'ALL' ? { key: 'action', label: `Action: ${ACTION_META[actionFilter]?.label || actionFilter}`, onRemove: () => setActionFilter('ALL') } : null,
            objectFilter !== 'ALL' ? { key: 'object', label: `Type: ${objectFilter}`, onRemove: () => setObjectFilter('ALL') } : null,
            actorFilter !== 'ALL' ? { key: 'actor', label: `User: ${actorOptions.find(([k]) => k === actorFilter)?.[1] || actorFilter}`, onRemove: () => setActorFilter('ALL') } : null,
            dateFilter && dateFilter.mode !== 'ALL' ? { key: 'date', label: `Date: ${dateFilter.date || dateFilter.mode}`, onRemove: () => setDateFilter({ mode: 'ALL', year: new Date().getFullYear(), month: new Date().getMonth() + 1, date: '' }) } : null,
            sortOrder !== 'desc' ? { key: 'sort', label: 'Sort: Oldest first', onRemove: () => setSortOrder('desc') } : null,
          ].filter(Boolean),
        });
        const resetAuditFilters = () => {
          setSearch('');
          setCategoryFilter('ALL');
          setRoleFilter('ALL');
          setActionFilter('ALL');
          setObjectFilter('ALL');
          setActorFilter('ALL');
          setDateFilter({ mode: 'ALL', year: new Date().getFullYear(), month: new Date().getMonth() + 1, date: '' });
          setSortOrder('desc');
        };
        return (
          <>
            <FilterChipsBar chips={auditChips} onClearAll={resetAuditFilters} />
            <div className="fees-summary-strip">
              <div className="fees-summary-pill">
                <small>{scope === 'mine' ? 'Your activity' : scope === 'others' ? 'Other users activity' : 'Total logs'}</small>
                <strong>{summaryStats.total}</strong>
              </div>
              <div className="fees-summary-pill is-paid">
                <small>Data changes</small>
                <strong>{summaryStats.dataCount}</strong>
              </div>
              <div className="fees-summary-pill">
                <small>Access &amp; logins</small>
                <strong>{summaryStats.accessCount}</strong>
              </div>
              {summaryStats.alertCount > 0 && (
                <div className="fees-summary-pill is-balance">
                  <small>Deletes / denied / fails</small>
                  <strong>{summaryStats.alertCount}</strong>
                </div>
              )}
            </div>

            {filtered.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-icon"><AppIcon name="Audit Logs" size={22} /></span>
                <strong>No matching log entries</strong>
                <small>
                  {auditChips.length > 0
                    ? 'Adjust or clear active filters to view matching audit entries.'
                    : scope === 'mine'
                      ? 'Your admin actions and login events will appear here automatically.'
                      : 'Actions and access events by faculty, students, or other accounts will appear here when they occur.'}
                </small>
                {auditChips.length > 0 && (
                  <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={resetAuditFilters}>
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
        <div className="audit-log-list">
          {logWindow.visibleItems.map(row => {
            const isSelected = selectedId === row.id;
            const meta = ACTION_META[row.action] || { label: row.action, cls: 'is-unassigned' };
            const details = row.details || {};
            const changes = details.changes && typeof details.changes === 'object' ? Object.entries(details.changes) : [];
            const extraEntries = Object.entries(details).filter(([k]) => ![
              'summary', 'category', 'actor_role', 'actor_name', 'actor_username', 'ip', 'changes', 'changed_fields',
            ].includes(k));
            const toggleRow = () => setSelectedId(curr => (curr === row.id ? null : row.id));

            return (
              <article
                key={row.id}
                className={`audit-log-row batch-clickable-row ${isSelected ? 'is-selected' : ''}`}
                {...cardActionProps(true, isSelected, toggleRow, 'Click to inspect full log payload')}
              >
                <div className="audit-log-head">
                  <div className="d-flex align-items-center gap-2 flex-wrap" style={{ minWidth: 0 }}>
                    <code className="audit-log-time">{formatLogTimestamp(row.created_at)}</code>
                    <span className={`mod-assign-pill ${meta.cls}`}>{meta.label}</span>
                    <span className={`cm-subpill ${row.category === 'ACCESS' ? 'audit-cat-access' : 'audit-cat-data'}`}>
                      {row.category === 'ACCESS' ? 'Access' : 'Data change'}
                    </span>
                    <span className="enr-count-chip">
                      {row.object_type}{row.object_id ? ` #${row.object_id}` : ''}
                    </span>
                  </div>
                  <div className="d-flex align-items-center gap-2 flex-shrink-0">
                    {row.ip && <code className="audit-log-ip">{row.ip}</code>}
                    <span className={`cm-chevron ${isSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
                  </div>
                </div>

                <div className="audit-log-body">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <span className={`avatar avatar-${String(row.actor_role || 'system').toLowerCase()}`} style={{ width: 24, height: 24, fontSize: 10, flex: '0 0 24px' }}>
                      {(row.actor_name || 'S')[0]?.toUpperCase()}
                    </span>
                    <strong style={{ fontSize: 13 }}>{row.actor_name || 'Guest / System'}</strong>
                    {row.actor_username && <small className="muted">@{row.actor_username}</small>}
                    {['ADMIN', 'STAFF', 'FACULTY', 'STUDENT'].includes(row.actor_role)
                      ? <RoleBadge role={row.actor_role} />
                      : <RoleBadge role="SYSTEM" label="System / Guest" />}
                    {row.is_own && <span className="att-you-pill">You</span>}
                  </div>
                  <p className="audit-log-summary mb-0">{row.summary}</p>
                </div>

                {isSelected && (
                  <div className="audit-log-detail ui-reveal-down" onClick={e => e.stopPropagation()}>
                    {changes.length > 0 && (
                      <div className="mb-2">
                        <div className="cm-label mb-1">Field changes</div>
                        <div className="audit-diff-list">
                          {changes.map(([field, pair]) => (
                            <div className="audit-diff-item" key={field}>
                              <code>{field}</code>
                              <span className="audit-diff-from">{formatDetailValue(pair?.from)}</span>
                              <span aria-hidden="true">→</span>
                              <span className="audit-diff-to">{formatDetailValue(pair?.to)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {extraEntries.length > 0 && (
                      <div className="audit-meta-grid">
                        {extraEntries.map(([key, val]) => (
                          <div className="audit-meta-item" key={key}>
                            <small>{key.replaceAll('_', ' ')}</small>
                            <code>{formatDetailValue(val)}</code>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
          <WindowSentinel
            hasMore={logWindow.hasMore}
            remainingCount={logWindow.remainingCount}
            batchSize={50}
            onShowMore={logWindow.showMore}
            sentinelRef={logWindow.sentinelRef}
          />
        </div>
      )}
          </>
        );
      })()}
      {serverPagination && Number(serverPagination.count || 0) > Number(serverPagination.pageSize || 50) && (
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3 pt-2 border-top">
          <small className="muted">
            Server page {serverPagination.page} of {Math.max(1, Math.ceil(serverPagination.count / (serverPagination.pageSize || 50)))} ({serverPagination.count} total audit entries)
          </small>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              disabled={serverPagination.loading || serverPagination.page <= 1}
              onClick={() => serverPagination.onPageChange?.(serverPagination.page - 1)}
            >
              Previous page
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              disabled={serverPagination.loading || serverPagination.page >= Math.ceil(serverPagination.count / (serverPagination.pageSize || 50))}
              onClick={() => serverPagination.onPageChange?.(serverPagination.page + 1)}
            >
              Next page
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
