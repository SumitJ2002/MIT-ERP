import os
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from .batch_sync import sync_due_batches
from .models import (
    Announcement,
    Assessment,
    AssessmentScore,
    Attendance,
    AuditLog,
    Batch,
    ClassSession,
    Course,
    CourseModule,
    CourseModulePackage,
    Department,
    Enquiry,
    Enrollment,
    EnrollmentModule,
    Faculty,
    FacultyReport,
    FacultyTask,
    FeeRecord,
    LeaveRequest,
    ManagingStaff,
    Payment,
    PushSubscription,
    StatusHistory,
    Student,
    SyllabusProgress,
    SyllabusTopic,
    User,
)
from .serializers import AttendanceSerializer


class CoreIntegrityTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username="admin", email="admin@example.test", password="safe-test-password", role=User.Role.ADMIN)
        self.student_user = User.objects.create_user(username="student", email="student@example.test", password="safe-test-password", role=User.Role.STUDENT)
        self.faculty_user = User.objects.create_user(username="faculty", email="faculty@example.test", password="safe-test-password", role=User.Role.FACULTY)
        self.student = Student.objects.create(user=self.student_user, admission_number="MIT-1001", name="Example Student")
        self.faculty = Faculty.objects.create(user=self.faculty_user, name="Example Faculty")
        self.course = Course.objects.create(name="Example Course", standard_fee=Decimal("1200.00"))
        self.batch = Batch.objects.create(course=self.course, name="Weekday", start_date=date(2026, 1, 1))
        self.batch.faculty.add(self.faculty)
        self.enrollment = Enrollment.objects.create(student=self.student, batch=self.batch, agreed_fee=Decimal("1000.00"))

    def test_admission_number_is_unique(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Student.objects.create(admission_number="MIT-1001", name="Duplicate")

    def test_attendance_is_unique_per_session_and_enrollment(self):
        session = ClassSession.objects.create(batch=self.batch, date=date(2026, 1, 2), starts_at=time(9), ends_at=time(10), created_by=self.admin)
        Attendance.objects.create(session=session, enrollment=self.enrollment, status=Attendance.Status.PRESENT, marked_by=self.faculty_user)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Attendance.objects.create(session=session, enrollment=self.enrollment, status=Attendance.Status.ABSENT, marked_by=self.admin)

    def test_attendance_serializer_exposes_batch_and_department(self):
        dept = Department.objects.create(name="Data Science")
        self.course.department = dept
        self.course.save(update_fields=["department"])
        session = ClassSession.objects.create(batch=self.batch, date=date(2026, 1, 3), starts_at=time(9), ends_at=time(10), created_by=self.admin)
        att = Attendance.objects.create(session=session, enrollment=self.enrollment, status=Attendance.Status.PRESENT, marked_by=self.faculty_user)
        payload = AttendanceSerializer(att).data
        self.assertEqual(payload["batch_id"], self.batch.id)
        self.assertEqual(payload["batch_name"], self.batch.name)
        self.assertEqual(payload["course_name"], self.course.name)
        self.assertEqual(payload["department_name"], "Data Science")

    def test_fee_balance_is_derived_from_payment_transactions(self):
        fee = FeeRecord.objects.create(enrollment=self.enrollment, total_fee=Decimal("1000.00"))
        Payment.objects.create(fee_record=fee, amount=Decimal("350.00"), method="CASH", recorded_by=self.admin)
        self.assertEqual(fee.total_paid, Decimal("350.00"))
        self.assertEqual(fee.balance, Decimal("650.00"))

    def test_student_and_faculty_lists_are_record_scoped(self):
        other = Student.objects.create(admission_number="MIT-2002", name="Private Student")
        client = APIClient()
        client.force_authenticate(self.student_user)
        response = client.get("/api/v1/students/")
        self.assertEqual([row["admission_number"] for row in response.data["results"]], [self.student.admission_number])
        client.force_authenticate(self.faculty_user)
        response = client.get("/api/v1/students/")
        self.assertEqual([row["admission_number"] for row in response.data["results"]], [self.student.admission_number])
        self.assertNotEqual(self.student.pk, other.pk)

    def test_only_admin_can_manage_faculty_profiles(self):
        client = APIClient()
        client.force_authenticate(self.faculty_user)
        response = client.post("/api/v1/faculty/", {"name": "Blocked Profile"}, format="json")
        self.assertEqual(response.status_code, 403)
        client.force_authenticate(self.admin)
        response = client.post("/api/v1/faculty/", {"name": "New Instructor", "department": "Science", "account_username": "new-instructor", "account_password": "safe-test-password"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["name"], "New Instructor")


class ThrottleTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_login_endpoint_is_rate_limited(self):
        client = APIClient()
        with patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"auth_login": "2/minute"}):
            for _ in range(2):
                res = client.post("/api/v1/auth/session/", {"username": "nope", "password": "wrong"}, format="json")
                self.assertEqual(res.status_code, 400)
            throttled = client.post("/api/v1/auth/session/", {"username": "nope", "password": "wrong"}, format="json")
            self.assertEqual(throttled.status_code, 429)

    def test_attendance_report_is_rate_limited(self):
        admin = User.objects.create_user(username="throttle_admin", email="tadmin@example.test", password="safe-test-password", role=User.Role.ADMIN)
        client = APIClient()
        client.force_authenticate(admin)
        with patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"report": "2/minute"}):
            for _ in range(2):
                res = client.get("/api/v1/attendance/report/")
                self.assertEqual(res.status_code, 200)
            throttled = client.get("/api/v1/attendance/report/")
            self.assertEqual(throttled.status_code, 429)


class AttendanceWorkflowTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(username="att_admin", email="att_admin@example.test", password="safe-test-password", role=User.Role.ADMIN)
        self.faculty_user = User.objects.create_user(username="att_faculty", email="att_fac@example.test", password="safe-test-password", role=User.Role.FACULTY)
        self.student1_user = User.objects.create_user(username="MIT-5001", email="stu1@example.test", password="safe-test-password", role=User.Role.STUDENT)
        self.student2_user = User.objects.create_user(username="MIT-5002", email="stu2@example.test", password="safe-test-password", role=User.Role.STUDENT)
        self.outsider_user = User.objects.create_user(username="MIT-5003", email="stu3@example.test", password="safe-test-password", role=User.Role.STUDENT)

        self.dept = Department.objects.create(name="AI & Data")
        self.course = Course.objects.create(name="Python Bootcamp", department=self.dept, standard_fee=Decimal("1000.00"))
        self.module = CourseModule.objects.create(course=self.course, name="Python Core")
        self.other_module = CourseModule.objects.create(course=self.course, name="SQL Core")
        self.faculty = Faculty.objects.create(user=self.faculty_user, name="Prof. Ada", department="AI & Data")

        self.batch = Batch.objects.create(course=self.course, module=self.module, name="Batch A", start_date=date(2026, 1, 1))
        self.batch.faculty.add(self.faculty)
        self.other_batch = Batch.objects.create(course=self.course, module=self.other_module, name="Batch B", start_date=date(2026, 1, 1))

        self.stu1 = Student.objects.create(user=self.student1_user, admission_number="MIT-5001", name="Alice", department=self.dept)
        self.stu2 = Student.objects.create(user=self.student2_user, admission_number="MIT-5002", name="Bob", department=self.dept)
        self.stu3 = Student.objects.create(user=self.outsider_user, admission_number="MIT-5003", name="Charlie", department=self.dept)

        enr1 = Enrollment.objects.create(student=self.stu1, course=self.course, agreed_fee=Decimal("1000.00"))
        enr2 = Enrollment.objects.create(student=self.stu2, course=self.course, agreed_fee=Decimal("1000.00"))
        enr3 = Enrollment.objects.create(student=self.stu3, course=self.course, agreed_fee=Decimal("1000.00"))
        self.em1 = EnrollmentModule.objects.create(enrollment=enr1, module=self.module, batch=self.batch)
        self.em2 = EnrollmentModule.objects.create(enrollment=enr2, module=self.module, batch=self.batch)
        self.em3 = EnrollmentModule.objects.create(enrollment=enr3, module=self.other_module, batch=self.other_batch)

    def test_session_creation_and_mark_session_default_to_absent(self):
        client = APIClient()
        client.force_authenticate(self.faculty_user)
        res = client.post("/api/v1/sessions/", {"batch": self.batch.id, "date": "2026-06-01", "starts_at": "10:00:00", "ends_at": "11:00:00", "topic": "Intro"}, format="json")
        self.assertEqual(res.status_code, 201)
        session_id = res.data["id"]

        rows = Attendance.objects.filter(session_id=session_id).order_by("enrollment_module_id")
        self.assertEqual(rows.count(), 2)
        self.assertTrue(all(r.status == Attendance.Status.ABSENT for r in rows))

        mark_res = client.post("/api/v1/attendance/mark-session/", {"session": session_id, "present": [self.em1.id]}, format="json")
        self.assertEqual(mark_res.status_code, 200)
        self.assertEqual(Attendance.objects.get(session_id=session_id, enrollment_module=self.em1).status, Attendance.Status.PRESENT)
        self.assertEqual(Attendance.objects.get(session_id=session_id, enrollment_module=self.em2).status, Attendance.Status.ABSENT)

    def test_student_views_batchmates_and_updates_own_only_during_active_session(self):
        tz = timezone.get_current_timezone()
        active_now = timezone.make_aware(datetime(2026, 6, 15, 10, 30), tz)
        before_start = timezone.make_aware(datetime(2026, 6, 15, 9, 45), tz)
        after_end = timezone.make_aware(datetime(2026, 6, 15, 11, 15), tz)

        session = ClassSession.objects.create(batch=self.batch, date=date(2026, 6, 15), starts_at=time(10, 0), ends_at=time(11, 0), created_by=self.admin)
        other_session = ClassSession.objects.create(batch=self.other_batch, date=date(2026, 6, 15), starts_at=time(10, 0), ends_at=time(11, 0), created_by=self.admin)
        att1 = Attendance.objects.create(session=session, enrollment_module=self.em1, status=Attendance.Status.ABSENT, marked_by=self.admin)
        att2 = Attendance.objects.create(session=session, enrollment_module=self.em2, status=Attendance.Status.ABSENT, marked_by=self.admin)
        att3 = Attendance.objects.create(session=other_session, enrollment_module=self.em3, status=Attendance.Status.ABSENT, marked_by=self.admin)

        stu_client = APIClient()
        stu_client.force_authenticate(self.student1_user)

        with patch("core.batch_sync.timezone.now", return_value=active_now):
            list_res = stu_client.get("/api/v1/attendance/")
            self.assertEqual(list_res.status_code, 200)
            results = list_res.data["results"]
            self.assertEqual({r["id"] for r in results}, {att1.id, att2.id})
            self.assertNotIn(att3.id, {r["id"] for r in results})
            own_row = next(r for r in results if r["id"] == att1.id)
            peer_row = next(r for r in results if r["id"] == att2.id)
            self.assertTrue(own_row["is_own"])
            self.assertTrue(own_row["can_student_edit"])
            self.assertFalse(peer_row["is_own"])
            self.assertFalse(peer_row["can_student_edit"])

            # Own update succeeds during active window
            ok_res = stu_client.patch(f"/api/v1/attendance/{att1.id}/", {"status": "PRESENT"}, format="json")
            self.assertEqual(ok_res.status_code, 200)
            self.assertEqual(ok_res.data["status"], "PRESENT")

            # Cannot update classmate attendance
            peer_res = stu_client.patch(f"/api/v1/attendance/{att2.id}/", {"status": "PRESENT"}, format="json")
            self.assertEqual(peer_res.status_code, 403)

            # Student cannot set LATE directly
            late_res = stu_client.patch(f"/api/v1/attendance/{att1.id}/", {"status": "LATE"}, format="json")
            self.assertEqual(late_res.status_code, 400)

        # Blocked before session starts
        with patch("core.batch_sync.timezone.now", return_value=before_start):
            early_res = stu_client.patch(f"/api/v1/attendance/{att1.id}/", {"status": "ABSENT"}, format="json")
            self.assertEqual(early_res.status_code, 403)

        # Blocked after session ends, while Faculty/Admin can still update
        with patch("core.batch_sync.timezone.now", return_value=after_end):
            late_window_res = stu_client.patch(f"/api/v1/attendance/{att1.id}/", {"status": "ABSENT"}, format="json")
            self.assertEqual(late_window_res.status_code, 403)

            fac_client = APIClient()
            fac_client.force_authenticate(self.faculty_user)
            fac_res = fac_client.patch(f"/api/v1/attendance/{att2.id}/", {"status": "LATE"}, format="json")
            self.assertEqual(fac_res.status_code, 200)
            self.assertEqual(fac_res.data["status"], "LATE")

    def test_session_details_and_faculty_absent_alternate_workflow(self):
        tz = timezone.get_current_timezone()
        active_now = timezone.make_aware(datetime(2026, 12, 5, 10, 30), tz)
        after_end = timezone.make_aware(datetime(2026, 12, 5, 12, 0), tz)

        session = ClassSession.objects.create(
            batch=self.batch, date=date(2026, 12, 5), starts_at=time(10, 0), ends_at=time(11, 0), topic="Graphs", created_by=self.admin
        )
        alt_free_user = User.objects.create_user(username="fac_alt", email="alt@example.test", password="safe-test-password", role=User.Role.FACULTY)
        alt_free = Faculty.objects.create(user=alt_free_user, name="Prof. Alternate", department="AI & Data")
        busy_user = User.objects.create_user(username="fac_busy", email="busy@example.test", password="safe-test-password", role=User.Role.FACULTY)
        busy_fac = Faculty.objects.create(user=busy_user, name="Prof. Busy", department="AI & Data")
        busy_batch = Batch.objects.create(course=self.course, module=self.other_module, name="Concurrent Batch", start_date=date(2026, 12, 1), status=Batch.Status.ACTIVE)
        busy_batch.faculty.add(busy_fac)
        ClassSession.objects.create(
            batch=busy_batch, date=date(2026, 12, 5), starts_at=time(10, 15), ends_at=time(11, 15), topic="Busy Slot", created_by=self.admin
        )

        stu_client = APIClient()
        stu_client.force_authenticate(self.student1_user)
        outsider_client = APIClient()
        outsider_client.force_authenticate(self.outsider_user)

        with patch("core.batch_sync.timezone.now", return_value=active_now):
            details_res = stu_client.get(f"/api/v1/sessions/{session.id}/details/")
            self.assertEqual(details_res.status_code, 200)
            self.assertEqual(details_res.data["session"]["faculty_status"], "PRESENT")
            avail_ids = [item["id"] for item in details_res.data["available_alternate_faculty"]]
            self.assertIn(alt_free.id, avail_ids)
            self.assertNotIn(self.faculty.id, avail_ids)
            self.assertNotIn(busy_fac.id, avail_ids)
            self.assertTrue(details_res.data["permissions"]["can_mark_faculty"])
            self.assertTrue(details_res.data["permissions"]["can_mark_own_attendance"])

            # Selecting a busy faculty is rejected
            bad_alt = stu_client.post(
                f"/api/v1/sessions/{session.id}/faculty-attendance/",
                {"faculty_status": "ABSENT", "alternate_faculty": busy_fac.id},
                format="json",
            )
            self.assertEqual(bad_alt.status_code, 400)

            # Student marks faculty absent and chooses available alternate faculty
            ok_alt = stu_client.post(
                f"/api/v1/sessions/{session.id}/faculty-attendance/",
                {"faculty_status": "ABSENT", "alternate_faculty": alt_free.id},
                format="json",
            )
            self.assertEqual(ok_alt.status_code, 200)
            self.assertEqual(ok_alt.data["session"]["faculty_status"], "ABSENT")
            self.assertEqual(ok_alt.data["session"]["alternate_faculty"], alt_free.id)
            self.assertEqual(ok_alt.data["session"]["alternate_faculty_name"], "Prof. Alternate")

            # Student marks own attendance only, blocked on peer
            own_att = next(row for row in ok_alt.data["attendance"] if row["is_own"])
            peer_att = next(row for row in ok_alt.data["attendance"] if not row["is_own"])
            self.assertEqual(stu_client.patch(f"/api/v1/attendance/{own_att['id']}/", {"status": "PRESENT"}, format="json").status_code, 200)
            self.assertEqual(stu_client.patch(f"/api/v1/attendance/{peer_att['id']}/", {"status": "PRESENT"}, format="json").status_code, 403)

            # Non-enrolled student cannot mark faculty absent
            self.assertEqual(
                outsider_client.post(f"/api/v1/sessions/{session.id}/faculty-attendance/", {"faculty_status": "ABSENT"}, format="json").status_code,
                403,
            )

            # Alternate faculty can view session details
            alt_client = APIClient()
            alt_client.force_authenticate(alt_free_user)
            self.assertEqual(alt_client.get(f"/api/v1/sessions/{session.id}/details/").status_code, 200)

        # Student blocked from marking faculty after session ends, Admin can restore to PRESENT
        with patch("core.batch_sync.timezone.now", return_value=after_end):
            self.assertEqual(
                stu_client.post(f"/api/v1/sessions/{session.id}/faculty-attendance/", {"faculty_status": "ABSENT"}, format="json").status_code,
                403,
            )
            admin_client = APIClient()
            admin_client.force_authenticate(self.admin)
            restore_res = admin_client.post(
                f"/api/v1/sessions/{session.id}/faculty-attendance/",
                {"faculty_status": "PRESENT"},
                format="json",
            )
            self.assertEqual(restore_res.status_code, 200)
            self.assertEqual(restore_res.data["session"]["faculty_status"], "PRESENT")
            self.assertIsNone(restore_res.data["session"]["alternate_faculty"])


class BatchAutoSessionAndValidationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(username="sync_admin", email="sync_admin@example.test", password="safe-test-password", role=User.Role.ADMIN)
        self.faculty_user = User.objects.create_user(username="sync_fac", email="sync_fac@example.test", password="safe-test-password", role=User.Role.FACULTY)
        self.student_user = User.objects.create_user(username="MIT-6001", email="sync_stu@example.test", password="safe-test-password", role=User.Role.STUDENT)

        self.dept = Department.objects.create(name="Cloud")
        self.course = Course.objects.create(name="AWS", department=self.dept, standard_fee=Decimal("1500.00"))
        self.module = CourseModule.objects.create(course=self.course, name="EC2 & IAM")
        self.faculty = Faculty.objects.create(user=self.faculty_user, name="Prof. Linus", department="Cloud")
        self.student = Student.objects.create(user=self.student_user, admission_number="MIT-6001", name="Grace", department=self.dept)

        # Mon, Wed, Fri schedule from Mon 2026-12-07 to Fri 2026-12-11
        self.batch = Batch.objects.create(
            course=self.course,
            module=self.module,
            name="EC2 MWF Morning",
            start_date=date(2026, 12, 7),
            end_date=date(2026, 12, 11),
            schedule=[{"days": ["Mon", "Wed", "Fri"], "starts_at": "10:00", "ends_at": "11:30"}],
            status=Batch.Status.ACTIVE,
        )
        self.batch.faculty.add(self.faculty)
        enr = Enrollment.objects.create(student=self.student, course=self.course, agreed_fee=Decimal("1500.00"))
        self.em = EnrollmentModule.objects.create(enrollment=enr, module=self.module, batch=self.batch)

    def test_auto_creates_sessions_at_start_time_without_duplicating_manual_sessions(self):
        tz = timezone.get_current_timezone()
        # Admin pre-creates Wednesday session manually with a custom topic
        ClassSession.objects.create(
            batch=self.batch,
            date=date(2026, 12, 9),
            starts_at=time(10, 0),
            ends_at=time(11, 30),
            topic="IAM Deep Dive",
            created_by=self.faculty_user,
        )

        # Before Monday's 10:00 start -> nothing auto-created yet
        before_first = timezone.make_aware(datetime(2026, 12, 7, 9, 55), tz)
        sync_due_batches(now=before_first, force=True)
        self.assertEqual(ClassSession.objects.filter(batch=self.batch).count(), 1)

        # At Monday 10:05 -> Monday auto-session ("Session 2 ..." or chronological) created with default ABSENT attendance
        monday_active = timezone.make_aware(datetime(2026, 12, 7, 10, 5), tz)
        sync_due_batches(now=monday_active, force=True)
        mon_session = ClassSession.objects.get(batch=self.batch, date=date(2026, 12, 7))
        self.assertIn("EC2 MWF Morning", mon_session.topic)
        self.assertTrue(mon_session.topic.startswith("Session "))
        self.assertEqual(
            Attendance.objects.get(session=mon_session, enrollment_module=self.em).status,
            Attendance.Status.ABSENT,
        )

        # Wednesday at 10:15 -> manual "IAM Deep Dive" preserved, NOT duplicated
        wed_active = timezone.make_aware(datetime(2026, 12, 9, 10, 15), tz)
        sync_due_batches(now=wed_active, force=True)
        self.assertEqual(ClassSession.objects.filter(batch=self.batch, date=date(2026, 12, 9)).count(), 1)
        self.assertEqual(ClassSession.objects.get(batch=self.batch, date=date(2026, 12, 9)).topic, "IAM Deep Dive")

    def test_marks_batch_crosses_validation_date_unless_completed_or_cancelled(self):
        tz = timezone.get_current_timezone()
        after_end_date = timezone.make_aware(datetime(2026, 12, 12, 9, 0), tz)

        completed_batch = Batch.objects.create(
            course=self.course,
            module=self.module,
            name="Already Completed Batch",
            start_date=date(2026, 12, 1),
            end_date=date(2026, 12, 5),
            status=Batch.Status.COMPLETED,
        )

        client = APIClient()
        client.force_authenticate(self.admin)
        with patch("core.batch_sync.timezone.now", return_value=after_end_date):
            res = client.get("/api/v1/batches/")
            self.assertEqual(res.status_code, 200)

        self.batch.refresh_from_db()
        completed_batch.refresh_from_db()
        self.assertEqual(self.batch.status, Batch.Status.CROSSES_VALIDATION)
        self.assertEqual(completed_batch.status, Batch.Status.COMPLETED)
        # Fri 2026-12-11 session was also created automatically before stopping at end_date
        self.assertTrue(ClassSession.objects.filter(batch=self.batch, date=date(2026, 12, 11)).exists())

    def test_admin_and_faculty_can_update_session_with_remarks(self):
        session = ClassSession.objects.create(
            batch=self.batch,
            date=date(2026, 12, 7),
            starts_at=time(10, 0),
            ends_at=time(11, 30),
            topic="Session 1 - EC2 MWF Morning",
            created_by=self.admin,
        )
        stu_client = APIClient()
        stu_client.force_authenticate(self.student_user)
        self.assertEqual(
            stu_client.patch(f"/api/v1/sessions/{session.id}/", {"remarks": "Blocked"}, format="json").status_code,
            403,
        )

        fac_client = APIClient()
        fac_client.force_authenticate(self.faculty_user)
        fac_res = fac_client.patch(
            f"/api/v1/sessions/{session.id}/",
            {"topic": "EC2 Instances Lab", "remarks": "Completed hands-on lab"},
            format="json",
        )
        self.assertEqual(fac_res.status_code, 200)
        self.assertEqual(fac_res.data["remarks"], "Completed hands-on lab")

        adm_client = APIClient()
        adm_client.force_authenticate(self.admin)
        adm_res = adm_client.patch(
            f"/api/v1/sessions/{session.id}/",
            {"remarks": "Verified lab notes"},
            format="json",
        )
        self.assertEqual(adm_res.status_code, 200)
        self.assertEqual(adm_res.data["remarks"], "Verified lab notes")

    def test_future_planned_session_blocks_attendance_for_everyone(self):
        tz = timezone.get_current_timezone()
        before_session = timezone.make_aware(datetime(2026, 12, 10, 9, 0), tz)
        client = APIClient()
        client.force_authenticate(self.faculty_user)

        with patch("core.batch_sync.timezone.now", return_value=before_session):
            ses_res = client.post(
                "/api/v1/sessions/",
                {"batch": self.batch.id, "date": "2026-12-10", "starts_at": "10:00:00", "ends_at": "11:30:00", "topic": "Future Topic"},
                format="json",
            )
            self.assertEqual(ses_res.status_code, 201)
            self.assertEqual(ses_res.data["session_status"], "PLANNED")
            future_session_id = ses_res.data["id"]

            # No default attendance rows created for future planned session
            self.assertEqual(Attendance.objects.filter(session_id=future_session_id).count(), 0)

            # Admin and Faculty cannot mark attendance on future planned session
            mark_res = client.post(
                "/api/v1/attendance/mark-session/",
                {"session": future_session_id, "present": [self.em.id]},
                format="json",
            )
            self.assertEqual(mark_res.status_code, 403)

            client.force_authenticate(self.admin)
            create_res = client.post(
                "/api/v1/attendance/",
                {"session": future_session_id, "enrollment_module": self.em.id, "status": "PRESENT"},
                format="json",
            )
            self.assertEqual(create_res.status_code, 403)


class CoursePricingAndDiscountTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(username="fee_admin", email="fee_admin@example.test", password="safe-test-password", role=User.Role.ADMIN)
        self.student_user = User.objects.create_user(username="MIT-7001", email="fee_stu@example.test", password="safe-test-password", role=User.Role.STUDENT)
        self.dept = Department.objects.create(name="Engineering")
        self.course = Course.objects.create(name="Full Stack Dev", department=self.dept, standard_fee=Decimal("24000.00"))
        self.m1 = CourseModule.objects.create(course=self.course, name="Frontend")
        self.m2 = CourseModule.objects.create(course=self.course, name="Backend")
        self.m3 = CourseModule.objects.create(course=self.course, name="DevOps")
        self.default_pkg = CourseModulePackage.objects.create(course=self.course, name="Full Program", fee=Decimal("24000.00"), is_default=True)
        self.default_pkg.modules.set([self.m1, self.m2, self.m3])
        self.custom_pkg = CourseModulePackage.objects.create(course=self.course, name="Core Web Bundle", fee=Decimal("16000.00"), is_default=False)
        self.custom_pkg.modules.set([self.m1, self.m2])
        self.student = Student.objects.create(user=self.student_user, admission_number="MIT-7001", name="Priya", department=self.dept)

    def test_default_and_custom_package_pricing_and_occasion_discount(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)

        # Creating a default package via API takes course.standard_fee automatically
        pkg_res = adm.post(
            "/api/v1/module-packages/",
            {
                "course": self.course.id,
                "name": "Standard Track",
                "modules": [self.m1.id, self.m2.id, self.m3.id],
                "is_default": True,
            },
            format="json",
        )
        self.assertEqual(pkg_res.status_code, 201)
        self.assertEqual(Decimal(pkg_res.data["effective_fee"]), Decimal("24000.00"))

        # Customized package requires fee input
        missing_fee_pkg = adm.post(
            "/api/v1/module-packages/",
            {
                "course": self.course.id,
                "name": "Weekend Custom Track",
                "modules": [self.m1.id, self.m3.id],
                "is_default": False,
            },
            format="json",
        )
        self.assertEqual(missing_fee_pkg.status_code, 400)

        # Student admission with default package + occasion discount uses course standard_fee minus discount
        stu_res = adm.post(
            "/api/v1/students/",
            {
                "admission_number": "MIT-7002",
                "name": "Rohan",
                "department": self.dept.id,
                "account_username": "MIT-7002",
                "account_password": "safe-test-password",
                "course": self.course.id,
                "selection_type": "FIXED",
                "package": self.default_pkg.id,
                "discount_amount": "2000.00",
                "discount_reason": "Diwali Offer",
            },
            format="json",
        )
        self.assertEqual(stu_res.status_code, 201)
        summary = stu_res.data["fee_summary"]
        self.assertEqual(summary["base_fee"], "24000.00")
        self.assertEqual(summary["discount_amount"], "2000.00")
        self.assertEqual(summary["discount_reason"], "Diwali Offer")
        self.assertEqual(summary["total_fee"], "22000.00")

        # Customized package enrollment uses custom package fee minus scholarship discount
        pkg_enr = adm.post(
            "/api/v1/enrollments/",
            {
                "student": self.student.id,
                "course": self.course.id,
                "selection_type": "FIXED",
                "package": self.custom_pkg.id,
                "discount_amount": "1500.00",
                "discount_reason": "Merit Scholarship",
            },
            format="json",
        )
        self.assertEqual(pkg_enr.status_code, 201)
        self.assertEqual(pkg_enr.data["fee_summary"]["base_fee"], "16000.00")
        self.assertEqual(pkg_enr.data["fee_summary"]["total_fee"], "14500.00")
        self.assertEqual(pkg_enr.data["fee_summary"]["discount_reason"], "Merit Scholarship")

        # Updating discount via fee endpoint recomputes net payable and rejects excessive discount
        fee_id = pkg_enr.data["fee_summary"]["id"]
        bad_patch = adm.patch(f"/api/v1/fee-records/{fee_id}/", {"discount_amount": "20000.00"}, format="json")
        self.assertEqual(bad_patch.status_code, 400)
        ok_patch = adm.patch(
            f"/api/v1/fee-records/{fee_id}/",
            {"discount_amount": "3000.00", "discount_reason": "Founder's Day Concession"},
            format="json",
        )
        self.assertEqual(ok_patch.status_code, 200)
        self.assertEqual(Decimal(ok_patch.data["total_fee"]), Decimal("13000.00"))
        self.assertEqual(ok_patch.data["discount_reason"], "Founder's Day Concession")

    def test_student_self_enrollment_is_blocked(self):
        stu = APIClient()
        stu.force_authenticate(self.student_user)

        blocked = stu.post(
            "/api/v1/enrollments/",
            {
                "course": self.course.id,
                "selection_type": "CUSTOM",
                "module_ids": [self.m1.id, self.m2.id],
            },
            format="json",
        )
        self.assertEqual(blocked.status_code, 403)

    def test_multi_course_package_validates_modules_and_pricing(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)
        course2 = Course.objects.create(name="Cloud Track", department=self.dept, standard_fee=Decimal("16000.00"))
        c2_mod = CourseModule.objects.create(course=course2, name="Kubernetes")
        other_course = Course.objects.create(name="Security Track", department=self.dept, standard_fee=Decimal("10000.00"))
        other_mod = CourseModule.objects.create(course=other_course, name="AppSec")

        bad = adm.post(
            "/api/v1/module-packages/",
            {
                "courses": [self.course.id, course2.id],
                "name": "Invalid Cross-Course Bundle",
                "modules": [self.m1.id, other_mod.id],
                "fee": "30000.00",
                "is_default": False,
            },
            format="json",
        )
        self.assertEqual(bad.status_code, 400)

        custom_bundle = adm.post(
            "/api/v1/module-packages/",
            {
                "courses": [self.course.id, course2.id],
                "name": "Full Stack + Cloud Bundle",
                "modules": [self.m1.id, c2_mod.id],
                "fee": "31000.00",
                "is_default": False,
            },
            format="json",
        )
        self.assertEqual(custom_bundle.status_code, 201)
        self.assertEqual(set(custom_bundle.data["courses"]), {self.course.id, course2.id})
        self.assertEqual(Decimal(custom_bundle.data["effective_fee"]), Decimal("31000.00"))

        default_bundle = adm.post(
            "/api/v1/module-packages/",
            {
                "courses": [self.course.id, course2.id],
                "name": "Combined Default Bundle",
                "modules": [self.m1.id, c2_mod.id],
                "is_default": True,
            },
            format="json",
        )
        self.assertEqual(default_bundle.status_code, 201)
        self.assertEqual(Decimal(default_bundle.data["effective_fee"]), Decimal("40000.00"))

    def test_existing_student_enroll_later_and_additional_cross_department_course(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)

        other_dept = Department.objects.create(name="Design")
        other_course = Course.objects.create(name="UI/UX Studio", department=other_dept, standard_fee=Decimal("18000.00"))
        CourseModule.objects.create(course=other_course, name="Figma Systems")

        # 1. Admit student with no course yet ("Enroll later")
        stu_res = adm.post(
            "/api/v1/students/",
            {
                "admission_number": "MIT-7010",
                "name": "Neha",
                "department": self.dept.id,
                "account_username": "MIT-7010",
                "account_password": "safe-test-password",
            },
            format="json",
        )
        self.assertEqual(stu_res.status_code, 201)
        student_id = stu_res.data["id"]
        self.assertIsNone(stu_res.data["fee_summary"])

        # 2. Enroll existing student in first course via PATCH /students/{id}/
        first_enroll = adm.patch(
            f"/api/v1/students/{student_id}/",
            {
                "name": "Neha",
                "department": self.dept.id,
                "course": self.course.id,
                "selection_type": "FIXED",
                "package": self.default_pkg.id,
                "discount_amount": "2000.00",
                "discount_reason": "Early Bird",
            },
            format="json",
        )
        self.assertEqual(first_enroll.status_code, 200)
        first_enr_id = first_enroll.data["fee_summary"]["enrollment_id"]
        self.assertEqual(first_enroll.data["fee_summary"]["total_fee"], "22000.00")

        # 3. Enroll same student in an additional course from a different department
        second_enroll = adm.patch(
            f"/api/v1/students/{student_id}/",
            {
                "name": "Neha",
                "department": self.dept.id,
                "course": other_course.id,
                "selection_type": "FIXED",
                "discount_amount": "1000.00",
                "discount_reason": "Sibling Discount",
            },
            format="json",
        )
        self.assertEqual(second_enroll.status_code, 200)
        enr_list = adm.get(f"/api/v1/enrollments/?student={student_id}")
        self.assertEqual(enr_list.status_code, 200)
        self.assertEqual(len(enr_list.data["results"]), 2)

        # 4. Update fee specifically on first enrollment without touching second enrollment
        fee_update = adm.patch(
            f"/api/v1/students/{student_id}/",
            {
                "name": "Neha",
                "department": self.dept.id,
                "enrollment_id": first_enr_id,
                "discount_amount": "4000.00",
                "discount_reason": "Merit Scholarship",
            },
            format="json",
        )
        self.assertEqual(fee_update.status_code, 200)
        enr_1 = Enrollment.objects.get(pk=first_enr_id)
        self.assertEqual(enr_1.fee_record.total_fee, Decimal("20000.00"))
        self.assertEqual(enr_1.fee_record.discount_reason, "Merit Scholarship")

    def test_payment_updates_fee_record_status_and_exposes_department_fields(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)

        enr = Enrollment.objects.create(
            student=self.student,
            course=self.course,
            selection_type=Enrollment.SelectionType.FIXED,
            agreed_fee=Decimal("20000.00"),
            status="ACTIVE",
        )
        fee = FeeRecord.objects.create(enrollment=enr, total_fee=Decimal("20000.00"))

        fee_res = adm.get(f"/api/v1/fee-records/{fee.id}/")
        self.assertEqual(fee_res.status_code, 200)
        self.assertEqual(fee_res.data["department_name"], self.dept.name)
        self.assertEqual(fee_res.data["student_id"], self.student.id)
        self.assertEqual(fee_res.data["status"], "OPEN")

        # Full payment automatically switches FeeRecord status to PAID
        pay_res = adm.post(
            "/api/v1/payments/",
            {"fee_record": fee.id, "amount": "20000.00", "method": "CASH", "reference": "RCPT-101"},
            format="json",
        )
        self.assertEqual(pay_res.status_code, 201)
        fee.refresh_from_db()
        self.assertEqual(fee.status, "PAID")
        self.assertEqual(fee.balance, Decimal("0.00"))

        fee_after_pay = adm.get(f"/api/v1/fee-records/{fee.id}/")
        self.assertEqual(fee_after_pay.status_code, 200)
        self.assertEqual(fee_after_pay.data["payment_count"], 1)
        self.assertEqual(len(fee_after_pay.data["payments"]), 1)
        self.assertEqual(fee_after_pay.data["payments"][0]["reference"], "RCPT-101")

        # Editing a mistaken payment amount automatically syncs balance & FeeRecord status
        edit_pay = adm.patch(
            f"/api/v1/payments/{pay_res.data['id']}/",
            {"amount": "15000.00"},
            format="json",
        )
        self.assertEqual(edit_pay.status_code, 200)
        fee.refresh_from_db()
        self.assertEqual(fee.status, "OPEN")
        self.assertEqual(fee.balance, Decimal("5000.00"))

        # Deleting the payment automatically reverts status to OPEN
        del_res = adm.delete(f"/api/v1/payments/{pay_res.data['id']}/")
        self.assertEqual(del_res.status_code, 204)
        fee.refresh_from_db()
        self.assertEqual(fee.status, "OPEN")
        self.assertEqual(fee.balance, Decimal("20000.00"))

    def test_faculty_cannot_access_student_fees_or_public_schema(self):
        faculty_user = User.objects.create_user(
            username="fee_faculty",
            email="fee_faculty@example.test",
            password="safe-test-password",
            role=User.Role.FACULTY,
        )
        faculty = Faculty.objects.create(user=faculty_user, name="Prof. Privacy", department="Full Stack")
        mod = CourseModule.objects.create(course=self.course, name="Privacy Mod")
        batch = Batch.objects.create(course=self.course, module=mod, name="Batch Sec", start_date=date(2026, 2, 1))
        batch.faculty.add(faculty)

        enr = Enrollment.objects.create(student=self.student, course=self.course, agreed_fee=Decimal("18000.00"))
        EnrollmentModule.objects.create(enrollment=enr, module=mod, batch=batch)
        fee = FeeRecord.objects.create(enrollment=enr, total_fee=Decimal("18000.00"))
        pay = Payment.objects.create(fee_record=fee, amount=Decimal("4000.00"), method="CASH", recorded_by=self.admin)

        fac = APIClient()
        fac.force_authenticate(faculty_user)
        self.assertEqual(fac.get("/api/v1/fee-records/").status_code, 403)
        self.assertEqual(fac.get(f"/api/v1/fee-records/{fee.id}/").status_code, 403)
        self.assertEqual(fac.get("/api/v1/payments/").status_code, 403)
        self.assertEqual(fac.get(f"/api/v1/payments/{pay.id}/").status_code, 403)

        stu_list = fac.get("/api/v1/students/")
        self.assertEqual(stu_list.status_code, 200)
        self.assertTrue(stu_list.data["results"])
        self.assertNotIn("fee_summary", stu_list.data["results"][0])

        enr_list = fac.get("/api/v1/enrollments/")
        self.assertEqual(enr_list.status_code, 200)
        self.assertTrue(enr_list.data["results"])
        self.assertNotIn("fee_summary", enr_list.data["results"][0])
        self.assertNotIn("agreed_fee", enr_list.data["results"][0])

        # Student still sees their own fees (read-only)
        stu = APIClient()
        stu.force_authenticate(self.student_user)
        self.assertEqual(stu.get("/api/v1/fee-records/").status_code, 200)
        self.assertEqual(stu.get("/api/v1/payments/").status_code, 200)
        self.assertIn("fee_summary", stu.get("/api/v1/enrollments/").data["results"][0])

        # API schema & Swagger docs require admin staff access
        anon = APIClient()
        self.assertIn(anon.get("/api/schema/").status_code, (401, 403))
        self.assertIn(anon.get("/api/docs/").status_code, (401, 403))
        self.assertEqual(fac.get("/api/schema/").status_code, 403)

        adm = APIClient()
        adm.force_authenticate(self.admin)
        self.assertEqual(adm.get("/api/schema/").status_code, 200)


class DjangoAdminSecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.staff_user = User.objects.create_user(
            username="staff_guard",
            email="staff_guard@example.test",
            password="StrongStaffPassword!1",
            role=User.Role.ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.non_staff_user = User.objects.create_user(
            username="nonstaff_student",
            email="nonstaff@example.test",
            password="StrongStudentPassword!1",
            role=User.Role.STUDENT,
        )

    def test_admin_login_locks_out_after_repeated_failures_and_clears_on_success(self):
        from django.conf import settings
        from django.test import override_settings

        if not settings.ADMIN_URL:
            self.skipTest("Django Admin is disabled when ADMIN_URL is empty")

        login_url = f"/{settings.ADMIN_URL}login/"
        with override_settings(ADMIN_LOGIN_MAX_ATTEMPTS=3, ADMIN_LOGIN_LOCKOUT_SECONDS=120):
            for idx in range(3):
                res = self.client.post(
                    login_url,
                    {"username": "staff_guard", "password": "wrong-password"},
                    HTTP_X_FORWARDED_FOR=f"203.0.113.{idx + 1}",
                )
                self.assertEqual(res.status_code, 200)

            blocked = self.client.post(
                login_url,
                {"username": "staff_guard", "password": "StrongStaffPassword!1"},
                HTTP_X_FORWARDED_FOR="203.0.113.99",
            )
            self.assertEqual(blocked.status_code, 429)
            self.assertEqual(blocked["Retry-After"], "120")

            # Non-staff user gets redirected/denied from admin index
            self.client.force_login(self.non_staff_user)
            idx_res = self.client.get(f"/{settings.ADMIN_URL}")
            self.assertEqual(idx_res.status_code, 302)
            self.client.logout()

            # Reset cache window and confirm real staff login succeeds cleanly & clears counter
            cache.clear()
            ok = self.client.post(
                login_url,
                {"username": "staff_guard", "password": "StrongStaffPassword!1", "next": f"/{settings.ADMIN_URL}"},
            )
            self.assertEqual(ok.status_code, 302)
            self.assertEqual(self.client.get(f"/{settings.ADMIN_URL}").status_code, 200)


class OptimizationRegressionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(
            username="opt_admin",
            email="opt_admin@example.test",
            password="StrongAdminPassword!1",
            role=User.Role.ADMIN,
        )
        self.dept = Department.objects.create(name="Data Engineering", is_active=True)
        self.course = Course.objects.create(
            name="Pipeline Track",
            department=self.dept,
            duration_months=6,
            standard_fee=Decimal("20000.00"),
        )
        self.faculty = Faculty.objects.create(name="Mentor Opt", email="mentor.opt@example.test", department="Data Engineering")
        self.modules = [CourseModule.objects.create(course=self.course, name=f"Mod {idx}") for idx in range(5)]
        self.batches = []
        for idx, mod in enumerate(self.modules):
            batch = Batch.objects.create(
                course=self.course,
                module=mod,
                name=f"Batch Opt {idx}",
                start_date=date(2025, 1, 6),
                end_date=date(2025, 3, 28),
                schedule=[{"days": ["Mon", "Wed"], "starts_at": "10:00", "ends_at": "11:30"}],
                status=Batch.Status.ACTIVE,
            )
            batch.faculty.add(self.faculty)
            self.batches.append(batch)
        for s_idx in range(5):
            stu = Student.objects.create(
                admission_number=f"OPT{s_idx:03d}",
                name=f"Student Opt {s_idx}",
                department=self.dept,
            )
            enr = Enrollment.objects.create(
                student=stu,
                course=self.course,
                selection_type=Enrollment.SelectionType.CUSTOM,
                agreed_fee=Decimal("20000.00"),
                status=Enrollment.Status.ACTIVE,
            )
            for mod, batch in zip(self.modules, self.batches):
                EnrollmentModule.objects.create(enrollment=enr, module=mod, batch=batch)

    def test_batches_and_enrollments_endpoints_avoid_n_plus_1_queries(self):
        client = APIClient()
        client.force_authenticate(self.admin)
        cache.set("mit_batch_sync_minute", timezone.localtime(timezone.now()).strftime("%Y-%m-%d:%H:%M"), 65)

        with self.assertNumQueries(4):
            batch_res = client.get("/api/v1/batches/?page_size=200")
        self.assertEqual(batch_res.status_code, 200)
        self.assertEqual(len(batch_res.data["results"]), 5)
        self.assertEqual(len(batch_res.data["results"][0]["students"]), 5)

        with self.assertNumQueries(3):
            enr_res = client.get("/api/v1/enrollments/?page_size=200")
        self.assertEqual(enr_res.status_code, 200)
        self.assertEqual(len(enr_res.data["results"]), 5)
        self.assertEqual(len(enr_res.data["results"][0]["modules"]), 5)

    def test_department_update_invalidates_dependent_catalog_caches(self):
        client = APIClient()
        client.force_authenticate(self.admin)

        warm_courses = client.get("/api/v1/courses/")
        warm_modules = client.get("/api/v1/modules/")
        self.assertEqual(warm_courses.data["results"][0]["department_name"], "Data Engineering")
        self.assertEqual(warm_modules.data["results"][0]["department_name"], "Data Engineering")

        patch_res = client.patch(f"/api/v1/departments/{self.dept.id}/", {"name": "Applied Data"}, format="json")
        self.assertEqual(patch_res.status_code, 200)

        refreshed_courses = client.get("/api/v1/courses/")
        refreshed_modules = client.get("/api/v1/modules/")
        self.assertEqual(refreshed_courses.data["results"][0]["department_name"], "Applied Data")
        self.assertEqual(refreshed_modules.data["results"][0]["department_name"], "Applied Data")

    def test_sync_due_batches_bulk_populates_attendance_defaults(self):
        run_time = timezone.make_aware(datetime(2025, 1, 15, 10, 30), timezone.get_current_timezone())
        result = sync_due_batches(now=run_time, actor=self.admin, force=True)
        self.assertGreater(result["sessions_created"], 0)
        expected_sessions = ClassSession.objects.filter(batch__in=self.batches).count()
        self.assertEqual(Attendance.objects.filter(session__batch__in=self.batches).count(), expected_sessions * 5)


class AuditLogTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(
            username="audit_admin",
            email="audit_admin@example.test",
            password="StrongAdminPassword!1",
            role=User.Role.ADMIN,
        )
        self.faculty_user = User.objects.create_user(
            username="audit_faculty",
            email="audit_faculty@example.test",
            password="StrongFacultyPassword!1",
            role=User.Role.FACULTY,
        )
        self.faculty = Faculty.objects.create(user=self.faculty_user, name="Prof. Audit", department="IT")
        self.student_user = User.objects.create_user(
            username="MIT-AUDIT-1",
            email="audit_student@example.test",
            password="StrongStudentPassword!1",
            role=User.Role.STUDENT,
        )
        self.dept = Department.objects.create(name="IT", is_active=True)
        self.student = Student.objects.create(
            user=self.student_user,
            admission_number="MIT-AUDIT-1",
            name="Riya Audit",
            department=self.dept,
        )
        self.course = Course.objects.create(name="Python Core", department=self.dept, standard_fee=Decimal("12000.00"))
        self.mod = CourseModule.objects.create(course=self.course, name="Basics")
        self.batch = Batch.objects.create(
            course=self.course,
            module=self.mod,
            name="IT-Audit-Batch",
            start_date=date(2026, 12, 1),
            status=Batch.Status.ACTIVE,
        )
        self.batch.faculty.add(self.faculty)
        self.enr = Enrollment.objects.create(
            student=self.student,
            course=self.course,
            agreed_fee=Decimal("12000.00"),
            status=Enrollment.Status.ACTIVE,
        )
        self.em = EnrollmentModule.objects.create(enrollment=self.enr, module=self.mod, batch=self.batch)

    def test_only_admin_can_view_audit_logs_and_scopes_filters_work(self):
        adm = APIClient()
        fac = APIClient()
        stu = APIClient()
        anon = APIClient()

        # Non-admins cannot view audit logs
        fac.force_authenticate(self.faculty_user)
        stu.force_authenticate(self.student_user)
        self.assertEqual(fac.get("/api/v1/audit-logs/").status_code, 403)
        self.assertEqual(stu.get("/api/v1/audit-logs/").status_code, 403)
        self.assertIn(anon.get("/api/v1/audit-logs/").status_code, (401, 403))

        # 1. Admin creates and updates a department -> logged as Admin data changes
        adm.force_authenticate(self.admin)
        dept_res = adm.post("/api/v1/departments/", {"name": "Design Lab", "is_active": True}, format="json")
        self.assertEqual(dept_res.status_code, 201)
        new_dept_id = dept_res.data["id"]
        self.assertEqual(
            adm.patch(f"/api/v1/departments/{new_dept_id}/", {"name": "Design Studio"}, format="json").status_code,
            200,
        )

        # 2. Failed login creates SYSTEM access failure without exposing raw password
        bad_login = anon.post(
            "/api/v1/auth/session/",
            {"username": "audit_admin", "password": "SuperSecretWrongPassword!"},
            format="json",
        )
        self.assertEqual(bad_login.status_code, 400)

        # 3. Faculty creates a session -> logged under FACULTY
        ses_res = fac.post(
            "/api/v1/sessions/",
            {
                "batch": self.batch.id,
                "date": "2026-12-05",
                "starts_at": "10:00",
                "ends_at": "11:30",
                "topic": "Audit Logged Session",
            },
            format="json",
        )
        self.assertEqual(ses_res.status_code, 201)

        # 4. Student updates own profile -> logged under STUDENT
        prof_res = stu.patch(
            "/api/v1/auth/me/",
            {"name": "Riya Updated", "email": "riya.updated@example.test", "mobile": "9876543210"},
            format="json",
        )
        self.assertEqual(prof_res.status_code, 200)

        # Query separated scopes & role filters as Admin
        mine_res = adm.get("/api/v1/audit-logs/?scope=mine")
        self.assertEqual(mine_res.status_code, 200)
        self.assertTrue(mine_res.data["results"])
        self.assertTrue(all(row["is_own"] for row in mine_res.data["results"]))
        update_log = next(r for r in mine_res.data["results"] if r["action"] == "UPDATE" and r["object_type"] == "Department")
        self.assertEqual(update_log["details"]["changes"]["name"], {"from": "Design Lab", "to": "Design Studio"})

        others_res = adm.get("/api/v1/audit-logs/?scope=others")
        self.assertEqual(others_res.status_code, 200)
        self.assertTrue(all(not row["is_own"] for row in others_res.data["results"]))

        fac_logs = adm.get("/api/v1/audit-logs/?scope=others&actor_role=FACULTY")
        self.assertEqual(fac_logs.status_code, 200)
        self.assertTrue(any(r["action"] == "CREATE" and r["object_type"] == "ClassSession" for r in fac_logs.data["results"]))
        self.assertTrue(all(r["actor_role"] == "FACULTY" for r in fac_logs.data["results"]))

        stu_logs = adm.get("/api/v1/audit-logs/?scope=others&actor_role=STUDENT")
        self.assertEqual(stu_logs.status_code, 200)
        self.assertTrue(any(r["action"] == "PROFILE_UPDATE" for r in stu_logs.data["results"]))
        self.assertTrue(any(r["action"] == "ACCESS_DENIED" for r in stu_logs.data["results"]))
        self.assertTrue(all(r["actor_role"] == "STUDENT" for r in stu_logs.data["results"]))

        sys_logs = adm.get("/api/v1/audit-logs/?scope=others&actor_role=SYSTEM&category=ACCESS")
        self.assertEqual(sys_logs.status_code, 200)
        login_fail = next(r for r in sys_logs.data["results"] if r["action"] == "LOGIN_FAILED")
        self.assertNotIn("SuperSecretWrongPassword", str(login_fail))


class ManagingStaffTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(
            username="ops_admin",
            email="opsadmin@example.test",
            password="safe-test-password",
            role=User.Role.ADMIN,
        )
        self.dept = Department.objects.create(name="Design & Media", is_active=True)
        self.course = Course.objects.create(department=self.dept, name="Motion Graphics", standard_fee=Decimal("12000.00"))
        self.module = CourseModule.objects.create(course=self.course, name="After Effects")

    def test_admin_manages_staff_and_staff_has_operational_parity_without_audit_or_staff_admin(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)

        # 1. Admin creates a Managing Staff profile with account credentials
        create_res = adm.post(
            "/api/v1/managing-staff/",
            {
                "name": "Meera Nair",
                "email": "meera.staff@example.test",
                "mobile": "9811122233",
                "designation": "Admissions & Events",
                "is_active": True,
                "account_username": "meera.staff",
                "account_password": "StaffPassword123!",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, 201)
        staff_id = create_res.data["id"]
        self.assertEqual(create_res.data["username"], "meera.staff")
        staff_user = User.objects.get(username="meera.staff")
        self.assertEqual(staff_user.role, User.Role.STAFF)
        self.assertFalse(staff_user.is_staff)

        # Admin can regenerate credentials for Managing Staff
        cred_res = adm.post(f"/api/v1/managing-staff/{staff_id}/credentials/", {}, format="json")
        self.assertEqual(cred_res.status_code, 200)
        self.assertEqual(cred_res.data["type"], "Managing Staff")
        new_password = cred_res.data["password"]

        # 2. Managing Staff logs in via session endpoint
        staff = APIClient()
        login_res = staff.post(
            "/api/v1/auth/session/",
            {"username": "meera.staff", "password": new_password},
            format="json",
        )
        self.assertEqual(login_res.status_code, 200)
        self.assertEqual(login_res.data["role"], "STAFF")

        # Managing Staff can update own profile & username/password
        me_patch = staff.patch(
            "/api/v1/auth/me/",
            {"name": "Meera Nair Updated", "email": "meera.staff@example.test", "mobile": "9811199999"},
            format="json",
        )
        self.assertEqual(me_patch.status_code, 200)
        self.assertEqual(me_patch.data["display_name"], "Meera Nair Updated")

        cred_self = staff.post(
            "/api/v1/auth/credentials/",
            {
                "current_password": new_password,
                "new_username": "meera.ops",
                "new_password": "StaffNewPassword9!",
                "confirm_password": "StaffNewPassword9!",
            },
            format="json",
        )
        self.assertEqual(cred_self.status_code, 200)
        self.assertEqual(cred_self.data["username"], "meera.ops")

        # 3. Managing Staff is BLOCKED from Audit Logs, Managing Staff CRUD, API schema, and Django Admin
        self.assertEqual(staff.get("/api/v1/audit-logs/").status_code, 403)
        self.assertEqual(staff.get("/api/v1/managing-staff/").status_code, 403)
        self.assertEqual(staff.post("/api/v1/managing-staff/", {"name": "Rogue Staff"}, format="json").status_code, 403)
        self.assertEqual(staff.get("/api/schema/").status_code, 403)
        self.assertEqual(staff.get("/admin/").status_code, 302)

        # 4. Managing Staff has full operational parity across academic, admission, batch, session, attendance, and fee endpoints
        dept_res = staff.post("/api/v1/departments/", {"name": "Events & Outreach", "is_active": True}, format="json")
        self.assertEqual(dept_res.status_code, 201)

        fac_res = staff.post(
            "/api/v1/faculty/",
            {
                "name": "Karan Faculty",
                "email": "karan.fac@example.test",
                "department": self.dept.id,
                "is_active": True,
                "account_username": "karan.fac.stafftest",
                "account_password": "FacPassword123!",
            },
            format="json",
        )
        self.assertEqual(fac_res.status_code, 201)

        stu_res = staff.post(
            "/api/v1/students/",
            {
                "name": "Aarav Student",
                "admission_number": "MIT-STAFF-001",
                "department": self.dept.id,
                "email": "aarav.stafftest@example.test",
                "mobile": "9900112233",
                "course": self.course.id,
                "selection_type": "CUSTOM",
                "module_ids": [self.module.id],
                "discount_amount": "1500.00",
                "discount_reason": "Festival Offer",
                "payment_amount": "2500.00",
                "payment_method": "BANK",
                "account_username": "MIT-STAFF-001",
                "account_password": "StuPassword123!",
            },
            format="json",
        )
        self.assertEqual(stu_res.status_code, 201)
        stu_id = stu_res.data["id"]

        # Issue login + verify fee discount/payment created cleanly
        stu_cred = staff.post(f"/api/v1/students/{stu_id}/credentials/", {}, format="json")
        self.assertEqual(stu_cred.status_code, 200)
        fees_res = staff.get("/api/v1/fee-records/")
        self.assertEqual(fees_res.status_code, 200)
        self.assertEqual(len(fees_res.data["results"]), 1)
        self.assertEqual(Decimal(str(fees_res.data["results"][0]["discount_amount"])), Decimal("1500.00"))

        # Batch + session + attendance by Managing Staff
        batch_res = staff.post(
            "/api/v1/batches/",
            {
                "module": self.module.id,
                "name": "AE Morning",
                "start_date": "2026-12-01",
                "status": "ACTIVE",
                "faculty": [fac_res.data["id"]],
            },
            format="json",
        )
        self.assertEqual(batch_res.status_code, 201)

        ses_res = staff.post(
            "/api/v1/sessions/",
            {
                "batch": batch_res.data["id"],
                "date": "2026-12-06",
                "starts_at": "09:00",
                "ends_at": "10:30",
                "topic": "Staff Scheduled Class",
            },
            format="json",
        )
        self.assertEqual(ses_res.status_code, 201)

        # Archive & restore student by Managing Staff
        self.assertEqual(staff.delete(f"/api/v1/students/{stu_id}/").status_code, 204)
        self.assertEqual(staff.post(f"/api/v1/students/{stu_id}/restore/").status_code, 200)

        # 5. Admin Audit Logs separates Managing Staff actions under scope=others&actor_role=STAFF
        staff_logs = adm.get("/api/v1/audit-logs/?scope=others&actor_role=STAFF")
        self.assertEqual(staff_logs.status_code, 200)
        results = staff_logs.data["results"]
        self.assertTrue(results)
        self.assertTrue(all(r["actor_role"] == "STAFF" and not r["is_own"] for r in results))
        self.assertTrue(any(r["action"] == "CREATE" and r["object_type"] == "Student" for r in results))
        self.assertTrue(any(r["action"] == "ACCESS_DENIED" for r in results))

        # Admin can deactivate Managing Staff
        deact_res = adm.patch(f"/api/v1/managing-staff/{staff_id}/", {"is_active": False}, format="json")
        self.assertEqual(deact_res.status_code, 200)
        self.assertFalse(deact_res.data["is_active"])


class ComprehensiveErpFeatureTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(
            username="erp_admin",
            email="erpadmin@example.test",
            password="safe-test-password",
            role=User.Role.ADMIN,
        )
        self.faculty_user = User.objects.create_user(
            username="erp_faculty",
            email="erpfaculty@example.test",
            password="safe-test-password",
            role=User.Role.FACULTY,
        )
        self.student_user = User.objects.create_user(
            username="erp_student",
            email="erpstudent@example.test",
            password="safe-test-password",
            role=User.Role.STUDENT,
        )
        self.dept = Department.objects.create(name="Data Analytics", is_active=True)
        self.course = Course.objects.create(
            department=self.dept,
            name="Power BI Pro",
            standard_fee=Decimal("10000.00"),
            is_active=True,
        )
        self.module_a = CourseModule.objects.create(course=self.course, name="Power Query", position=1)
        self.module_b = CourseModule.objects.create(course=self.course, name="DAX Modeling", position=2)
        self.faculty = Faculty.objects.create(user=self.faculty_user, name="Prof. Kulkarni", department="Data Analytics")
        self.student = Student.objects.create(
            user=self.student_user,
            admission_number="MIT-ERP-101",
            name="Ananya Joshi",
            department=self.dept,
            email="erpstudent@example.test",
        )
        self.batch_a = Batch.objects.create(
            course=self.course,
            module=self.module_a,
            name="PBI Morning",
            start_date=date(2026, 1, 1),
            status=Batch.Status.ACTIVE,
        )
        self.batch_a.faculty.add(self.faculty)
        self.batch_b = Batch.objects.create(
            course=self.course,
            module=self.module_b,
            name="DAX Parallel Batch",
            start_date=date(2026, 1, 1),
            status=Batch.Status.ACTIVE,
        )
        self.batch_b.faculty.add(self.faculty)

        self.enrollment = Enrollment.objects.create(
            student=self.student,
            course=self.course,
            batch=self.batch_a,
            agreed_fee=Decimal("10000.00"),
        )
        self.enr_mod = EnrollmentModule.objects.create(
            enrollment=self.enrollment,
            module=self.module_a,
            batch=self.batch_a,
        )
        self.fee_record = FeeRecord.objects.create(
            enrollment=self.enrollment,
            discount_amount=Decimal("2000.00"),
            discount_reason="Scholarship",
            total_fee=Decimal("8000.00"),
            due_date=timezone.localdate() - timedelta(days=3),
            status="OPEN",
        )

    def test_overdue_flag_and_payment_reversal_receipt(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)

        fees = adm.get("/api/v1/fee-records/")
        self.assertEqual(fees.status_code, 200)
        self.assertTrue(fees.data["results"][0]["is_overdue"])

        pay_res = adm.post(
            "/api/v1/payments/",
            {"fee_record": self.fee_record.id, "amount": "8000.00", "method": "BANK", "reference": "UTR-9001"},
            format="json",
        )
        self.assertEqual(pay_res.status_code, 201)
        pay_id = pay_res.data["id"]
        self.assertEqual(pay_res.data["admission_number"], "MIT-ERP-101")
        self.fee_record.refresh_from_db()
        self.assertEqual(self.fee_record.status, "PAID")
        self.assertFalse(adm.get("/api/v1/fee-records/").data["results"][0]["is_overdue"])

        rev_res = adm.post(f"/api/v1/payments/{pay_id}/reverse/", {"reason": "Cheque bounced"}, format="json")
        self.assertEqual(rev_res.status_code, 200)
        self.assertIsNotNone(rev_res.data["reversed_at"])
        self.assertIn("Cheque bounced", rev_res.data["remarks"])
        self.fee_record.refresh_from_db()
        self.assertEqual(self.fee_record.status, "OPEN")

        # Duplicate reversal is rejected
        dup_res = adm.post(f"/api/v1/payments/{pay_id}/reverse/", {"reason": "Again"}, format="json")
        self.assertEqual(dup_res.status_code, 400)

    def test_syllabus_topics_progress_and_faculty_tasks_reports(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)
        fac = APIClient()
        fac.force_authenticate(self.faculty_user)
        stu = APIClient()
        stu.force_authenticate(self.student_user)

        topic_res = adm.post(
            "/api/v1/syllabus-topics/",
            {"course": self.course.id, "title": "M Language Basics", "position": 1},
            format="json",
        )
        self.assertEqual(topic_res.status_code, 201)
        topic_id = topic_res.data["id"]

        prog_res = fac.post(
            "/api/v1/syllabus-progress/",
            {"topic": topic_id, "batch": self.batch_a.id, "completed": True},
            format="json",
        )
        self.assertEqual(prog_res.status_code, 201)
        self.assertTrue(prog_res.data["completed"])
        self.assertEqual(stu.post("/api/v1/syllabus-topics/", {"course": self.course.id, "title": "Hack"}, format="json").status_code, 403)

        task_res = adm.post(
            "/api/v1/faculty-tasks/",
            {"faculty": self.faculty.id, "batch": self.batch_a.id, "title": "Review Labs", "status": "OPEN"},
            format="json",
        )
        self.assertEqual(task_res.status_code, 201)
        upd_task = fac.patch(f"/api/v1/faculty-tasks/{task_res.data['id']}/", {"status": "DONE"}, format="json")
        self.assertEqual(upd_task.status_code, 200)
        self.assertEqual(upd_task.data["status"], "DONE")

        rep_res = fac.post(
            "/api/v1/faculty-reports/",
            {"batch": self.batch_a.id, "period_start": "2026-01-01", "period_end": "2026-01-07", "details": "All topics covered."},
            format="json",
        )
        self.assertEqual(rep_res.status_code, 201)
        rev_rep = adm.patch(
            f"/api/v1/faculty-reports/{rep_res.data['id']}/",
            {"status": "REVIEWED", "admin_remarks": "Great pace"},
            format="json",
        )
        self.assertEqual(rev_rep.status_code, 200)
        self.assertEqual(rev_rep.data["status"], "REVIEWED")

    def test_announcements_enquiries_and_status_history(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)
        stu = APIClient()
        stu.force_authenticate(self.student_user)
        fac = APIClient()
        fac.force_authenticate(self.faculty_user)

        adm.post("/api/v1/announcements/", {"title": "Faculty Only", "message": "Meet at 5", "kind": "NOTICE", "audience": "FACULTY"}, format="json")
        adm.post("/api/v1/announcements/", {"title": "Staff Internal", "message": "Fee audit", "kind": "NOTICE", "audience": "STAFF"}, format="json")
        adm.post("/api/v1/announcements/", {"title": "Other Batch Only", "message": "DAX lab moved", "kind": "NOTICE", "audience": "BATCH", "batch": self.batch_b.id}, format="json")
        adm.post("/api/v1/announcements/", {"title": "Students Exam", "message": "Lab exam", "kind": "NOTICE", "audience": "STUDENTS"}, format="json")
        adm.post("/api/v1/announcements/", {"title": "Expo Day", "message": "Friday", "kind": "EVENT", "audience": "ALL"}, format="json")
        stu_titles = [r["title"] for r in stu.get("/api/v1/announcements/").data["results"]]
        fac_titles = [r["title"] for r in fac.get("/api/v1/announcements/").data["results"]]
        self.assertEqual(set(stu_titles), {"Expo Day", "Students Exam"})
        self.assertNotIn("Faculty Only", stu_titles)
        self.assertNotIn("Staff Internal", stu_titles)
        self.assertNotIn("Other Batch Only", stu_titles)
        self.assertEqual(set(fac_titles), {"Faculty Only", "Other Batch Only", "Expo Day"})

        enq_res = adm.post(
            "/api/v1/enquiries/",
            {"name": "Karan Lead", "phone": "9811111111", "department": self.dept.id, "course": self.course.id, "status": "NEW"},
            format="json",
        )
        self.assertEqual(enq_res.status_code, 201)
        conv_res = adm.post(f"/api/v1/enquiries/{enq_res.data['id']}/convert/", {"student_id": self.student.id}, format="json")
        self.assertEqual(conv_res.status_code, 200)
        self.assertEqual(conv_res.data["status"], "CONVERTED")
        self.assertEqual(stu.get("/api/v1/enquiries/").status_code, 403)

        # Student archive + restore logs StatusHistory transitions
        self.assertEqual(adm.delete(f"/api/v1/students/{self.student.id}/").status_code, 204)
        self.assertEqual(adm.post(f"/api/v1/students/{self.student.id}/restore/").status_code, 200)
        hist = adm.get(f"/api/v1/status-history/?student={self.student.id}")
        self.assertEqual(hist.status_code, 200)
        transitions = [(r["previous_status"], r["new_status"]) for r in hist.data["results"]]
        self.assertIn(("ACTIVE", "ARCHIVED"), transitions)
        self.assertIn(("ARCHIVED", "ACTIVE"), transitions)

    def test_assessments_certificate_eligibility_and_leave_sync(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)
        stu = APIClient()
        stu.force_authenticate(self.student_user)

        ses = ClassSession.objects.create(
            batch=self.batch_a,
            date=date(2026, 2, 10),
            starts_at=time(9, 0),
            ends_at=time(10, 30),
            created_by=self.faculty_user,
        )
        att = Attendance.objects.create(session=ses, enrollment_module=self.enr_mod, status=Attendance.Status.ABSENT, marked_by=self.faculty_user)

        leave_res = stu.post(
            "/api/v1/leave-requests/",
            {"batch": self.batch_a.id, "start_date": "2026-02-10", "end_date": "2026-02-10", "reason": "Fever"},
            format="json",
        )
        self.assertEqual(leave_res.status_code, 201)
        rev = adm.post(
            f"/api/v1/leave-requests/{leave_res.data['id']}/review/",
            {"status": "APPROVED", "review_notes": "Medical approved"},
            format="json",
        )
        self.assertEqual(rev.status_code, 200)
        att.refresh_from_db()
        self.assertEqual(att.status, Attendance.Status.LEAVE)

        assess = adm.post(
            "/api/v1/assessments/",
            {"course": self.course.id, "batch": self.batch_a.id, "title": "Final Exam", "max_marks": "100.00", "passing_marks": "40.00"},
            format="json",
        )
        self.assertEqual(assess.status_code, 201)
        score = adm.post(
            "/api/v1/assessment-scores/",
            {"assessment": assess.data["id"], "student": self.student.id, "marks_obtained": "85.00"},
            format="json",
        )
        self.assertEqual(score.status_code, 201)
        self.assertTrue(score.data["passed"])

        # Initially ineligible (batch still ACTIVE, fee OPEN)
        elig_before = adm.get(f"/api/v1/students/{self.student.id}/certificate-eligibility/")
        self.assertEqual(elig_before.status_code, 200)
        self.assertFalse(elig_before.data["enrollments"][0]["eligible"])

        # Complete batch, record sufficient PRESENT sessions (>=75%), clear fee, verify eligible!
        for day_offset in (1, 2, 3):
            extra_ses = ClassSession.objects.create(
                batch=self.batch_a,
                date=date(2026, 2, 10 + day_offset),
                starts_at=time(9, 0),
                ends_at=time(10, 30),
                created_by=self.faculty_user,
            )
            Attendance.objects.create(session=extra_ses, enrollment_module=self.enr_mod, status=Attendance.Status.PRESENT, marked_by=self.faculty_user)
        self.batch_a.status = Batch.Status.COMPLETED
        self.batch_a.save(update_fields=["status"])
        pay_clear = adm.post(
            "/api/v1/payments/",
            {"fee_record": self.fee_record.id, "amount": "8000.00", "method": "CASH"},
            format="json",
        )
        self.assertEqual(pay_clear.status_code, 201)
        elig_after = stu.get(f"/api/v1/students/{self.student.id}/certificate-eligibility/")
        self.assertEqual(elig_after.status_code, 200)
        self.assertTrue(elig_after.data["enrollments"][0]["eligible"])

    def test_timetable_conflict_check_and_password_reset_flow(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)

        ClassSession.objects.create(
            batch=self.batch_a,
            date=date(2026, 3, 15),
            starts_at=time(10, 0),
            ends_at=time(12, 0),
            created_by=self.admin,
        )
        chk = adm.get(f"/api/v1/sessions/check-conflicts/?batch={self.batch_b.id}&date=2026-03-15&starts_at=11:00&ends_at=13:00")
        self.assertEqual(chk.status_code, 200)
        self.assertEqual(len(chk.data["conflicts"]), 1)

        blocked = adm.post(
            "/api/v1/sessions/",
            {"batch": self.batch_b.id, "date": "2026-03-15", "starts_at": "11:00", "ends_at": "13:00", "topic": "Clash"},
            format="json",
        )
        self.assertEqual(blocked.status_code, 400)

        allowed = adm.post(
            "/api/v1/sessions/",
            {"batch": self.batch_b.id, "date": "2026-03-15", "starts_at": "11:00", "ends_at": "13:00", "topic": "Co-hosted", "allow_conflict": True},
            format="json",
        )
        self.assertEqual(allowed.status_code, 201)

        # Password reset request + confirm flow
        from django.core import mail
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode
        from django.contrib.auth.tokens import default_token_generator

        anon = APIClient()
        req = anon.post("/api/v1/auth/password-reset/", {"identifier": "erp_student"}, format="json")
        self.assertEqual(req.status_code, 200)
        uid = urlsafe_base64_encode(force_bytes(self.student_user.pk))
        token = default_token_generator.make_token(self.student_user)
        conf = anon.post(
            "/api/v1/auth/password-reset/confirm/",
            {"uid": uid, "token": token, "new_password": "NewStrongPass!99", "confirm_password": "NewStrongPass!99"},
            format="json",
        )
        self.assertEqual(conf.status_code, 200)
        self.student_user.refresh_from_db()
        self.assertTrue(self.student_user.check_password("NewStrongPass!99"))
        self.assertTrue(AuditLog.objects.filter(action="PASSWORD_RESET_CONFIRM", actor=self.student_user).exists())


@override_settings(
    VAPID_PUBLIC_KEY="BE1IvTl7J2wxn3ty19ry9hdGaTuYqaIALZTalKZBClOstYycct103ZIDVPfOpLFVsMko878aO75bXsjOhk3oPdU",
    VAPID_PRIVATE_KEY="RuSo791AS9XEz9AWqwhcfZN4ihz4c7fOT0t-IzVF4bo",
    VAPID_ADMIN_EMAIL="mailto:test@milestone.ac.in",
)
class WebPushNotificationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(username="push_admin", email="padmin@example.test", password="safe-test-password", role=User.Role.ADMIN)
        self.staff_user = User.objects.create_user(username="push_staff", email="pstaff@example.test", password="safe-test-password", role=User.Role.STAFF)
        self.faculty_user = User.objects.create_user(username="push_faculty", email="pfac@example.test", password="safe-test-password", role=User.Role.FACULTY)
        self.student_user = User.objects.create_user(username="push_stu1", email="pstu1@example.test", password="safe-test-password", role=User.Role.STUDENT)
        self.other_student_user = User.objects.create_user(username="push_stu2", email="pstu2@example.test", password="safe-test-password", role=User.Role.STUDENT)

        self.faculty = Faculty.objects.create(user=self.faculty_user, name="Push Faculty")
        self.student1 = Student.objects.create(user=self.student_user, admission_number="MIT-PUSH-1", name="Student One")
        self.student2 = Student.objects.create(user=self.other_student_user, admission_number="MIT-PUSH-2", name="Student Two")
        self.course = Course.objects.create(name="Push Course", standard_fee=Decimal("5000.00"))
        self.module = CourseModule.objects.create(course=self.course, name="Push Module")
        self.batch1 = Batch.objects.create(course=self.course, module=self.module, name="Push Batch 1", start_date=date(2026, 1, 1))
        self.batch1.faculty.add(self.faculty)
        self.enr1 = Enrollment.objects.create(student=self.student1, course=self.course, batch=self.batch1, agreed_fee=Decimal("5000.00"))
        EnrollmentModule.objects.create(enrollment=self.enr1, module=self.module, batch=self.batch1)

    def test_subscribe_reassigns_device_across_users_and_unsubscribe(self):
        stu1 = APIClient()
        stu1.force_authenticate(self.student_user)
        cfg = stu1.get("/api/v1/push/config/")
        self.assertEqual(cfg.status_code, 200)
        self.assertTrue(cfg.data["enabled"])
        self.assertEqual(cfg.data["subscribed_count"], 0)

        endpoint = "https://fcm.googleapis.com/fcm/send/shared-device-token-123"
        bad = stu1.post("/api/v1/push/subscribe/", {"endpoint": "ftp://bad", "keys": {"p256dh": "a", "auth": "b"}}, format="json")
        self.assertEqual(bad.status_code, 400)

        sub_res = stu1.post("/api/v1/push/subscribe/", {"endpoint": endpoint, "keys": {"p256dh": "k1", "auth": "a1"}}, format="json")
        self.assertEqual(sub_res.status_code, 201)
        self.assertEqual(PushSubscription.objects.get(endpoint_hash=PushSubscription.hash_endpoint(endpoint)).user_id, self.student_user.id)

        # Shared browser re-subscribing as Faculty must cleanly reassign endpoint ownership
        fac = APIClient()
        fac.force_authenticate(self.faculty_user)
        resub = fac.post("/api/v1/push/subscribe/", {"endpoint": endpoint, "keys": {"p256dh": "k1", "auth": "a1"}}, format="json")
        self.assertEqual(resub.status_code, 200)
        self.assertEqual(PushSubscription.objects.get(endpoint_hash=PushSubscription.hash_endpoint(endpoint)).user_id, self.faculty_user.id)

        unsub = fac.post("/api/v1/push/unsubscribe/", {"endpoint": endpoint}, format="json")
        self.assertEqual(unsub.status_code, 200)
        self.assertFalse(PushSubscription.objects.get(endpoint_hash=PushSubscription.hash_endpoint(endpoint)).is_active)

    def test_role_scoped_push_delivery_and_expired_endpoint_pruning(self):
        PushSubscription.objects.create(user=self.staff_user, endpoint="https://push.test/staff", p256dh="k", auth="a")
        PushSubscription.objects.create(user=self.faculty_user, endpoint="https://push.test/faculty", p256dh="k", auth="a")
        PushSubscription.objects.create(user=self.student_user, endpoint="https://push.test/student1", p256dh="k", auth="a")
        PushSubscription.objects.create(user=self.other_student_user, endpoint="https://push.test/student2", p256dh="k", auth="a")

        adm = APIClient()
        adm.force_authenticate(self.admin)

        sent_targets = []

        def fake_send(sub, payload_json):
            sent_targets.append((sub["endpoint"], payload_json))

        with patch("core.push._send_single_push", side_effect=fake_send):
            # 1. Faculty notice must NEVER push to students or staff
            adm.post("/api/v1/announcements/", {"title": "Faculty Brief", "message": "Grading sync", "kind": "NOTICE", "audience": "FACULTY"}, format="json")
            self.assertEqual([t[0] for t in sent_targets], ["https://push.test/faculty"])

            sent_targets.clear()
            # 2. Staff notice must NEVER push to students or faculty
            adm.post("/api/v1/announcements/", {"title": "Staff Only", "message": "Payroll review", "kind": "NOTICE", "audience": "STAFF"}, format="json")
            self.assertEqual([t[0] for t in sent_targets], ["https://push.test/staff"])

            sent_targets.clear()
            # 3. Batch notice pushes ONLY to enrolled student1, batch faculty, and staff (NOT student2!)
            adm.post("/api/v1/announcements/", {"title": "Batch 1 Lab", "message": "Bring laptops", "kind": "EVENT", "audience": "BATCH", "batch": self.batch1.id}, format="json")
            self.assertEqual({t[0] for t in sent_targets}, {"https://push.test/student1", "https://push.test/faculty", "https://push.test/staff"})

            sent_targets.clear()
            # 4. Faculty task notifies assigned faculty member
            adm.post("/api/v1/faculty-tasks/", {"faculty": self.faculty.id, "batch": self.batch1.id, "title": "Submit rubric"}, format="json")
            self.assertEqual([t[0] for t in sent_targets], ["https://push.test/faculty"])

            sent_targets.clear()
            # 5. Leave review notifies requester student
            stu_client = APIClient()
            stu_client.force_authenticate(self.student_user)
            leave = stu_client.post("/api/v1/leave-requests/", {"batch": self.batch1.id, "start_date": "2026-03-01", "end_date": "2026-03-01", "reason": "Doctor"}, format="json")
            sent_targets.clear()
            adm.post(f"/api/v1/leave-requests/{leave.data['id']}/review/", {"status": "APPROVED", "review_notes": "Approved"}, format="json")
            self.assertEqual([t[0] for t in sent_targets], ["https://push.test/student1"])

        # 6. 410 Gone endpoint from push service gets deactivated automatically
        from pywebpush import WebPushException

        class DummyResp:
            status_code = 410

        def fail_410(sub, payload_json):
            exc = WebPushException("Gone")
            exc.response = DummyResp()
            raise exc

        with patch("core.push._send_single_push", side_effect=fail_410):
            adm.post("/api/v1/announcements/", {"title": "Final Notice", "message": "Check", "kind": "NOTICE", "audience": "FACULTY"}, format="json")
        self.assertFalse(PushSubscription.objects.get(user=self.faculty_user).is_active)

    def test_announcement_banner_upload_validation_and_clear(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        adm = APIClient()
        adm.force_authenticate(self.admin)

        bad_file = SimpleUploadedFile("bad.txt", b"not-an-image", content_type="text/plain")
        bad_res = adm.post(
            "/api/v1/announcements/",
            {"title": "Bad Banner", "message": "Invalid file", "kind": "EVENT", "audience": "ALL", "banner": bad_file},
            format="multipart",
        )
        self.assertEqual(bad_res.status_code, 400)
        self.assertIn("banner", bad_res.data)

        valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
        img_file = SimpleUploadedFile("event-banner.png", valid_png, content_type="image/png")
        create_res = adm.post(
            "/api/v1/announcements/",
            {"title": "Annual Expo", "message": "Demo hall", "kind": "EVENT", "audience": "ALL", "banner": img_file},
            format="multipart",
        )
        self.assertEqual(create_res.status_code, 201)
        self.assertTrue(create_res.data["banner"].startswith("/media/announcement_banners/"))

        ann_id = create_res.data["id"]
        ann = Announcement.objects.get(pk=ann_id)
        banner_name = ann.banner.name

        clear_res = adm.patch(
            f"/api/v1/announcements/{ann_id}/",
            {"clear_banner": "true"},
            format="multipart",
        )
        self.assertEqual(clear_res.status_code, 200)
        self.assertEqual(clear_res.data["banner"], "")
        ann.refresh_from_db()
        self.assertFalse(bool(ann.banner))
        if banner_name:
            ann.banner.storage.delete(banner_name)

    def test_health_endpoint_returns_ok_without_auth(self):
        client = APIClient()
        res = client.get("/api/v1/health/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "ok"})

    def test_payment_validation_and_idempotency_prevent_duplicates_and_overpayment(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)
        enr = Enrollment.objects.create(
            student=self.student2,
            course=self.course,
            agreed_fee=Decimal("5000.00"),
            status=Enrollment.Status.ACTIVE,
        )
        fee = FeeRecord.objects.create(enrollment=enr, total_fee=Decimal("5000.00"))

        # Validation errors should clear idempotency key so a corrected retry works
        bad_pay = adm.post(
            "/api/v1/payments/",
            {"fee_record": fee.id, "amount": "6000.00", "method": "CASH"},
            format="json",
            HTTP_X_IDEMPOTENCY_KEY="pay-attempt-1",
        )
        self.assertEqual(bad_pay.status_code, 400)

        first_ok = adm.post(
            "/api/v1/payments/",
            {"fee_record": fee.id, "amount": "3000.00", "method": "CASH", "reference": "RCPT-IDEM-1"},
            format="json",
            HTTP_X_IDEMPOTENCY_KEY="pay-attempt-1",
        )
        self.assertEqual(first_ok.status_code, 201)

        # Exact retry after network drop with the same idempotency key returns the first created record without duplicating
        retry_ok = adm.post(
            "/api/v1/payments/",
            {"fee_record": fee.id, "amount": "3000.00", "method": "CASH", "reference": "RCPT-IDEM-1"},
            format="json",
            HTTP_X_IDEMPOTENCY_KEY="pay-attempt-1",
        )
        self.assertEqual(retry_ok.status_code, 201)
        self.assertEqual(retry_ok.data["id"], first_ok.data["id"])
        self.assertEqual(fee.payments.count(), 1)
        fee.refresh_from_db()
        self.assertEqual(fee.balance, Decimal("2000.00"))

        # Further payment exceeding remaining balance is rejected
        over_pay = adm.post(
            "/api/v1/payments/",
            {"fee_record": fee.id, "amount": "2500.00", "method": "BANK"},
            format="json",
            HTTP_X_IDEMPOTENCY_KEY="pay-attempt-2",
        )
        self.assertEqual(over_pay.status_code, 400)

        # Waived fees cannot accept new payments
        fee.status = "WAIVED"
        fee.save(update_fields=["status"])
        waived_pay = adm.post(
            "/api/v1/payments/",
            {"fee_record": fee.id, "amount": "1000.00", "method": "CASH"},
            format="json",
            HTTP_X_IDEMPOTENCY_KEY="pay-attempt-3",
        )
        self.assertEqual(waived_pay.status_code, 400)

        # Announcement POST retries with the same key also deduplicate cleanly
        ann_1 = adm.post(
            "/api/v1/announcements/",
            {"title": "Holiday Notice", "message": "Closed Friday", "kind": "NOTICE", "audience": "ALL"},
            format="json",
            HTTP_X_IDEMPOTENCY_KEY="ann-attempt-1",
        )
        ann_2 = adm.post(
            "/api/v1/announcements/",
            {"title": "Holiday Notice", "message": "Closed Friday", "kind": "NOTICE", "audience": "ALL"},
            format="json",
            HTTP_X_IDEMPOTENCY_KEY="ann-attempt-1",
        )
        self.assertEqual(ann_1.status_code, 201)
        self.assertEqual(ann_2.status_code, 201)
        self.assertEqual(ann_1.data["id"], ann_2.data["id"])
        self.assertEqual(Announcement.objects.filter(title="Holiday Notice").count(), 1)

    def test_payments_list_prefetches_fee_payments_without_n_plus_one(self):
        adm = APIClient()
        adm.force_authenticate(self.admin)
        enr = Enrollment.objects.create(
            student=self.student2,
            course=self.course,
            agreed_fee=Decimal("10000.00"),
            status=Enrollment.Status.ACTIVE,
        )
        fee = FeeRecord.objects.create(enrollment=enr, total_fee=Decimal("10000.00"))
        for idx in range(5):
            Payment.objects.create(
                fee_record=fee,
                amount=Decimal("500.00"),
                method="CASH",
                reference=f"P-{idx}",
                recorded_by=self.admin,
            )
        # Queries stay constant (count + page + prefetch fee_record__payments) regardless of payment count
        with self.assertNumQueries(3):
            res = adm.get("/api/v1/payments/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data["results"]), 5)

    def test_android_twa_assetlinks_endpoint(self):
        client = APIClient()
        empty_res = client.get("/.well-known/assetlinks.json")
        self.assertEqual(empty_res.status_code, 200)
        self.assertEqual(empty_res.json(), [])

        with patch.dict(
            os.environ,
            {
                "ANDROID_PWA_PACKAGE_NAME": "com.milestoneinstitute.miterp",
                "ANDROID_PWA_SHA256_FINGERPRINTS": "AA:BB:CC:DD, 11:22:33:44",
            },
        ):
            res = client.get("/.well-known/assetlinks.json")
        self.assertEqual(res.status_code, 200)
        payload = res.json()
        self.assertEqual(len(payload), 1)
        self.assertEqual(payload[0]["target"]["package_name"], "com.milestoneinstitute.miterp")
        self.assertEqual(payload[0]["target"]["sha256_cert_fingerprints"], ["AA:BB:CC:DD", "11:22:33:44"])







