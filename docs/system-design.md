# MIT Student ERP — Enrollment and Attendance Design

## Core rule

Students enroll in a **course** first. Their enrollment records either a fixed module package or a custom selection of modules. The system then tracks their participation in each selected module and assigns them to a batch for that module. A class session belongs to one batch, and attendance is recorded for that session's roster.

```text
Department ── Faculty
     └────── Course ── Modules

Course ── Fixed module packages

Student ── Course enrollment ── Selected modules ── Module batches ── Class sessions ── Attendance
                     └── Course fee account ── Payment transactions
```

## Data model

| Record | Purpose and key relationships |
| --- | --- |
| Department | Independently managed name, description, and active status. Faculty and courses belong to a department. |
| Course | Program offered by a department, including duration and standard fee. |
| CourseModule | A named module within one course. It inherits the department through its course. Example Data Analytics modules: Python, SQL, Advanced Excel, Tableau, and Power BI. |
| ModulePackage | A named, reusable fixed module set belonging to one course. It contains one or more CourseModules. Package changes apply to future enrollments; existing student selections are preserved. |
| CourseEnrollment | One student's registration in one course. Stores enrollment date, fee agreement, status, and selection mode: fixed package or customized. |
| EnrollmentModule | A snapshot of one module selected for a CourseEnrollment. It may be assigned to one batch for that module. This allows one course enrollment to produce several module enrollments. |
| Batch | A teaching group for exactly one CourseModule, with a name, dates, status, and assigned faculty. Multiple EnrollmentModules can be assigned to one batch. A student can therefore belong to several batches within a course. |
| ClassSession | One dated class meeting for one batch, with start/end time, topic, and notes. |
| Attendance | One status for an EnrollmentModule at a ClassSession. Unique per session and module enrollment. |
| FeeAccount | Course-level fees for a CourseEnrollment. |
| PaymentTransaction | An immutable payment or reversal linked to a FeeAccount. The balance is derived from active transactions. |

Course, module, batch, and enrollment identifiers remain explicit in API responses so desktop and installed mobile PWA screens share the same records.

## Enrollment flow

1. Admin creates a course, its modules, and any fixed module packages.
2. Student selects a course and chooses either a fixed package or custom modules from that course.
3. The API creates one CourseEnrollment and one EnrollmentModule record for every chosen module. It rejects modules belonging to another course and duplicate active enrollment of the same module.
4. Admin creates a batch for one module and assigns students who selected that module. A student can be assigned to multiple module batches, but only to batches for modules they selected.
5. Faculty assigned to the batch schedule and teach its sessions.

For example, a Data Analytics student might choose the fixed package containing Python, SQL, Advanced Excel, Tableau, and Power BI. Another student may customize their selection to Python, SQL, and Advanced Excel. Each student has one course enrollment; their EnrollmentModule records determine which module batches they can join.

## Attendance flow

- Faculty open a class session's roster. The roster consists only of active EnrollmentModules assigned to that session's batch.
- Each roster row starts as **Present**. Faculty change exceptions to **Absent**, **Late**, or **Leave**, then save.
- Saving writes one attendance record for every roster member, including those left as Present. This makes the session denominator complete and avoids treating an unmarked student as absent or silently omitting them.
- Reports can summarize attendance by student, course, module, batch, and date range. Late earns half credit; Present earns full credit; Absent and Leave earn zero, unless institute policy is changed.

## Fees

The fee account belongs to the course enrollment, not to an individual module batch. Payment transactions are recorded against that account. The account balance is calculated from the agreed or assessed total minus non-reversed payments. Students see their own fee balance and transaction history; admins record payments and reversals.

## Permissions

| Capability | Admin | Faculty | Student |
| --- | --- | --- | --- |
| Manage courses, modules, packages, departments, profiles, and accounts | Full access | Read assigned teaching information | Read own course information |
| Create batches and assign selected module enrollments | Full access | Read assigned batches | Read own batches |
| Schedule sessions | All batches | Assigned batches | Read own module sessions |
| Mark or correct attendance | All batches | Assigned batches | Read own attendance |
| Manage fee accounts and payment transactions | Full access | Read only if authorized | Read own account |

Admin receives every faculty capability without faculty assignment limits, in addition to administrative management rights. Faculty actions are scoped to their assigned batches. Student reads are scoped to their own course enrollment, selected modules, sessions, attendance, and fees.

## Interfaces

- **Admin website:** course/module/package setup, student course enrollment, module batch formation and assignment, faculty assignment, sessions, attendance reports, and fees/payments.
- **Faculty website/mobile:** assigned batch and module rosters, session scheduling, attendance marking, and reports for assigned batches.
- **Student website/mobile:** course registration and module selection, selected module/batch schedule, attendance history, and fee/payment history.
- **Mobile API:** JWT authentication against the same Django accounts and role-scoped API used by the website.

The website login remains at `/` on the Vite host. Mobile clients use the Django API host reachable from the device.

## API shape

- `GET/POST /api/v1/courses/`, `/modules/`, `/module-packages/`
- `GET/POST /api/v1/enrollments/` for course-level enrollment and module selection
- `GET/POST /api/v1/batches/` for module-specific teaching groups
- `GET/POST /api/v1/sessions/`
- `GET/POST /api/v1/attendance/` and `GET /api/v1/attendance/report/`
- `GET/POST /api/v1/fee-accounts/` and `/payments/`

Write endpoints enforce the relationships above in serializers/services, not only in the browser. In particular, a batch cannot contain a student who did not select that module, and an attendance record cannot refer to a student outside the session batch roster.

## Migration from the current prototype

The current prototype stores Enrollment against Batch and has module-less legacy batches. The target schema moves enrollment to Course and adds selected-module rows. Existing student/batch enrollments should be backfilled into course enrollments and EnrollmentModule rows after each legacy batch is mapped to its module. Rows without a known module require admin review; they must not be guessed. Once the backfill is verified, the old direct Enrollment-to-Batch relationship can be removed.
