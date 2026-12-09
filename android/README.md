# MIT-ERP Native Android App (Kotlin + Jetpack Compose)

Native Android client for Milestone Institute of Technology ERP (`com.milestoneinstitute.miterp`), built with **Kotlin 2.1**, **Jetpack Compose + Material 3**, **Retrofit + Kotlinx Serialization**, and **DataStore**.

## Features Matching the PWA
- **Role-Based Shell**: Dynamic sidebar drawer, bottom 5-tab bar, and **Quick Jump** (`Search` button) filtered for `ADMIN`, `STAFF`, `FACULTY`, and `STUDENT`.
- **Authentication & App Lock**: JWT login + automatic refresh (`POST /api/v1/auth/token/` & `token/refresh/`), password reset request/confirm, server URL presets + `/api/v1/health/` ping test, and **4-digit Quick PIN + Biometric** unlock.
- **Offline Cache**: Caches dashboard & profile responses via DataStore and surfaces an offline banner when disconnected.
- **All 13 ERP Modules**:
  1. Overview (KPI cards, auto-advancing 5s Events & Notices Slideshow, Attendance Distribution ring chart, Fee Collection % bar, Department Summaries, Running Batches)
  2. Attendance (Calendar month grid, Live Session Details modal with student/faculty attendance marking, Matrix Table + CSV export, Report with Period/Batch/Module filters, Daily Trend Chart + CSV export, Leave Requests apply/review)
  3. Batches & Sessions (Expandable batch sessions, Ongoing/Planned/Completed session sub-tabs, live faculty conflict check `/api/v1/sessions/check-conflicts/`)
  4. Students (Directory with search/dept/status filters & CSV export, Detail modal with Certificate Eligibility & Status History, 3-Step Admission Wizard with password strength checklist & credentials vault logging, Enrollments, Admissions Enquiries CRM + Convert)
  5. Fees & Payments (Department ledger + CSV export, Record Payment, Discount/Waive, Payment Reversal, Transactions CSV export, native PrintManager & Android Share receipt)
  6. Courses (Directory, Syllabus Tracker progress toggles, Exams & Marks scoring)
  7. Modules & Packages
  8. Departments
  9. Faculty (Directory + password strength & credentials vault logging, Tasks & Periodic Reports)
  10. Managing Staff (Admin, multi-select designation preset chips + custom role text, credentials vault logging)
  11. Notices & Events (Gallery or Camera capture + built-in square/wide Image Crop & Rotate preview)
  12. Audit Logs (Admin filterable log stream by Scope/Category/Role/Action/Date + JSON diff modal + CSV export)
  13. My Profile (Profile edit, Gallery/Camera avatar + crop preview, Light/Dark/System theme, password/username update with live strength checklist, PIN/Biometric lock, Issued Credentials Vault, Android Notification settings, GitHub Auto-Updater, Server URL config)

## Prebuilt Android APK
Download and install the signed APK directly on Android 8.0+ (`minSdk 26`):
- [mit-erp-v1.3.0-debug.apk](./releases/mit-erp-v1.3.0-debug.apk)

## Running with the Django Backend
1. Open the `android/` folder in **Android Studio** (AGP 8.7+, JDK 17+, Android SDK 35).
2. Ensure Django is running on port `8000`:
   ```powershell
   .\.venv\Scripts\python.exe backend\manage.py runserver 0.0.0.0:8000
   ```
3. Choose the matching Server URL on the Login screen:
   - **Android Emulator**: `http://10.0.2.2:8000` (default)
   - **Physical Android device via USB**: run `adb reverse tcp:8000 tcp:8000` and tap the **USB ADB 127.0.0.1** chip.
   - **Same Wi-Fi LAN**: enter `http://<your-pc-lan-ip>:8000` (cleartext HTTP is permitted in `network_security_config.xml`).
