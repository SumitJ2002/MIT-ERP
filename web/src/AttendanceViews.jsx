import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedValue } from './timing';
import { FilterChipsBar, buildScopeFilterChips } from './UiPatterns';
import {
  ATTENDANCE_META,
  AnimatedTabs,
  AppIcon,
  AttendanceFilterControl,
  AttendanceStatusControl,
  FloatingPopover,
  RecordsSkeleton,
  SwipeModalBackdrop,
  ThemedSelect,
  WindowSentinel,
  batchToneClass,
  buildAttendanceFilterContext,
  compactBatchStatusSummary,
  downloadCsv,
  formatRecordValue,
  formatShortSessionDate,
  getAttendanceBatchKey,
  getBatchObjectKey,
  getBatchStatusMeta,
  getSessionStatusMeta,
  summarizeAttendanceStatuses,
  useTodayIso,
  useWindowedItems,
} from './shared';

function AttendanceCalendarImpl({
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
  const [longPressPreview, setLongPressPreview] = useState(null);
  const longPressTimerRef = useRef(null);
  const longPressTriggeredRef = useRef(false);
  const pressOriginRef = useRef(null);
  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };
  useEffect(() => () => clearLongPressTimer(), []);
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
  } = useMemo(() => buildAttendanceFilterContext({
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
  const activeDetailId = selectedSessionDetail?.id ? String(selectedSessionDetail.id) : '';
  const matchedBatchInline = Boolean(
    activeDetailId && selectedDayBatches.some(batch => Array.from(batch.sessionIds).some(id => String(id) === activeDetailId))
  );
  const matchedPlannedInline = Boolean(
    activeDetailId && selectedPlannedSessions.some(ses => String(ses.id) === activeDetailId)
  );
  const matchedInlineSessionCard = matchedBatchInline || matchedPlannedInline;
  const renderSessionDetailPanel = (embedded = false) => (
    <div
      ref={detailPanelRef}
      id="attendance-session-detail-panel"
      className={`att-session-detail-wrap ${embedded ? 'is-embedded' : 'is-standalone'}`}
    >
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
  );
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

    <FilterChipsBar
      chips={buildScopeFilterChips({
        selectedDepartment,
        setSelectedDepartment,
        selectedFaculty,
        setSelectedFaculty,
        selectedBatch,
        setSelectedBatch,
        batchOptions: filteredBatchOptions,
        selectedModule,
        setSelectedModule,
        selectedStudent,
        setSelectedStudent,
      })}
      onClearAll={() => {
        setSelectedDepartment('ALL');
        setSelectedFaculty('ALL');
        setSelectedBatch('ALL');
        setSelectedModule('ALL');
        setSelectedStudent('ALL');
      }}
    />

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
                sessionId: batch.records.find(r => r.session)?.session || null,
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
                sessionId: ses.id,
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
          const startDayLongPress = event => {
            if (!tileItems.length) return;
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            clearLongPressTimer();
            longPressTriggeredRef.current = false;
            pressOriginRef.current = { x: event.clientX, y: event.clientY };
            longPressTimerRef.current = setTimeout(() => {
              longPressTimerRef.current = null;
              longPressTriggeredRef.current = true;
              try {
                if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                  navigator.vibrate(18);
                }
              } catch { /* Vibration may be blocked before gesture allowance. */ }
              setLongPressPreview({
                dateIso,
                dateLabel: hoverDateLabel,
                totalBadgeCount,
                daySummary,
                tileItems,
              });
            }, 420);
          };
          const moveDayLongPress = event => {
            if (!longPressTimerRef.current || !pressOriginRef.current) return;
            const dx = Math.abs(event.clientX - pressOriginRef.current.x);
            const dy = Math.abs(event.clientY - pressOriginRef.current.y);
            if (dx > 10 || dy > 10) clearLongPressTimer();
          };
          return (
            <button
              type="button"
              key={dateIso}
              className={`att-day ${(records.length || dayPlanned.length) ? 'has-records' : ''} ${tileItems.length ? 'has-batches' : ''} ${isWeekend ? 'is-weekend' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${hasLive ? 'has-live' : ''}`}
              onPointerDown={startDayLongPress}
              onPointerMove={moveDayLongPress}
              onPointerUp={clearLongPressTimer}
              onPointerCancel={clearLongPressTimer}
              onPointerLeave={clearLongPressTimer}
              onContextMenu={event => {
                if (tileItems.length > 0) event.preventDefault();
              }}
              onClick={() => {
                if (longPressTriggeredRef.current) {
                  longPressTriggeredRef.current = false;
                  return;
                }
                setSelectedDate(dateIso);
                onClearSessionDetail?.();
              }}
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
        {selectedSessionDetail && !matchedInlineSessionCard && renderSessionDetailPanel(false)}
        {selectedDayBatches.length > 0 && (
          <div className="att-day-batch-list">
            {selectedDayBatches.map(batch => {
              const collapseKey = `${selectedDate}:${batch.key}`;
              const isCollapsed = Boolean(collapsedDayBatches[collapseKey]);
              const sessionList = Array.from(batch.sessions);
              const batchSessionIds = Array.from(batch.sessionIds);
              const isBatchDetailOpen = Boolean(activeDetailId && batchSessionIds.some(id => String(id) === activeDetailId));
              const visibleBatchRecords = isBatchDetailOpen
                ? batch.records.filter(rec => String(rec.session || '') !== activeDetailId)
                : batch.records;
              return (
                <div className={`att-batch-card ${isBatchDetailOpen ? 'has-session-detail' : ''}`} key={batch.key}>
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
                      {batchSessionIds.length > 0 && (
                        <button
                          type="button"
                          className={`btn btn-sm ${isBatchDetailOpen ? 'btn-primary' : 'btn-outline-primary'} button-icon py-0 px-2`}
                          aria-expanded={isBatchDetailOpen}
                          onClick={e => {
                            e.stopPropagation();
                            if (isBatchDetailOpen) {
                              onClearSessionDetail?.();
                            } else {
                              onSelectSession?.(batchSessionIds[0]);
                            }
                          }}
                        >
                          <AppIcon name="eye" size={12} />{isBatchDetailOpen ? 'Hide details' : 'Session details'}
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
                  {isBatchDetailOpen && renderSessionDetailPanel(true)}
                  {!isCollapsed && visibleBatchRecords.length > 0 && (
                    <div className="att-day-list cm-collapse-body">
                      {visibleBatchRecords.map(rec => (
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
              const canEditSes = ['ADMIN', 'STAFF', 'FACULTY'].includes(userRole);
              const isSessionDetailOpen = Boolean(activeDetailId && String(ses.id) === activeDetailId);
              return (
                <div className={`att-batch-card ${isSessionDetailOpen ? 'has-session-detail' : ''}`} key={`planned-${ses.id}`}>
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
                      <button
                        type="button"
                        className={`btn btn-sm ${isSessionDetailOpen ? 'btn-primary' : 'btn-outline-secondary'} button-icon`}
                        aria-expanded={isSessionDetailOpen}
                        onClick={() => (isSessionDetailOpen ? onClearSessionDetail?.() : onSelectSession?.(ses))}
                      >
                        <AppIcon name="eye" size={13} />{isSessionDetailOpen ? 'Hide details' : 'Details'}
                      </button>
                      {canEditSes && (
                        <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label="Edit session" title="Edit session" onClick={() => onEditSession?.(ses)}>
                          <AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit session</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {isSessionDetailOpen && renderSessionDetailPanel(true)}
                </div>
              );
            })}
          </div>
        )}
      </div>
    )}

    {longPressPreview && (
      <SwipeModalBackdrop onClose={() => setLongPressPreview(null)}>
        <section className="create-card att-peek-modal" role="dialog" aria-modal="true" aria-labelledby="att-peek-title">
          <div className="d-flex justify-content-between align-items-start gap-2">
            <div>
              <p className="eyebrow">DAY OVERVIEW</p>
              <h3 id="att-peek-title" className="m-0">{longPressPreview.dateLabel}</h3>
              <small className="muted">
                {longPressPreview.totalBadgeCount} batch{longPressPreview.totalBadgeCount === 1 ? '' : 'es'}
                {longPressPreview.daySummary && longPressPreview.daySummary.total > 0 ? ` · ${longPressPreview.daySummary.pct}% attendance` : ''}
              </small>
            </div>
            <button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={() => setLongPressPreview(null)}>
              <AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span>
            </button>
          </div>
          <div className="att-hover-list att-peek-list mt-3">
            {longPressPreview.tileItems.map(chip => (
              <button
                type="button"
                key={chip.key}
                className={`att-hover-item att-peek-item ${chip.tone}`}
                onClick={() => {
                  const targetDate = longPressPreview.dateIso;
                  setSelectedDate(targetDate);
                  setLongPressPreview(null);
                  if (chip.sessionId && onSelectSession) {
                    onSelectSession({ id: chip.sessionId, date: targetDate });
                  } else {
                    onClearSessionDetail?.();
                  }
                }}
              >
                <div className="att-hover-item-main">
                  <span className="att-hover-item-name">{chip.name}</span>
                  {(chip.moduleName || chip.timeText) && (
                    <span className="att-hover-item-meta">
                      {[chip.moduleName, chip.timeText].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </div>
                <span className="att-hover-item-stat">{chip.stat}</span>
              </button>
            ))}
          </div>
          <div className="d-flex justify-content-end gap-2 mt-3 pt-2 border-top">
            <button
              type="button"
              className="btn btn-sm btn-primary button-icon"
              onClick={() => {
                setSelectedDate(longPressPreview.dateIso);
                onClearSessionDetail?.();
                setLongPressPreview(null);
              }}
            >
              <AppIcon name="calendar" size={14} />Open day details
            </button>
          </div>
        </section>
      </SwipeModalBackdrop>
    )}
  </div>;
}

function AttendanceTableViewImpl({ items, batches = [], userRole, onSelectSession }) {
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

  return <div className="ses-wrap att-table-wrap">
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
      <div className="d-flex align-items-center gap-2 flex-wrap">
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary button-icon"
          onClick={() => {
            const exportRows = visibleBatches.flatMap(g => g.records);
            downloadCsv(
              'mit-erp-attendance.csv',
              ['Date', 'Batch', 'Department', 'Module', 'Student', 'Status', 'Session Topic'],
              exportRows.map(r => [r.session_date, r.batch_name, r.department_name, r.module_name, r.student_name, r.status, r.session_topic || ''])
            );
          }}
          title="Export filtered attendance records as CSV"
        >
          <AppIcon name="download" size={13} />
          Export CSV
        </button>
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
          ariaLabel="Attendance table filters"
          width={290}
        >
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
        </FloatingPopover>
      </div>
      </div>
    </div>

    {(() => {
      const tableChips = buildScopeFilterChips({
        search,
        setSearch,
        statusFilter,
        setStatusFilter,
        statusLabels: { PRESENT: 'Present', ABSENT: 'Absent', LATE: 'Late', LEAVE: 'Leave' },
        selectedDepartment: deptFilter,
        setSelectedDepartment: setDeptFilter,
        selectedFaculty: facultyFilter,
        setSelectedFaculty: setFacultyFilter,
        selectedBatch: batchFilter,
        setSelectedBatch: setBatchFilter,
        selectedModule: moduleFilter,
        setSelectedModule: setModuleFilter,
        selectedStudent: studentFilter,
        setSelectedStudent: setStudentFilter,
        extraChips: sortOrder !== 'desc'
          ? [{ key: 'sort', label: 'Sort: Oldest first', onRemove: () => setSortOrder('desc') }]
          : [],
      });
      const resetTableFilters = () => {
        setSearch('');
        setStatusFilter('ALL');
        setDeptFilter('ALL');
        setFacultyFilter('ALL');
        setBatchFilter('ALL');
        setModuleFilter('ALL');
        setStudentFilter('ALL');
        setSortOrder('desc');
      };
      return (
        <>
          <FilterChipsBar chips={tableChips} onClearAll={resetTableFilters} />
          {visibleDepts.length === 0 ? (
            <div key={statusFilter} className="empty-state ses-tab-panel">
              <span className="empty-state-icon"><AppIcon name="search" size={22} /></span>
              <strong>No matching batch attendance</strong>
              <small>Try a different search or filter.</small>
              {(tableChips.length > 0) && (
                <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={resetTableFilters}>
                  Clear filters
                </button>
              )}
            </div>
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
        </>
      );
    })()}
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
  const canEditSessionMeta = ['ADMIN', 'STAFF', 'FACULTY'].includes(userRole);
  const isStudent = userRole === 'STUDENT';

  return (
    <section className="att-session-detail-card ses-tab-panel" aria-labelledby="session-detail-title">
      <div className="ses-detail-head">
        <div className="ses-detail-head-copy">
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
        <div className="ses-detail-actions">
          {canEditSessionMeta && ses && (
            <button
              type="button"
              className="btn btn-sm btn-outline-primary button-icon"
              aria-label="Edit session"
              title="Edit session"
              onClick={() => onEditSession?.(ses)}
            >
              <AppIcon name="edit" size={15} />
              <span className="ses-detail-btn-label">Edit</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline-danger button-icon"
            aria-label="Close session details"
            title="Close"
            onClick={onClose}
          >
            <AppIcon name="close" size={15} />
            <span className="ses-detail-btn-label">Close</span>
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
                      aria-pressed={rosterFilter === tab.key}
                      style={{ cursor: 'pointer' }}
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

export const AttendanceCalendar = React.memo(AttendanceCalendarImpl);

export const AttendanceTableView = React.memo(AttendanceTableViewImpl);
