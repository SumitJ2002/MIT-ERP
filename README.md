<div align="center">

<img src="web/public/mit-header-logo.webp" alt="MIT-ERP Logo" width="260" />

# MIT-ERP — Student & Training Management System

**Full-stack institute ERP uniting a Django REST Framework API, an installable React 19 Progressive Web App (PWA), and a Native Android App (Kotlin + Jetpack Compose) with full UI and role-scoped parity.**

[![Backend: Django 5.1+](https://img.shields.io/badge/Backend-Django%205.1%2B%20%7C%20DRF-092E20?style=for-the-badge&logo=django&logoColor=white)](backend/requirements.txt)
[![Frontend: React 19 + Vite 6](https://img.shields.io/badge/Frontend-React%2019%20%7C%20Vite%206-61DAFB?style=for-the-badge&logo=react&logoColor=111827)](web/package.json)
[![Android: Kotlin 2.1 + Compose](https://img.shields.io/badge/Android-Kotlin%202.1%20%7C%20Compose%20M3-3DDC84?style=for-the-badge&logo=android&logoColor=111827)](android/README.md)
[![Database: MySQL 8 / TiDB](https://img.shields.io/badge/Database-MySQL%208%20%2F%20TiDB%20Cloud-4479A1?style=for-the-badge&logo=mysql&logoColor=white)](backend/config/settings.py)
[![Auth: JWT + Session + Biometric](https://img.shields.io/badge/Auth-JWT%20%2B%20Session%20%2B%20Biometric-143B35?style=for-the-badge&logo=jsonwebtokens&logoColor=white)](backend/config/settings.py)

<p>
  <a href="#-key-features">Features</a> •
  <a href="#-visual-tour">Visual Tour</a> •
  <a href="#-native-android-app--pwa">Android &amp; PWA</a> •
  <a href="#-system-architecture">Architecture</a> •
  <a href="#-roles--security">Roles &amp; Security</a> •
  <a href="#-project-structure">Structure</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-api-endpoints">API Reference</a> •
  <a href="#-cloud-deployment">Deployment</a>
</p>

</div>

---

## Overview

**MIT-ERP** is engineered for multi-department training institutes where students belong to a home department, enroll in fixed module packages or custom module subsets across departments, join module-specific teaching batches, and are tracked across scheduled sessions, attendance, assessments, syllabus completion, leave requests, and fee payments from one synchronized platform.

A single **Django 5.1 + DRF** backend powers:
- **Desktop & Mobile PWA** (`web/`) built with React 19, Vite 6, Workbox Service Worker, and Web Push.
- **Native Android App** (`android/`) built with Kotlin 2.1, Jetpack Compose Material 3, Retrofit, DataStore, Biometric Prompt, and GitHub Releases auto-update checks.
- **Google Play TWA Option** (`android-twa/`) using Bubblewrap + Digital Asset Links.

---

## Key Features

| Domain | Capabilities |
| :--- | :--- |
| **Academic Catalog & Cross-Department Enrollments** | Home-department student profiles (`#MIT-...` permanent admission numbers), per-department courses, modules, multi-course discount packages (`%` or flat waiver), and fixed or custom module enrollments mapped to individual module batches. |
| **Unified Batches & Sessions** | Department-grouped batch hierarchies (`By batch` + `All sessions`), automated due-session generation (`batch_sync` + `manage.py sync_sessions`), inline connected session drawers, timetable conflict detection (`/sessions/check-conflicts/`), and one-click batch creation presets. |
| **Attendance, Substitutes & Analytics** | Batch-wise Calendar & student-by-session register Table, inline Class Session Details (`Present`/`Late`/`Leave`/`Absent` breakdown, `faculty_status`, substitute faculty selector, active window self-attendance), interactive KPI cards, trend/donut charts, and 75% watchlists on Overview. |
| **Fees, Discounts, Ledgers & Receipts** | Department -> Student -> Course collapsible fee ledgers, chronological `All transactions` receipt ledger grouped by date, inline course payment history by date, occasion discounts, non-destructive payment reversals (`/payments/{id}/reverse/`), date filters, CSV exports, and printable/shareable receipts. |
| **People, Enquiries & Institute Ops** | Multi-tab Students workspace (`Directory`, `By enrollment`, `Enquiries & leads` CRM + admission wizard), Faculty (`Directory` + `Tasks & Reports`), Admin-only `Managing Staff` multi-role directory, Syllabus tracker, Exams & Marks + Completion Certificate eligibility, and Student/Faculty Leave Requests. |
| **Events Slideshow & Push Notifications** | Auto-playing Overview Events & Notices carousel with 16:9 image banner cropper, tap-to-view announcement details, role/batch notice isolation, and async VAPID Web Push notifications via `pywebpush` + Workbox (`web/src/sw.js`). |
| **Audit Logs, Throttling & Hardening** | Immutable `AuditLog` tracking for data diffs and auth/security events (`ADMIN` only), `STAFF` Managing Staff operational tier, DRF rate limiting (`anon`, `user`, `auth_login`, `auth_credentials`, `auth_reset`, `report`), Admin brute-force lockout, and RFC-4180 CSV exports. |
| **Native Android + Offline + App Lock** | Animated PWA-matched splash screen (`MitSplashScreen`), PWA-style bottom-sheet modals (`MitModalSheet`), DataStore offline snapshot & live connectivity recovery, 4-digit Quick PIN + Biometric/WebAuthn unlock, and GitHub Releases APK update checker (`GitHubUpdater`). |

---

## Visual Tour

### Desktop Workspace & Attendance Analytics

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Overview &amp; Events Slideshow</strong><br />
      <img src="docs/screenshots/desktop-overview.png" alt="MIT-ERP Desktop Overview" />
    </td>
    <td width="50%" align="center">
      <strong>Attendance Report &amp; KPI Analytics</strong><br />
      <img src="docs/screenshots/desktop-analytics.png" alt="MIT-ERP Attendance Analytics Dashboard" />
    </td>
  </tr>
</table>

### Mobile PWA & Native App Layout (`390×844`)

<table>
  <tr>
    <td width="33%" align="center">
      <strong>Students &amp; Enquiries</strong><br />
      <img src="docs/screenshots/mobile-students.png" alt="Mobile Students Directory" />
    </td>
    <td width="33%" align="center">
      <strong>Batches &amp; Connected Sessions</strong><br />
      <img src="docs/screenshots/mobile-batches-sessions.png" alt="Mobile Batches and Connected Sessions" />
    </td>
    <td width="33%" align="center">
      <strong>Attendance Calendar &amp; Register</strong><br />
      <img src="docs/screenshots/mobile-attendance.png" alt="Mobile Attendance Calendar" />
    </td>
  </tr>
</table>

---

## Native Android App & PWA

### Native Android Client (`android/`)
Built with **Kotlin 2.1**, **Jetpack Compose (Material 3)**, **Retrofit + Kotlinx Serialization**, **OkHttp**, **Coil**, **DataStore**, and **AndroidX Biometric**:
- **MIT Brand & Splash Parity**: Milestone orange/emerald palette (`#EC6502`, `#143B35`), animated MIT splash screen ([`MitSplashScreen.kt`](android/app/src/main/java/com/milestoneinstitute/miterp/ui/components/MitSplashScreen.kt)), light/dark/system themes, and PWA-matched rounded slide-up modal sheets ([`MitModalSheet`](android/app/src/main/java/com/milestoneinstitute/miterp/ui/components/MitComponents.kt)).
- **Complete Screen Parity**:
  - **Overview**: KPI cards, 5s auto-advancing Events & Notices slideshow with banner previews, Attendance Distribution ring + Fee Collection progress, Department rollups, Running Batches, and Attendance Report charts.
  - **Attendance**: Month calendar with live Today focus and batch cards, Session Details sheet with student/faculty status + alternate faculty marking, Student-by-Session Matrix Table + CSV export, Analytics Report, and Leave Requests apply/review.
  - **Batches & Sessions**: Collapsible Department -> Batch cards with inline connected session lists, multi-facet filters, All Sessions segmented ledger, and live faculty conflict detection (`/api/v1/sessions/check-conflicts/`).
  - **Students, Departments, Faculty & Managing Staff**: PWA-matched directory cards with role-colored initial rings, expandable inline actions, 3-step Admission Wizard, Enrollments & Enquiries CRM, Faculty Tasks & Periodic Reports, and Managing Staff multi-select responsibility chips.
  - **Fees & Transactions**: Department -> Student -> Course fee ledger with inline date-grouped payment history alongside the chronological `All transactions` receipt ledger, occasion discount presets, payment reversal, Android `PrintManager` PDF receipts, `ShareSheet` receipts, and CSV exports.
  - **My Profile (in Bottom & Drawer Navigation)**: Profile editing with camera/gallery cropper, account security checklist, 4-digit PIN + Biometric lock, Issued Credentials Vault, Server URL switcher + `/api/v1/health/` ping, and **GitHub Releases OTA Auto-Updater** ([`GitHubUpdater.kt`](android/app/src/main/java/com/milestoneinstitute/miterp/core/update/GitHubUpdater.kt)).
- **Prebuilt Debug APK**: [`android/releases/mit-erp-v1.3.0-debug.apk`](android/releases/mit-erp-v1.3.0-debug.apk) (Android 8.0+ / `minSdk 26`). Detailed guide in [`android/README.md`](android/README.md).

### Progressive Web App (`web/`) & Optional TWA (`android-twa/`)
- **Installable PWA**: `vite-plugin-pwa` (`injectManifest`) with maskable icons, portrait lock, app shortcuts, prompt-based `"App update ready"` reload banners, and classroom read-only `localStorage` offline cache ([`web/src/pwa.js`](web/src/pwa.js), [`web/src/sw.js`](web/src/sw.js)).
- **Quick PIN & Biometric Lock**: Salted SHA-256 4-digit PIN + WebAuthn platform biometrics with 90-second background lock ([`web/src/appLock.js`](web/src/appLock.js)).
- **Bubblewrap TWA**: `/.well-known/assetlinks.json` backend support + [`android-twa/twa-manifest.json`](android-twa/twa-manifest.json) for wrapping a hosted HTTPS PWA into Play Store `.aab` bundles.

---

## System Architecture

```mermaid
flowchart LR
  subgraph Web["Desktop Browser & Mobile PWA (web/)"]
    WUI["React 19 + Vite 6 Lazy Views"]
    SW["Workbox Service Worker + Push"]
    WCache["Read-Only Snapshot Cache + App Lock"]
    WUI --> SW
    WUI --> WCache
  end

  subgraph Android["Native Android App (android/)"]
    AUI["Jetpack Compose M3 + MIT Brand"]
    ANet["Retrofit + OkHttp + JWT Refresh"]
    AData["DataStore Cache + Biometric + Updater"]
    AUI --> ANet
    AUI --> AData
  end

  subgraph API["Django 5.1+ & DRF Backend (backend/)"]
    Auth["JWT + Session Auth + DRF Throttles"]
    Core["Role-Scoped ViewSets & Batch Sync"]
    Audit["Audit Logger & Admin Lockout Guard"]
    Push["Async Web Push + AssetLinks"]
    Auth --> Core
    Core --> Audit
    Core --> Push
  end

  subgraph Data["Persistence & Storage"]
    DB["MySQL 8 / TiDB Cloud"]
    Redis["Redis / LocMem Cache"]
    Media["Uploaded Avatars & Event Banners"]
  end

  Web -- "HTTPS JSON / FormData" --> Auth
  Android -- "Bearer JWT JSON / Multipart" --> Auth
  Core --> DB
  Auth --> Redis
  Core --> Media
```

---

## Roles & Security

MIT-ERP enforces strict backend queryset scoping and DRF permission classes across 4 roles (`User.Role`):

| Capability | `ADMIN` | `STAFF` *(Managing Staff)* | `FACULTY` | `STUDENT` |
| :--- | :---: | :---: | :---: | :---: |
| **Overview Dashboard & My Profile** | Full | Full | Assigned | Own |
| **Departments, Courses, Modules & Packages** | Manage | Manage | Assigned | Own |
| **Students, Admissions, Archive & Enquiries** | Manage | Manage | Assigned Roster | Own Profile |
| **Batches, Sessions & Conflict Checks** | All Batches | All Batches | Assigned Batches | Own Batches |
| **Attendance Marking & Leave Reviews** | All Sessions | All Sessions | Assigned Sessions | Active Window Self-Mark / Leave Request |
| **Fees, Discounts, Payments & Reversals** | Full Ledger | Full Ledger | Blocked (`403`) | Own Balance & Receipts |
| **Managing Staff Accounts & Credential Resets** | Manage | Forbidden | Forbidden | Forbidden |
| **Audit Logs (`DATA` & `ACCESS`), OpenAPI & Django Admin** | Full (`ADMIN` only) | Forbidden | Forbidden | Forbidden |

---

## Project Structure

```text
MIT-Student-ERP/
├── android/                     # Native Android Kotlin + Jetpack Compose Material 3 app
│   ├── app/src/main/java/com/milestoneinstitute/miterp/
│   │   ├── core/                # Network (Retrofit, JWT, Offline tracking), DataStore, Theme, GitHubUpdater
│   │   └── ui/                  # MitErpApp shell, Auth, AppLock, MitSplashScreen, MitComponents & Screens
│   ├── gradle/libs.versions.toml # Version catalog (AGP 8.7.3, Kotlin 2.1.0, Compose BOM 2024.12.01)
│   ├── releases/                # Prebuilt mit-erp-v1.3.0-debug.apk
│   └── README.md
├── android-twa/                 # Bubblewrap TWA Android manifest & Play Store build guide
│   ├── twa-manifest.json
│   └── README.md
├── backend/
│   ├── config/
│   │   ├── settings.py          # Django, MySQL/TiDB, Redis, JWT-first DRF Auth, CORS, WhiteNoise, Throttling
│   │   ├── urls.py              # REST router, auth, push, docs, health, .well-known/assetlinks.json
│   │   └── tidb_mysql/          # TiDB Cloud MySQL backend compatibility
│   ├── core/
│   │   ├── management/commands/ # seed_demo_data & sync_sessions commands
│   │   ├── migrations/          # Schema migrations (0001 -> 0024)
│   │   ├── models.py            # Identity, Academic, Attendance, Fees, Push, AuditLog models
│   │   ├── serializers.py       # Nested validation, cross-department rules & fee/attendance state
│   │   ├── views.py             # Role-scoped DRF ViewSets, reports, CSV exports & media uploads
│   │   ├── batch_sync.py        # Transactional session auto-sync & edit-window logic
│   │   ├── permissions.py       # ADMIN, STAFF, FACULTY, STUDENT permission classes
│   │   ├── audit.py             # Diff & security event audit logger + exception handler
│   │   ├── push.py              # Async pywebpush VAPID broadcaster
│   │   ├── security.py          # Admin brute-force lockout protection
│   │   └── tests.py             # Backend test suite
│   └── requirements.txt
├── docs/
│   ├── screenshots/             # Desktop & Mobile UI showcase screenshots
│   └── system-design.md         # Enrollment, attendance, fee & permission specification
├── web/
│   ├── public/                  # MIT brand logos, favicons, notification badge & PWA icons
│   ├── src/
│   │   ├── __tests__/erp.test.js # Frontend utility, offline cache & app-lock Vitest specs
│   │   ├── App.jsx              # Root workspace shell, routing, modals & state synchronization
│   │   ├── api.js               # CSRF/Session fetch wrapper, error formatting & offline cache
│   │   ├── appLock.js           # Salted SHA-256 Quick PIN & WebAuthn biometric helpers
│   │   ├── pwa.js               # SW registration, install prompt & Web Push opt-in controller
│   │   ├── shared.jsx           # Icons, portaled dropdowns, cropper, pull-to-refresh & AppLock UI
│   │   ├── sw.js                # Custom Workbox injectManifest service worker + push handlers
│   │   └── *Views.jsx           # Lazy-loaded views (Overview, Attendance, Fees, Directory, Profile, etc.)
│   ├── package.json
│   ├── vercel.json              # Optional standalone frontend Vercel config
│   └── vite.config.js           # Vite 6 + Workbox PWA manifest config
├── .env.example                 # Template for backend & integration secrets
├── render.yaml                  # Single-service Render Web Service + WhiteNoise blueprint
└── PROJECT_CONTEXT.md           # Engineering architecture & session handoff log
```

---

## Quick Start

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**
- **MySQL 8.0+** (or **TiDB Cloud Serverless**)
- **Android Studio / JDK 17+ & Android SDK 35** *(for building the native Android APK)*

### 1. Database Preparation (MySQL)

```sql
CREATE DATABASE mit_student_erp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'mit_erp'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-strong-password';
GRANT ALL PRIVILEGES ON mit_student_erp.* TO 'mit_erp'@'127.0.0.1';
FLUSH PRIVILEGES;
```

### 2. Backend Setup (PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

Copy-Item .env.example .env
# Edit .env with DATABASE_URL, DJANGO_SECRET_KEY, and WEB_ORIGIN

.\.venv\Scripts\python.exe backend\manage.py migrate
.\.venv\Scripts\python.exe backend\manage.py seed_demo_data
.\.venv\Scripts\python.exe backend\manage.py createsuperuser

# Bind 0.0.0.0:8000 if testing from a physical phone on LAN or ADB reverse
.\.venv\Scripts\python.exe backend\manage.py runserver 0.0.0.0:8000
```

> Backend API runs on `http://127.0.0.1:8000` (`Swagger UI` at `/api/docs/` for Admin users).

### 3. Web PWA Setup (PowerShell)

```powershell
npm --prefix web ci
npm --prefix web run dev
```

> Launches at `http://localhost:5174` (installable over `localhost` or HTTPS).

### 4. Native Android Setup & Phone Testing (PowerShell)

```powershell
Push-Location android
.\gradlew.bat testDebugUnitTest assembleDebug --no-watch-fs
Pop-Location

# Optional: install directly onto USB/wireless ADB phone & forward backend/web ports
adb reverse tcp:8000 tcp:8000
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

> Inside the Android login screen, tap **Server URL** and choose `http://10.0.2.2:8000` (Emulator), `http://127.0.0.1:8000` (USB/ADB reverse), or `http://<your-lan-ip>:8000` (same Wi-Fi).

---

## Environment Variables

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `DJANGO_SECRET_KEY` | Backend | **Required outside debug mode.** Long random secret key. |
| `DJANGO_DEBUG` | Backend | `true` locally; `false` in production. |
| `DJANGO_ALLOWED_HOSTS` | Backend | Comma-separated hostnames (auto-includes `RENDER_EXTERNAL_HOSTNAME`). |
| `DATABASE_URL` | Backend | MySQL connection string (`mysql://user:pass@host:3306/mit_student_erp?charset=utf8mb4`). |
| `DATABASE_SSL_CA` | Backend | Optional TLS CA path (auto-detected for `tidbcloud.com`). |
| `WEB_ORIGIN` | Backend | Comma-separated CORS/CSRF trusted frontend origins. |
| `DJANGO_ADMIN_URL` | Backend | Custom admin path slug in production (disabled if blank). |
| `ADMIN_LOGIN_MAX_ATTEMPTS` | Backend | Failed Django Admin logins before lockout (`5`). |
| `ADMIN_LOGIN_LOCKOUT_SECONDS` | Backend | Lockout window in seconds (`900`). |
| `REDIS_URL` | Backend | Optional Redis cache URL for shared throttle/session caching. |
| `VAPID_PUBLIC_KEY` / `PRIVATE_KEY` | Backend | Optional ECDSA VAPID keys for PWA Web Push notifications. |
| `VAPID_ADMIN_EMAIL` | Backend | Contact URI for Web Push (`mailto:...`). |
| `ANDROID_PWA_PACKAGE_NAME` | Backend | Android TWA package ID served at `/.well-known/assetlinks.json`. |
| `ANDROID_PWA_SHA256_FINGERPRINTS` | Backend | Comma-separated SHA-256 signing fingerprints for TWA verification. |
| `VITE_API_URL` | Frontend | Optional explicit backend base URL when hosting frontend separately. |

---

## API Endpoints

All API endpoints are mounted under `/api/v1/` with JWT + Session auth and Admin-only OpenAPI docs at `/api/docs/`:

| Group | Key Endpoints |
| :--- | :--- |
| **Auth & Profile** | `GET /auth/csrf/`, `POST /auth/session/`, `POST /auth/logout/`, `POST /auth/token/`, `POST /auth/token/refresh/`, `GET/PATCH /auth/me/`, `POST /auth/credentials/`, `POST /auth/password-reset/`, `POST /auth/password-reset/confirm/` |
| **Directory & Staff** | `/students/`, `/faculty/`, `/managing-staff/`, `/enquiries/`, `/enquiries/{id}/convert/`, `/students/{id}/certificate-eligibility/`, `/status-history/` |
| **Academics & Progress** | `/departments/`, `/courses/`, `/modules/`, `/module-packages/`, `/enrollments/`, `/syllabus-topics/`, `/syllabus-progress/`, `/assessments/`, `/assessment-scores/` |
| **Scheduling & Attendance** | `/batches/`, `/sessions/`, `/sessions/check-conflicts/`, `/sessions/{id}/details/`, `/sessions/{id}/faculty-attendance/`, `/attendance/`, `POST /attendance/mark-session/`, `GET /attendance/report/`, `/leave-requests/`, `/leave-requests/{id}/review/` |
| **Fees & Notices** | `/fee-records/`, `/payments/`, `POST /payments/{id}/reverse/`, `/announcements/` |
| **Ops, Push & Health** | `/audit-logs/`, `/push/config/`, `/push/subscribe/`, `/push/unsubscribe/`, `GET /health/`, `GET /.well-known/assetlinks.json` |

---

## Testing & Verification

```powershell
# Backend Django tests
.\.venv\Scripts\python.exe backend\manage.py test core --noinput

# Frontend Vitest unit specs & production PWA bundle
npm --prefix web test
npm --prefix web run build

# Android unit tests & debug APK build
Push-Location android; .\gradlew.bat testDebugUnitTest assembleDebug --no-watch-fs; Pop-Location
```

---

## Cloud Deployment

MIT-ERP ships with turnkey hosting blueprints ([`render.yaml`](render.yaml) & [`web/vercel.json`](web/vercel.json)):

1. **Single-Service Hosting (Render + TiDB Cloud Starter)**:
   - Render runs [`render.yaml`](render.yaml): builds `web/dist`, runs `collectstatic`, applies Django migrations, and serves both the API and Vite PWA cleanly via Gunicorn + WhiteNoise with `/api/v1/health/` checks.
   - Connect a serverless MySQL cluster (`DATABASE_URL` pointing to TiDB Cloud); SSL CA verification configures automatically.
2. **Optional Split Frontend (Vercel)**:
   - Deploy `web/` via [`web/vercel.json`](web/vercel.json) with `VITE_API_URL` and rewrite rules pointing `/api/*` and `/media/*` to your backend origin.

---

<div align="center">

Built for **Milestone Institute of Technology** · **MIT-ERP**

</div>
