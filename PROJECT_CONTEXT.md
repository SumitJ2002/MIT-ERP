# MIT-ERP — Project Handoff

This file captures the project and conversation context needed to continue work in another session or on another device. Read it together with `README.md` and `docs/system-design.md`.

## Project overview

MIT-ERP is a student and training management system with:

- Django and Django REST Framework API in `backend/`
- React/Vite Progressive Web App (PWA) in `web/`
- MySQL as the configured database

The desktop browser view and installed mobile PWA use the same API. Roles are Admin, Managing Staff (`STAFF`), Faculty, and Student.

## Agreed academic model

- A student has a **home department** for administrative affiliation.
- Departments offer courses; each course belongs to one department.
- Courses contain modules. A fixed module package can be created for a course and marked as the default.
- When enrolling, a student chooses a department and a course from it, then chooses either a fixed package or a custom subset of that course's modules.
- A student's home department does not limit the departments or courses they may enroll in.
- A student taking courses from multiple departments gets a separate enrollment for each course.
- Module enrollment records can be assigned to batches independently.
- Course names are unique within a department, so different departments may offer courses with the same title.
- New student account usernames use the admission number; duplicate admission numbers are rejected before account creation.
- Admission numbers are permanent identifiers: the API rejects numbers found on another student or an existing user account. Student removal from the UI archives the profile, retaining its admission number and disabling its account.
- The main Students directory excludes archived profiles. Admins can switch to the Archived view and restore a profile to the main list; restoring reactivates its linked login account.

Example: Data Science → Data Analytics → Python, SQL, Advanced Excel, Tableau, Power BI. The standard package can include all five. A student may instead choose a subset through custom selection.

The existing enrollment model supports one course per enrollment. Selecting modules from multiple courses in one enrollment would require a separate study-plan/program design.

## Current implementation

- Added a `Student.department` foreign key. The database field permits null for existing records; the API and student form require a department for new profiles. Admins can edit existing students to assign their home department.
- Student form displays home department. Enrollment form filters active courses by the selected department and shows either the course's fixed packages or custom modules from that course.
- Replaced native form selects with custom themed dropdowns matching the Faculty department picker, including multi-select menus.
- Course-name uniqueness is now scoped to department, with a readable duplicate-name validation message.
- Errors and success messages use themed, dismissible toast notifications; API validation details remain verbose and include recovery steps for server/session errors.
- Admins have a dedicated Account Credentials page in the second sidebar position, with student and faculty credential lists separated. Temporary credentials are stored in session storage and cleared on sign-out.
- The desktop sidebar width can be resized by dragging its right edge or using arrow keys; the width persists through reloads in the current tab via session storage and resets on sign-out. On mobile, the sidebar stacks above the content and the resize handle is hidden.
- On mobile, the sidebar uses a hamburger-controlled off-canvas drawer with a dimmed backdrop; navigation selection, backdrop click, and Escape close it. Mobile content uses compact cards, a sticky header, and horizontally scrollable data tables.
- Student/faculty Actions remain part of the horizontally scrollable table on mobile. Credential IDs and generated passwords have a fallback for browsers on the plain-HTTP LAN address where `crypto.randomUUID()` may be unavailable; session storage operations are guarded.
- Mobile login and sidebar branding show the circular MIT mark cropped from the existing MIT wordmark asset; desktop keeps the full wordmark.
- Auth responses include a display name from the linked student/faculty profile or account full name, falling back to username. The web app shows it in the welcome greeting and account header.
- Department, course, module, package, enrollment, and module-batch relationships are enforced by the API serializers.
- Sidebar order is Departments above Faculty.
- Django's CSRF/CORS trusted origins include the local web ports 5173, 5174, and 5175. This was needed because the Vite preview serves the site on 5174 and the login POST sends a browser `Origin` header.
- The local MySQL database is `mit_student_erp` on `127.0.0.1:3306`. Its connection string and password are in the ignored root `.env`; do not copy database secrets into tracked files.
- SQLite was used temporarily during the initial startup, then removed. The project is now configured and migrated for MySQL; no SQLite database should be used for the running app.
- One web server should be live on port 5174. Port 5175 was stopped as a duplicate. Django API runs on port 8000.
- The local web admin account was set to username `admin`, email `datascience.milestone@gmail.com`, and password `admin` at the user's request. This is for local development only. Recreate/reset it if using a different database.
- The configured MySQL database (`mit_student_erp`) has migrations `0001`–`0022` applied. `backend/core/management/commands/seed_demo_data.py` wipes non-admin records (preserving the active `admin` superuser) and seeds realistic synthetic demo data (departments, faculty, managing staff, courses, modules, packages, batches, students, enrollments, fees, payments, sessions, attendance, notices/events, enquiries, syllabus progress, faculty tasks/reports, assessments, leave requests, and status history).

## Recent changes

- `backend/core/models.py`: student home department relationship.
- `backend/core/serializers.py`: department serialization and required department on student API creation.
- `backend/core/views.py`: student department filtering/search and department preloading.
- `backend/core/migrations/0008_student_department.py`: applied to the configured MySQL database.
- `backend/core/migrations/0009_alter_course_name_and_more.py`: applied; course name uniqueness is now per department.
- `web/src/App.jsx`: student create/edit department selection and department → course → fixed/custom module enrollment flow.
- `web/src/api.js`: formats API field errors for readable form messages.
- Form and record-loading errors, plus common save/archive/restore successes, are presented through a shared toast notification.
- Student admission-number validation checks both retained student profiles and existing user accounts, including inactive orphan accounts from deleted legacy profiles.
- Student admission-number validation now rejects reused numbers with a prompt to enter a different one; the Students action archives profiles rather than deleting them.
- Signed-in users open **My Profile** from the account name/avatar in the top bar. They can update their name, email, and profile picture; username is read-only and password changes are not exposed there. Profile names/emails stay synchronized with linked student/faculty records. Profile photos are stored through Django media uploads; migration `0010_user_profile_picture` is applied locally.
- My Profile opens in read-only details mode; users select **Edit profile** to enter edit mode. Saving refreshes the account payload from `/auth/me/` so the details view displays persisted data. Photo selection offers camera detection and a live browser preview (getUserMedia), plus a gallery/file picker; both go through a square crop dialog with drag and zoom controls. Profile avatars use a fixed square box with circular `object-fit: cover` rendering. Camera access requires localhost or HTTPS and browser permission.
- My Profile hides Role for students; hides Admission number and Admission date for admins/faculty; and hides Department and Mobile for admins.
- Student and faculty users can edit their own mobile number and email through My Profile; the API synchronizes these values to their linked records. Email syntax/uniqueness and phone formatting (7–15 digits) are validated in the UI/API.
- Student and faculty users have a separate Account security panel: students may change their password; faculty may change username and password. The API requires current password, validates password strength/confirmation, rejects numeric-only/common/similar passwords, checks faculty username uniqueness, and updates the active session hash. Admins do not see this panel.
- The web sidebar navigation and Overview quick links use a shared set of theme-colored line icons; profile and account-security actions use contextual edit, camera, gallery, delete, save, shield, and key icons.
- Admin record actions use key/edit/archive/trash/power icons for Issue login, Edit, Archive, Delete, and Activate/Deactivate.
- The top-bar Sign out button includes a logout icon.
- Dates in profile details and record tables display in Indian `DD/MM/YYYY` format; datetime values are localized to Asia/Kolkata. Admission and enrollment date defaults use today's Asia/Kolkata date, and Student.created_at stores the automatically captured admission record timestamp.
- OTP ownership verification for email/mobile is pending provider selection. No SMTP or SMS delivery settings exist in `.env.example`; never expose provider secrets in the UI or source control. The profile phone-format helper hint was removed; invalid values show an error only on submit.
- The login page uses a separate square MIT mark on mobile and the wide wordmark on desktop to avoid browser-dependent logo cropping.
- `backend/config/settings.py` and root `.env`: trusted local web origins for browser login.
- **API Rate Limiting (DRF Throttling)**: `backend/config/settings.py`, `backend/core/views.py`, and `backend/config/urls.py` configure `AnonRateThrottle` (`60/minute`), `UserRateThrottle` (`300/minute`), and `ScopedRateThrottle` (`auth_login: 10/minute` on `SessionLoginView`, `ThrottledTokenObtainPairView`, `ThrottledTokenRefreshView`; `auth_credentials: 10/minute` on `MyCredentialsView` and student/faculty credential reset actions; `report: 30/minute` on `AttendanceViewSet.report`). `backend/core/tests.py` adds `ThrottleTests` (`7/7` tests passing).
- **Frontend Debouncing & Throttling**: `web/src/timing.js` (`useDebouncedValue`, `useDebouncedCallback`, `useRafThrottle`), `web/src/api.js` (HTTP `429` `Retry-After` error formatting + `AbortError` passthrough), and `web/src/App.jsx` add debounced search (`220ms`), debounced + `AbortController`-guarded section loading, `requestAnimationFrame`-throttled sidebar resizing and crop panning, debounced keyboard sidebar persistence, and `runLockedAction` single-flight submission/mutation locking.
- **Merged `Batches & Sessions` Workspace**: `backend/core/serializers.py` and `backend/core/views.py` expose `department_name` and `course_name` on `BatchSerializer` and `ClassSessionSerializer` (with `select_related("batch__course__department")` / `select_related("course__department")`). `web/src/App.jsx` merges `Batches` and `Sessions` into a single `Batches & Sessions` sidebar section with `By batch` (department-wise batch cards, inline expandable batch sessions via `/sessions/?batch=<id>`, `+ Session` quick action, status tabs `All | Active | Planned | Completed`, and `Filter & sort batches` popover) and `All sessions` (department-wise → batch-wise → year → month → week view with `Ongoing | Completed` tabs and Department/Batch/Faculty/Date-order filters).
- **Session Form Batch Details**: Selecting a batch in the Add/Edit Session modal fetches `/batches/<id>/` to display module, status, assigned faculty, student count and names, and schedule/date range while auto-filling `Starts` and `Ends` times.
- **UI/UX Animations**: `web/src/App.jsx` and `web/src/style.css` add a reusable `AnimatedTabs` component with a sliding `.ses-tab-indicator` pill, `.ses-tab-panel` and `.page-stage` transitions, `.ui-reveal-down` accordion/inline reveals, modal/backdrop entrance animations, and tactile micro-interactions honoring `prefers-reduced-motion: reduce`.
- **Batch-wise Attendance (Calendar & Table)**:
  - `backend/core/serializers.py` and `backend/core/views.py` update `AttendanceSerializer` (`batch_id`, `batch_name`, `course_name`, `department_name`, `module_name`, `student_name` sourced cleanly from `session.batch` with fallbacks) and `AttendanceViewSet.get_queryset()` `select_related` preloading; `backend/core/tests.py` adds `test_attendance_serializer_exposes_batch_and_department`.
  - `web/src/App.jsx` adds `fetchAllPages()` so the Attendance section loads all paginated `/attendance/` and `/batches/` records cleanly beyond DRF's 25-item page size.
  - `AttendanceCalendar` adds a Batch filter, two-line batch summary chips directly on calendar day tiles, and collapsible batch cards inside the selected date details panel showing each batch's students and attendance status badges.
  - `AttendanceTableView` groups attendance **Department → Batch** with search, animated status filter tabs (`All | Present | Absent | Late | Leave`), a `Filter & sort attendance` popover (cascading Department → Batch filters and session column date sort order), and an expandable **student × session attendance register table** inside each batch.

- **Installable PWA & Mobile Consolidation**: Removed the unused Expo scaffold in `mobile/` and upgraded `web/` into a full Vite PWA (`vite-plugin-pwa`, `web/vite.config.js`, `web/src/pwa.js`, icons in `web/public/`) with prompt-based SW updates (`"App update ready"` banner), offline detection, home-screen shortcuts, and install banners across desktop and mobile.
- **Automated Session Sync & Attendance Windows**: Added `backend/core/batch_sync.py` (`sync_due_batches`, `session_window_bounds`, `student_edit_window_state`, `ensure_session_attendance_defaults`) and `manage.py sync_sessions`, plus migrations `0012`–`0014` (`Attendance.status`, `Batch.status`, `ClassSession.remarks`) so due batch sessions auto-generate, default attendance initializes cleanly, and students can update their own attendance only within the active session edit window.
- **Course Packages, Discounts & Fees UI**: Migrations `0015`–`0017` move pricing to course/module packages (`CourseModulePackage.courses`, fees, and occasion discounts); `backend/core/serializers.py` and `backend/core/tests.py` cover multi-course packages, deferred student enrollments, and course-level payment status updates.
- **Database & Query Optimization**: Migrations `0018_optimize_model_indexes_and_ordering` and `0019_optimize_ordering_indexes_and_constraints` add model indexes, constraints, and ordering optimizations alongside query preloading in `backend/core/views.py`.
- **Attendance Report Analytics**: `AttendanceReportDashboard` (`web/src/App.jsx`) renders on **Overview** (`OverviewDashboard`) directly below the Attendance & Fees summary cards, featuring period toggles, cascading `Filter`, CSV export, 5 clickable KPI cards with sparklines & drilldowns, SVG Trend/Donut charts, batch comparison bars, and student regularity watchlists, plus an **Open attendance** button linking to **Attendance**.
- **Session Details, Faculty Substitute & Self-Attendance (`0020`)**:
  - `backend/core/models.py` & `backend/core/migrations/0020_classsession_alternate_faculty_and_more.py`: Added `ClassSession.faculty_status` (`PRESENT`/`ABSENT`), `alternate_faculty`, `faculty_marked_by`, and `faculty_marked_at`.
  - `backend/core/batch_sync.py`, `backend/core/serializers.py`, `backend/core/views.py`: Added `get_available_alternate_faculty`, `GET /api/sessions/<id>/details/`, and `POST /api/sessions/<id>/faculty-attendance/`. Session details expose full student Present/Absent lists, faculty attendance status, available alternate faculty, and edit-window checks. Students can mark an unavailable instructor `ABSENT`, select an available alternate faculty member, and update only their own attendance within the active session window.
  - `web/src/App.jsx`: Added inline `SessionDetailsPanel` on **Attendance -> Calendar**; clicking any session/details link across Overview, Batches, All sessions, Calendar, or Table navigates directly to **Attendance -> Calendar** with that session's date auto-selected. Attendance Calendar day batch cards and Attendance Table register cells are read-only with `Session details` links for viewing and marking attendance.
- **Fees & Sessions UI Enhancements**:
  - Added cascading `Filter` (`Department -> Faculty -> Batch -> Module -> Student`) to `FeesView` and `TransactionsView`.
  - Placed `All sessions` first under `Batches & Sessions`, removed Year/Month/Week accordions in favor of `Department -> Batch -> sessions`, added a Calendar date filter popover (`All dates` / `Selected month` / `Today` + session dots), and sorted `All sessions` newest-first in `Planned -> Ongoing -> Completed` sequence; `AttendanceCalendar` tracks the live India date (`useTodayIso`) and re-selects `Today` on returning to the current month.
- **Portaled Dropdowns & Z-Index Layering (`web/src/App.jsx`, `web/src/style.css`)**:
  - Refactored `ThemedSelect` and `DepartmentSelect` (`useFloatingMenuStyle` + `createPortal(..., document.body)`, `data-portal-dropdown="true"`) so dropdown menus position with `position: fixed`, flip above triggers near viewport edges, reposition on scroll, and never get clipped inside `.ses-filter-popover` or scrollable `.create-card` modals. Updated `useDismissOnOutsideClick` to ignore portaled dropdown clicks so sub-filter selections keep parent filter popovers open.
  - Unified layering so sticky `.topbar` (`z-index: 100`) stays above page dropdowns (`80`) and filter popovers (`60`), while modals (`1050`), modal dropdowns (`1090`), mobile bottom nav (`1060`), mobile sidebar (`1100`), and toasts (`1200`) layer cleanly.
- **MIT-ERP Rebranding**: Renamed application `<title>`, splash screen, sidebar/login headings, PWA manifest (`MIT-ERP`), package metadata (`mit-erp-web`), OpenAPI title (`MIT-ERP API`), and docs to **MIT-ERP** (keeping MySQL schema `mit_student_erp` intact).
- **Mobile App-Style Responsive UI (`web/src/App.jsx`, `web/src/style.css`, `web/src/modal.css`, `web/src/theme.css`)**:
  - Viewport-scaled typography and SVG `iconPaths` (`--ui-icon-scale`) with icons across stats, cards, filters, forms, and actions.
  - Frosted single-row mobile topbar (`<= 768px`) with working `.workspace-dropdown` switcher next to the menu button and a fixed 5-tab `.mobile-bottom-nav`.
  - Swipe-down-to-close mobile modal sheets (`SwipeModalBackdrop`) covering `.topbar` down to `.mobile-bottom-nav`, overflow-safe Calendar/Table/Report/Badges grids, rim-locked `60x60px` profile avatar + badge, and unified `100dvh` / dark-canvas `.login-screen` rules eliminating any bottom white strip on narrow mobile screens.

- **Milestone Catalog Seed (`seed_demo_data`)**: Updated `backend/core/management/commands/seed_demo_data.py` to preserve the `admin` superuser and seed `9` official departments and `66` courses from `https://milestone.ac.in/` along with synthetic modules (`162`), packages (`67`), faculty (`8`), students (`12` active + `1` archived), batches (`8`), sessions (`29`), attendance (`41`), and payments (`11`).
- **Code-Splitting & Performance Optimization**:
  - `backend/config/settings.py`, `backend/core/views.py`, `backend/core/serializers.py`, `backend/core/batch_sync.py`: Enabled `django.middleware.gzip.GZipMiddleware` and `conn_health_checks=True`; eliminated N+1 serializer/prefetch queries via `Prefetch(...)` (`BatchViewSet` down to `4` queries, `EnrollmentViewSet` down to `3` queries) and skipped Faculty fee prefetches; added cascading catalog cache invalidation across `departments`, `courses`, `modules`, `module_packages`; refactored `sync_due_batches` (`_sync_locked_batch` + `ensure_sessions_attendance_defaults_bulk`) to bulk-check existing sessions and bulk-create missing attendance defaults per batch.
  - `web/src/shared.jsx`, `web/src/App.jsx`, `web/index.html`, `web/src/theme.css`, `web/vite.config.js`: Extracted shared icons, filters, pagination, and card helpers into `shared.jsx` with in-flight GET request deduplication (`inFlightPageFetches`), `useWindowedItems`, `ProfileImageCropper` WebP compression, and CSS `content-visibility: auto`; replaced render-blocking `@import` Google Fonts with `<link rel="preconnect">` + async font loading; lazy-loaded `OverviewDashboard.jsx`, `DirectoryViews.jsx`, `AcademicViews.jsx`, `AttendanceReportDashboard.jsx`, `AttendanceViews.jsx`, `FeesViews.jsx`, and `ProfileViews.jsx` via `React.lazy`/`Suspense` (shrinking entry `index-*.js` to `169.16 kB` / `44.33 kB` gzip); separated `vendor-react` bundle; enabled Workbox `skipWaiting: true` & `clientsClaim: true`.
  - Replaced post-mutation bare `api()` refreshes in `App.jsx` with `fetchAllPages(..., { force: true })` and throttled/deduplicated `syncLive` state updates.
- **Milestone Brand Theme, Click-to-Reveal & Navigation (`web/src/theme.css`, `web/src/style.css`, `web/src/App.jsx`, `web/src/FeesViews.jsx`)**:
  - Aligned design tokens (`#ec6502` primary, `#bb5002` hover, `#1d1d1d`/`#171717` charcoal, `#143b35` emerald, `#ffeddf` tint, `Inter` + `Manrope` typography, Bootstrap `--bs-primary` overrides) with `https://milestone.ac.in/` and refined responsive scaling down to `300px`.
  - Added browser `pushState`/`popstate` query-state routing (`?section=...&view=...`) and smart `Backspace` navigation.
  - Added click-to-reveal action drawers (`cardActionProps` + `.cm-chevron` badges + `.ui-reveal-down`) across **Departments**, **Faculty**, **Courses**, **Students**, **Batches & Sessions** (both **By batch** and **All sessions**, unified via shared `SessionRowCard` & `.batch-inline-sessions`), and **Fees → By student** (`selectedStudentKey`).
  - Added `Planned` tab ordering (`All sessions | Completed | Ongoing | Planned`) in `SessionsView`, and added a shared **All / Yearly / Monthly / Daily** `CalendarDateFilter` (`shared.jsx`, IST `Asia/Kolkata`) to both **Fees → By student** and **Fees → All transactions**.
  - Updated the **Student Details** modal (`web/src/App.jsx`) for multi-enrollment students (`enrs.length > 1`) to display an **Aggregate fee summary** (`Aggregate base fee`, `Aggregate net payable`, `Aggregate paid`, `Aggregate balance`, plus `Manage fee`) above the individual enrollment cards while omitting per-enrollment `Manage fee` buttons (preserving `FACULTY` fee-hiding privacy).
- **PWA Offline Prompt, Error Recovery & Responsive `404` (`web/src/pwa.js`, `web/src/api.js`, `web/src/shared.jsx`, `web/src/main.jsx`, `web/src/App.jsx`, `backend/config/urls.py`)**:
  - Added mobile-app `OfflineAppGate` dialog with `retryConnection()` and automatic view refresh on reconnect, 15s `api()` request timeouts (`408`), `mit:auth-expired` session redirect on `401`, `AppErrorBoundary`, and JSON `404` responses (`api_not_found`) on unknown `/api/*` paths.
  - Added `AppStatusPage` (`404`, `403`, `429`, `5xx`, `offline`) hiding sidebar/header on desktop `404` routes while keeping topbar header and mobile bottom navigation visible on mobile/installed PWA `404` routes, with clean root `/` URL reset via **Go to Overview**.
- **Security Hardening & Role Privacy (`backend/core/permissions.py`, `backend/core/security.py`, `backend/core/serializers.py`, `backend/core/views.py`, `backend/config/settings.py`, `backend/config/urls.py`, `.env.example`, `web/src/App.jsx`)**:
  - Blocked `FACULTY` access to `/api/v1/fee-records/` and `/api/v1/payments/` (`FeeAccessPermission` -> `403`), omitted `fee_summary` and `agreed_fee` from `StudentSerializer`/`EnrollmentSerializer` for Faculty requests, and hid all `Fees` nav/panels/modals from Faculty UI (`canViewFees`).
  - Locked `/api/schema/` and `/api/docs/` behind `IsAdminRole`, randomized profile picture upload filenames (`uuid`), enabled `ROTATE_REFRESH_TOKENS: True` and production HTTPS/HSTS/security headers.
  - Wrapped Django Admin login with cache-backed brute-force lockout (`install_admin_security`, `ADMIN_LOGIN_MAX_ATTEMPTS=5`, `ADMIN_LOGIN_LOCKOUT_SECONDS=900`) and made `DJANGO_ADMIN_URL` configurable via `.env` (disabled in production unless set).

- **Admin Audit & Access Logs (`backend/core/audit.py`, `backend/core/views.py`, `backend/core/serializers.py`, `backend/core/security.py`, `backend/config/settings.py`, `backend/config/urls.py`, `web/src/AuditLogsView.jsx`, `web/src/shared.jsx`, `web/src/App.jsx`)**:
  - Automatically logs data mutations (`CREATE`, `UPDATE`, `DELETE`, `ARCHIVE`, `RESTORE`, `MARK_ATTENDANCE`, `FACULTY_STATUS`, `PROFILE_UPDATE` with scalar field old->new diffs) and access/security events (`LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT`, `TOKEN_ISSUED`, `CREDENTIAL_RESET`, `CREDENTIAL_UPDATE`, `REPORT_VIEWED`, `ACCESS_DENIED` on `403`, and Django Admin `ADMIN_LOGIN_*`) into `AuditLog` without storing passwords or tokens.
  - Added Admin-only `AuditLogViewSet` at `/api/v1/audit-logs/` (`IsAdminRole`) supporting `scope=mine|others|all`, `actor_role=ADMIN|STAFF|FACULTY|STUDENT|SYSTEM`, `category=DATA|ACCESS`, `action`, `object_type`, `actor`, IST `date`/`date_from`/`date_to`, and `search`.
  - Added the lazy-loaded Admin **Audit Logs** workspace (`AuditLogsView.jsx`) separating **My logs** from **Other users** (and **All logs**) with role filter pills (`Managing Staff`, `Faculty`, `Student`, `Admin`, `System / Guest`), event category pills (`Data changes`, `Access & security`), `CalendarDateFilter` (`All`/`Yearly`/`Monthly`/`Daily`), `Filter` popover, and click-to-reveal field diff/metadata inspection.

- **Managing Staff Role (`backend/core/models.py`, `backend/core/migrations/0021_alter_user_role_managingstaff.py`, `backend/core/permissions.py`, `backend/core/serializers.py`, `backend/core/views.py`, `backend/core/audit.py`, `backend/core/admin.py`, `backend/config/urls.py`, `web/src/DirectoryViews.jsx`, `web/src/App.jsx`, `web/src/ProfileViews.jsx`, `web/src/OverviewDashboard.jsx`, `web/src/AuditLogsView.jsx`, `web/src/shared.jsx`, `web/src/style.css`)**:
  - Added `User.Role.STAFF` (`Managing Staff`) and `ManagingStaff` profile model (`name`, `mobile`, `email`, `designation`, `is_active`, `created_at`).
  - Added `MANAGER_ROLES = ("ADMIN", "STAFF")` in `permissions.py` and `views.py` so Managing Staff share full operational Admin permissions across catalog, faculty CRUD, student admissions/enrollments/archive/restore/credentials, batches/sessions/attendance, and fees/discounts/payments, plus self-service profile & username/password updates (`WhoAmIView`, `MyCredentialsView`), while keeping `IsAdminRole` strictly `ADMIN` / `is_staff` only (blocking `STAFF` from `/api/v1/audit-logs/`, `/api/v1/managing-staff/`, `/api/schema/`, `/api/docs/`, and Django Admin).
  - Added the Admin-only **Managing Staff** section (`ManagingStaffView` + `ManagingStaffViewSet` at `/api/v1/managing-staff/` with `/credentials/`, indigo `STAFF` role badges/avatars, designation presets, and Audit Logs `STAFF` attribution under `Other users -> Managing Staff`).

- **Comprehensive Feature Expansion (`0022_assessment_assessmentscore_enquiry_leaverequest_and_more`, `OperationsViews.jsx`, `AcademicExtrasViews.jsx`, `web/src/__tests__/erp.test.js`)**:
  - Exposed existing DB models in DRF ViewSets & React UI: **Course Syllabus Tracker** (`Course -> Syllabus tracker` via `/syllabus-topics/` & `/syllabus-progress/`), **Faculty Tasks & Periodic Reports** (`Faculty -> Tasks & Reports` via `/faculty-tasks/` & `/faculty-reports/`), **Lifecycle Status History** (`/status-history/?student=<id>` logged automatically on student/enrollment transitions and displayed inside **Student Details**), and **Payment Reversal** (`POST /api/v1/payments/{id}/reverse/` preserving receipt history while recalculating fee balance/status).
  - Added **Notices & Events** (`/announcements/`, role/batch-scoped feed, Overview notice strip), **Pre-Admission Enquiries & Leads** (`Students -> Enquiries` with `/enquiries/{id}/convert/` prefilling student admission), **Exams & Assessments** (`Courses -> Exams & Marks` + **Completion Certificate Eligibility** `GET /api/v1/students/{id}/certificate-eligibility/`), **Leave Requests** (`Attendance -> Leave requests` with `/leave-requests/{id}/review/` syncing approved student leaves into `Attendance.Status.LEAVE`), and **Overdue Fee Alerts** (`is_overdue` filter + Overview highlight).
  - Added **Timetable Conflict Detection** (`get_session_faculty_conflicts`, `/sessions/check-conflicts/`, `allow_conflict` override), **Self-Service Forgot Password** (`/auth/password-reset/` & `/auth/password-reset/confirm/` with `auth_reset` throttle + `PASSWORD_RESET_*` audit logs), **Printable Fee Receipts & Completion Certificates**, **RFC-4180 CSV Exports** (Students, Attendance, Fees, Transactions), and **Server-Side Audit Log Pagination** (`fetchPaginatedPage`).

- **Overview Events Slideshow, Notice Privacy & PWA Web Push Notifications (`0023_pushsubscription`, `backend/core/push.py`, `web/src/sw.js`, `web/src/pwa.js`, `web/src/OverviewDashboard.jsx`, `web/src/ProfileViews.jsx`)**:
  - Added interactive auto-playing `EventsSlideshow` near the top of **Overview** (`OverviewDashboard.jsx`) with pause-on-hover/focus, prev/next controls, slide dots, and mobile swipe gestures; reinforced strict Student exclusion from Faculty/Staff/unrelated-batch notices (`isAnnouncementVisibleToRole` + session-switch cache clearing in `App.jsx`).
  - Added async **Web Push Notifications** (`pywebpush` + VAPID keys configured via `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` in `.env`) with `PushSubscription` model (`0023`), `/api/v1/push/config/`, `/api/v1/push/subscribe/`, and `/api/v1/push/unsubscribe/`, role-scoped background thread dispatch on `Announcement`, `FacultyTask`, and `LeaveRequest` events, custom `injectManifest` Service Worker (`web/src/sw.js`), and opt-in toggle UI in the header bar & **My Profile**.

- **Overview Report Placement, Sidebar Priority, Event Banners & Production Hosting Prep (`0024_announcement_banner`)**:
  - `web/src/OverviewDashboard.jsx` & `web/src/shared.jsx`: Moved **Attendance report & analytics** directly beneath the top `.stat-grid` cards row on **Overview**; prioritized `sections` in `shared.jsx` so high-frequency daily pages (`Attendance`, `Batches & Sessions`, `Students`, `Fees`, `Notices & Events`) follow **Overview** across sidebar, topbar switcher, and Quick workspaces.
  - `backend/core/models.py`, `backend/core/serializers.py`, `backend/core/views.py`, `web/src/OperationsViews.jsx`, `web/src/OverviewDashboard.jsx`, `web/src/shared.jsx`, `web/src/ProfileViews.jsx`: Added optional `Announcement.banner` (`0024`), shared `_detect_uploaded_image_extension` upload validation & file cleanup, responsive banner rendering across Overview slideshow cards and `Notices & Events` cards, `AnnouncementDetailModal` click-to-view details modal, and generalized `ImageCropModal` (`16:9` banner cropping with re-crop/use-original + 1:1 profile picture cropping); locked PWA manifest `orientation` to `portrait` (`web/vite.config.js`).
  - Added free no-card cloud deploy configuration for **Vercel (frontend PWA) + Render (Django + Gunicorn + WhiteNoise) + TiDB Cloud Starter (MySQL)**: `render.yaml`, `web/vercel.json`, `/api/v1/health/` probe, production `MEDIA_ROOT` serving in `urls.py`, `RENDER_EXTERNAL_HOSTNAME` & `DATABASE_SSL_CA` / TiDB TLS auto-detection in `settings.py`.

Verified `.\.venv\Scripts\python.exe backend\manage.py test core --verbosity 2`, `npm --prefix web test`, and `npm --prefix web run build`.

## Run locally

Configure the root `.env` with `DATABASE_URL`, `DJANGO_DEBUG=true`, and local `WEB_ORIGIN` values. Keep passwords in `.env`, which is ignored by Git. Create the MySQL database with `utf8mb4` if it does not exist.

Backend, from `backend/`:

```powershell
..\.venv\Scripts\python.exe manage.py migrate
..\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

Website, from `web/`:

```powershell
npm ci
npm run dev
```

The current `npm run dev` script builds the app and starts Vite preview on port 5174 (it can select another port if 5174 is occupied). Website: `http://localhost:5174`; API docs (admin-only): `http://localhost:8000/api/docs/`.

On a new device, install Python, Node.js, and MySQL, install backend requirements into a virtual environment, configure that device's `.env`, apply migrations, and install web dependencies. Local processes and ignored secrets do not transfer automatically with the repository.

## Conversation context

The user asked for a project review, to run the project, to use MySQL instead of SQLite, to set the local admin account, and to fix login. Login initially displayed `null` because the actual browser origin was not trusted by Django; adding ports 5174/5175 fixed the browser-style login request. The user also requested Departments above Faculty in the sidebar.

The user then asked how to model students who have a home department while choosing courses/modules in other departments. The agreed approach is to keep home department independent from each course enrollment and permit cross-department course selection, with custom modules constrained to one selected course.

In earlier passes, the user asked to reset non-admin data and seed dummy data, integrate backend throttling and frontend debouncing/throttling, fetch and display live batch details (faculty teaching and student count/list) in the Session form, organize batches and sessions department-wise, merge Batches and Sessions into a unified `Batches & Sessions` workspace with matching filter popovers, animate status tab selections and page/panel transitions, update **Attendance** so both **Calendar** and **Table** views display **batches** and batch student registers, consolidate mobile support into the installable `web/` PWA, add `batch_sync`, multi-course packages/discounts (`0012`–`0020`), Attendance Report analytics, inline session details, portaled dropdowns, and **MIT-ERP** rebranding.

In the latest pass, the user asked to seed the official departments and courses from `https://milestone.ac.in/`, refine performance and mobile responsiveness, align the theme more closely with `https://milestone.ac.in/`, unify `All sessions` styling with `By batch`, add click-to-reveal action drawers across directory/batch/session/fee-student cards, add **Yearly / Monthly / Daily** date filters on **Fees → By student** and **Fees → All transactions**, improve browser back/`Backspace` navigation, add a mobile-app offline prompt and `404`/error handling (standalone desktop `404` without sidebar/header while preserving header and mobile nav on mobile/PWA `404`), and harden backend security (blocking Faculty access to student fees, restricting API schema/docs to Admins, randomizing uploaded image filenames, and adding Django Admin lockout + configurable `DJANGO_ADMIN_URL`). Subsequent follow-ups optimized backend N+1 queries and bulk `batch_sync`, lazy-split `OverviewDashboard`/`DirectoryViews`/`AcademicViews` out of `App.jsx`, added request deduplication and async font loading, and added the **Aggregate fee summary** header (with single **Manage fee** button and per-course read-only fee cards) for multi-enrollment students in **Student Details**.
