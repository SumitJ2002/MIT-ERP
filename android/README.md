# MIT-ERP Native Android App (Kotlin + Jetpack Compose)

Native Android client for Milestone Institute of Technology ERP (`com.milestoneinstitute.miterp`), built with **Kotlin 2.1**, **Jetpack Compose + Material 3**, **Retrofit + Kotlinx Serialization**, and **DataStore**.

## Features Matching the PWA
- **Role-Based Shell**: Dynamic sidebar drawer, bottom 5-tab bar, and **Quick Jump** (`Search` button) filtered for `ADMIN`, `STAFF`, `FACULTY`, and `STUDENT`.
- **Authentication & App Lock**: JWT login + automatic refresh (`POST /api/v1/auth/token/` & `token/refresh/`), password reset request/confirm, server URL presets + `/api/v1/health/` ping test, and **4-digit Quick PIN + Biometric** unlock.
- **Offline Cache**: Caches dashboard & profile responses via DataStore and surfaces an offline banner when disconnected.
- **All 13 ERP Modules**:
  1. Overview (KPI cards, Attendance Distribution ring chart, Notices carousel)
  2. Attendance (Calendar month grid, Live Session Details modal with student/faculty attendance marking, Matrix Table, Leave Requests apply/review)
  3. Batches & Sessions (Expandable batch sessions, live faculty conflict check `/api/v1/sessions/check-conflicts/`)
  4. Students (Directory with search/dept/status filters, Detail modal with Certificate Eligibility & Status History, 3-Step Admission Wizard, Enrollments, Admissions Enquiries CRM + Convert)
  5. Fees & Payments (Department ledger, Record Payment, Discount/Waive, Payment Reversal, native PrintManager & Android Share receipt)
  6. Courses (Directory, Syllabus Tracker progress toggles, Exams & Marks scoring)
  7. Modules & Packages
  8. Departments
  9. Faculty (Directory + Tasks & Periodic Reports)
  10. Managing Staff (Admin)
  11. Notices & Events
  12. Audit Logs (Admin filterable log stream + JSON diff modal)
  13. My Profile (Profile edit, Light/Dark/System theme, password/username update, PIN/Biometric lock, Server URL config)

## Prebuilt Android APK
Download and install the signed APK directly on Android 8.0+ (`minSdk 26`):
- [mit-erp-v1.1.0-debug.apk](./releases/mit-erp-v1.1.0-debug.apk)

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
