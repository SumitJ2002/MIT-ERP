import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { api, clearOfflineStorageCache, createIdempotencyKey, fetchPaginatedPage, invalidateApiCache, readApiCache } from './api';
import { isAppLockEnabled } from './appLock';
import { usePwa } from './pwa';
import { throttle, useDebouncedCallback, useRafThrottle } from './timing';
import { CommandPaletteModal, PasswordStrengthChecklist, ScrollTopButton, validateWizardStepFields } from './UiPatterns';
import {
  ATTENDANCE_META,
  AnimatedTabs,
  AppIcon,
  AppLockOverlay,
  AppStatusPage,
  ConfirmDialogHost,
  DISCOUNT_OCCASIONS,
  DepartmentSelect,
  OfflineAppGate,
  PullToRefreshIndicator,
  PwaBanners,
  RecordsSkeleton,
  RoleBadge,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  SwipeModalBackdrop,
  THEME_OPTIONS,
  ThemeMenuButton,
  ThemeSegmentedControl,
  ThemedSelect,
  ToastNotification,
  WEEK_DAYS,
  buildAutoBatchName,
  cardActionProps,
  computeSelectionBaseFee,
  confirmDialog,
  fetchAllPages,
  formatINR,
  formatRecordValue,
  formatTime12h,
  indiaTodayIso,
  peekCachedPages,
  randomHex,
  randomId,
  sections,
  apiResources,
  usePullToRefresh,
  useThemePreference,
  validateFormDropdowns,
} from './shared';

const BatchDetailModal = React.lazy(() => import('./DetailModals').then(m => ({ default: m.BatchDetailModal })));
const StudentDetailModal = React.lazy(() => import('./DetailModals').then(m => ({ default: m.StudentDetailModal })));

const OverviewDashboard = React.lazy(() => import('./OverviewDashboard'));
const AttendanceCalendar = React.lazy(() => import('./AttendanceViews').then(m => ({ default: m.AttendanceCalendar })));
const AttendanceTableView = React.lazy(() => import('./AttendanceViews').then(m => ({ default: m.AttendanceTableView })));
const FeesView = React.lazy(() => import('./FeesViews').then(m => ({ default: m.FeesView })));
const TransactionsView = React.lazy(() => import('./FeesViews').then(m => ({ default: m.TransactionsView })));
const ProfilePage = React.lazy(() => import('./ProfileViews').then(m => ({ default: m.ProfilePage })));
const CredentialsSettings = React.lazy(() => import('./ProfileViews').then(m => ({ default: m.CredentialsSettings })));
const PushNotificationSettings = React.lazy(() => import('./ProfileViews').then(m => ({ default: m.PushNotificationSettings })));
const AppLockSettings = React.lazy(() => import('./ProfileViews').then(m => ({ default: m.AppLockSettings })));
const AppearanceSettings = React.lazy(() => import('./ProfileViews').then(m => ({ default: m.AppearanceSettings })));
const EnrollmentsView = React.lazy(() => import('./DirectoryViews').then(m => ({ default: m.EnrollmentsView })));
const CredentialsPage = React.lazy(() => import('./DirectoryViews').then(m => ({ default: m.CredentialsPage })));
const StudentsView = React.lazy(() => import('./DirectoryViews').then(m => ({ default: m.StudentsView })));
const FacultyView = React.lazy(() => import('./DirectoryViews').then(m => ({ default: m.FacultyView })));
const ManagingStaffView = React.lazy(() => import('./DirectoryViews').then(m => ({ default: m.ManagingStaffView })));
const DepartmentsView = React.lazy(() => import('./AcademicViews').then(m => ({ default: m.DepartmentsView })));
const CoursesView = React.lazy(() => import('./AcademicViews').then(m => ({ default: m.CoursesView })));
const CourseModulesView = React.lazy(() => import('./AcademicViews').then(m => ({ default: m.CourseModulesView })));
const SessionsView = React.lazy(() => import('./AcademicViews').then(m => ({ default: m.SessionsView })));
const BatchesView = React.lazy(() => import('./AcademicViews').then(m => ({ default: m.BatchesView })));
const AuditLogsView = React.lazy(() => import('./AuditLogsView'));
const AnnouncementsView = React.lazy(() => import('./OperationsViews').then(m => ({ default: m.AnnouncementsView })));
const EnquiriesView = React.lazy(() => import('./OperationsViews').then(m => ({ default: m.EnquiriesView })));
const FacultyOpsView = React.lazy(() => import('./OperationsViews').then(m => ({ default: m.FacultyOpsView })));
const LeaveRequestsView = React.lazy(() => import('./OperationsViews').then(m => ({ default: m.LeaveRequestsView })));
const CourseSyllabusView = React.lazy(() => import('./AcademicExtrasViews').then(m => ({ default: m.CourseSyllabusView })));
const ExamsAssessmentsView = React.lazy(() => import('./AcademicExtrasViews').then(m => ({ default: m.ExamsAssessmentsView })));

const prefetchedSections = new Set();
const SECTION_LOADERS = {
  Overview: () => import('./OverviewDashboard'),
  Attendance: () => import('./AttendanceViews'),
  Fees: () => import('./FeesViews'),
  Students: () => import('./DirectoryViews'),
  Faculty: () => import('./DirectoryViews'),
  'Managing Staff': () => import('./DirectoryViews'),
  'Account Credentials': () => import('./DirectoryViews'),
  'My Profile': () => import('./ProfileViews'),
  Departments: () => import('./AcademicViews'),
  Courses: () => import('./AcademicViews'),
  Modules: () => import('./AcademicViews'),
  'Batches & Sessions': () => import('./AcademicViews'),
  'Audit Logs': () => import('./AuditLogsView'),
  'Notices & Events': () => import('./OperationsViews'),
};

function prefetchSectionChunk(name) {
  if (!name || prefetchedSections.has(name)) return;
  const loader = SECTION_LOADERS[name];
  if (!loader) return;
  prefetchedSections.add(name);
  loader().catch(() => { prefetchedSections.delete(name); });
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
  const { setPreference: setThemePreference } = useThemePreference();
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [appLocked, setAppLocked] = useState(false);
  const pwa = usePwa({ onReconnect: () => setReloadNonce(n => n + 1), authenticated, userId: user?.id });
  const [authChecking, setAuthChecking] = useState(readAuthHint);
  const [routeNotFound, setRouteNotFound] = useState(detectRouteNotFound);
  const [isMobileViewport, setIsMobileViewport] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)').matches : false));
  const [loadError, setLoadError] = useState(null);
  const initialSearch = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialSectionParam = initialSearch?.get('section');
  const initialViewParam = initialSearch?.get('view');
  const resetUidParam = initialSearch?.get('reset_uid') || '';
  const resetTokenParam = initialSearch?.get('reset_token') || '';
  const [authMode, setAuthMode] = useState(() => (resetUidParam && resetTokenParam ? 'confirmReset' : 'login'));
  const [resetUid, setResetUid] = useState(resetUidParam);
  const [resetToken, setResetToken] = useState(resetTokenParam);
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetConfirmPw, setResetConfirmPw] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [section, setSection] = useState(() => {
    if (!initialSectionParam) return 'Overview';
    if (sections.includes(initialSectionParam) && initialSectionParam !== 'Account Credentials') return initialSectionParam;
    if (initialSectionParam === 'My Profile') return 'My Profile';
    return 'Overview';
  });
  const sectionRef = useRef(section);
  sectionRef.current = section;
  const [studentStatusFilter, setStudentStatusFilter] = useState('ALL');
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
  const createIdempotencyKeyRef = useRef('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [credentialSaving, setCredentialSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [studentWizardStep, setStudentWizardStep] = useState(1);
  const stuStep1Ref = useRef(null);
  const stuStep2Ref = useRef(null);
  const stuStep3Ref = useRef(null);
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
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffDesignations, setStaffDesignations] = useState(['Admissions Manager']);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [recordFormKind, setRecordFormKind] = useState(null);
  const [batchesViewMode, setBatchesViewMode] = useState(() => (initialSectionParam === 'Batches & Sessions' && initialViewParam === 'sessions' ? 'sessions' : 'batches'));
  const [studentsViewMode, setStudentsViewMode] = useState(() => (initialSectionParam === 'Students' && ['enrollments', 'enquiries'].includes(initialViewParam) ? initialViewParam : 'directory'));
  const [facultyViewMode, setFacultyViewMode] = useState(() => (initialSectionParam === 'Faculty' && initialViewParam === 'operations' ? 'operations' : 'directory'));
  const [coursesViewMode, setCoursesViewMode] = useState(() => (initialSectionParam === 'Courses' && ['syllabus', 'assessments'].includes(initialViewParam) ? initialViewParam : 'courses'));
  const [feesViewMode, setFeesViewMode] = useState(() => (initialSectionParam === 'Fees' && initialViewParam === 'transactions' ? 'transactions' : 'fees'));
  const [paymentsItems, setPaymentsItems] = useState([]);
  const [feeEnrollments, setFeeEnrollments] = useState([]);
  const [feeBatches, setFeeBatches] = useState([]);
  const [studentEnrollments, setStudentEnrollments] = useState([]);
  const [enquiriesItems, setEnquiriesItems] = useState([]);
  const [convertingEnquiry, setConvertingEnquiry] = useState(null);
  const [facultyTasks, setFacultyTasks] = useState([]);
  const [facultyReports, setFacultyReports] = useState([]);
  const [facultyOpsBatches, setFacultyOpsBatches] = useState([]);
  const [syllabusTopics, setSyllabusTopics] = useState([]);
  const [syllabusProgress, setSyllabusProgress] = useState([]);
  const [courseBatches, setCourseBatches] = useState([]);
  const [courseModulesLookup, setCourseModulesLookup] = useState([]);
  const [courseAssessments, setCourseAssessments] = useState([]);
  const [courseScores, setCourseScores] = useState([]);
  const [courseStudentsLookup, setCourseStudentsLookup] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [announcementsBatches, setAnnouncementsBatches] = useState([]);
  const [auditPager, setAuditPager] = useState({ page: 1, count: 0, loading: false });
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
  const [sessionDraftDate, setSessionDraftDate] = useState(indiaTodayIso());
  const [sessionDraftStart, setSessionDraftStart] = useState('');
  const [sessionDraftEnd, setSessionDraftEnd] = useState('');
  const [sessionConflicts, setSessionConflicts] = useState([]);
  const [allowSessionConflict, setAllowSessionConflict] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [selectedSessionDetail, setSelectedSessionDetail] = useState(null);
  const [sessionFocusTarget, setSessionFocusTarget] = useState(null);
  const [savingSessionFaculty, setSavingSessionFaculty] = useState(false);
  const [sessionBatchFilter, setSessionBatchFilter] = useState('ALL');
  const [selectedStudentDetail, setSelectedStudentDetail] = useState(null);
  const [studentExtras, setStudentExtras] = useState({ loading: false, statusHistory: [], scores: [], certificates: [] });
  const [overviewData, setOverviewData] = useState({ loading: false, departments: [], courses: [], faculty: [], students: [], batches: [], sessions: [], attendance: [], fees: [], announcements: [] });
  const [moduleFormMode, setModuleFormMode] = useState('modules');
  const [attendanceView, setAttendanceView] = useState(() => (initialSectionParam === 'Attendance' && ['table', 'leave'].includes(initialViewParam) ? initialViewParam : 'calendar'));
  const navHistoryDepthRef = useRef(0);
  const latestNavRef = useRef({});
  const [attendanceBatches, setAttendanceBatches] = useState([]);
  const [attendanceSessions, setAttendanceSessions] = useState([]);
  const [updatingAttendanceId, setUpdatingAttendanceId] = useState(null);
  const effectiveAttendanceView = ['table', 'leave'].includes(attendanceView) ? attendanceView : 'calendar';
  const [lookups, setLookups] = useState({ courses: [], modules: [], 'module-packages': [], enrollments: [], sessions: [], 'fee-records': [], faculty: [], students: [], batches: [], departments: [] });
  const effectiveFormSection = recordFormKind === 'session' ? 'Sessions' : recordFormKind === 'batch' ? 'Batches' : recordFormKind === 'payment' ? 'Payments' : section;
  const recordLabel = { Courses: 'course', Modules: 'course module', 'Module packages': 'module package', Batches: 'batch', Departments: 'department', Sessions: 'class session', Fees: 'fee record', Payments: 'payment' }[effectiveFormSection] || 'record';
  const [issuedCredentials, setIssuedCredentials] = useState(() => {
    try { return JSON.parse(readSessionValue('issuedCredentials', '[]')).map(credential => ({ ...credential, id: credential.id || randomId() })); }
    catch { return []; }
  });
  const canViewFees = user?.role !== 'FACULTY';
  const isAdmin = user?.role === 'ADMIN';
  const isManager = ['ADMIN', 'STAFF'].includes(user?.role);
  const visibleSections = sections.filter(name => name !== 'Account Credentials' && (isAdmin || !['Audit Logs', 'Managing Staff'].includes(name)) && (canViewFees || name !== 'Fees'));

  function buildNavSnapshot(overrides = {}) {
    return {
      section: overrides.section ?? section,
      studentsViewMode: overrides.studentsViewMode ?? studentsViewMode,
      facultyViewMode: overrides.facultyViewMode ?? facultyViewMode,
      coursesViewMode: overrides.coursesViewMode ?? coursesViewMode,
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
      (snapshot.section === 'Students' && ['enrollments', 'enquiries'].includes(snapshot.studentsViewMode) && snapshot.studentsViewMode)
      || (snapshot.section === 'Faculty' && snapshot.facultyViewMode === 'operations' && 'operations')
      || (snapshot.section === 'Courses' && ['syllabus', 'assessments'].includes(snapshot.coursesViewMode) && snapshot.coursesViewMode)
      || (snapshot.section === 'Batches & Sessions' && snapshot.batchesViewMode === 'sessions' && 'sessions')
      || (snapshot.section === 'Attendance' && ['table', 'leave'].includes(snapshot.attendanceView) && snapshot.attendanceView)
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
      || prev.facultyViewMode !== next.facultyViewMode
      || prev.coursesViewMode !== next.coursesViewMode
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
      || showStaffForm
      || showRecordForm
      || commandPaletteOpen
      || mobileSidebarOpen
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

  useEffect(() => {
    if (!authenticated || appLocked) return undefined;
    const onKeyDown = event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandPaletteOpen(open => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authenticated, appLocked]);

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

  function syncAttendanceItems(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return;
    setItems(current => {
      const byId = new Map(rows.map(row => [row.id, row]));
      const updatedExisting = current.map(item => (byId.has(item.id) ? { ...item, ...byId.get(item.id) } : item));
      const existingIds = new Set(updatedExisting.map(item => item.id));
      const added = rows.filter(row => !existingIds.has(row.id));
      return added.length > 0 ? [...added, ...updatedExisting] : updatedExisting;
    });
  }

  async function updateAttendanceStatus(record, nextStatus) {
    if (!record?.id || updatingAttendanceId) return;
    setUpdatingAttendanceId(record.id);
    try {
      const updated = await api(`/attendance/${record.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      invalidateApiCache('/attendance/');
      invalidateApiCache('/analytics/overview/');
      syncAttendanceItems([updated]);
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

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined' || !authenticated) return undefined;
    const root = document.documentElement;
    const measureChrome = () => {
      const topbarNode = document.querySelector('.topbar');
      const bottomNavNode = document.querySelector('.mobile-bottom-nav');
      const topH = topbarNode ? Math.ceil(topbarNode.getBoundingClientRect().height) : 0;
      const bottomH = bottomNavNode && getComputedStyle(bottomNavNode).display !== 'none'
        ? Math.ceil(bottomNavNode.getBoundingClientRect().height)
        : 0;
      if (topH > 0) root.style.setProperty('--live-topbar-h', `${topH}px`);
      root.style.setProperty('--live-bottom-nav-h', `${bottomH}px`);
    };
    measureChrome();
    const rafId = requestAnimationFrame(measureChrome);
    let observer = null;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(measureChrome);
      const topbarNode = document.querySelector('.topbar');
      const bottomNavNode = document.querySelector('.mobile-bottom-nav');
      if (topbarNode) observer.observe(topbarNode);
      if (bottomNavNode) observer.observe(bottomNavNode);
    }
    window.addEventListener('resize', measureChrome, { passive: true });
    window.addEventListener('orientationchange', measureChrome, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', measureChrome);
      window.removeEventListener('orientationchange', measureChrome);
      root.style.removeProperty('--live-topbar-h');
      root.style.removeProperty('--live-bottom-nav-h');
    };
  }, [authenticated, isMobileViewport, section, pwa.isStandalone]);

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
        if (data?.id && isAppLockEnabled(data.id)) {
          setAppLocked(true);
        }
      })
      .catch(err => {
        if (!active) return;
        const canUseOfflineUser = Boolean(err?.isOffline || err?.isNetworkError);
        const cachedUser = canUseOfflineUser ? readApiCache('/auth/me/', { allowStale: true }) : null;
        if (cachedUser?.id) {
          setUser(cachedUser);
          setAuthenticated(true);
          if (isAppLockEnabled(cachedUser.id)) {
            setAppLocked(true);
          }
          return;
        }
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
      navHistoryDepthRef.current = Number(st.idx || 0);
      if (st.section) setSection(st.section);
      if (st.studentsViewMode) setStudentsViewMode(st.studentsViewMode);
      if (st.facultyViewMode) setFacultyViewMode(st.facultyViewMode);
      if (st.coursesViewMode) setCoursesViewMode(st.coursesViewMode);
      if (st.batchesViewMode) setBatchesViewMode(st.batchesViewMode);
      if (st.attendanceView) setAttendanceView(st.attendanceView);
      if (st.feesViewMode) setFeesViewMode(st.feesViewMode);
      if (st.studentStatusFilter) setStudentStatusFilter(st.studentStatusFilter);
    };
    const onAuthExpired = () => {
      if (!active) return;
      invalidateApiCache();
      clearSessionClientState();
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
    let lastSyncAt = Date.now();
    const syncLive = () => {
      if (disposed || document.visibilityState === 'hidden' || showRecordForm || showCreate) return;
      const now = Date.now();
      if (now - lastSyncAt < 25000) return;
      lastSyncAt = now;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      const { signal } = controller;
      if (section === 'Batches & Sessions') {
        Promise.all([fetchAllPages('/batches/', { signal }), fetchAllPages('/sessions/', { signal })])
          .then(([batchData, sessionData]) => {
            if (disposed || signal.aborted) return;
            setItems(curr => (curr === batchData ? curr : batchData));
            setSessionsItems(curr => (curr === sessionData ? curr : sessionData));
          })
          .catch(() => {});
      } else if (section === 'Attendance') {
        Promise.all([fetchAllPages('/attendance/', { signal }), fetchAllPages('/batches/', { signal }), fetchAllPages('/sessions/', { signal })])
          .then(([attRows, batchRows, sesRows]) => {
            if (disposed || signal.aborted) return;
            setItems(curr => (curr === attRows ? curr : attRows));
            setAttendanceBatches(curr => (curr === batchRows ? curr : batchRows));
            setAttendanceSessions(curr => (curr === sesRows ? curr : sesRows));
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
            setItems(curr => (curr === feeRows ? curr : feeRows));
            setPaymentsItems(curr => (curr === payRows ? curr : payRows));
            setFeeEnrollments(curr => (curr === enrRows ? curr : enrRows));
            setFeeBatches(curr => (curr === batchRows ? curr : batchRows));
            setLookups(current => ({ ...current, 'fee-records': feeRows, enrollments: enrRows, batches: batchRows }));
          })
          .catch(() => {});
      }
    };
    const throttledSyncLive = throttle(syncLive, 5000);
    const intervalId = setInterval(syncLive, 30000);
    window.addEventListener('focus', throttledSyncLive);
    return () => {
      disposed = true;
      clearInterval(intervalId);
      throttledSyncLive.cancel();
      window.removeEventListener('focus', throttledSyncLive);
      activeController?.abort();
    };
  }, [authenticated, section, canViewFees, showRecordForm, showCreate]);

  // Idle preload primary navigation chunks after authentication so tab switches are instant.
  useEffect(() => {
    if (!authenticated || typeof window === 'undefined') return undefined;
    const warmSections = ['Attendance', 'Fees', 'Students', 'Batches & Sessions'].filter(s => visibleSections.includes(s));
    const preload = () => warmSections.forEach(prefetchSectionChunk);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 2000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(preload, 900);
    return () => clearTimeout(timer);
  }, [authenticated, visibleSections.join('|')]);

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
      const cAnn = peekCachedPages('/announcements/');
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
          announcements: cAnn || [],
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
          fetchAllPages('/announcements/', { signal }),
        ]).then(results => {
          if (signal.aborted) return;
          const [dRes, cRes, fRes, sRes, bRes, sesRes, aRes, feeRes, annRes] = results;
          const coreResults = canViewFees ? results.slice(0, 8) : results.slice(0, 7);
          const firstErr = coreResults.every(r => r.status === 'rejected')
            ? coreResults.find(r => r.reason?.name !== 'AbortError')?.reason
            : null;
          if (firstErr && !hasWarm) {
            handleSectionLoadError(firstErr);
          }
          setOverviewData(prev => ({
            loading: false,
            departments: dRes.status === 'fulfilled' ? dRes.value : prev.departments,
            courses: cRes.status === 'fulfilled' ? cRes.value : prev.courses,
            faculty: fRes.status === 'fulfilled' ? fRes.value : prev.faculty,
            students: sRes.status === 'fulfilled' ? visibleStudentRecords(sRes.value, false) : prev.students,
            batches: bRes.status === 'fulfilled' ? bRes.value : prev.batches,
            sessions: sesRes.status === 'fulfilled' ? sesRes.value : prev.sessions,
            attendance: aRes.status === 'fulfilled' ? aRes.value : prev.attendance,
            fees: feeRes.status === 'fulfilled' ? feeRes.value : prev.fees,
            announcements: annRes.status === 'fulfilled' ? annRes.value : prev.announcements,
          }));
        });
      }, hasWarm ? 0 : 40);
      return () => {
        clearTimeout(timer);
        controller.abort();
      };
    }

    if ((section === 'Fees' && !canViewFees) || (['Audit Logs', 'Managing Staff'].includes(section) && !isAdmin)) {
      setSection('Overview');
      return () => controller.abort();
    }
    if (['Account Credentials', 'My Profile'].includes(section)) {
      setItems([]);
      return () => controller.abort();
    }

    const resource = apiResources[section];
    const query = section === 'Students' && isManager && studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';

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
      } else if (resource && !['Audit Logs', 'Notices & Events', 'Faculty', 'Courses'].includes(section)) {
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
        Promise.all([
          fetchAllPages('/attendance/', { signal }),
          fetchAllPages('/batches/', { signal }),
          fetchAllPages('/sessions/', { signal }),
          fetchAllPages('/leave-requests/', { signal }).catch(() => []),
        ])
          .then(([attRows, batchRows, sesRows, leaveRows]) => {
            if (signal.aborted) return;
            setItems(attRows);
            setAttendanceBatches(batchRows);
            setAttendanceSessions(sesRows);
            setLeaveRequests(leaveRows);
          })
          .catch(handleSectionLoadError)
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Students') {
        Promise.all([
          fetchAllPages(`/students/${query}`, { signal }),
          fetchAllPages('/enrollments/', { signal }),
          isManager ? fetchAllPages('/enquiries/', { signal }).catch(() => []) : Promise.resolve([]),
          fetchAllPages('/departments/', { signal }).catch(() => []),
          fetchAllPages('/courses/', { signal }).catch(() => []),
        ])
          .then(([stuData, enrData, enqData, deptData, courseData]) => {
            if (signal.aborted) return;
            setItems(visibleStudentRecords(stuData, studentStatusFilter === 'ARCHIVED'));
            setStudentEnrollments(enrData);
            setEnquiriesItems(enqData);
            setLookups(curr => ({
              ...curr,
              departments: deptData.length ? deptData : curr.departments,
              courses: courseData.length ? courseData : curr.courses,
            }));
          })
          .catch(handleSectionLoadError)
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Faculty') {
        Promise.all([
          fetchAllPages('/faculty/', { signal }),
          fetchAllPages('/faculty-tasks/', { signal }).catch(() => []),
          fetchAllPages('/faculty-reports/', { signal }).catch(() => []),
          fetchAllPages('/batches/', { signal }).catch(() => []),
        ])
          .then(([facRows, taskRows, reportRows, batchRows]) => {
            if (signal.aborted) return;
            setItems(facRows);
            setFacultyTasks(taskRows);
            setFacultyReports(reportRows);
            setFacultyOpsBatches(batchRows);
          })
          .catch(handleSectionLoadError)
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Courses') {
        Promise.all([
          fetchAllPages('/courses/', { signal }),
          fetchAllPages('/syllabus-topics/', { signal }).catch(() => []),
          fetchAllPages('/syllabus-progress/', { signal }).catch(() => []),
          fetchAllPages('/batches/', { signal }).catch(() => []),
          fetchAllPages('/modules/', { signal }).catch(() => []),
          fetchAllPages('/assessments/', { signal }).catch(() => []),
          fetchAllPages('/assessment-scores/', { signal }).catch(() => []),
          fetchAllPages('/students/', { signal }).catch(() => []),
        ])
          .then(([courseRows, topicRows, progRows, batchRows, modRows, assessRows, scoreRows, stuRows]) => {
            if (signal.aborted) return;
            setItems(courseRows);
            setSyllabusTopics(topicRows);
            setSyllabusProgress(progRows);
            setCourseBatches(batchRows);
            setCourseModulesLookup(modRows);
            setCourseAssessments(assessRows);
            setCourseScores(scoreRows);
            setCourseStudentsLookup(stuRows);
          })
          .catch(handleSectionLoadError)
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Notices & Events') {
        Promise.all([
          fetchAllPages('/announcements/', { signal }),
          fetchAllPages('/batches/', { signal }).catch(() => []),
        ])
          .then(([annRows, batchRows]) => {
            if (signal.aborted) return;
            setItems(annRows);
            setAnnouncementsBatches(batchRows);
          })
          .catch(handleSectionLoadError)
          .finally(() => { if (!signal.aborted) setLoading(false); });
        return;
      }

      if (section === 'Audit Logs') {
        setAuditPager(prev => ({ ...prev, loading: true }));
        fetchPaginatedPage('/audit-logs/', { page: 1, signal })
          .then(res => {
            if (signal.aborted) return;
            setItems(res.results || []);
            setAuditPager({ page: 1, count: Number(res.count || 0), loading: false });
          })
          .catch(err => {
            if (!signal.aborted) setAuditPager(prev => ({ ...prev, loading: false }));
            handleSectionLoadError(err);
          })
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
    if (cached) {
      setSelectedSessionBatchDetail(cached);
      const sched = Array.isArray(cached.schedule) && cached.schedule[0] ? cached.schedule[0] : null;
      if (!editingSession && sched?.starts_at && sched?.ends_at) {
        setSessionDraftStart(prev => prev || String(sched.starts_at).slice(0, 5));
        setSessionDraftEnd(prev => prev || String(sched.ends_at).slice(0, 5));
      }
    }
    const controller = new AbortController();
    setSessionBatchLoading(true);
    api(`/batches/${selectedSessionBatch}/`, { signal: controller.signal })
      .then(batch => {
        if (!controller.signal.aborted) {
          setSelectedSessionBatchDetail(batch);
          const sched = Array.isArray(batch?.schedule) && batch.schedule[0] ? batch.schedule[0] : null;
          if (!editingSession && sched?.starts_at && sched?.ends_at) {
            setSessionDraftStart(prev => prev || String(sched.starts_at).slice(0, 5));
            setSessionDraftEnd(prev => prev || String(sched.ends_at).slice(0, 5));
          }
        }
      })
      .catch(e => {
        if (e?.name !== 'AbortError' && !cached) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSessionBatchLoading(false);
      });
    return () => controller.abort();
  }, [showRecordForm, effectiveFormSection, selectedSessionBatch]);

  useEffect(() => {
    if (!showRecordForm || effectiveFormSection !== 'Sessions' || !selectedSessionBatch || !sessionDraftDate || !sessionDraftStart || !sessionDraftEnd) {
      setSessionConflicts([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const qs = new URLSearchParams({
        batch: selectedSessionBatch,
        date: sessionDraftDate,
        starts_at: sessionDraftStart,
        ends_at: sessionDraftEnd,
      });
      if (editingSession?.id) qs.set('exclude', String(editingSession.id));
      api(`/sessions/check-conflicts/?${qs.toString()}`, { signal: controller.signal })
        .then(res => {
          if (!controller.signal.aborted) setSessionConflicts(res?.conflicts || []);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSessionConflicts([]);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [showRecordForm, effectiveFormSection, selectedSessionBatch, sessionDraftDate, sessionDraftStart, sessionDraftEnd, editingSession?.id]);

  async function loadAuditPage(targetPage = 1, { force = false } = {}) {
    if (force) invalidateApiCache('/audit-logs/');
    setAuditPager(prev => ({ ...prev, loading: true }));
    try {
      const res = await fetchPaginatedPage('/audit-logs/', { page: targetPage });
      setItems(res.results || []);
      setAuditPager({ page: targetPage, count: Number(res.count || 0), loading: false });
    } catch (e) {
      setAuditPager(prev => ({ ...prev, loading: false }));
      setError(e.message);
    }
  }

  function clearSessionClientState() {
    setItems([]);
    setOverviewData({ loading: false, departments: [], courses: [], faculty: [], students: [], batches: [], sessions: [], attendance: [], fees: [], announcements: [] });
    setEnquiriesItems([]);
    setFacultyTasks([]);
    setFacultyReports([]);
    setLeaveRequests([]);
    setSyllabusTopics([]);
    setSyllabusProgress([]);
    setCourseAssessments([]);
    setCourseScores([]);
    setPaymentsItems([]);
    setStudentEnrollments([]);
    setSessionsItems([]);
  }

  async function login(event) {
    event.preventDefault(); setError('');
    const form = new FormData(event.currentTarget);
    await runLockedAction(async () => {
      try {
        invalidateApiCache();
        clearSessionClientState();
        await api('/auth/csrf/');
        const data = await api('/auth/session/', { method: 'POST', body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
        writeAuthHint(true);
        setUser(data); setAuthenticated(true); notifyToast('Signed in', 'Welcome to the ERP workspace.');
      } catch (e) { setError(e.message); }
    });
  }

  async function requestPasswordReset(event) {
    event.preventDefault(); setError(''); setResetNotice('');
    const form = new FormData(event.currentTarget);
    const identifier = String(form.get('identifier') || '').trim();
    if (!identifier) { setError('Enter your username or email.'); return; }
    await runLockedAction(async () => {
      try {
        await api('/auth/csrf/');
        const res = await api('/auth/password-reset/', { method: 'POST', body: JSON.stringify({ identifier }) });
        setResetNotice(res?.detail || 'If an active account matches that identifier, reset instructions have been issued.');
        notifyToast('Reset requested', 'Check your registered email or contact admin if no email is on file.');
      } catch (e) { setError(e.message); }
    });
  }

  async function confirmPasswordReset(event) {
    event.preventDefault(); setError(''); setResetNotice('');
    const form = new FormData(event.currentTarget);
    const payload = {
      uid: String(form.get('uid') || resetUid || '').trim(),
      token: String(form.get('token') || resetToken || '').trim(),
      new_password: String(form.get('new_password') || ''),
      confirm_password: String(form.get('confirm_password') || ''),
    };
    await runLockedAction(async () => {
      try {
        await api('/auth/csrf/');
        const res = await api('/auth/password-reset/confirm/', { method: 'POST', body: JSON.stringify(payload) });
        setAuthMode('login');
        setResetUid('');
        setResetToken('');
        setResetNotice(res?.detail || 'Password reset complete. You may sign in with your new password.');
        if (typeof window !== 'undefined' && window.location.search.includes('reset_')) {
          window.history.replaceState(null, '', '/');
        }
        notifyToast('Password updated', 'You can now sign in with your new password.');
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

  const hasBlockingOverlay = Boolean(
    selectedStudentDetail
    || selectedBatch
    || selectedSessionDetail
    || showCreate
    || showFacultyForm
    || showStaffForm
    || showRecordForm
    || mobileSidebarOpen
    || appLocked
  );

  useEffect(() => {
    if (!authenticated || !user?.id || typeof document === 'undefined') return undefined;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt && Date.now() - hiddenAt >= 90000 && isAppLockEnabled(user.id)) {
        setAppLocked(true);
      }
      hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [authenticated, user?.id]);

  const pullToRefresh = usePullToRefresh({
    enabled: authenticated && !hasBlockingOverlay && !loading && !authChecking,
    onRefresh: async () => {
      if (pwa.isOffline) {
        const reconnected = await pwa.retryConnection();
        if (!reconnected) return;
      }
      invalidateApiCache();
      setReloadNonce(n => n + 1);
      await new Promise(resolve => setTimeout(resolve, 450));
    },
  });

  async function logout() {
    await pwa.cleanupPushOnLogout();
    try { await api('/auth/logout/', { method: 'POST' }); }
    finally {
      invalidateApiCache();
      clearOfflineStorageCache();
      setAppLocked(false);
      clearSessionClientState();
      writeAuthHint(false);
      removeSessionValue('issuedCredentials');
      removeSessionValue('mit-sidebar-width');
      setIssuedCredentials([]);
      setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
      sidebarWidthRef.current = SIDEBAR_DEFAULT_WIDTH;
      setMobileSidebarOpen(false);
      setAuthenticated(false);
      setUser(null);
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
    const { enrollNew = false, targetEnrollmentId = '', enquiry = null } = options || {};
    const enrollMode = !student || Boolean(enrollNew);
    createIdempotencyKeyRef.current = !student ? createIdempotencyKey() : '';
    setConvertingEnquiry(!student && enquiry ? enquiry : null);
    setEditingStudent(student);
    setEditingStudentEnrollments([]);
    setStudentFormEnrolling(enrollMode);
    setStudentFormCourseDept(!student && enquiry?.department ? String(enquiry.department) : '');
    setStudentFormCourse(!student && enquiry?.course ? String(enquiry.course) : '');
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
    setStudentWizardStep(1);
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
      if (!student && enquiry?.course) {
        const courseObj = courseRes.find(c => String(c.id) === String(enquiry.course));
        const coursePkgs = pkgRes.filter(p => String(p.course) === String(enquiry.course) || (Array.isArray(p.courses) && p.courses.map(String).includes(String(enquiry.course))));
        const defPkg = coursePkgs.find(p => p.is_default) || null;
        if (courseObj) {
          setStudentFormBaseFee(String(computeSelectionBaseFee({ courseObj, selectionType: 'FIXED', packageObj: defPkg })));
        }
      }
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
    for (const [stepNum, stepRef] of [[1, stuStep1Ref], [2, stuStep2Ref], [3, stuStep3Ref]]) {
      const node = stepRef.current;
      if (!node) continue;
      const controls = Array.from(node.querySelectorAll('input, select, textarea'));
      const invalidCtrl = controls.find(ctrl => !ctrl.disabled && ctrl.type !== 'hidden' && typeof ctrl.checkValidity === 'function' && !ctrl.checkValidity());
      if (invalidCtrl) {
        if (studentWizardStep !== stepNum) {
          setStudentWizardStep(stepNum);
          setTimeout(() => {
            invalidCtrl.reportValidity?.();
            invalidCtrl.focus?.();
          }, 0);
        } else {
          invalidCtrl.reportValidity?.();
          invalidCtrl.focus?.();
        }
        return;
      }
    }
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
        const savedStudent = await api(editingStudent ? `/students/${editingStudent.id}/` : '/students/', {
          method: editingStudent ? 'PATCH' : 'POST',
          headers: !editingStudent && createIdempotencyKeyRef.current ? { 'X-Idempotency-Key': createIdempotencyKeyRef.current } : undefined,
          body: JSON.stringify(data),
        });
        createIdempotencyKeyRef.current = '';
        if (!editingStudent && convertingEnquiry?.id && savedStudent?.id) {
          try {
            await api(`/enquiries/${convertingEnquiry.id}/convert/`, { method: 'POST', body: JSON.stringify({ student_id: savedStudent.id }) });
          } catch { /* Conversion marker can be retried from Enquiries tab if needed. */ }
        }
        if (credentials) rememberCredentials({ ...credentials, username: savedStudent.username || credentials.username, person: data.name, type: 'Student' });
        notifyToast(
          editingStudent ? (isAddingCourse ? 'Student enrolled in course' : 'Student updated') : 'Student added',
          editingStudent
            ? (isAddingCourse ? `${data.name} was enrolled in the additional course.` : `${data.name} has been updated.`)
            : convertingEnquiry
              ? `${data.name} was admitted from enquiry #${convertingEnquiry.id}.`
              : `${data.name} was added to the student list.`
        );
        setConvertingEnquiry(null);
        setShowCreate(false);
        setEditingStudent(null);
        const query = studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';
        const [result, enrResult, feeResult, payResult, enqResult] = await Promise.all([
          fetchAllPages(`/students/${query}`, { force: true }),
          fetchAllPages('/enrollments/', { force: true }),
          fetchAllPages('/fee-records/', { force: true }),
          fetchAllPages('/payments/', { force: true }),
          isManager ? fetchAllPages('/enquiries/', { force: true }).catch(() => enquiriesItems) : Promise.resolve(enquiriesItems),
        ]);
        setItems(visibleStudentRecords(result, studentStatusFilter === 'ARCHIVED'));
        setStudentEnrollments(enrResult);
        setPaymentsItems(payResult);
        if (isManager) setEnquiriesItems(enqResult);
        setLookups(current => ({ ...current, 'fee-records': feeResult }));
      } catch (e) { setError(e.message); }
    });
  }

  function openFacultyForm(faculty = null) {
    createIdempotencyKeyRef.current = faculty ? '' : createIdempotencyKey();
    setEditingFaculty(faculty);
    setError('');
    setShowFacultyForm(true);
    fetchAllPages('/departments/?is_active=true').then(data => setLookups(current => ({ ...current, departments: data }))).catch(e => setError(e.message));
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
        await api(path, {
          method: editingFaculty ? 'PATCH' : 'POST',
          headers: !editingFaculty && createIdempotencyKeyRef.current ? { 'X-Idempotency-Key': createIdempotencyKeyRef.current } : undefined,
          body: JSON.stringify(data),
        });
        createIdempotencyKeyRef.current = '';
        if (credentials) rememberCredentials({ ...credentials, person: data.name, type: 'Faculty' });
        notifyToast(editingFaculty ? 'Faculty updated' : 'Faculty added', `${data.name} ${editingFaculty ? 'has been updated' : 'was added to the faculty list'}.`);
        setShowFacultyForm(false); setEditingFaculty(null);
        const result = await fetchAllPages('/faculty/', { force: true }); setItems(result);
      } catch (e) { setError(e.message); }
    });
  }

  async function setFacultyActive(faculty) {
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/faculty/${faculty.id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: !faculty.is_active }) });
        notifyToast(faculty.is_active ? 'Faculty deactivated' : 'Faculty activated', `${faculty.name} is now ${faculty.is_active ? 'inactive' : 'active'}.`);
        const result = await fetchAllPages('/faculty/', { force: true }); setItems(result);
      } catch (e) { setError(e.message); }
    });
  }

  function openStaffForm(staffMember = null) {
    const parsed = staffMember ? String(staffMember.designation || '').split(',').map(s => s.trim()).filter(Boolean) : [];
    createIdempotencyKeyRef.current = staffMember ? '' : createIdempotencyKey();
    setEditingStaff(staffMember);
    setStaffDesignations(parsed.length ? parsed : ['Admissions Manager']);
    setError('');
    setShowStaffForm(true);
  }

  async function saveStaff(event) {
    event.preventDefault(); setError('');
    const formEl = event.currentTarget;
    if (!validateFormDropdowns(formEl, setError)) return;
    if (!staffDesignations.length) { setError('Select at least one responsibility.'); return; }
    await runLockedAction(async () => {
      const form = new FormData(formEl);
      const data = Object.fromEntries(form);
      delete data.designations;
      data.designation = staffDesignations.join(', ');
      data.is_active = form.get('is_active') === 'true';
      const path = editingStaff ? `/managing-staff/${editingStaff.id}/` : '/managing-staff/';
      const credentials = !editingStaff ? { username: `${(data.email || data.name).toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')}.staff.${randomHex(4)}`, password: generatedPassword() } : null;
      if (credentials) {
        data.account_username = credentials.username;
        data.account_password = credentials.password;
      }
      try {
        const saved = await api(path, {
          method: editingStaff ? 'PATCH' : 'POST',
          headers: !editingStaff && createIdempotencyKeyRef.current ? { 'X-Idempotency-Key': createIdempotencyKeyRef.current } : undefined,
          body: JSON.stringify(data),
        });
        createIdempotencyKeyRef.current = '';
        if (credentials) rememberCredentials({ ...credentials, username: saved.username || credentials.username, person: data.name, type: 'Managing Staff' });
        notifyToast(editingStaff ? 'Staff profile updated' : 'Managing staff added', `${data.name} ${editingStaff ? 'has been updated' : 'was added with operational access'}.`);
        setShowStaffForm(false); setEditingStaff(null);
        const result = await fetchAllPages('/managing-staff/', { force: true }); setItems(result);
      } catch (e) { setError(e.message); }
    });
  }

  async function setStaffActive(staffMember) {
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/managing-staff/${staffMember.id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: !staffMember.is_active }) });
        notifyToast(staffMember.is_active ? 'Staff deactivated' : 'Staff activated', `${staffMember.name} is now ${staffMember.is_active ? 'inactive' : 'active'}.`);
        const result = await fetchAllPages('/managing-staff/', { force: true }); setItems(result);
      } catch (e) { setError(e.message); }
    });
  }

  async function issueCredentials(sectionName, record) {
    setError('');
    const resourceSlug = apiResources[sectionName] || sectionName.toLowerCase();
    await runLockedAction(async () => {
      try {
        const credential = await api(`/${resourceSlug}/${record.id}/credentials/`, { method: 'POST', body: JSON.stringify({}) });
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
        const result = await fetchAllPages('/departments/', { force: true }); setItems(result);
      } catch (e) { setError(e.message); }
    });
  }

  async function loadBatchSessions(batchId) {
    if (!batchId) return;
    const key = String(batchId);
    setBatchSessionsMap(prev => ({ ...prev, [key]: { items: prev[key]?.items || [], loading: true } }));
    try {
      const data = await fetchAllPages(`/sessions/?batch=${key}`, { force: true });
      setBatchSessionsMap(prev => ({ ...prev, [key]: { items: data, loading: false } }));
    } catch (e) {
      setBatchSessionsMap(prev => ({ ...prev, [key]: { items: prev[key]?.items || [], loading: false } }));
      setError(e.message);
    }
  }

  async function deleteRecord(sectionName, record) {
    const isStudent = sectionName === 'Students';
    const resourceSlug = apiResources[sectionName] || sectionName.toLowerCase();
    const singularLabel = sectionName === 'Managing Staff' ? 'managing staff member' : sectionName.slice(0, -1).toLowerCase();
    const action = isStudent ? 'Archive' : 'Delete';
    const retentionNote = isStudent ? ' The profile will be retained and the admission number will stay reserved.' : '';
    const displayLabel = record.name || record.admission_number || record.topic || `#${record.id}`;
    const confirmed = await confirmDialog({
      title: `${action} ${singularLabel}`,
      message: `${action} ${singularLabel} "${displayLabel}"?${retentionNote}`,
      confirmLabel: action,
      tone: 'danger',
    });
    if (!confirmed) return;
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/${resourceSlug}/${record.id}/`, { method: 'DELETE' });
        if (section === 'Batches & Sessions') {
          if (sectionName === 'Sessions') {
            const sessionRes = await fetchAllPages('/sessions/', { force: true });
            setSessionsItems(sessionRes);
            if (record.batch && batchSessionsMap[String(record.batch)]) {
              await loadBatchSessions(record.batch);
            }
          } else {
            const [batchRes, sessionRes] = await Promise.all([fetchAllPages('/batches/', { force: true }), fetchAllPages('/sessions/', { force: true })]);
            setItems(batchRes);
            setSessionsItems(sessionRes);
          }
          notifyToast('Record deleted', `${displayLabel} was deleted.`);
          return;
        }
        const query = isStudent && studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';
        if (isStudent) {
          const [result, enrResult, feeResult, payResult] = await Promise.all([
            fetchAllPages(`/students/${query}`, { force: true }),
            fetchAllPages('/enrollments/', { force: true }),
            fetchAllPages('/fee-records/', { force: true }),
            fetchAllPages('/payments/', { force: true }),
          ]);
          setItems(visibleStudentRecords(result, studentStatusFilter === 'ARCHIVED'));
          setStudentEnrollments(enrResult);
          setPaymentsItems(payResult);
          setLookups(current => ({ ...current, 'fee-records': feeResult }));
          notifyToast('Student archived', `${record.name || record.admission_number} moved to the archive. Their admission number remains reserved.`);
        } else if (sectionName === 'Payments') {
          const [feeRows, payRows] = await Promise.all([fetchAllPages('/fee-records/', { force: true }), fetchAllPages('/payments/', { force: true })]);
          setPaymentsItems(payRows);
          setLookups(current => ({ ...current, 'fee-records': feeRows }));
          setItems(feeRows);
          notifyToast('Payment deleted', `${displayLabel} was removed and the fee balance was updated.`);
        } else {
          const result = await fetchAllPages(`/${resourceSlug}/${query}`, { force: true }); setItems(result);
          notifyToast('Record deleted', `${displayLabel} was deleted.`);
        }
      } catch (e) { setError(e.message); }
    });
  }

  async function deleteModulePackage(pkg) {
    const confirmed = await confirmDialog({
      title: 'Delete module package',
      message: `Delete module package "${pkg.name}"?`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/module-packages/${pkg.id}/`, { method: 'DELETE' });
        const pkgRes = await fetchAllPages('/module-packages/', { force: true });
        setLookups(current => ({ ...current, 'module-packages': pkgRes }));
        notifyToast('Package deleted', `${pkg.name} was deleted.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function restoreStudent(student) {
    const confirmed = await confirmDialog({
      title: 'Restore student',
      message: `Return "${student.name || student.admission_number}" to the main student list? Their login account will be reactivated.`,
      confirmLabel: 'Restore student',
      tone: 'primary',
    });
    if (!confirmed) return;
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/students/${student.id}/restore/`, { method: 'POST', body: JSON.stringify({}) });
        const [result, enrResult] = await Promise.all([fetchAllPages('/students/?status=ARCHIVED', { force: true }), fetchAllPages('/enrollments/', { force: true })]);
        setItems(result);
        setStudentEnrollments(enrResult);
        notifyToast('Student restored', `${student.name || student.admission_number} returned to the main student list.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function bulkArchiveStudents(studentRows = [], onDone) {
    if (!Array.isArray(studentRows) || studentRows.length === 0) return;
    const confirmed = await confirmDialog({
      title: `Archive ${studentRows.length} student${studentRows.length === 1 ? '' : 's'}`,
      message: `Move ${studentRows.length} selected student profile${studentRows.length === 1 ? '' : 's'} to the archive? Their admission numbers stay reserved.`,
      confirmLabel: `Archive (${studentRows.length})`,
      tone: 'danger',
    });
    if (!confirmed) return;
    setError('');
    await runLockedAction(async () => {
      try {
        await Promise.all(studentRows.map(s => api(`/students/${s.id}/`, { method: 'DELETE' })));
        const [result, enrResult, feeResult, payResult] = await Promise.all([
          fetchAllPages('/students/', { force: true }),
          fetchAllPages('/enrollments/', { force: true }),
          fetchAllPages('/fee-records/', { force: true }),
          fetchAllPages('/payments/', { force: true }),
        ]);
        setItems(visibleStudentRecords(result, false));
        setStudentEnrollments(enrResult);
        setPaymentsItems(payResult);
        setLookups(current => ({ ...current, 'fee-records': feeResult }));
        onDone?.();
        notifyToast('Students archived', `${studentRows.length} student${studentRows.length === 1 ? '' : 's'} moved to the archive.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function openRecordForm(kindOverride = null, presetBatchId = '') {
    const targetKind = typeof kindOverride === 'string'
      ? kindOverride
      : (section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'session' : 'batch') : null);
    const formSection = section === 'Batches & Sessions'
      ? (targetKind === 'session' ? 'Sessions' : 'Batches')
      : (targetKind === 'payment' ? 'Payments' : section);
    setRecordFormKind(targetKind);
    createIdempotencyKeyRef.current = createIdempotencyKey();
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
    setSessionDraftDate(indiaTodayIso());
    setSessionDraftStart('');
    setSessionDraftEnd('');
    setSessionConflicts([]);
    setAllowSessionConflict(false);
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
      const feeRes = await fetchAllPages('/fee-records/');
      setLookups(current => ({ ...current, 'fee-records': feeRes }));
    } catch (e) { setError(e.message); }
  }

  async function reversePaymentRecord(tx) {
    if (!tx?.id || tx.reversed_at) return;
    const reason = await confirmDialog({
      title: `Reverse payment #PAY-${tx.id}`,
      message: `Reverse payment of ${formatINR(tx.amount)} and restore the student's fee balance?`,
      promptLabel: 'Reversal / refund reason',
      promptDefaultValue: 'Payment reversed / refunded',
      promptPlaceholder: 'Enter reason for reversal',
      confirmLabel: 'Reverse payment',
      tone: 'danger',
    });
    if (reason === null) return;
    setError('');
    await runLockedAction(async () => {
      try {
        await api(`/payments/${tx.id}/reverse/`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
        const [feeRows, payRows] = await Promise.all([
          fetchAllPages('/fee-records/', { force: true }),
          fetchAllPages('/payments/', { force: true }),
        ]);
        setLookups(current => ({ ...current, 'fee-records': feeRows }));
        setPaymentsItems(payRows);
        setItems(feeRows);
        notifyToast('Payment reversed', `Receipt #PAY-${tx.id} was marked reversed and fee balance updated.`);
      } catch (e) { setError(e.message); }
    });
  }

  async function openStudentModal({ student = null, enrollment = null, studentName = '' }) {
    setError('');
    setStudentExtras({ loading: true, statusHistory: [], scores: [], certificates: [] });
    try {
      const [allStudents, allEnrs] = await Promise.all([fetchAllPages('/students/'), fetchAllPages('/enrollments/')]);
      const resolvedStudent = student
        || allStudents.find(s => enrollment && s.id === enrollment.student)
        || allStudents.find(s => studentName && s.name.trim().toLowerCase() === studentName.trim().toLowerCase())
        || { id: enrollment?.student, name: enrollment?.student_name || studentName || 'Student', department_name: enrollment?.department_name };
      const studentEnrs = resolvedStudent?.id
        ? allEnrs.filter(e => e.student === resolvedStudent.id)
        : (enrollment ? [enrollment] : []);
      setSelectedStudentDetail({ student: resolvedStudent, enrollments: studentEnrs });
      if (resolvedStudent?.id) {
        const [histRes, scoreRes, certRes] = await Promise.all([
          fetchAllPages(`/status-history/?student=${resolvedStudent.id}`).catch(() => []),
          fetchAllPages(`/assessment-scores/?student=${resolvedStudent.id}`).catch(() => []),
          api(`/students/${resolvedStudent.id}/certificate-eligibility/`).catch(() => null),
        ]);
        setStudentExtras({
          loading: false,
          statusHistory: histRes || [],
          scores: scoreRes || [],
          certificates: certRes?.enrollments || [],
        });
      } else {
        setStudentExtras({ loading: false, statusHistory: [], scores: [], certificates: [] });
      }
    } catch (e) {
      setStudentExtras({ loading: false, statusHistory: [], scores: [], certificates: [] });
      setError(e.message);
    }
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
      if (sectionRef.current === 'Attendance' && Array.isArray(data?.attendance) && data.attendance.length > 0) {
        invalidateApiCache('/attendance/');
        syncAttendanceItems(data.attendance);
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
        const data = await fetchAllPages(`/${resource}/`);
        return [resource, data];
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
    setSessionDraftDate(ses?.date || indiaTodayIso());
    setSessionDraftStart(ses?.starts_at ? String(ses.starts_at).slice(0, 5) : '');
    setSessionDraftEnd(ses?.ends_at ? String(ses.ends_at).slice(0, 5) : '');
    setSessionConflicts([]);
    setAllowSessionConflict(false);
    setError('');
    setShowRecordForm(true);
    try {
      const data = await fetchAllPages('/batches/');
      setLookups(current => ({ ...current, batches: data }));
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
        if (isManager) {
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
          await api(editingPackage ? `/module-packages/${editingPackage.id}/` : '/module-packages/', {
            method: editingPackage ? 'PATCH' : 'POST',
            headers: !editingPackage && createIdempotencyKeyRef.current ? { 'X-Idempotency-Key': createIdempotencyKeyRef.current } : undefined,
            body: JSON.stringify(data),
          });
          createIdempotencyKeyRef.current = '';
          setShowRecordForm(false);
          setEditingPackage(null);
          const pkgRes = await fetchAllPages('/module-packages/', { force: true });
          setLookups(current => ({ ...current, 'module-packages': pkgRes }));
          notifyToast(editingPackage ? 'Package updated' : 'Package created', editingPackage ? 'Package details were saved.' : 'The module package was added to the course.');
        } catch (e) { setError(e.message); }
        return;
      } else if (formSection === 'Sessions') {
        data.batch = Number(data.batch);
        data.allow_conflict = Boolean(allowSessionConflict);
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
          const batchKey = createIdempotencyKeyRef.current || createIdempotencyKey();
          await Promise.all(newNames.map((name, index) => api('/modules/', { method: 'POST', headers: { 'X-Idempotency-Key': `${batchKey}-${index}` }, body: JSON.stringify({ course: data.course, name, position: start + index }) })));
          createIdempotencyKeyRef.current = '';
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
        const isUpdateRecord = Boolean(editing || editingCourseRecord || editingBatchRecord || editingSessionRecord || editingFee || editingPay);
        const resource = formSection === 'Sessions' ? 'sessions' : formSection === 'Batches' ? 'batches' : formSection === 'Payments' ? 'payments' : apiResources[section];
        await api(editing ? `/departments/${editingDepartment.id}/` : editingCourseRecord ? `/courses/${editingCourse.id}/` : editingBatchRecord ? `/batches/${editingBatch.id}/` : editingSessionRecord ? `/sessions/${editingSession.id}/` : editingFee ? `/fee-records/${editingFeeRecord.id}/` : editingPay ? `/payments/${editingPayment.id}/` : `/${resource}/`, { method: isUpdateRecord ? 'PATCH' : 'POST', headers: !isUpdateRecord && createIdempotencyKeyRef.current ? { 'X-Idempotency-Key': createIdempotencyKeyRef.current } : undefined, body: JSON.stringify(data) });
        if (!isUpdateRecord) createIdempotencyKeyRef.current = '';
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
            const sessionRes = await fetchAllPages('/sessions/', { force: true });
            setSessionsItems(sessionRes);
            if (data.batch && batchSessionsMap[String(data.batch)]) {
              await loadBatchSessions(data.batch);
            }
          } else {
            const batchRes = await fetchAllPages('/batches/', { force: true });
            setItems(batchRes);
          }
        } else if (section === 'Attendance') {
          const [attRows, batchRows, sesRows] = await Promise.all([
            fetchAllPages('/attendance/', { force: true }),
            fetchAllPages('/batches/', { force: true }),
            fetchAllPages('/sessions/', { force: true }),
          ]);
          setItems(attRows);
          setAttendanceBatches(batchRows);
          setAttendanceSessions(sesRows);
        } else if (formSection === 'Payments' || formSection === 'Fees') {
          const [feeRows, payRows] = await Promise.all([
            fetchAllPages('/fee-records/', { force: true }),
            fetchAllPages('/payments/', { force: true }),
          ]);
          setLookups(current => ({ ...current, 'fee-records': feeRows }));
          setPaymentsItems(payRows);
          setItems(feeRows);
        } else {
          const result = await fetchAllPages(`/${resource}/`, { force: true });
          setItems(result);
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
    setShowStaffForm(false);
    setEditingStaff(null);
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
        <ScrollTopButton />
    </main>
      </>
    );
  }

  if (!authenticated) return <><ConfirmDialogHost /><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><OfflineAppGate pwa={pwa} /><main className="login-screen"><PwaBanners pwa={pwa} />
    {authMode === 'login' && (
      <form className="login-card" onSubmit={login}>
        <div className="brand-mark login-brand-mark"><picture><source media="(max-width: 700px)" srcSet="/mit-mark-logo.webp" /><img src="/mit-header-logo.webp" alt="Milestone Institute of Technology" /></picture></div><p className="eyebrow">STUDENT MANAGEMENT PORTAL</p><h1>MIT-ERP</h1><p className="muted">Sign in to continue to your workspace.</p>
        {resetNotice && <div className="alert alert-success py-2 px-3 mt-3 mb-0" style={{ fontSize: 13 }}>{resetNotice}</div>}
        <label className="form-label mt-4" htmlFor="login-username">Username</label><input id="login-username" className="form-control" name="username" autoComplete="username" required />
        <label className="form-label mt-3" htmlFor="login-password">Password</label><input id="login-password" className="form-control" name="password" type="password" autoComplete="current-password" required />
        <button className="btn btn-primary w-100 mt-4" disabled={submitting}>{submitting ? 'Signing in...' : 'Sign in'}</button>
        <div className="d-flex justify-content-between align-items-center mt-3">
          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => { setResetNotice(''); setAuthMode('forgot'); }}>Forgot password?</button>
          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none text-muted" onClick={() => { setResetNotice(''); setAuthMode('confirmReset'); }}>Have a reset token?</button>
        </div>
        {pwa.canInstall && <button type="button" className="btn btn-outline-secondary w-100 mt-2 button-icon justify-content-center" onClick={() => pwa.promptInstall()}><AppIcon name="download" size={15} />Install MIT-ERP app</button>}
        <div className="login-theme-row">
          <span>Appearance</span>
          <ThemeSegmentedControl />
        </div>
      </form>
    )}
    {authMode === 'forgot' && (
      <form className="login-card" onSubmit={requestPasswordReset}>
        <div className="brand-mark login-brand-mark"><picture><source media="(max-width: 700px)" srcSet="/mit-mark-logo.webp" /><img src="/mit-header-logo.webp" alt="Milestone Institute of Technology" /></picture></div><p className="eyebrow">SELF-SERVICE RECOVERY</p><h1>Reset password</h1><p className="muted">Enter your username or registered email address to request a password reset link.</p>
        {resetNotice && <div className="alert alert-info py-2 px-3 mt-3 mb-0" style={{ fontSize: 13 }}>{resetNotice}</div>}
        <label className="form-label mt-4" htmlFor="forgot-identifier">Username or email</label><input id="forgot-identifier" className="form-control" name="identifier" placeholder="e.g. username or name@example.com" required />
        <button className="btn btn-primary w-100 mt-4" disabled={submitting}>{submitting ? 'Submitting...' : 'Send reset instructions'}</button>
        <div className="d-flex justify-content-between align-items-center mt-3">
          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setAuthMode('login')}>Back to sign in</button>
          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none text-muted" onClick={() => setAuthMode('confirmReset')}>Enter reset token</button>
        </div>
      </form>
    )}
    {authMode === 'confirmReset' && (
      <form className="login-card" onSubmit={confirmPasswordReset}>
        <div className="brand-mark login-brand-mark"><picture><source media="(max-width: 700px)" srcSet="/mit-mark-logo.webp" /><img src="/mit-header-logo.webp" alt="Milestone Institute of Technology" /></picture></div><p className="eyebrow">SET NEW PASSWORD</p><h1>Complete reset</h1><p className="muted">Enter your reset UID, token, and a strong new password.</p>
        <label className="form-label mt-3" htmlFor="reset-uid">UID</label><input id="reset-uid" className="form-control" name="uid" value={resetUid} onChange={e => setResetUid(e.target.value)} required />
        <label className="form-label mt-3" htmlFor="reset-token">Reset token</label><input id="reset-token" className="form-control" name="token" value={resetToken} onChange={e => setResetToken(e.target.value)} required />
        <label className="form-label mt-3" htmlFor="reset-new-pw">New password</label><input id="reset-new-pw" className="form-control" name="new_password" type="password" autoComplete="new-password" value={resetNewPw} onChange={e => setResetNewPw(e.target.value)} required />
        <PasswordStrengthChecklist password={resetNewPw} confirmPassword={resetConfirmPw} />
        <label className="form-label mt-3" htmlFor="reset-confirm-pw">Confirm new password</label><input id="reset-confirm-pw" className="form-control" name="confirm_password" type="password" autoComplete="new-password" value={resetConfirmPw} onChange={e => setResetConfirmPw(e.target.value)} required />
        <button className="btn btn-primary w-100 mt-4" disabled={submitting}>{submitting ? 'Updating...' : 'Update password'}</button>
        <div className="d-flex justify-content-between align-items-center mt-3">
          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setAuthMode('login')}>Back to sign in</button>
          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none text-muted" onClick={() => setAuthMode('forgot')}>Request new token</button>
        </div>
      </form>
    )}
  </main></>;

  return <><ConfirmDialogHost /><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><OfflineAppGate pwa={pwa} canContinueOffline={authenticated} /><PullToRefreshIndicator {...pullToRefresh} /><AppLockOverlay user={user} open={authenticated && appLocked} onUnlocked={() => setAppLocked(false)} onLogout={logout} /><div ref={shellRef} className="shell" style={{ '--sidebar-width': `${sidebarWidth}px` }}>
    <aside id="primary-sidebar" className={`sidebar ${mobileSidebarOpen ? 'mobile-open' : ''}`}><div className="side-brand"><img className="sidebar-logo" src="/mit-footer-logo.webp" alt="Milestone Institute of Technology" decoding="async" /><span className="mobile-mark-crop"><img src="/mit-footer-logo.webp" alt="MIT" decoding="async" /></span><div><strong>MIT-ERP</strong><small>Institute workspace</small></div></div>
      <nav>{visibleSections.map(name => <button key={name} className={`nav-item ${section === name ? 'selected' : ''}`} onMouseEnter={() => prefetchSectionChunk(name)} onFocus={() => prefetchSectionChunk(name)} onClick={() => navigateToSection(name)}><span className="nav-icon"><AppIcon name={name} /></span>{name}</button>)}</nav>
      <div className="side-footer"><span className={`online-dot ${pwa.isOffline ? 'is-offline' : ''}`} /> {pwa.isOffline ? 'Offline mode' : pwa.isStandalone ? 'Installed PWA' : 'Shared ERP workspace'}</div>
      <div className="sidebar-resize-handle" role="separator" tabIndex={0} aria-label="Resize sidebar" aria-orientation="vertical" aria-valuemin={SIDEBAR_MIN_WIDTH} aria-valuemax={SIDEBAR_MAX_WIDTH} aria-valuenow={Math.round(sidebarWidth)} onPointerDown={startSidebarResize} onPointerMove={moveSidebarResize} onPointerUp={finishSidebarResize} onPointerCancel={finishSidebarResize} onKeyDown={resizeSidebarWithKeyboard} />
    </aside>
    {mobileSidebarOpen && <button type="button" className="mobile-sidebar-backdrop" aria-label="Close navigation menu" onClick={() => setMobileSidebarOpen(false)} />}
    <main className="main"><header className="topbar"><div className="topbar-heading"><button type="button" className="mobile-menu-button" aria-label={mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileSidebarOpen} aria-controls="primary-sidebar" onClick={() => setMobileSidebarOpen(open => !open)}><span /><span /><span /></button><div className="topbar-title-block"><span className="eyebrow">MILESTONE INSTITUTE OF TECHNOLOGY</span><nav className="crumb" aria-label="Breadcrumb"><button type="button" className="crumb-link" onClick={() => navigateToSection('Overview')}>Workspace</button><span className="crumb-sep" aria-hidden="true">/</span><span className="crumb-current">{routeNotFound ? '404 Not found' : section}</span></nav></div></div>
      <div className="user-menu">
        <button
          type="button"
          className="header-cmd-btn"
          onClick={() => setCommandPaletteOpen(true)}
          aria-label="Open quick command palette"
          title="Search or jump to any page"
        >
          <span className="header-cmd-left"><AppIcon name="search" size={14} /><span className="header-cmd-label">Search or jump...</span></span>
        </button>
        {pwa.push?.supported && pwa.push?.enabledOnServer && (
          <button
            type="button"
            className={`header-cred-btn button-icon ${pwa.push.subscribed ? 'active' : ''}`}
            disabled={pwa.push.busy}
            onClick={async () => {
              if (pwa.push.subscribed) {
                navigateToSection('My Profile');
                return;
              }
              const res = await pwa.enablePushNotifications();
              if (res?.ok) notifyToast('Push notifications enabled', 'You will receive alerts for notices, leaves & tasks.');
              else if (res?.message) setError(res.message);
            }}
            title={pwa.push.subscribed ? 'Push notifications active (manage in My Profile)' : 'Enable browser/PWA push notifications'}
          >
            <AppIcon name="bell" size={15} />
            <span className="header-cred-label">{pwa.push.subscribed ? 'Alerts on' : 'Alerts'}</span>
          </button>
        )}
        {pwa.canInstall && (
          <button
            type="button"
            className="header-install-btn button-icon"
            onClick={() => pwa.promptInstall()}
            title="Install MIT-ERP as an app"
          >
            <AppIcon name="download" size={15} />
            <span className="header-install-label">Install app</span>
          </button>
        )}
        {isManager && issuedCredentials.length > 0 && (
          <button
            type="button"
            className={`header-cred-btn button-icon ${section === 'Account Credentials' ? 'active' : ''}`}
            onClick={() => navigateToSection('Account Credentials')}
            title="View issued account credentials"
          >
            <AppIcon name="key" size={15} />
            <span className="header-cred-label">Credentials</span>
            <span className="header-cred-count">{issuedCredentials.length}</span>
          </button>
        )}
        <ThemeMenuButton />
        <span className="user-menu-divider" aria-hidden="true" />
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
    ) : (<div key={section} className="page-stage"><div className="page-title"><div className="page-title-main"><span className="page-title-icon" aria-hidden="true"><AppIcon name={section === 'My Profile' ? 'user' : section} size={20} /></span><div className="page-title-copy"><p className="eyebrow">{section === 'Overview' ? 'YOUR INSTITUTE AT A GLANCE' : section === 'My Profile' ? 'YOUR ACCOUNT' : 'MANAGE RECORDS'}</p><h1>{section}</h1><p className="muted">{section === 'Overview' ? 'A clear view of students, programs, and daily operations.' : section === 'Account Credentials' ? 'Review student, faculty, and staff login details from this session.' : section === 'My Profile' ? 'View your account and profile information.' : `Browse ${section.toLowerCase()} available to your account.`}</p></div></div>
      {section === 'Students' && isManager && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className={`btn button-icon ${studentStatusFilter === 'ARCHIVED' ? 'btn-outline-secondary' : 'btn-outline-primary'}`} onClick={() => { const nextStatus = studentStatusFilter === 'ARCHIVED' ? 'ALL' : 'ARCHIVED'; setItems([]); setStudentsViewMode('directory'); setStudentStatusFilter(nextStatus); pushNavHistory({ section: 'Students', studentsViewMode: 'directory', studentStatusFilter: nextStatus }); }}><AppIcon name={studentStatusFilter === 'ARCHIVED' ? 'Students' : 'archive'} size={15} />{studentStatusFilter === 'ARCHIVED' ? 'View all students' : 'View archived'}</button><button className="btn btn-primary button-icon" onClick={() => openStudentForm()}><AppIcon name="plus" size={15} />Add student</button></div>}
      {section === 'Managing Staff' && isAdmin && <button className="btn btn-primary button-icon" onClick={() => openStaffForm()}><AppIcon name="plus" size={15} />Add staff member</button>}
      {section === 'Faculty' && isManager && <button className="btn btn-primary button-icon" onClick={() => openFacultyForm()}><AppIcon name="plus" size={15} />Add faculty</button>}
      {section === 'Modules' && isManager && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className="btn btn-outline-primary button-icon" onClick={() => { setModuleFormMode('package'); openRecordForm(); }}><AppIcon name="Module packages" size={15} />Add package</button><button className="btn btn-primary button-icon" onClick={() => { setModuleFormMode('modules'); openRecordForm(); }}><AppIcon name="plus" size={15} />Add modules</button></div>}
      {['Courses', 'Departments'].includes(section) && isManager && <button className="btn btn-primary button-icon" onClick={openRecordForm}><AppIcon name="plus" size={15} />Add {recordLabel}</button>}
      {['Batches & Sessions'].includes(section) && ['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role) && <div className="d-flex gap-2 flex-wrap page-action-bar"><button className="btn btn-outline-primary button-icon" onClick={() => openRecordForm('session')}><AppIcon name="Sessions" size={15} />Add session</button><button className="btn btn-primary button-icon" onClick={() => openRecordForm('batch')}><AppIcon name="plus" size={15} />Add batch</button></div>}
      {section === 'Fees' && feesViewMode === 'transactions' && isManager && <button className="btn btn-primary button-icon" onClick={() => openRecordForm('payment')}><AppIcon name="wallet" size={15} />Add payment</button>}
    </div>
    {section === 'My Profile' ? <Suspense fallback={<RecordsSkeleton />}><ProfilePage user={user} onSave={saveProfile} saving={profileSaving} onLogout={logout} /><AppearanceSettings /><PushNotificationSettings pwa={pwa} user={user} notifyToast={notifyToast} /><AppLockSettings user={user} notifyToast={notifyToast} onLockNow={() => setAppLocked(true)} />{['STUDENT', 'FACULTY', 'STAFF'].includes(user?.role) && <CredentialsSettings user={user} onSave={saveCredentials} saving={credentialSaving} />}</Suspense> : section === 'Overview' ? <Suspense fallback={<RecordsSkeleton />}><OverviewDashboard user={user} data={overviewData} visibleSections={visibleSections} pwa={pwa} onNavigate={navigateToSection} onAddStudent={() => openStudentForm()} onSelectSession={openSessionModal} /></Suspense>
      : section === 'Account Credentials' && isManager ? <Suspense fallback={<RecordsSkeleton />}><CredentialsPage credentials={issuedCredentials} onClear={clearCredentials} /></Suspense>
      : (() => {
        const recordsBadgeText = section === 'Students' && studentStatusFilter !== 'ARCHIVED' && studentsViewMode === 'enrollments' ? `${studentEnrollments.length} RECORD${studentEnrollments.length === 1 ? '' : 'S'}` : section === 'Students' && studentStatusFilter !== 'ARCHIVED' && studentsViewMode === 'enquiries' ? `${enquiriesItems.length} LEAD${enquiriesItems.length === 1 ? '' : 'S'}` : section === 'Faculty' && facultyViewMode === 'operations' ? `${facultyTasks.length + facultyReports.length} ITEMS` : section === 'Courses' && coursesViewMode === 'syllabus' ? `${syllabusTopics.length} TOPICS` : section === 'Courses' && coursesViewMode === 'assessments' ? `${courseAssessments.length} EXAMS` : section === 'Attendance' && effectiveAttendanceView === 'leave' ? `${leaveRequests.length} REQUEST${leaveRequests.length === 1 ? '' : 'S'}` : section === 'Batches & Sessions' && batchesViewMode === 'sessions' ? `${sessionsItems.length} RECORD${sessionsItems.length === 1 ? '' : 'S'}` : section === 'Fees' && feesViewMode === 'transactions' ? `${paymentsItems.length} RECORD${paymentsItems.length === 1 ? '' : 'S'}` : section === 'Audit Logs' && auditPager.count ? `${auditPager.count} LOGS` : `${items.length} RECORD${items.length === 1 ? '' : 'S'}`;
        return <section className="panel records-panel"><div className="table-toolbar"><div><div className="table-toolbar-title-row"><h3>{section === 'Modules' ? 'Course modules & packages' : section === 'Notices & Events' ? 'Institute notices & events' : section === 'Courses' ? (coursesViewMode === 'syllabus' ? 'Course syllabus tracker' : coursesViewMode === 'assessments' ? 'Exams, assessments & grading' : 'Courses directory') : section === 'Faculty' ? (facultyViewMode === 'operations' ? 'Faculty tasks & reports' : 'Faculty directory') : section === 'Fees' ? (feesViewMode === 'transactions' ? 'Payment transactions' : 'Fees by department & student') : section === 'Audit Logs' ? 'System audit & access logs' : section === 'Managing Staff' ? 'Managing staff directory' : section === 'Students' ? (studentStatusFilter === 'ARCHIVED' ? 'Archived students' : studentsViewMode === 'enrollments' ? 'Enrollments by department' : studentsViewMode === 'enquiries' ? 'Pre-admission enquiries & leads' : 'Students directory') : section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'Sessions by department & batch' : 'Batches by department') : section === 'Attendance' ? (effectiveAttendanceView === 'leave' ? 'Student & faculty leave requests' : effectiveAttendanceView === 'calendar' ? 'Attendance calendar by batch' : 'Batch attendance registers') : `${section} directory`}</h3><span className="panel-badge table-toolbar-badge-mobile">{recordsBadgeText}</span></div><p>{section === 'Audit Logs' ? 'Your activity separated from managing staff, faculty, student, and system access logs' : section === 'Notices & Events' ? 'Broadcast announcements, exam schedules, workshops, and institute holidays' : section === 'Courses' && coursesViewMode === 'syllabus' ? 'Track module syllabus topics and batch completion progress' : section === 'Courses' && coursesViewMode === 'assessments' ? 'Schedule exams, record student marks, and check certificate eligibility' : section === 'Faculty' && facultyViewMode === 'operations' ? 'Assign faculty operational tasks and review weekly / monthly reports' : section === 'Managing Staff' ? 'Operational staff with full admission, batch, fee & directory access (no Audit Logs)' : section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived profiles and reserved admission numbers' : section === 'Students' && studentsViewMode === 'enquiries' ? 'Track counselling leads, schedule follow-ups, and admit into student records' : section === 'Fees' && feesViewMode === 'transactions' ? 'Chronological receipt ledger grouped by date · Print receipts or reverse entries' : section === 'Fees' ? 'Grouped department-wise, student-wise, and course-wise · Syncs automatically with student fees and payments' : section === 'Students' && studentsViewMode === 'enrollments' ? (user?.role === 'STUDENT' ? 'Your course enrollments · Inform your admin to enroll in a new course' : 'Student course enrollments grouped department-wise') : section === 'Attendance' && effectiveAttendanceView === 'leave' ? 'Submit and review absence or leave requests with automatic attendance sync' : section === 'Attendance' && effectiveAttendanceView === 'calendar' ? 'Monthly calendar showing batches and student attendance on session dates' : section === 'Attendance' ? 'Grouped department-wise and batch-wise with each student’s attendance' : section === 'Modules' ? 'Courses with their included modules and fixed packages' : section === 'Batches & Sessions' ? (batchesViewMode === 'sessions' ? 'Grouped department-wise and batch-wise' : 'Grouped department-wise (expand sessions or click any batch for details)') : 'Records visible to your role'}</p></div><div className="table-toolbar-controls d-flex align-items-center gap-2 flex-wrap">{section === 'Students' && studentStatusFilter !== 'ARCHIVED' && <AnimatedTabs ariaLabel="Students view" value={studentsViewMode} onChange={v => { setStudentsViewMode(v); pushNavHistory({ studentsViewMode: v }); }} tabs={isManager ? [{ value: 'directory', label: 'Directory', icon: 'Students' }, { value: 'enrollments', label: 'By enrollment', icon: 'Enrollments' }, { value: 'enquiries', label: `Enquiries (${enquiriesItems.length})`, icon: 'mail' }] : [{ value: 'directory', label: 'Directory', icon: 'Students' }, { value: 'enrollments', label: 'By enrollment', icon: 'Enrollments' }]} />}{section === 'Faculty' && <AnimatedTabs ariaLabel="Faculty view" value={facultyViewMode} onChange={v => { setFacultyViewMode(v); pushNavHistory({ facultyViewMode: v }); }} tabs={[{ value: 'directory', label: 'Directory', icon: 'Faculty' }, { value: 'operations', label: 'Tasks & Reports', icon: 'calendar' }]} />}{section === 'Courses' && <AnimatedTabs ariaLabel="Courses view" value={coursesViewMode} onChange={v => { setCoursesViewMode(v); pushNavHistory({ coursesViewMode: v }); }} tabs={[{ value: 'courses', label: 'Courses', icon: 'Courses' }, { value: 'syllabus', label: 'Syllabus tracker', icon: 'Modules' }, { value: 'assessments', label: 'Exams & Marks', icon: 'award' }]} />}{section === 'Batches & Sessions' && <AnimatedTabs ariaLabel="Batches and sessions view" value={batchesViewMode} onChange={v => { setBatchesViewMode(v); pushNavHistory({ batchesViewMode: v }); }} tabs={[{ value: 'batches', label: 'By batch', icon: 'Batches' }, { value: 'sessions', label: 'All sessions', icon: 'Sessions' }]} />}{section === 'Attendance' && <AnimatedTabs ariaLabel="Attendance view" value={effectiveAttendanceView} onChange={v => { setAttendanceView(v); pushNavHistory({ attendanceView: v }); }} tabs={[{ value: 'calendar', label: 'Calendar', icon: 'calendar' }, { value: 'table', label: 'Table', icon: 'table' }, { value: 'leave', label: 'Leave requests', icon: 'mail' }]} />}{section === 'Fees' && <AnimatedTabs ariaLabel="Fees view" value={feesViewMode} onChange={v => { setFeesViewMode(v); pushNavHistory({ feesViewMode: v }); }} tabs={[{ value: 'fees', label: 'By student', icon: 'Fees' }, { value: 'transactions', label: 'All transactions', icon: 'receipt' }]} />}<span className="panel-badge table-toolbar-badge-desktop">{recordsBadgeText}</span></div></div>{loading ? <RecordsSkeleton /> : <Suspense fallback={<RecordsSkeleton />}>{section === 'Audit Logs' ? <AuditLogsView items={items} onRefresh={() => loadAuditPage(auditPager.page, { force: true })} serverPagination={{ page: auditPager.page, count: auditPager.count, pageSize: 50, loading: auditPager.loading, onPageChange: p => loadAuditPage(p) }} /> : section === 'Notices & Events' ? <AnnouncementsView items={items} batches={announcementsBatches} isManager={isManager} userRole={user?.role} notifyToast={notifyToast} onRefresh={async () => { const fresh = await fetchAllPages('/announcements/', { force: true }); setItems(fresh); }} /> : section === 'Modules' ? <CourseModulesView modules={items} packages={lookups['module-packages']} courses={lookups.courses} isAdmin={isManager} onEditModule={editModule} onDeleteModule={row => deleteRecord('Modules', row)} onEditPackage={editPackage} onDeletePackage={deleteModulePackage} /> : section === 'Students' && studentStatusFilter !== 'ARCHIVED' && studentsViewMode === 'enquiries' && isManager ? <div key="stu-enq-mode" className="ses-tab-panel"><EnquiriesView items={enquiriesItems} departments={lookups.departments} courses={lookups.courses} notifyToast={notifyToast} onRefresh={async () => { const fresh = await fetchAllPages('/enquiries/', { force: true }); setEnquiriesItems(fresh); }} onConvertToStudent={enq => openStudentForm(null, { enquiry: enq })} /></div> : section === 'Students' && studentStatusFilter !== 'ARCHIVED' && studentsViewMode === 'enrollments' ? (studentEnrollments.length === 0 ? <div key="stu-enr-empty" className="empty-state ses-tab-panel"><span className="empty-state-icon"><AppIcon name="Enrollments" size={22} /></span><strong>No enrollments yet</strong><small>{user?.role === 'STUDENT' ? 'Inform your admin when you want to enroll in a course.' : 'Add a student with a course or enroll an existing student to see enrollments here.'}</small></div> : <div key="stu-enr-mode" className="ses-tab-panel"><EnrollmentsView items={studentEnrollments} canViewFees={canViewFees} onSelectEnrollment={enr => openStudentModal({ enrollment: enr })} /></div>) : section === 'Faculty' && facultyViewMode === 'operations' ? <div key="fac-ops-mode" className="ses-tab-panel"><FacultyOpsView tasks={facultyTasks} reports={facultyReports} facultyList={items} batches={facultyOpsBatches} isManager={isManager} userRole={user?.role} notifyToast={notifyToast} onRefresh={async () => { const [t, r] = await Promise.all([fetchAllPages('/faculty-tasks/', { force: true }), fetchAllPages('/faculty-reports/', { force: true })]); setFacultyTasks(t); setFacultyReports(r); }} /></div> : section === 'Courses' && coursesViewMode === 'syllabus' ? <div key="crs-syl-mode" className="ses-tab-panel"><CourseSyllabusView courses={items} topics={syllabusTopics} progress={syllabusProgress} batches={courseBatches} canEditProgress={['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role)} isManager={isManager} notifyToast={notifyToast} onRefresh={async () => { const [t, p] = await Promise.all([fetchAllPages('/syllabus-topics/', { force: true }), fetchAllPages('/syllabus-progress/', { force: true })]); setSyllabusTopics(t); setSyllabusProgress(p); }} /></div> : section === 'Courses' && coursesViewMode === 'assessments' ? <div key="crs-exam-mode" className="ses-tab-panel"><ExamsAssessmentsView courses={items} modules={courseModulesLookup} batches={courseBatches} students={courseStudentsLookup} assessments={courseAssessments} scores={courseScores} canManage={['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role)} notifyToast={notifyToast} onRefresh={async () => { const [a, s] = await Promise.all([fetchAllPages('/assessments/', { force: true }), fetchAllPages('/assessment-scores/', { force: true })]); setCourseAssessments(a); setCourseScores(s); }} /></div> : section === 'Fees' ? (feesViewMode === 'transactions' ? <div key="fees-tx-mode" className="ses-tab-panel"><TransactionsView items={paymentsItems} feeRecords={items} enrollments={feeEnrollments} batches={feeBatches} isAdmin={isManager} onEditPayment={editPaymentRecord} onDeletePayment={tx => deleteRecord('Payments', tx)} onReversePayment={reversePaymentRecord} /></div> : <div key="fees-hier-mode" className="ses-tab-panel"><FeesView items={items} enrollments={feeEnrollments} batches={feeBatches} isAdmin={isManager} onEditFee={editFeeRecord} onEditPayment={editPaymentRecord} onDeletePayment={tx => deleteRecord('Payments', tx)} onSelectStudent={stu => openStudentModal({ student: stu.studentId ? { id: stu.studentId, name: stu.name, department_name: stu.departmentName } : null, studentName: stu.name })} /></div>) : section === 'Batches & Sessions' && batchesViewMode === 'sessions' ? (sessionsItems.length === 0 ? <div key="sessions-empty" className="empty-state ses-tab-panel"><span className="empty-state-icon"><AppIcon name="Sessions" size={22} /></span><strong>No sessions yet</strong><small>Schedule a class session for any batch to see it here.</small></div> : <div key="sessions-mode" className="ses-tab-panel"><SessionsView items={sessionsItems} canManage={['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role)} onSelectSession={openSessionModal} onEditSession={editSession} onDeleteSession={row => deleteRecord('Sessions', row)} batchFilter={sessionBatchFilter} onBatchFilterChange={setSessionBatchFilter} /></div>) : section === 'Attendance' && effectiveAttendanceView === 'leave' ? <div key="att-leave" className="ses-tab-panel"><LeaveRequestsView items={leaveRequests} batches={attendanceBatches} userRole={user?.role} notifyToast={notifyToast} onRefresh={async () => { const [l, a] = await Promise.all([fetchAllPages('/leave-requests/', { force: true }), fetchAllPages('/attendance/', { force: true })]); setLeaveRequests(l); setItems(a); }} /></div> : section === 'Attendance' && (items.length > 0 || attendanceBatches.length > 0 || attendanceSessions.length > 0) ? (effectiveAttendanceView === 'calendar' ? <div key="att-cal" className="ses-tab-panel"><AttendanceCalendar items={items} batches={attendanceBatches} sessions={attendanceSessions} userRole={user?.role} updatingId={updatingAttendanceId} onUpdateStatus={updateAttendanceStatus} onEditSession={editSession} onSelectSession={openSessionModal} selectedSessionDetail={selectedSessionDetail} savingSessionFaculty={savingSessionFaculty} onSaveFacultyStatus={saveSessionFacultyStatus} onClearSessionDetail={() => { setSelectedSessionDetail(null); setSessionFocusTarget(null); }} sessionFocusTarget={sessionFocusTarget} /></div> : <div key="att-tbl" className="ses-tab-panel"><AttendanceTableView items={items} batches={attendanceBatches} userRole={user?.role} onSelectSession={openSessionModal} /></div>) : items.length === 0 ? <div className="empty-state"><span className="empty-state-icon"><AppIcon name="inbox" size={22} /></span><strong>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'No archived students' : 'No records to show yet'}</strong><small>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived student profiles will appear here, and their admission numbers remain reserved.' : 'Records will appear here when they are added.'}</small>{section === 'Students' && studentStatusFilter !== 'ARCHIVED' && isManager ? <button type="button" className="btn btn-sm btn-primary button-icon mt-2" onClick={() => openStudentForm()}><AppIcon name="plus" size={14} />Add student</button> : section === 'Faculty' && isManager ? <button type="button" className="btn btn-sm btn-primary button-icon mt-2" onClick={() => openFacultyForm()}><AppIcon name="plus" size={14} />Add faculty</button> : section === 'Managing Staff' && isAdmin ? <button type="button" className="btn btn-sm btn-primary button-icon mt-2" onClick={() => openStaffForm()}><AppIcon name="plus" size={14} />Add staff member</button> : ['Courses', 'Departments', 'Modules'].includes(section) && isManager ? <button type="button" className="btn btn-sm btn-primary button-icon mt-2" onClick={() => openRecordForm()}><AppIcon name="plus" size={14} />Add {recordLabel}</button> : section === 'Batches & Sessions' && ['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role) ? <button type="button" className="btn btn-sm btn-primary button-icon mt-2" onClick={() => openRecordForm('batch')}><AppIcon name="plus" size={14} />Add batch</button> : null}</div> : section === 'Departments' ? <DepartmentsView items={items} isAdmin={isManager} onEdit={row => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }} onToggleActive={setDepartmentActive} onDelete={row => deleteRecord('Departments', row)} /> : section === 'Managing Staff' ? <ManagingStaffView items={items} onIssueCredentials={row => issueCredentials('Managing Staff', row)} onEditStaff={openStaffForm} onToggleActive={setStaffActive} onDeleteStaff={row => deleteRecord('Managing Staff', row)} onAddStaff={isAdmin ? () => openStaffForm() : undefined} /> : section === 'Students' ? <div key="stu-dir-mode" className="ses-tab-panel"><StudentsView items={items} isAdmin={isManager} isArchivedView={studentStatusFilter === 'ARCHIVED'} onSelectStudent={row => openStudentModal({ student: row })} onIssueCredentials={row => issueCredentials('Students', row)} onEditStudent={openStudentForm} onDeleteStudent={row => deleteRecord('Students', row)} onRestoreStudent={restoreStudent} onAddStudent={isManager ? () => openStudentForm() : undefined} onBulkArchive={isManager ? bulkArchiveStudents : undefined} /></div> : section === 'Faculty' ? <FacultyView items={items} isAdmin={isManager} onIssueCredentials={row => issueCredentials('Faculty', row)} onEditFaculty={openFacultyForm} onToggleActive={setFacultyActive} onDeleteFaculty={row => deleteRecord('Faculty', row)} onAddFaculty={isManager ? () => openFacultyForm() : undefined} /> : section === 'Courses' ? <CoursesView items={items} isAdmin={isManager} onEditCourse={editCourse} onDeleteCourse={row => deleteRecord('Courses', row)} /> : section === 'Batches & Sessions' ? <div key="batches-mode" className="ses-tab-panel"><BatchesView items={items} allSessions={sessionsItems} batchSessionsMap={batchSessionsMap} onToggleBatchSessions={loadBatchSessions} onAddSessionForBatch={batchId => openRecordForm('session', batchId)} onSelectSession={openSessionModal} onEditSession={editSession} onDeleteSession={row => deleteRecord('Sessions', row)} canManageSessions={['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role)} onSelectBatch={setSelectedBatch} canEdit={['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role)} canDelete={isManager} onEditBatch={editBatch} onDeleteBatch={row => deleteRecord('Batches', row)} /></div> : <div className="table-responsive"><table className="table align-middle"><thead><tr>{(section === 'Fees' ? ['student_name','course_name','base_fee','discount_amount','discount_reason','total_fee','total_paid','balance','status','due_date'] : Object.keys(items[0]).filter(k => !['id','user','schedule','course','package','department','faculty','faculty_names','students'].includes(k) && !(k === 'student' && 'student_name' in items[0]) && !(k === 'module' && 'module_name' in items[0])).slice(0,5)).map(k => <th key={k}>{k.replaceAll('_',' ')}</th>)}{['Faculty','Students','Departments','Courses','Modules','Fees','Payments'].includes(section) && isManager && <th>Actions</th>}</tr></thead><tbody>{items.map((row,i)=><tr key={row.id || i} className={section === 'Batches' || section === 'Students' ? 'batch-clickable-row' : undefined} {...cardActionProps(section === 'Batches' || section === 'Students', false, section === 'Batches' ? () => setSelectedBatch(row) : () => setSelectedStudentDetail(row), section === 'Batches' ? 'Click to view batch details' : 'Click to view student details')}>{(section === 'Fees' ? ['student_name','course_name','base_fee','discount_amount','discount_reason','total_fee','total_paid','balance','status','due_date'].map(k => [k, row[k]]) : Object.entries(row).filter(([k])=>!['id','user','schedule','course','package','department','faculty','faculty_names','students'].includes(k) && !(k === 'student' && 'student_name' in row) && !(k === 'module' && 'module_name' in row)).slice(0,5)).map(([k,v])=>{ if (section === 'Fees' && ['base_fee','discount_amount','total_fee','total_paid','balance'].includes(k)) { return <td key={k}>{k === 'discount_amount' && Number(v || 0) > 0 ? <span className="text-success fw-semibold">-{formatINR(v)}</span> : formatINR(v)}</td>; } if (section === 'Faculty' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-xs avatar-faculty">{String(v)[0]?.toUpperCase() || 'F'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="FACULTY" /></div></td>; } if (section === 'Students' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-xs avatar-student">{String(v)[0]?.toUpperCase() || 'S'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="STUDENT" /></div></td>; } if (section === 'Batches' && k === 'name') { return <td key={k}><strong className="text-primary">{formatRecordValue(k, v)}</strong></td>; } if (k === 'modules' && Array.isArray(v)) { return <td key={k}>{v.length ? <div className="d-flex flex-wrap gap-1">{v.map((m, idx) => <span key={m.id || idx} className={`mod-assign-pill ${m.batch_name ? 'is-assigned' : 'is-unassigned'}`} title={m.batch_name ? `Assigned to batch: ${m.batch_name}` : 'Not assigned to any batch yet'}>{m.batch_name ? <><b>&#10003;</b> {m.module_name || m.name || m} <small>· Batch: {m.batch_name}</small></> : <>{m.module_name || m.name || m} <small>· Unassigned</small></>}</span>)}</div> : '-'}</td>; } if (k === 'students' && Array.isArray(v)) { return <td key={k}>{v.length ? <div className="d-flex flex-wrap gap-1">{v.map((name, idx) => <span key={idx} className="badge text-bg-light border text-dark">{name}</span>)}</div> : <small className="muted">No students yet</small>}</td>; } return <td key={k}>{v == null || v === '' ? '-' : Array.isArray(v) ? (v.length ? v.map(x => x?.name || x?.module_name || x).join(', ') : '-') : typeof v === 'object' ? (v.name || v.label || JSON.stringify(v)) : formatRecordValue(k,v)}</td>; })}{['Faculty','Students','Departments','Courses','Modules','Fees','Payments'].includes(section) && isManager && <td className="faculty-actions" onClick={e => e.stopPropagation()}>{section === 'Fees' && <button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editFeeRecord(row)}><AppIcon name="edit" size={14} />Edit / Discount</button>}{section === 'Payments' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editPaymentRecord(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Faculty' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openFacultyForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setFacultyActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Courses' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editCourse(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Modules' && <button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button>}{section === 'Departments' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setDepartmentActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Faculty' && <button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button>}{section === 'Students' && row.status === 'ARCHIVED' && <button className="btn btn-sm btn-outline-primary" onClick={() => restoreStudent(row)}>Return to main list</button>}{section === 'Students' && row.status !== 'ARCHIVED' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openStudentForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="archive" size={14} />Archive</button></>}</td>}</tr>)}</tbody></table></div>}</Suspense>}</section>;
      })()}
    </div>)}</div>
    {showFacultyForm && <SwipeModalBackdrop onClose={() => { setShowFacultyForm(false); setEditingFaculty(null); }}><form className="create-card" role="dialog" aria-modal="true" aria-labelledby="faculty-form-title" onSubmit={saveFaculty}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">FACULTY DIRECTORY</p><h2 id="faculty-form-title">{editingFaculty ? 'Edit faculty profile' : 'Add faculty'}</h2><p className="muted">Manage faculty contact and department details.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}><AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span></button></div><label className="form-label mt-3" htmlFor="faculty-name">Faculty name</label><input id="faculty-name" className="form-control" name="name" defaultValue={editingFaculty?.name || ''} required/><label className="form-label mt-3" htmlFor="faculty-email">Email</label><input id="faculty-email" className="form-control" name="email" type="email" defaultValue={editingFaculty?.email || ''}/><label className="form-label mt-3" htmlFor="faculty-mobile">Mobile</label><input id="faculty-mobile" className="form-control" name="mobile" defaultValue={editingFaculty?.mobile || ''}/><label className="form-label mt-3" htmlFor="faculty-dept">Department</label><DepartmentSelect id="faculty-dept" value={editingFaculty?.department} options={lookups.departments.map(item => item.name)}/><label className="form-label mt-3" htmlFor="faculty-active">Profile status</label><ThemedSelect id="faculty-active" className="form-select" name="is_active" defaultValue={editingFaculty?.is_active === false ? 'false' : 'true'}><option value="true">Active</option><option value="false">Inactive</option></ThemedSelect><div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }} disabled={submitting}>Cancel</button><button className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : editingFaculty ? 'Save changes' : 'Create faculty profile'}</button></div></form></SwipeModalBackdrop>}
    {showStaffForm && <SwipeModalBackdrop onClose={() => { setShowStaffForm(false); setEditingStaff(null); }}><form key={editingStaff?.id || 'new-staff'} className="create-card" role="dialog" aria-modal="true" aria-labelledby="staff-form-title" onSubmit={saveStaff}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">MANAGING STAFF DIRECTORY</p><h2 id="staff-form-title">{editingStaff ? 'Edit managing staff' : 'Add managing staff'}</h2><p className="muted">Managing staff get full operational permissions (admissions, events, discounts, batches &amp; fees) without Audit Logs access.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={() => { setShowStaffForm(false); setEditingStaff(null); }}><AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span></button></div><label className="form-label mt-3" htmlFor="staff-name">Full name</label><input id="staff-name" className="form-control" name="name" defaultValue={editingStaff?.name || ''} required/><label className="form-label mt-3" htmlFor="staff-designations">Responsibility / designation</label><ThemedSelect id="staff-designations" className="form-select" name="designations" multiple required value={staffDesignations} onChange={e => setStaffDesignations(Array.from(e.target.selectedOptions || [], opt => opt.value))}>{Array.from(new Set(['Admissions Manager', 'Fees & Discounts', 'Student Support', 'Operations Coordinator', 'Events & News', ...staffDesignations])).map(preset => <option key={preset} value={preset}>{preset}</option>)}</ThemedSelect>{staffDesignations.length > 0 && <div className="d-flex flex-wrap gap-1 mt-2">{staffDesignations.map(preset => <span key={preset} className="cm-subpill">{preset}</span>)}</div>}<div className="row g-2"><div className="col-sm-6"><label className="form-label mt-3" htmlFor="staff-email">Email</label><input id="staff-email" className="form-control" name="email" type="email" defaultValue={editingStaff?.email || ''}/></div><div className="col-sm-6"><label className="form-label mt-3" htmlFor="staff-mobile">Mobile</label><input id="staff-mobile" className="form-control" name="mobile" defaultValue={editingStaff?.mobile || ''}/></div></div><label className="form-label mt-3" htmlFor="staff-active">Profile status</label><ThemedSelect id="staff-active" className="form-select" name="is_active" defaultValue={editingStaff?.is_active === false ? 'false' : 'true'}><option value="true">Active</option><option value="false">Inactive</option></ThemedSelect><div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowStaffForm(false); setEditingStaff(null); }} disabled={submitting}>Cancel</button><button className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : editingStaff ? 'Save changes' : 'Create staff profile'}</button></div></form></SwipeModalBackdrop>}
    {showRecordForm && <SwipeModalBackdrop onClose={() => { setShowRecordForm(false); setRecordFormKind(null); setEditingPayment(null); }}><form className="create-card create-card-scroll" role="dialog" aria-modal="true" aria-labelledby="record-form-title" onSubmit={createRecord}>
      <div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ACADEMIC RECORDS</p><h2 id="record-form-title">{editingDepartment ? 'Edit department' : editingCourse ? 'Edit course' : editingModule ? 'Edit module' : editingPackage ? 'Edit package' : editingBatch ? 'Edit batch' : editingSession ? 'Edit session' : editingFeeRecord ? 'Edit fee & discount' : editingPayment ? 'Edit payment' : section === 'Modules' && moduleFormMode === 'package' ? 'Add module package' : `Add ${recordLabel}`}</h2><p className="muted">Enter the details to {editingDepartment || editingCourse || editingModule || editingPackage || editingBatch || editingSession || editingFeeRecord || editingPayment ? 'update' : 'add'} this record.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={() => { setShowRecordForm(false); setRecordFormKind(null); setEditingPayment(null); setEditingDepartment(null); setEditingCourse(null); setEditingModule(null); setEditingPackage(null); setEditingBatch(null); setEditingSession(null); setEditingFeeRecord(null); }}><AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span></button></div>
      {section === 'Modules' && moduleFormMode === 'package' && (() => {
        const selectedCourseSet = new Set(packageFormCourses.map(String));
        const selectedCourseObjs = lookups.courses.filter(c => selectedCourseSet.has(String(c.id)));
        const defaultFeeTotal = selectedCourseObjs.reduce((acc, c) => acc + Number(c.standard_fee || 0), 0);
        const availableModules = lookups.modules.length ? lookups.modules : items;
        const courseModules = selectedCourseSet.size
          ? availableModules.filter(item => selectedCourseSet.has(String(item.course)))
          : [];
        return <React.Fragment key={editingPackage?.id || 'new-pkg'}>
          <label className="form-label mt-3" htmlFor="pkg-courses">Courses</label>
          <ThemedSelect
            id="pkg-courses"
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
          <label className="form-label mt-3" htmlFor="pkg-name">Package name</label>
          <input id="pkg-name" className="form-control" name="name" placeholder="Full Data Analytics / Multi-Course Track" defaultValue={editingPackage?.name || ''} required/>
          <label className="form-label mt-3" htmlFor="pkg-modules">Included modules</label>
          {packageFormCourses.length === 0 ? (
            <div className="alert alert-secondary py-2 px-3 mb-0">Select at least one course above to choose included modules.</div>
          ) : courseModules.length === 0 ? (
            <div className="alert alert-warning py-2 px-3 mb-0">The selected course(s) do not have any modules yet.</div>
          ) : (
            <ThemedSelect id="pkg-modules" className="form-select" name="modules" multiple size="5" required value={packageFormModules} onChange={e => setPackageFormModules(Array.isArray(e.target.value) ? e.target.value.map(String) : [])}>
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
            <label className="form-label mt-3" htmlFor="pkg-fee">Customized package fee (₹)</label>
            <input id="pkg-fee" className="form-control" name="fee" type="number" min="0" step="0.01" placeholder="Enter custom fee for this package" value={packageFormFee} onChange={e => setPackageFormFee(e.target.value)} required/>
            <small className="muted">Customized packages use this fee instead of the course standard fee.</small>
          </>}
        </React.Fragment>;
      })()}
      {section === 'Modules' && moduleFormMode === 'modules' && editingModule && <><label className="form-label mt-3" htmlFor="mod-edit-course">Course</label><ThemedSelect id="mod-edit-course" className="form-select" name="course" required defaultValue={editingModule.course || ''}><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name && item.department_name !== 'Unassigned' ? `${item.department_name} | ` : ''}{item.name}</option>)}</ThemedSelect><label className="form-label mt-3" htmlFor="mod-edit-name">Module name</label><input id="mod-edit-name" className="form-control" name="name" defaultValue={editingModule.name || ''} required/><label className="form-label mt-3" htmlFor="mod-edit-desc">Description (optional)</label><textarea id="mod-edit-desc" className="form-control" name="description" rows="3" defaultValue={editingModule.description || ''}/><small className="muted">Renaming a module updates it across linked batches, enrollments, and packages.</small></>}
      {section === 'Modules' && moduleFormMode === 'modules' && !editingModule && <><label className="form-label mt-3" htmlFor="mod-add-course">Course</label><ThemedSelect id="mod-add-course" className="form-select" name="course" required defaultValue=""><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name && item.department_name !== 'Unassigned' ? `${item.department_name} | ` : ''}{item.name}</option>)}</ThemedSelect><label className="form-label mt-3" htmlFor="mod-add-names">Module names</label><textarea id="mod-add-names" className="form-control" name="module_names" rows="6" placeholder={'Data Analytics example, one module per line:\nPython\nSQL\nAdvanced Excel\nTableau\nPower BI'} required/><small className="muted">Modules inherit the department assigned to their course.</small></>}
      {section === 'Departments' && <><label className="form-label mt-3" htmlFor="dept-name">Department name</label><input id="dept-name" className="form-control" name="name" defaultValue={editingDepartment?.name || ''} required/><label className="form-label mt-3" htmlFor="dept-desc">Description</label><textarea id="dept-desc" className="form-control" name="description" rows="3" defaultValue={editingDepartment?.description || ''}/></>}
      {section === 'Courses' && <><label className="form-label mt-3" htmlFor="crs-name">Course name</label><input id="crs-name" className="form-control" name="name" defaultValue={editingCourse?.name || ''} required/><label className="form-label mt-3" htmlFor="crs-dept">Department</label><ThemedSelect id="crs-dept" className="form-select" name="department" required defaultValue={editingCourse?.department || ''}><option value="" disabled>Select a department</option>{lookups.departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><label className="form-label mt-3" htmlFor="crs-desc">Description</label><textarea id="crs-desc" className="form-control" name="description" rows="3" defaultValue={editingCourse?.description || ''}/><div className="row"><div className="col-sm-6"><label className="form-label mt-3" htmlFor="crs-duration">Duration (months)</label><input id="crs-duration" className="form-control" name="duration_months" type="number" min="1" defaultValue={editingCourse?.duration_months || ''}/></div><div className="col-sm-6"><label className="form-label mt-3" htmlFor="crs-fee">Standard fee</label><input id="crs-fee" className="form-control" name="standard_fee" type="number" min="0" step="0.01" defaultValue={editingCourse?.standard_fee || '0'} required/></div></div></>}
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
          <label className="form-label mt-3" htmlFor="batch-module">Course module</label>
          <ThemedSelect id="batch-module" className="form-select" name="module" required value={selectedBatchModule} onChange={event => setSelectedBatchModule(event.target.value)}><option value="" disabled>Select a module</option>{lookups.modules.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.course_name} | {item.name}</option>)}</ThemedSelect>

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
            <div className="col-6"><label className="form-label mt-3" htmlFor="batch-start-time">Start time</label><input id="batch-start-time" className="form-control" type="time" value={batchStartTime} onChange={e => setBatchStartTime(e.target.value)} required/></div>
            <div className="col-6"><label className="form-label mt-3" htmlFor="batch-end-time">End time</label><input id="batch-end-time" className="form-control" type="time" value={batchEndTime} onChange={e => setBatchEndTime(e.target.value)} required/></div>
          </div>

          <div className="d-flex align-items-center justify-content-between mt-3">
            <label className="form-label m-0" htmlFor="batch-name">Batch name</label>
            {batchNameEdited && <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setBatchNameEdited(false)}>Reset to auto</button>}
          </div>
          <input id="batch-name" className="form-control mt-1" name="name" value={displayedBatchName} onChange={e => { setBatchName(e.target.value); setBatchNameEdited(true); }} placeholder="Auto-generated from module, days & time" required/>

          <div className="row"><div className="col-sm-6"><label className="form-label mt-3" htmlFor="batch-start-date">Start date</label><input id="batch-start-date" className="form-control" name="start_date" type="date" lang="en-IN" value={batchStartDate} onChange={e => setBatchStartDate(e.target.value)} required/></div><div className="col-sm-6"><label className="form-label mt-3" htmlFor="batch-end-date">End date</label><input id="batch-end-date" className="form-control" name="end_date" type="date" lang="en-IN" defaultValue={editingBatch?.end_date || ''}/></div></div>
          <label className="form-label mt-3" htmlFor="batch-members">Students enrolled in this module{selectedBatchModule ? ` (${availableMembers.length} available)` : ''}</label>{!selectedBatchModule ? <div className="alert alert-secondary py-2 px-3 mb-0">Select a course module above to see students waiting for a batch.</div> : availableMembers.length ? <><ThemedSelect id="batch-members" className="form-select" name="enrollment_modules" multiple size="5" defaultValue={editingBatch?.enrollment_module_ids || []}>{availableMembers.map(member => <option key={member.id} value={member.id}>{member.label}</option>)}</ThemedSelect><small className="muted">Showing students enrolled in this module who are in this batch or not yet assigned.</small></> : <div className="alert alert-warning py-2 px-3 mb-0">No unassigned students available — either no students are enrolled in this module yet, or all enrolled students are already assigned to a batch. You can still save the batch now.</div>}
          {isManager && <><label className="form-label mt-3" htmlFor="batch-faculty">Faculty (optional)</label><ThemedSelect id="batch-faculty" className="form-select" name="faculty" multiple size="3" defaultValue={editingBatch?.faculty || []}>{lookups.faculty.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect></>}
          <label className="form-label mt-3" htmlFor="batch-status">Status</label><ThemedSelect id="batch-status" className="form-select" name="status" defaultValue={editingBatch?.status || 'PLANNED'}><option value="PLANNED">Planned</option><option value="ACTIVE">Active</option><option value="CROSSES_VALIDATION">Crosses validation date</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></ThemedSelect>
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
          <label className="form-label mt-3" htmlFor="ses-batch">Batch</label>
          <ThemedSelect
            id="ses-batch"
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
                      {batchFaculty.map((name, idx) => <span key={idx} className="role-badge role-badge-faculty"><AppIcon name="Faculty" size={10} />{name}</span>)}
                    </div>
                  ) : <small className="muted">No faculty assigned yet.</small>}
                </div>
                <div>
                  <small className="d-block fw-semibold mb-1">Students in batch ({batchStudents.length})</small>
                  {batchStudents.length ? (
                    <div className="d-flex flex-wrap gap-1">
                      {batchStudents.map((name, idx) => <span key={idx} className="role-badge role-badge-student"><AppIcon name="graduation" size={10} />{name}</span>)}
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
          <label className="form-label mt-3" htmlFor="ses-date">Class date</label>
          <input id="ses-date" className="form-control" name="date" type="date" lang="en-IN" value={sessionDraftDate} onChange={e => { setSessionDraftDate(e.target.value); setAllowSessionConflict(false); }} required/>
          <div className="row" key={`session-times-${editingSession?.id || 'new'}-${batchDetail?.id || 'none'}`}>
            <div className="col-6"><label className="form-label mt-3" htmlFor="ses-starts">Starts</label><input id="ses-starts" className="form-control" name="starts_at" type="time" value={sessionDraftStart || defaultStart} onChange={e => { setSessionDraftStart(e.target.value); setAllowSessionConflict(false); }} required/></div>
            <div className="col-6"><label className="form-label mt-3" htmlFor="ses-ends">Ends</label><input id="ses-ends" className="form-control" name="ends_at" type="time" value={sessionDraftEnd || defaultEnd} onChange={e => { setSessionDraftEnd(e.target.value); setAllowSessionConflict(false); }} required/></div>
          </div>
          {sessionConflicts.length > 0 && (
            <div className="alert alert-warning py-2 px-3 mt-3 mb-0" role="alert">
              <strong className="d-block" style={{ fontSize: 13 }}>Faculty timetable conflict detected ({sessionConflicts.length})</strong>
              <ul className="mb-2 ps-3" style={{ fontSize: 12 }}>
                {sessionConflicts.map((c, idx) => (
                  <li key={idx}>
                    {c.faculty_name} is already scheduled in <strong>{c.batch_name}</strong> ({formatTime12h(c.starts_at)} – {formatTime12h(c.ends_at)})
                  </li>
                ))}
              </ul>
              <div className="form-check m-0">
                <input className="form-check-input" type="checkbox" id="allow-session-conflict" checked={allowSessionConflict} onChange={e => setAllowSessionConflict(e.target.checked)} />
                <label className="form-check-label" htmlFor="allow-session-conflict" style={{ fontSize: 12 }}>Allow faculty time overlap anyway</label>
              </div>
            </div>
          )}
          <label className="form-label mt-3" htmlFor="ses-topic">Topic</label>
          <input id="ses-topic" className="form-control" name="topic" defaultValue={editingSession?.topic || ''}/>
          <label className="form-label mt-3" htmlFor="ses-notes">Notes</label>
          <textarea id="ses-notes" className="form-control" name="notes" rows="2" defaultValue={editingSession?.notes || ''}/>
          <label className="form-label mt-3" htmlFor="ses-remarks">Remarks (optional)</label>
          <textarea id="ses-remarks" className="form-control" name="remarks" rows="2" placeholder="Optional remarks, follow-ups, or observations..." defaultValue={editingSession?.remarks || ''}/>
        </React.Fragment>;
      })()}
      {effectiveFormSection === 'Fees' && <>
        {!editingFeeRecord ? (
          <><label className="form-label mt-3" htmlFor="fee-enrollment">Enrollment</label><ThemedSelect id="fee-enrollment" className="form-select" name="enrollment" required defaultValue=""><option value="" disabled>Select an enrollment</option>{lookups.enrollments.map(item => <option key={item.id} value={item.id}>{item.student_name || `Student #${item.student}`} · {item.course_name || 'Course'} ({formatINR(item.agreed_fee)})</option>)}</ThemedSelect></>
        ) : (
          <div className="mt-3 p-2 border rounded bg-light"><small className="d-block fw-semibold">{editingFeeRecord.student_name || `Enrollment #${editingFeeRecord.enrollment}`}</small><small className="muted">{editingFeeRecord.course_name || 'Course'}</small></div>
        )}
        <div className="row">
          <div className="col-sm-6"><label className="form-label mt-3" htmlFor="fee-base">Base fee (₹)</label><input id="fee-base" className="form-control" name="base_fee" type="number" min="0" step="0.01" defaultValue={editingFeeRecord?.base_fee ?? ''} required={!editingFeeRecord}/></div>
          <div className="col-sm-6"><label className="form-label mt-3" htmlFor="fee-due">Due date</label><input id="fee-due" className="form-control" name="due_date" type="date" lang="en-IN" defaultValue={editingFeeRecord?.due_date || ''}/></div>
        </div>
        <div className="row">
          <div className="col-sm-5"><label className="form-label mt-3" htmlFor="fee-discount">Occasion discount (₹)</label><input id="fee-discount" className="form-control" name="discount_amount" type="number" min="0" step="0.01" defaultValue={editingFeeRecord?.discount_amount ?? '0'}/></div>
          <div className="col-sm-7"><label className="form-label mt-3" htmlFor="fee-reason">Occasion / reason</label><input id="fee-reason" className="form-control" name="discount_reason" list="discount-occasion-list" placeholder="e.g. Festival Offer, Scholarship" defaultValue={editingFeeRecord?.discount_reason || ''}/></div>
        </div>
        {editingFeeRecord && <><label className="form-label mt-3" htmlFor="fee-status">Status</label><ThemedSelect id="fee-status" className="form-select" name="status" defaultValue={editingFeeRecord.status || 'OPEN'}><option value="OPEN">Pending</option><option value="PAID">Paid</option><option value="WAIVED">Waived</option></ThemedSelect></>}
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
            <label className="form-label mt-3" htmlFor="pay-fee-record">Fee record</label>
            <ThemedSelect id="pay-fee-record" className="form-select" name="fee_record" required defaultValue="">
              <option value="" disabled>Select a fee record</option>
              {lookups['fee-records'].map(item => (
                <option key={item.id} value={item.id}>
                  {item.student_name || `Fee #${item.id}`}{item.course_name ? ` · ${item.course_name}` : ''} · Balance {formatINR(item.balance)}
                </option>
              ))}
            </ThemedSelect>
          </>
        )}
        <label className="form-label mt-3" htmlFor="pay-amount">Amount (₹)</label>
        <input id="pay-amount" className="form-control" name="amount" type="number" min="0.01" step="0.01" defaultValue={editingPayment?.amount ?? ''} required/>
        <label className="form-label mt-3" htmlFor="pay-method">Payment method</label>
        <ThemedSelect id="pay-method" className="form-select" name="method" defaultValue={editingPayment?.method || 'CASH'}><option value="CASH">Cash</option><option value="BANK">Bank transfer</option><option value="CARD">Card</option><option value="OTHER">Other</option></ThemedSelect>
        <label className="form-label mt-3" htmlFor="pay-ref">Reference</label>
        <input id="pay-ref" className="form-control" name="reference" placeholder="Receipt / transaction ref" defaultValue={editingPayment?.reference || ''}/>
        <label className="form-label mt-3" htmlFor="pay-remarks">Remarks (optional)</label>
        <input id="pay-remarks" className="form-control" name="remarks" placeholder="Note about correction or payment" defaultValue={editingPayment?.remarks || ''}/>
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
      return <SwipeModalBackdrop onClose={() => { setShowCreate(false); setEditingStudent(null); setConvertingEnquiry(null); }}><form key={`${editingStudent?.id || 'new-student'}-${convertingEnquiry?.id || 'direct'}`} className="create-card create-card-scroll" role="dialog" aria-modal="true" aria-labelledby="student-form-title" noValidate onSubmit={saveStudent}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">{convertingEnquiry ? `ADMIT ENQUIRY #${convertingEnquiry.id}` : 'ADMISSIONS'}</p><h2 id="student-form-title">{editingStudent ? 'Edit student profile' : 'Add student'}</h2><p className="muted">Enter student details, course enrollments, and fee summary.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={() => { setShowCreate(false); setEditingStudent(null); setConvertingEnquiry(null); }}><AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span></button></div>
      <div className="wizard-stepper" role="tablist" aria-label="Student admission steps">
        {[
          { step: 1, label: 'Student Profile' },
          { step: 2, label: 'Course & Modules' },
          { step: 3, label: 'Fees & Payment' },
        ].map(item => {
          const isActive = studentWizardStep === item.step;
          const isDone = studentWizardStep > item.step;
          return (
            <button
              key={item.step}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`wizard-step-btn ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
              onClick={() => {
                if (item.step <= studentWizardStep || editingStudent) {
                  setStudentWizardStep(item.step);
                  return;
                }
                const currentRef = studentWizardStep === 1 ? stuStep1Ref : stuStep2Ref;
                if (validateWizardStepFields(currentRef.current)) {
                  setStudentWizardStep(item.step);
                }
              }}
            >
              <span className="wizard-step-num">{isDone ? '✓' : item.step}</span>
              <span className="wizard-step-label">{item.label}</span>
            </button>
          );
        })}
      </div>
      <div ref={stuStep1Ref} className={studentWizardStep === 1 ? '' : 'd-none'}>
        <label className="form-label mt-3" htmlFor="stu-adm-no">Admission number</label><input id="stu-adm-no" className="form-control" name="admission_number" required defaultValue={editingStudent?.admission_number || ''} readOnly={Boolean(editingStudent)}/><label className="form-label mt-3" htmlFor="stu-name">Student name</label><input id="stu-name" className="form-control" name="name" required defaultValue={editingStudent?.name || convertingEnquiry?.name || ''}/><label className="form-label mt-3" htmlFor="stu-dept">Home department</label><ThemedSelect id="stu-dept" className="form-select" name="department" required defaultValue={editingStudent?.department || convertingEnquiry?.department || ''}><option value="" disabled>Select a department</option>{lookups.departments.filter(item => item.is_active || String(item.id) === String(editingStudent?.department)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><div className="row"><div className="col-sm-6"><label className="form-label mt-3" htmlFor="stu-mobile">Mobile</label><input id="stu-mobile" className="form-control" name="mobile" defaultValue={editingStudent?.mobile || convertingEnquiry?.phone || ''}/></div><div className="col-sm-6"><label className="form-label mt-3" htmlFor="stu-email">Email</label><input id="stu-email" className="form-control" name="email" type="email" defaultValue={editingStudent?.email || convertingEnquiry?.email || ''}/></div></div><label className="form-label mt-3" htmlFor="stu-adm-date">Admission date</label><input id="stu-adm-date" className="form-control" name="admission_date" type="date" lang="en-IN" required defaultValue={editingStudent?.admission_date || indiaTodayIso()}/><small className="muted">Defaults to today in India. The exact admission record time is captured automatically.</small>
      </div>

      <div ref={stuStep2Ref} className={studentWizardStep === 2 ? '' : 'd-none'}>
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
              <label className="form-label mt-2" htmlFor="stu-target-enr">Select course enrollment to manage fees</label>
              <ThemedSelect
                id="stu-target-enr"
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

      {isAddingNewCourse ? (
        <div className="mt-3 pt-3 border-top">
          <div className="cm-label mb-1">{editingStudent ? 'Enroll in new course' : 'Course & module enrollment'}</div>
          <div className="row">
            <div className="col-sm-5">
              <label className="form-label mt-2" htmlFor="stu-course-dept">Course department</label>
              <ThemedSelect
                id="stu-course-dept"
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
              <label className="form-label mt-2" htmlFor="stu-course">{editingStudent ? 'Course to add' : 'Course (optional)'}</label>
              <ThemedSelect
                id="stu-course"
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
                <label className="form-label mt-2" htmlFor="stu-sel-type">Module selection</label>
                <ThemedSelect id="stu-sel-type" className="form-select" name="selection_type" value={studentFormSelectionType} onChange={e => { const st = e.target.value; setStudentFormSelectionType(st); setStudentFormPackage(''); setStudentFormSelectedMods([]); refreshStudentBaseFee(studentFormCourse, st, ''); }}>
                  <option value="FIXED">Default modules</option>
                  <option value="CUSTOM">Customize pack</option>
                </ThemedSelect>
              </div>
              {editingStudent && (
                <div className="col-sm-5">
                  <label className="form-label mt-2" htmlFor="stu-enr-date">Enrollment date</label>
                  <input id="stu-enr-date" className="form-control" name="enrolled_on" type="date" lang="en-IN" defaultValue={indiaTodayIso()} required />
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
                <label className="form-label mt-2" htmlFor="stu-pkg">Customized package (optional)</label>
                <ThemedSelect id="stu-pkg" className="form-select" name="package" value={studentFormPackage} onChange={e => { const pid = e.target.value; setStudentFormPackage(pid); setStudentFormSelectedMods([]); refreshStudentBaseFee(studentFormCourse, 'CUSTOM', pid); }}>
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
                <><label className="form-label mt-2" htmlFor="stu-mod-ids">Choose customized modules</label><ThemedSelect id="stu-mod-ids" className="form-select" name="module_ids" multiple size={4} required value={studentFormSelectedMods} onChange={e => { const ids = Array.isArray(e.target.value) ? e.target.value.map(String) : []; setStudentFormSelectedMods(ids); }}>{selectedCourseMods.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><small className="muted">Adjust Base fee below if this custom module selection has a customized fee.</small></>
              )}
            </>}
          </>}
        </div>
      ) : !editingStudent ? (
        <div className="alert alert-secondary py-2 px-3 mt-3 mb-0">Choose a course above or continue to finish creating the student profile.</div>
      ) : null}
      </div>

      <div ref={stuStep3Ref} className={studentWizardStep === 3 ? '' : 'd-none'}>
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
            <div className="col-sm-4"><label className="form-label mt-2" htmlFor="stu-base-fee">Base fee (₹)</label><input id="stu-base-fee" className="form-control" name="base_fee" type="number" min="0" step="0.01" value={studentFormBaseFee} onChange={e => setStudentFormBaseFee(e.target.value)} required /></div>
            <div className="col-sm-4"><label className="form-label mt-2" htmlFor="stu-discount">Discount (₹)</label><input id="stu-discount" className="form-control" name="discount_amount" type="number" min="0" step="0.01" value={studentFormDiscount} onChange={e => setStudentFormDiscount(e.target.value)} /></div>
            <div className="col-sm-4"><label className="form-label mt-2" htmlFor="stu-discount-reason">Occasion / reason</label><input id="stu-discount-reason" className="form-control" name="discount_reason" list="discount-occasion-list" placeholder="e.g. Scholarship" value={studentFormDiscountReason} onChange={e => setStudentFormDiscountReason(e.target.value)} /></div>
          </div>
          <div className="row mt-1">
            <div className="col-sm-3"><label className="form-label mt-2" htmlFor="stu-fee-due">Due date</label><input id="stu-fee-due" key={`due-${studentFormTargetEnrollmentId || 'new'}-${studentFormEnrolling}`} className="form-control" name="fee_due_date" type="date" lang="en-IN" defaultValue={activeDueDate} /></div>
            <div className="col-sm-3"><label className="form-label mt-2" htmlFor="stu-pay-amt">{!isAddingNewCourse ? 'Add payment (₹)' : 'Paid (₹)'}</label><input id="stu-pay-amt" className="form-control" name="payment_amount" type="number" min="0" step="0.01" placeholder="0" value={studentFormPayment} onChange={e => setStudentFormPayment(e.target.value)} /></div>
            <div className="col-sm-3"><label className="form-label mt-2" htmlFor="stu-pay-method">Method</label><ThemedSelect id="stu-pay-method" className="form-select" name="payment_method" defaultValue="CASH"><option value="CASH">Cash</option><option value="BANK">Bank transfer</option><option value="CARD">Card</option><option value="OTHER">Other</option></ThemedSelect></div>
            <div className="col-sm-3"><label className="form-label mt-2" htmlFor="stu-pay-ref">Reference</label><input id="stu-pay-ref" className="form-control" name="payment_reference" placeholder="Receipt / TXN" /></div>
          </div>
        </div>
      ) : editingStudent && !studentFormEnrolling ? (
        <div className="alert alert-secondary py-2 px-3 mt-3 mb-0">No active course enrollment yet — switch to step 2 to enroll this student in a course, or save profile updates below.</div>
      ) : (
        <div className="alert alert-secondary py-2 px-3 mt-3 mb-0">No course selected yet — saving now will create the student profile without an initial course fee ledger. You can enroll them anytime later.</div>
      )}
      </div>

      <div className="d-flex justify-content-between align-items-center gap-2 mt-4 flex-wrap">
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={() => {
            if (studentWizardStep > 1) {
              setStudentWizardStep(step => step - 1);
            } else {
              setShowCreate(false);
              setEditingStudent(null);
              setConvertingEnquiry(null);
            }
          }}
          disabled={submitting}
        >
          {studentWizardStep > 1 ? '← Back' : 'Cancel'}
        </button>
        <div className="d-flex gap-2 align-items-center flex-wrap ms-auto">
          {editingStudent && studentWizardStep < 3 && (
            <button type="submit" className="btn btn-outline-primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save changes'}
            </button>
          )}
          {studentWizardStep < 3 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const currentRef = studentWizardStep === 1 ? stuStep1Ref : stuStep2Ref;
                if (validateWizardStepFields(currentRef.current)) {
                  setStudentWizardStep(step => Math.min(3, step + 1));
                }
              }}
              disabled={submitting}
            >
              Continue →
            </button>
          ) : (
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingStudent ? (studentFormEnrolling ? 'Save & enroll in course' : 'Save student') : 'Create student'}
            </button>
          )}
        </div>
      </div></form></SwipeModalBackdrop>;
    })()}
    <Suspense fallback={null}>
      <BatchDetailModal
        selectedBatch={selectedBatch}
        isManager={isManager}
        userRole={user?.role}
        onClose={() => setSelectedBatch(null)}
        onDeleteBatch={b => {
          setSelectedBatch(null);
          deleteRecord('Batches', b);
        }}
        onViewSessions={batchId => navigateToSection('Batches & Sessions', { batchesViewMode: 'sessions', batchFilter: String(batchId) })}
        onAddSession={batchId => {
          setSelectedBatch(null);
          openRecordForm('session', batchId);
        }}
        onEditBatch={editBatch}
        onSelectStudentName={name => {
          setSelectedBatch(null);
          openStudentModal({ studentName: name });
        }}
      />
      <StudentDetailModal
        selectedStudentDetail={selectedStudentDetail}
        studentExtras={studentExtras}
        userRole={user?.role}
        isManager={isManager}
        onClose={() => setSelectedStudentDetail(null)}
        onOpenStudentForm={(st, opts) => {
          setSelectedStudentDetail(null);
          openStudentForm(st, opts);
        }}
        onOpenBatchById={batchId => {
          setSelectedStudentDetail(null);
          openBatchById(batchId);
        }}
      />
    </Suspense>
    <datalist id="discount-occasion-list">
      {DISCOUNT_OCCASIONS.map(occasion => <option key={occasion} value={occasion} />)}
    </datalist>
    <CommandPaletteModal
      open={commandPaletteOpen}
      onClose={() => setCommandPaletteOpen(false)}
      activeSection={section}
      commands={[
        ...visibleSections.map(name => ({
          id: `nav-${name}`,
          group: 'Navigation',
          label: name,
          sectionName: name,
          hint: 'Open workspace section',
          icon: name,
          keywords: name.toLowerCase(),
          onSelect: () => navigateToSection(name),
        })),
        {
          id: 'nav-profile',
          group: 'Navigation',
          label: 'My Profile & Settings',
          sectionName: 'My Profile',
          hint: 'Account, theme, push alerts & quick PIN',
          icon: 'user',
          keywords: 'profile settings account password pin lock',
          onSelect: () => navigateToSection('My Profile'),
        },
        ...(visibleSections.includes('Attendance') ? [
          {
            id: 'sub-att-leave',
            group: 'Sub-views',
            label: 'Attendance · Leave requests',
            subLabel: 'Leave requests',
            hint: 'Review or submit leave requests',
            icon: 'mail',
            keywords: 'leave absence request attendance',
            onSelect: () => { setAttendanceView('leave'); navigateToSection('Attendance', { attendanceView: 'leave' }); },
          },
          {
            id: 'sub-att-table',
            group: 'Sub-views',
            label: 'Attendance · Table view',
            subLabel: 'Table view',
            hint: 'Batch attendance register matrix',
            icon: 'table',
            keywords: 'attendance table matrix register',
            onSelect: () => { setAttendanceView('table'); navigateToSection('Attendance', { attendanceView: 'table' }); },
          },
        ] : []),
        ...(visibleSections.includes('Courses') ? [
          {
            id: 'sub-crs-syllabus',
            group: 'Sub-views',
            label: 'Courses · Syllabus tracker',
            subLabel: 'Syllabus tracker',
            hint: 'Track module topics & progress',
            icon: 'Modules',
            keywords: 'syllabus tracker curriculum topics',
            onSelect: () => { setCoursesViewMode('syllabus'); navigateToSection('Courses', { coursesViewMode: 'syllabus' }); },
          },
          {
            id: 'sub-crs-exams',
            group: 'Sub-views',
            label: 'Courses · Exams & Marks',
            subLabel: 'Exams & Marks',
            hint: 'Assessments and certificate eligibility',
            icon: 'award',
            keywords: 'exams marks grading certificates assessment',
            onSelect: () => { setCoursesViewMode('assessments'); navigateToSection('Courses', { coursesViewMode: 'assessments' }); },
          },
        ] : []),
        ...(isManager && visibleSections.includes('Students') ? [
          {
            id: 'sub-stu-enquiries',
            group: 'Sub-views',
            label: 'Students · Enquiries & leads',
            subLabel: 'Enquiries',
            hint: 'Pre-admission counselling leads',
            icon: 'mail',
            keywords: 'enquiries leads admission prospects',
            onSelect: () => { setStudentsViewMode('enquiries'); navigateToSection('Students', { studentsViewMode: 'enquiries' }); },
          },
          {
            id: 'act-add-student',
            group: 'Quick Actions',
            label: 'Add new student',
            hint: 'Open 3-step admission & enrollment wizard',
            icon: 'userPlus',
            keywords: 'create admit enroll student',
            onSelect: () => openStudentForm(),
          },
        ] : []),
        ...(isManager ? [
          {
            id: 'act-add-faculty',
            group: 'Quick Actions',
            label: 'Add faculty member',
            hint: 'Create faculty instructor profile',
            icon: 'Faculty',
            keywords: 'create teacher instructor faculty',
            onSelect: () => openFacultyForm(),
          },
          {
            id: 'act-add-payment',
            group: 'Quick Actions',
            label: 'Record fee payment',
            hint: 'Log tuition payment receipt',
            icon: 'wallet',
            keywords: 'payment fee receipt fees collect',
            onSelect: () => { navigateToSection('Fees', { feesViewMode: 'transactions' }); openRecordForm('payment'); },
          },
        ] : []),
        ...(['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role) ? [
          {
            id: 'act-add-session',
            group: 'Quick Actions',
            label: 'Schedule class session',
            hint: 'Add a new session to any batch',
            icon: 'calendarPlus',
            keywords: 'session schedule class batch',
            onSelect: () => { navigateToSection('Batches & Sessions'); openRecordForm('session'); },
          },
        ] : []),
        ...THEME_OPTIONS.map(opt => ({
          id: `theme-${opt.value}`,
          group: 'Appearance',
          label: `Theme: ${opt.label}`,
          hint: opt.value === 'system' ? 'Follow device dark/light preference' : `Switch interface to ${opt.label} mode`,
          icon: opt.icon,
          keywords: `theme color mode dark light system appearance`,
          onSelect: () => setThemePreference(opt.value),
        })),
      ]}
    />
    <ScrollTopButton />
    </main>
    {(() => {
      const preferredOrder = ['Overview', 'Students', 'Attendance', 'Fees', 'Batches & Sessions'];
      const quickTabs = preferredOrder.filter(name => visibleSections.includes(name)).slice(0, 4);
      const isProfileActive = !routeNotFound && section === 'My Profile';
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
                onTouchStart={() => prefetchSectionChunk(name)}
                onMouseEnter={() => prefetchSectionChunk(name)}
                onClick={() => navigateToSection(name)}
              >
                <span className="mobile-bottom-nav-icon"><AppIcon name={name} size={20} /></span>
                <span className="mobile-bottom-nav-label">{shortLabels[name] || name}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`mobile-bottom-nav-item ${isProfileActive ? 'is-active' : ''}`}
            aria-label="Open my profile"
            aria-current={isProfileActive ? 'page' : undefined}
            onTouchStart={() => prefetchSectionChunk('My Profile')}
            onMouseEnter={() => prefetchSectionChunk('My Profile')}
            onClick={() => navigateToSection('My Profile')}
          >
            <span className="mobile-bottom-nav-icon is-profile-icon">
              <span className={`avatar avatar-${(user?.role || '').toLowerCase()} mobile-bottom-nav-avatar`}>
                {user?.profile_picture ? (
                  <img src={user.profile_picture} alt="" loading="lazy" decoding="async" />
                ) : (
                  (user?.display_name || user?.username || user?.email || 'U')[0]?.toUpperCase() || 'U'
                )}
              </span>
            </span>
            <span className="mobile-bottom-nav-label">Profile</span>
          </button>
        </nav>
      );
    })()}
  </div></>;
}

