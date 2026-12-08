import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ANNOUNCEMENT_AUDIENCE_LABEL,
  ANNOUNCEMENT_KIND_META,
  AnnouncementDetailModal,
  AppIcon,
  RecordsSkeleton,
  RoleBadge,
  formatINR,
  formatRecordValue,
  getAttendanceBatchKey,
  getBatchObjectKey,
  getSessionStatusMeta,
  isAnnouncementVisibleToRole,
  rateHealthClass,
  summarizeAttendanceStatuses,
  useTodayIso,
} from './shared';

const AttendanceReportDashboard = React.lazy(() => import('./AttendanceReportDashboard'));

function EventsSlideshow({ announcements = [], role, onNavigate, onSelectAnnouncement, isModalOpen = false }) {
  const slides = useMemo(() => {
    const list = (announcements || []).filter(a => isAnnouncementVisibleToRole(a, role));
    // Prioritize Events and Pinned notices so upcoming events lead the slideshow for Students and Faculty.
    return list.sort((a, b) => {
      const aScore = (a.kind === 'EVENT' ? 2 : 0) + (a.is_pinned ? 1 : 0);
      const bScore = (b.kind === 'EVENT' ? 2 : 0) + (b.is_pinned ? 1 : 0);
      return bScore - aScore;
    });
  }, [announcements, role]);

  const [slideIdx, setSlideIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);
  const touchStartX = useRef(null);

  const count = slides.length;
  const safeIdx = count ? ((slideIdx % count) + count) % count : 0;

  useEffect(() => {
    if (count <= 1 || hovered || manualPaused || isModalOpen) return undefined;
    const timer = setInterval(() => {
      setSlideIdx(curr => (curr + 1) % count);
    }, 5000);
    return () => clearInterval(timer);
  }, [count, hovered, manualPaused, isModalOpen]);

  if (count === 0) return null;

  const goPrev = () => setSlideIdx(curr => (curr - 1 + count) % count);
  const goNext = () => setSlideIdx(curr => (curr + 1) % count);

  const onTouchStart = event => {
    touchStartX.current = event.changedTouches?.[0]?.clientX ?? null;
  };

  const onTouchEnd = event => {
    if (touchStartX.current == null) return;
    const endX = event.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 42) {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  return (
    <section
      className="panel ov-slideshow-panel"
      aria-roledescription="carousel"
      aria-label="Institute events and notices slideshow"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHovered(false);
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="panel-head">
        <div>
          <h3 className="icon-heading"><AppIcon name="Notices & Events" size={16} />Events &amp; announcements</h3>
          <p>Upcoming workshops, institute events, holidays &amp; pinned updates</p>
        </div>
        <div className="ov-slideshow-controls">
          {count > 1 && (
            <>
              <span className="ov-slide-counter" aria-live="polite">{safeIdx + 1} / {count}</span>
              <button
                type="button"
                className="ov-slide-btn"
                onClick={goPrev}
                aria-label="Previous event or notice"
                title="Previous slide"
              >
                <AppIcon name="chevronLeft" size={14} />
              </button>
              <button
                type="button"
                className="ov-slide-btn"
                onClick={() => setManualPaused(p => !p)}
                aria-label={manualPaused ? 'Resume slideshow' : 'Pause slideshow'}
                aria-pressed={manualPaused}
                title={manualPaused ? 'Resume auto-play' : 'Pause auto-play'}
              >
                {manualPaused ? '▶' : '❚❚'}
              </button>
              <button
                type="button"
                className="ov-slide-btn"
                onClick={goNext}
                aria-label="Next event or notice"
                title="Next slide"
              >
                <AppIcon name="chevronRight" size={14} />
              </button>
            </>
          )}
          <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onNavigate('Notices & Events')}>
            View all <AppIcon name="chevronRight" size={13} />
          </button>
        </div>
      </div>

      <div className="ov-slideshow-viewport mt-3">
        <div className="ov-slideshow-track" style={{ transform: `translateX(-${safeIdx * 100}%)` }}>
          {slides.map((ann, idx) => {
            const kMeta = ANNOUNCEMENT_KIND_META[ann.kind] || ANNOUNCEMENT_KIND_META.NOTICE;
            return (
              <div
                className="ov-slide-frame"
                key={ann.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} of ${count}: ${ann.title}`}
              >
                <button
                  type="button"
                  className={`ov-slide-card ${kMeta.tone} ${ann.banner ? 'has-banner' : ''}`}
                  onClick={() => (onSelectAnnouncement ? onSelectAnnouncement(ann) : onNavigate('Notices & Events'))}
                >
                  {ann.banner && (
                    <div className="ov-slide-media">
                      <img src={ann.banner} alt="" loading="lazy" decoding="async" />
                    </div>
                  )}
                  <div className="ov-slide-content">
                    <div className="ov-slide-top">
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <span className={`mod-assign-pill ${kMeta.cls}`}>{kMeta.label}</span>
                        {ann.is_pinned && <span className="cm-subpill">Pinned</span>}
                        {ann.batch_name ? <span className="cm-subpill">{ann.batch_name}</span> : ann.audience && ann.audience !== 'ALL' && <span className="cm-subpill">{ANNOUNCEMENT_AUDIENCE_LABEL[ann.audience] || ann.audience}</span>}
                      </div>
                      {ann.event_date && (
                        <span className="ov-slide-date">
                          <AppIcon name="calendar" size={12} />
                          {formatRecordValue('date', ann.event_date)}
                        </span>
                      )}
                    </div>
                    <h4 className="ov-slide-title">{ann.title}</h4>
                    <p className="ov-slide-message">{ann.message}</p>
                    <div className="ov-slide-foot">
                      <small className="muted">
                        {ann.created_by_name ? `Posted by ${ann.created_by_name} · ` : ''}
                        {ann.created_at ? formatRecordValue('created_at', ann.created_at) : ''}
                      </small>
                      <span className="ov-slide-link">View details →</span>
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {count > 1 && (
        <div className="ov-slideshow-dots" role="tablist" aria-label="Choose event slide">
          {slides.map((ann, idx) => (
            <button
              key={ann.id}
              type="button"
              role="tab"
              aria-selected={idx === safeIdx}
              aria-label={`Slide ${idx + 1}: ${ann.title}`}
              className={`ov-slideshow-dot ${idx === safeIdx ? 'is-active' : ''}`}
              onClick={() => setSlideIdx(idx)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function OverviewDashboard({ user, data, visibleSections, pwa, onNavigate, onAddStudent, onSelectSession }) {
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);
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
  const announcements = data?.announcements || [];

  const todayIso = useTodayIso();
  const todayLabel = useMemo(() => new Date(`${todayIso}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }), [todayIso]);

  const activeDepts = useMemo(() => departments.filter(d => d.is_active !== false), [departments]);
  const activeCourses = useMemo(() => courses.filter(c => c.is_active !== false), [courses]);
  const activeFaculty = useMemo(() => faculty.filter(f => f.is_active !== false), [faculty]);
  const { activeBatches, plannedBatches, completedBatches } = useMemo(() => ({
    activeBatches: batches.filter(b => b.status === 'ACTIVE'),
    plannedBatches: batches.filter(b => b.status === 'PLANNED'),
    completedBatches: batches.filter(b => b.status === 'COMPLETED'),
  }), [batches]);

  const attSummary = useMemo(() => summarizeAttendanceStatuses(attendance), [attendance]);
  const sessionStats = useMemo(() => sessions.reduce((acc, ses) => {
    const key = getSessionStatusMeta(ses).key;
    if (key === 'LIVE') acc.live += 1;
    else if (key === 'PLANNED') acc.planned += 1;
    else acc.completed += 1;
    return acc;
  }, { live: 0, planned: 0, completed: 0 }), [sessions]);

  const prioritizedSessions = useMemo(() => [...sessions].sort((a, b) => {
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
  }).slice(0, 5), [sessions]);

  const { feeTotals, collectedPct, pendingFees } = useMemo(() => {
    const totals = fees.reduce((acc, row) => {
      acc.billed += Number(row.total_fee || 0);
      acc.paid += Number(row.total_paid || 0);
      acc.balance += Number(row.balance || 0);
      acc.discount += Number(row.discount_amount || 0);
      if (row.status === 'PAID') acc.paidCount += 1;
      else if (row.status === 'WAIVED') acc.waivedCount += 1;
      else acc.openCount += 1;
      if (row.is_overdue) {
        acc.overdueCount += 1;
        acc.overdueBalance += Number(row.balance || 0);
      }
      return acc;
    }, { billed: 0, paid: 0, balance: 0, discount: 0, paidCount: 0, openCount: 0, waivedCount: 0, overdueCount: 0, overdueBalance: 0 });
    return {
      feeTotals: totals,
      collectedPct: totals.billed > 0 ? Math.min(100, Math.round((totals.paid / totals.billed) * 100)) : 0,
      pendingFees: fees
        .filter(f => Number(f.balance || 0) > 0 && f.status !== 'WAIVED')
        .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0) || String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')))
        .slice(0, 4),
    };
  }, [fees]);

  const attByBatch = useMemo(() => {
    const grouped = new Map();
    for (const rec of attendance) {
      const k = getAttendanceBatchKey(rec);
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k).push(rec);
    }
    return grouped;
  }, [attendance]);

  const deptSummaries = useMemo(() => {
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
    return Array.from(deptSummaryMap.values())
      .sort((a, b) => (b.activeBatches - a.activeBatches) || (b.courses - a.courses) || a.name.localeCompare(b.name));
  }, [activeDepts, activeCourses, activeBatches, students]);

  const runningBatches = useMemo(() => [...activeBatches, ...plannedBatches].slice(0, 6), [activeBatches, plannedBatches]);

  const roleMeta = {
    ADMIN: {
      title: 'Administrator',
      summary: 'Full catalog, admissions, batches, attendance, fee & audit controls',
      capabilities: [
        'Create & organize departments, courses, modules, and fee packages',
        'Admit students, enroll across departments, and manage staff/faculty logins',
        'Review separated Audit Logs across admin, managing staff, faculty & students',
      ],
    },
    STAFF: {
      title: 'Managing Staff',
      summary: 'Admissions, discounts, events/operations, batches, attendance & fees',
      capabilities: [
        'Admit students, enroll across courses & departments, and manage fee discounts',
        'Organize catalog, schedule batch sessions & manage attendance registers',
        'Issue student/faculty login credentials and handle daily institute operations',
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
    'Managing Staff': 'Admissions, events & operations staff accounts (Admin only)',
    Faculty: `${activeFaculty.length} active instructor${activeFaculty.length === 1 ? '' : 's'}`,
    Courses: `${activeCourses.length} courses · Durations & standard fees`,
    Modules: 'Course modules & fixed / dual-track packages',
    Students: `${students.length} active student${students.length === 1 ? '' : 's'} & enrollments`,
    'Batches & Sessions': `${activeBatches.length} active · ${sessions.length} scheduled sessions`,
    Attendance: `${attendance.length} records · ${attendance.length ? `${attSummary.pct}% rate` : 'Calendar & Table'}`,
    Fees: fees.length ? `${formatINR(feeTotals.balance)} pending · ${feeTotals.openCount} open` : 'Tuition ledgers, discounts & payments',
    'Notices & Events': announcements.length ? `${announcements.length} active notice${announcements.length === 1 ? '' : 's'} & events` : 'Institute announcements, events & holidays',
    'Audit Logs': 'Separated admin & user activity + access logs',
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
            {['ADMIN', 'STAFF'].includes(role) && (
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

      <EventsSlideshow
        announcements={announcements}
        role={role}
        onNavigate={onNavigate}
        onSelectAnnouncement={setSelectedAnnouncement}
        isModalOpen={Boolean(selectedAnnouncement)}
      />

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
              {feeTotals.overdueCount > 0 && <span className="mod-assign-pill is-unassigned text-danger">Overdue: {feeTotals.overdueCount} ({formatINR(feeTotals.overdueBalance)})</span>}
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
                    <strong className="text-nowrap" style={{ color: 'var(--mit-orange-ink)', fontSize: 13 }}>{formatINR(f.balance)}</strong>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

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

      <AnnouncementDetailModal
        announcement={selectedAnnouncement}
        onClose={() => setSelectedAnnouncement(null)}
        onOpenBoard={() => onNavigate('Notices & Events')}
      />
    </>
  );
}
