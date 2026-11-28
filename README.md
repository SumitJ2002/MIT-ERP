# MIT Student ERP

Shared student and training management system. The React website and future Expo client use the same Django REST API and database.

## Phase 1 foundation

The repository now contains a Django/DRF backend foundation and a responsive React/Vite website shell. The backend includes the core identity, student, faculty, course, batch, enrollment, attendance, fee, syllabus, faculty work, status-history, and audit models; JWT and session authentication; role-scoped student, faculty, batch, and enrollment lists; pagination, search, filtering, and OpenAPI/Swagger routes.

## Backend setup

Requires Python 3.11+ and MySQL 8.0+. Django connects through the supported `mysqlclient` driver. Create the database and application user before starting the backend:

```sql
CREATE DATABASE mit_student_erp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'mit_erp'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-strong-password';
GRANT ALL PRIVILEGES ON mit_student_erp.* TO 'mit_erp'@'127.0.0.1';
```

Set `DATABASE_URL` in `.env` to your MySQL host, database, username, and password. `.env.example` contains the local URL format.

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item .env.example .env
Set-Location backend
..\.venv\Scripts\python.exe manage.py makemigrations core
..\.venv\Scripts\python.exe manage.py migrate
..\.venv\Scripts\python.exe manage.py createsuperuser
..\.venv\Scripts\python.exe manage.py runserver
```

API base: `http://127.0.0.1:8000/api/v1/`; Swagger: `/api/docs/`; Django admin: `/admin/`.

Obtain mobile JWT tokens with `POST /api/v1/auth/token/` (`username`, `password`); refresh with `/api/v1/auth/token/refresh/`. The browser can use Django session auth with CSRF protection. The API accepts both methods against the same accounts. Production must set a unique secret, disable debug, configure trusted hosts, and use HTTPS.

## Website setup

```powershell
Copy-Item web/.env.example web/.env
Set-Location web
npm install
npm run dev
```

The website uses `VITE_API_URL` to reach the API. Current screens include login, role-aware workspace shell, navigation, and paginated list views for core resources.

## Data rules

- Admission number is required and unique.
- A student may enroll in different batches over time without duplicating the Student profile; duplicate enrollment in the same batch is blocked.
- Attendance has a unique constraint per class session and enrollment. Present earns 1 point, Late 0.5, Absent and Leave 0; percentage divides earned points by recorded sessions.
- Fee balance is derived from payment transactions. Reversal fields preserve payment history.
- Faculty querysets are scoped to assigned batches; student querysets are scoped to the account’s own records.
- Use synthetic data only during development.

## Planned work

1. Complete Phase 1 forms, admin-managed account setup, migrations, audit hooks, and permission coverage.
2. Add session and attendance workflows, fee/payment APIs, student self-service, and the Expo Android app.
3. Add syllabus progress, faculty tasks/reports, dashboards, status/audit workflows, and validated Excel imports/exports.

Biometrics, GPS, payment gateways, messaging reminders, and parent accounts are outside the first release.
