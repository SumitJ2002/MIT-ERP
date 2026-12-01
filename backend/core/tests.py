from datetime import date, time
from decimal import Decimal
from unittest.mock import patch

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from .models import Attendance, Batch, ClassSession, Course, Department, Enrollment, Faculty, FeeRecord, Payment, Student, User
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
