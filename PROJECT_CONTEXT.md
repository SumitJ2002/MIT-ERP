# MIT Student ERP — Project Handoff

This file captures the project and conversation context needed to continue work in another session or on another device. Read it together with `README.md` and `docs/system-design.md`.

## Project overview

MIT Student ERP is a student and training management system with:

- Django and Django REST Framework API in `backend/`
- React/Vite web app in `web/`
- Expo mobile client in `mobile/`
- MySQL as the configured database

The web and mobile clients use the same API. Roles are Admin, Faculty, and Student.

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
- The configured MySQL database was cleared at the user's request; only the active `admin` superuser remains. ERP records, other user accounts, groups, admin logs, and sessions were removed. Schema, migration history, Django content types, and permissions remain intact.
- Recreate departments, courses, modules, packages, faculty, and students before enrolling students.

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

The last implementation pass completed `npm run build`, `python manage.py check`, and the MySQL migration successfully. No test suite was run.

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

The current `npm run dev` script builds the app and starts Vite preview on port 5174 (it can select another port if 5174 is occupied). Website: `http://localhost:5174`; API docs: `http://localhost:8000/api/docs/`.

On a new device, install Python, Node.js, and MySQL, install backend requirements into a virtual environment, configure that device's `.env`, apply migrations, and install web dependencies. Local processes and ignored secrets do not transfer automatically with the repository.

## Conversation context

The user asked for a project review, to run the project, to use MySQL instead of SQLite, to set the local admin account, and to fix login. Login initially displayed `null` because the actual browser origin was not trusted by Django; adding ports 5174/5175 fixed the browser-style login request. The user also requested Departments above Faculty in the sidebar.

The user then asked how to model students who have a home department while choosing courses/modules in other departments. The agreed approach is to keep home department independent from each course enrollment and permit cross-department course selection, with custom modules constrained to one selected course.

## Known follow-up considerations

- Assign home departments to any existing student profiles with a null department.
- Create the department/course/module/package catalog before enrolling students.
- Earlier static review noted payment reversals and balance validation are incomplete, and an existing faculty-creation test may need updating for required account credentials. These items were not part of the recent department/enrollment change.
