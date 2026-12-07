<div align="center">

<img src="web/public/mit-header-logo.webp" alt="MIT-ERP Logo" width="260" />

# MIT-ERP — Student & Training Management System

**Full-stack institute ERP combining a Django REST Framework API with an installable React 19 Progressive Web App (PWA) and Android Trusted Web Activity (TWA) wrapper.**

[![Backend: Django 5.1+](https://img.shields.io/badge/Backend-Django%205.1%2B%20%7C%20DRF-092E20?style=for-the-badge&logo=django&logoColor=white)](backend/requirements.txt)
[![Frontend: React 19 + Vite 6](https://img.shields.io/badge/Frontend-React%2019%20%7C%20Vite%206-61DAFB?style=for-the-badge&logo=react&logoColor=111827)](web/package.json)
[![Database: MySQL 8 / TiDB](https://img.shields.io/badge/Database-MySQL%208%20%2F%20TiDB%20Cloud-4479A1?style=for-the-badge&logo=mysql&logoColor=white)](backend/config/settings.py)
[![Mobile: PWA + Android TWA](https://img.shields.io/badge/Mobile-PWA%20%2B%20Android%20TWA-EC6502?style=for-the-badge&logo=android&logoColor=white)](android-twa/README.md)
[![Auth: Session + JWT](https://img.shields.io/badge/Auth-Session%20%2B%20JWT%20%2B%20WebAuthn-143B35?style=for-the-badge&logo=jsonwebtokens&logoColor=white)](backend/config/settings.py)

<p>
  <a href="#-key-features">Features</a> •
  <a href="#-visual-tour">Visual Tour</a> •
  <a href="#-system-architecture">Architecture</a> •
  <a href="#-roles--access-control">Roles & Security</a> •
  <a href="#-native-pwa--android-twa">PWA & Android APK</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-api-endpoints">API Reference</a> •
  <a href="#-cloud-deployment">Deployment</a>
</p>

</div>

---

## 🏛️ Overview

**MIT-ERP** is built for multi-department training institutes where students belong to a home department, enroll in fixed module packages or custom module subsets across departments, get assigned into module-specific teaching batches, and are tracked across sessions, attendance, assessments, syllabus completion, leave requests, and fee payments from one unified codebase.

A single Django + React deployment powers desktop browsers, installable Android/iOS PWAs, and Google Play Android builds (`android-twa/`) with identical role-scoped API rules.

---

## ✨ Key Features

| Domain | Capabilities |
| :--- | :--- |
| 🎓 **Academic Catalog & Cross-Department Enrollments** | Home-department student profiles (`#MIT-...` permanent admission numbers), per-department courses, modules, multi-course discount packages (`%` or flat waiver), and fixed or custom module enrollments mapped to individual module batches. |
| 📅 **Unified Batches & Sessions** | Department-grouped batch management (`By batch` + `All sessions`), automated due-session generation (`batch_sync` + `manage.py sync_sessions`), inline connected session drawers, timetable conflict detection (`/sessions/check-conflicts/`), and one-click batch creation presets. |
| ✅ **Attendance, Substitutes & Analytics** | Batch-wise Attendance Calendar and student × session register Table, inline Class Session Details (`Present`/`Absent` breakdown, `faculty_status`, substitute faculty selector, active window self-attendance), interactive KPI sparklines, trend/donut charts, and 75% watchlists on Overview. |
| 💳 **Fees, Overdues & Printable Receipts** | Enrollment-level fee accounts with multi-enrollment aggregate summaries, package discounts, immutable `PaymentTransaction` ledgers with non-destructive payment reversals (`/payments/{id}/reverse/`), overdue filtering, date filters (`All`/`Yearly`/`Monthly`/`Daily`), and printable fee receipts. |
| 📋 **Operations, Assessments & Certificates** | Pre-admission enquiry pipeline with one-click student conversion, Syllabus Topic progress tracker, Exams & Marks ledger with automated Completion Certificate eligibility checks, Student Leave Requests synced into attendance, and Faculty Tasks & Periodic Reports. |
| 🔔 **Events Slideshow & Web Push Alerts** | Auto-playing Overview announcements & events carousel with 16:9 image banner cropper (`ImageCropModal`), click-to-view modal (`AnnouncementDetailModal`), role/batch notice isolation, and async VAPID Web Push notifications via `pywebpush` + custom Workbox service worker ([`web/src/sw.js`](web/src/sw.js)). |
| 🛡️ **Audit Logs, Throttling & Hardening** | Full `AuditLog` tracking for data diffs and auth/security events (`ADMIN` only), `STAFF` Managing Staff operational tier, DRF rate limiting (`anon`, `user`, `auth_login`, `auth_credentials`, `auth_reset`, `report`), Admin brute-force lockout, and RFC-4180 CSV exports. |
| 📱 **Native-Feel PWA, Offline Cache & App Lock** | Persistent read-only device snapshot cache (`localStorage`) for offline classrooms, pull-to-refresh gesture indicator, optional 4-digit Quick PIN (salted SHA-256) + WebAuthn Fingerprint/Face ID unlock, Digital Asset Links (`/.well-known/assetlinks.json`), and TWA Android wrapper ([`android-twa/`](android-twa/README.md)). |

---

## 📸 Visual Tour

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

### Mobile PWA Experience (`390×844` Native App Layout)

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

## 🏗️ System Architecture

```mermaid
flowchart LR
  subgraph Client["Client Apps (Desktop Browser / Mobile PWA / Android TWA)"]
    UI["React 19 + Vite 6 Lazy Views"]
    SW["Workbox Service Worker + Push"]
    Cache["Read-Only Offline Snapshot Cache"]
    Lock["4-Digit PIN & WebAuthn Biometric Lock"]
    UI --> SW
    UI --> Cache
    UI --> Lock
  end

  subgraph API["Django 5.1+ & DRF Backend"]
    Auth["Session Auth + SimpleJWT + Throttles"]
    Core["Core ViewSets, Permissions & Batch Sync"]
    Audit["Audit Logger & Security Guard"]
    Push["Async Web Push Dispatcher"]
    TWA["Digital Asset Links JSON"]
    Auth --> Core
    Core --> Audit
    Core --> Push
  end

  subgraph Data["Persistence & Cache"]
    DB["MySQL 8 / TiDB Cloud"]
    Redis["Redis / LocMem Cache"]
    Media["Uploaded Profile Photos & Event Banners"]
  end

  Client -- "HTTPS JSON / FormData" --> Auth
  Client -- "/.well-known/assetlinks.json" --> TWA
  Core --> DB
  Auth --> Redis
  Core --> Media
```

---

## 🔐 Roles & Access Control

MIT-ERP enforces strict backend queryset scoping and permission checks across 4 roles (`User.Role`):

| Capability | 👑 `ADMIN` | 🧑‍💼 `STAFF` *(Managing Staff)* | 👨‍🏫 `FACULTY` | 🎒 `STUDENT` |
| :--- | :---: | :---: | :---: | :---: |
| **Overview Dashboard & Profile Settings** | ✅ Full | ✅ Full | ✅ Assigned | ✅ Own |
| **Departments, Courses, Modules & Packages** | ✅ Manage | ✅ Manage | 📖 Assigned | 📖 Own |
| **Students, Admissions, Archive & Enquiries** | ✅ Manage | ✅ Manage | 📖 Assigned Roster | 📖 Own Profile |
| **Batches, Sessions & Conflict Checks** | ✅ All Batches | ✅ All Batches | ✅ Assigned Batches | 📖 Own Batches |
| **Attendance Marking & Leave Reviews** | ✅ All Sessions | ✅ All Sessions | ✅ Assigned Sessions | ⏱️ Active Window Self-Mark / Leave Request |
| **Fees, Discounts, Payments & Reversals** | ✅ Full Ledger | ✅ Full Ledger | 🚫 Blocked (`403`) | 📖 Own Balance & Receipts |
| **Managing Staff Accounts & Credential Resets** | ✅ Manage | 🚫 Forbidden | 🚫 Forbidden | 🚫 Forbidden |
| **Audit Logs (`DATA` & `ACCESS`), OpenAPI & Django Admin** | ✅ Full (`ADMIN` only) | 🚫 Forbidden | 🚫 Forbidden | 🚫 Forbidden |

---

## 📱 Native PWA & Android TWA

### Built-In Native Web Capabilities
- **Installable PWA**: Configured via `vite-plugin-pwa` (`injectManifest`) with PNG/maskable app icons, `display: standalone`, portrait orientation lock, app shortcuts, and seamless update banners ([`web/vite.config.js`](web/vite.config.js)).
- **Classroom Offline Resilience**: Safe `GET` API responses snapshot automatically to `localStorage` (`mit_erp_offline_cache_v1`), allowing faculty and admins to keep browsing students, batches, timetable sessions, and attendance read-only with sync timestamps whenever classroom connectivity drops.
- **Quick PIN & Biometrics**: Users can enable a device-local 4-digit PIN (and optional WebAuthn platform Fingerprint / Face ID) inside **My Profile → Quick unlock (PIN & Biometric)** with automatic 90-second background lock and cold-boot protection ([`web/src/appLock.js`](web/src/appLock.js)).

### Building an Android APK / Play Store Bundle (`.aab`)
No app rewrite required—wrap your deployed HTTPS domain using Bubblewrap against [`android-twa/twa-manifest.json`](android-twa/twa-manifest.json):

```powershell
# 1. Update domain & package ID in android-twa/twa-manifest.json
# 2. Configure Digital Asset Links env vars on your backend
#    ANDROID_PWA_PACKAGE_NAME=com.milestoneinstitute.miterp
#    ANDROID_PWA_SHA256_FINGERPRINTS=AA:BB:CC:...
# 3. Build APK + App Bundle (requires JDK 17+ & Android SDK via Bubblewrap)
cd android-twa
npx @bubblewrap/cli init --manifest https://<your-domain>/manifest.webmanifest
npx @bubblewrap/cli build
```

> 📖 Full signing & Play Store submission checklist: [`android-twa/README.md`](android-twa/README.md)

---

## 🗂️ Project Structure

```text
MIT-Student-ERP/
├── android-twa/                 # Bubblewrap TWA Android manifest & build guide
│   ├── twa-manifest.json
│   └── README.md
├── backend/
│   ├── config/
│   │   ├── settings.py          # Django, MySQL/TiDB, Redis, JWT, CORS, WhiteNoise, Throttling
│   │   ├── urls.py              # REST router, auth, push, docs, health, .well-known/assetlinks.json
│   │   └── tidb_mysql/          # TiDB Cloud MySQL backend compatibility
│   ├── core/
│   │   ├── management/commands/
│   │   │   ├── seed_demo_data.py # Official departments/courses & synthetic demo dataset
│   │   │   └── sync_sessions.py  # Automated due batch session generator
│   │   ├── migrations/          # Schema migrations (0001 -> 0024)
│   │   ├── models.py            # Identity, Academic, Attendance, Fees, Push, AuditLog models
│   │   ├── serializers.py       # Nested validation, cross-department rules & fee/attendance state
│   │   ├── views.py             # Role-scoped DRF ViewSets, reports, CSV exports & uploads
│   │   ├── batch_sync.py        # Transactional session auto-sync & edit-window logic
│   │   ├── permissions.py       # ADMIN, STAFF, FACULTY, STUDENT permission classes
│   │   ├── audit.py             # Diff & security event audit logger + exception handler
│   │   ├── push.py              # Async pywebpush VAPID broadcaster
│   │   ├── security.py          # Admin brute-force lockout protection
│   │   └── tests.py             # Comprehensive backend test suite (39 tests)
│   └── requirements.txt
├── docs/
│   ├── screenshots/             # Desktop & Mobile showcase screenshots
│   └── system-design.md         # Enrollment, attendance, fee & permission specification
├── web/
│   ├── public/                  # MIT logos, favicons, notification badge & PWA icons
│   ├── src/
│   │   ├── __tests__/erp.test.js # Frontend utility, offline cache & app-lock unit tests (20 tests)
│   │   ├── App.jsx              # Root workspace shell, routing, modals & state synchronization
│   │   ├── api.js               # CSRF/Session fetch wrapper, error formatting & offline cache
│   │   ├── appLock.js           # Salted SHA-256 Quick PIN & WebAuthn biometric helpers
│   │   ├── pwa.js               # SW registration, install prompt & Web Push opt-in controller
│   │   ├── shared.jsx           # Icons, portaled dropdowns, cropper, pull-to-refresh & AppLock UI
│   │   ├── sw.js                # Custom Workbox injectManifest service worker + push handlers
│   │   └── *Views.jsx           # Lazy-loaded sections (Overview, Attendance, Fees, Audit, etc.)
│   ├── package.json
│   ├── vercel.json              # Optional standalone frontend Vercel deployment config
│   └── vite.config.js           # Vite 6 + Workbox PWA manifest configuration
├── .env.example                 # Template for backend & integration secrets
├── render.yaml                  # Single-service Render Web Service + WhiteNoise blueprint
└── PROJECT_CONTEXT.md           # Engineering architecture & feature handoff log
```

---

## ⚡ Quick Start

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**
- **MySQL 8.0+** (or **TiDB Cloud Serverless** for cloud deployments)

### 1. Database Preparation (MySQL)

```sql
CREATE DATABASE mit_student_erp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'mit_erp'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-strong-password';
GRANT ALL PRIVILEGES ON mit_student_erp.* TO 'mit_erp'@'127.0.0.1';
FLUSH PRIVILEGES;
```

### 2. Backend Setup (PowerShell)

```powershell
# Clone and create virtual environment
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Configure environment variables
Copy-Item .env.example .env
# Edit .env with your DATABASE_URL, DJANGO_SECRET_KEY, and local WEB_ORIGIN

# Migrate database & optionally seed synthetic institute data
.\.venv\Scripts\python.exe backend\manage.py migrate
.\.venv\Scripts\python.exe backend\manage.py seed_demo_data

# Create your admin account (if not seeded/customized) and run API
.\.venv\Scripts\python.exe backend\manage.py createsuperuser
.\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8000
```

> 🔗 Backend runs on **`http://127.0.0.1:8000`** (`Swagger UI` at `/api/docs/` for Admin users).

### 3. Frontend Web & PWA Setup (PowerShell)

```powershell
npm --prefix web ci
npm --prefix web run dev
```

> 🌐 Vite PWA preview launches at **`http://localhost:5174`** (installable over `localhost` or HTTPS).  
> During local development without a separate Vercel proxy, configure `VITE_API_URL` or proxy `/api` & `/media` to `http://127.0.0.1:8000`.

---

## ⚙️ Environment Variables

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `DJANGO_SECRET_KEY` | Backend | **Required outside debug mode.** Long random secret key. |
| `DJANGO_DEBUG` | Backend | `true` locally; set `false` in production. |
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

## 🔌 API Endpoints

All API endpoints are mounted under `/api/v1/` with Session + JWT auth and OpenAPI docs at `/api/docs/`:

| Group | Key Endpoints |
| :--- | :--- |
| **Auth & Profile** | `GET /auth/csrf/`, `POST /auth/session/`, `POST /auth/logout/`, `POST /auth/token/`, `POST /auth/token/refresh/`, `GET/PATCH /auth/me/`, `POST /auth/credentials/`, `POST /auth/password-reset/`, `POST /auth/password-reset/confirm/` |
| **Directory & Staff** | `/students/`, `/faculty/`, `/managing-staff/`, `/enquiries/`, `/enquiries/{id}/convert/`, `/students/{id}/certificate-eligibility/`, `/status-history/` |
| **Academics & Progress** | `/departments/`, `/courses/`, `/modules/`, `/module-packages/`, `/enrollments/`, `/syllabus-topics/`, `/syllabus-progress/`, `/assessments/`, `/assessment-scores/` |
| **Scheduling & Attendance** | `/batches/`, `/sessions/`, `/sessions/check-conflicts/`, `/sessions/{id}/details/`, `/sessions/{id}/faculty-attendance/`, `/attendance/`, `POST /attendance/mark-session/`, `GET /attendance/report/`, `/leave-requests/`, `/leave-requests/{id}/review/` |
| **Fees & Notices** | `/fee-records/`, `/payments/`, `POST /payments/{id}/reverse/`, `/announcements/` |
| **Ops, Push & TWA** | `/audit-logs/`, `/push/config/`, `/push/subscribe/`, `/push/unsubscribe/`, `GET /health/`, `GET /.well-known/assetlinks.json` |

---

## 🧪 Testing & Verification

Run backend Django tests and frontend Vitest specs locally:

```powershell
# Backend test suite (39 tests: models, roles, attendance windows, throttles, audit logs, TWA assetlinks)
.\.venv\Scripts\python.exe backend\manage.py test core --noinput

# Frontend unit tests (20 tests: formatting, permissions, offline cache, Quick PIN hashing & lock)
npm --prefix web test

# Production PWA build & Workbox precache bundle
npm --prefix web run build
```

---

## ☁️ Cloud Deployment

MIT-ERP ships with turnkey zero-cost cloud hosting configs ([`render.yaml`](render.yaml) & [`web/vercel.json`](web/vercel.json)):

1. **Single-Service Hosting (Render + TiDB Cloud Starter)**:
   - Render runs [`render.yaml`](render.yaml): builds `web/dist`, runs `collectstatic`, applies Django migrations, and serves both the API and Vite PWA cleanly via Gunicorn + WhiteNoise with `/api/v1/health/` checks.
   - Connect a serverless MySQL cluster (`DATABASE_URL` pointing to TiDB Cloud); SSL CA verification configures automatically.
2. **Optional Split Frontend (Vercel)**:
   - Deploy `web/` via [`web/vercel.json`](web/vercel.json) with `VITE_API_URL` and rewrite rules pointing `/api/*` and `/media/*` to your backend origin.

---

<div align="center">

Built for **Milestone Institute of Technology** · **MIT-ERP**

</div>
