import hashlib
from decimal import Decimal
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Sum, Q
from django.utils import timezone

class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        STAFF = "STAFF", "Managing Staff"
        FACULTY = "FACULTY", "Faculty"
        STUDENT = "STUDENT", "Student"
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=10, choices=Role.choices, db_index=True)
    profile_picture = models.FileField(upload_to="profile_pictures/", blank=True)
    class Meta:
        ordering=["username","id"]
        indexes=[models.Index(fields=["role","is_active"],name="idx_user_role_active")]
    def save(self, *args, **kwargs):
        if self.is_superuser: self.role = self.Role.ADMIN
        super().save(*args, **kwargs)

class Student(models.Model):
    class Status(models.TextChoices):
        ACTIVE="ACTIVE","Active"; INACTIVE="INACTIVE","Inactive"; ARCHIVED="ARCHIVED","Archived"
    user=models.OneToOneField(settings.AUTH_USER_MODEL,null=True,blank=True,on_delete=models.SET_NULL,related_name="student_profile")
    admission_number=models.CharField(max_length=40,unique=True)
    department=models.ForeignKey("Department",null=True,blank=True,on_delete=models.PROTECT,related_name="students")
    name=models.CharField(max_length=200,db_index=True); mobile=models.CharField(max_length=30,blank=True); email=models.EmailField(blank=True)
    admission_date=models.DateField(default=timezone.localdate,db_index=True); status=models.CharField(max_length=12,choices=Status.choices,default=Status.ACTIVE,db_index=True)
    created_at=models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering=["-created_at","-id"]
        indexes=[
            models.Index(fields=["status","department"],name="idx_student_status_dept"),
            models.Index(fields=["status","created_at"],name="idx_student_status_created"),
        ]
    def __str__(self): return f"{self.admission_number} — {self.name}"

class Faculty(models.Model):
    user=models.OneToOneField(settings.AUTH_USER_MODEL,null=True,blank=True,on_delete=models.SET_NULL,related_name="faculty_profile")
    name=models.CharField(max_length=200,db_index=True); mobile=models.CharField(max_length=30,blank=True); email=models.EmailField(blank=True)
    department=models.CharField(max_length=120,blank=True,db_index=True); is_active=models.BooleanField(default=True,db_index=True)
    class Meta:
        ordering=["name","id"]
        indexes=[models.Index(fields=["is_active","department"],name="idx_faculty_active_dept")]
    def __str__(self): return self.name


class ManagingStaff(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="staff_profile")
    name = models.CharField(max_length=200, db_index=True)
    mobile = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    designation = models.CharField(max_length=120, blank=True, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name", "id"]
        indexes = [models.Index(fields=["is_active", "designation"], name="idx_staff_active_desig")]

    def __str__(self):
        return self.name

class Department(models.Model):
    name=models.CharField(max_length=120,unique=True); description=models.TextField(blank=True); is_active=models.BooleanField(default=True,db_index=True)
    class Meta:
        ordering=["name","id"]
        indexes=[models.Index(fields=["is_active","name"],name="idx_dept_active_name")]
    def __str__(self): return self.name

class Course(models.Model):
    name=models.CharField(max_length=200,db_index=True); description=models.TextField(blank=True)
    department=models.ForeignKey("Department",null=True,blank=True,on_delete=models.PROTECT,related_name="courses")
    duration_weeks=models.PositiveSmallIntegerField(null=True,blank=True)
    duration_months=models.PositiveSmallIntegerField(null=True,blank=True)
    standard_fee=models.DecimalField(max_digits=10,decimal_places=2,default=0,validators=[MinValueValidator(0)])
    is_active=models.BooleanField(default=True,db_index=True)
    class Meta:
        ordering=["name","id"]
        constraints=[models.UniqueConstraint(fields=["department","name"],name="unique_course_name_per_department")]
        indexes=[models.Index(fields=["department","is_active"],name="idx_course_dept_active")]
    def __str__(self): return self.name

class CourseModule(models.Model):
    course=models.ForeignKey(Course,on_delete=models.CASCADE,related_name="modules")
    name=models.CharField(max_length=160)
    position=models.PositiveSmallIntegerField(default=0)
    description=models.TextField(blank=True)
    class Meta:
        ordering=["course_id","position","id"]
        constraints=[models.UniqueConstraint(fields=["course","name"],name="unique_module_name_per_course")]
    def __str__(self): return f"{self.course.name} — {self.name}"

class Batch(models.Model):
    class Status(models.TextChoices):
        PLANNED="PLANNED","Planned"; ACTIVE="ACTIVE","Active"; COMPLETED="COMPLETED","Completed"; CANCELLED="CANCELLED","Cancelled"; CROSSES_VALIDATION="CROSSES_VALIDATION","Crosses validation date"
    course=models.ForeignKey(Course,on_delete=models.PROTECT,related_name="batches"); module=models.ForeignKey(CourseModule,null=True,blank=True,on_delete=models.PROTECT,related_name="batches"); name=models.CharField(max_length=120)
    start_date=models.DateField(db_index=True); end_date=models.DateField(null=True,blank=True); schedule=models.JSONField(default=list,blank=True)
    faculty=models.ManyToManyField(Faculty,blank=True,related_name="batches"); status=models.CharField(max_length=24,choices=Status.choices,default=Status.PLANNED,db_index=True)
    class Meta:
        ordering=["-start_date","name","id"]
        constraints=[models.UniqueConstraint(fields=["module","name"],name="unique_batch_name_per_module")]
        indexes=[
            models.Index(fields=["status","start_date"],name="idx_batch_status_start"),
            models.Index(fields=["course","status"],name="idx_batch_course_status"),
            models.Index(fields=["end_date"],name="idx_batch_end_date"),
        ]
    def __str__(self): return f"{self.course.name} — {self.name}"

class CourseModulePackage(models.Model):
    course=models.ForeignKey(Course,on_delete=models.CASCADE,related_name="module_packages")
    courses=models.ManyToManyField(Course,related_name="multi_packages",blank=True)
    name=models.CharField(max_length=160)
    modules=models.ManyToManyField(CourseModule,related_name="packages")
    fee=models.DecimalField(max_digits=10,decimal_places=2,default=0,validators=[MinValueValidator(0)])
    is_default=models.BooleanField(default=False)
    class Meta:
        ordering=["course_id","name","id"]
        constraints=[models.UniqueConstraint(fields=["course","name"],name="unique_package_name_per_course")]
        indexes=[models.Index(fields=["course","is_default"],name="idx_pkg_course_default")]
    def __str__(self): return f"{self.course.name} — {self.name}"

class Enrollment(models.Model):
    class Status(models.TextChoices):
        ACTIVE="ACTIVE","Active"; COMPLETED="COMPLETED","Completed"; CANCELLED="CANCELLED","Cancelled"; PAUSED="PAUSED","Paused"
    class SelectionType(models.TextChoices):
        FIXED="FIXED","Fixed package"; CUSTOM="CUSTOM","Custom modules"
    student=models.ForeignKey(Student,on_delete=models.PROTECT,related_name="enrollments")
    course=models.ForeignKey(Course,null=True,blank=True,on_delete=models.PROTECT,related_name="enrollments")
    package=models.ForeignKey(CourseModulePackage,null=True,blank=True,on_delete=models.PROTECT,related_name="enrollments")
    selection_type=models.CharField(max_length=8,choices=SelectionType.choices,default=SelectionType.CUSTOM)
    batch=models.ForeignKey(Batch,null=True,blank=True,on_delete=models.PROTECT,related_name="legacy_enrollments")
    enrolled_on=models.DateField(default=timezone.localdate,db_index=True); agreed_fee=models.DecimalField(max_digits=10,decimal_places=2,validators=[MinValueValidator(0)])
    status=models.CharField(max_length=10,choices=Status.choices,default=Status.ACTIVE,db_index=True)
    class Meta:
        ordering=["-enrolled_on","-id"]
        constraints=[models.UniqueConstraint(fields=["student","batch"],name="unique_student_batch_enrollment")]
        indexes=[
            models.Index(fields=["student","status"],name="idx_enr_student_status"),
            models.Index(fields=["student","course"],name="idx_enr_student_course"),
            models.Index(fields=["course","status"],name="idx_enr_course_status"),
            models.Index(fields=["enrolled_on"],name="idx_enr_date"),
        ]

class EnrollmentModule(models.Model):
    enrollment=models.ForeignKey(Enrollment,on_delete=models.CASCADE,related_name="selected_modules")
    module=models.ForeignKey(CourseModule,on_delete=models.PROTECT,related_name="enrollments")
    batch=models.ForeignKey(Batch,null=True,blank=True,on_delete=models.PROTECT,related_name="module_enrollments")
    class Meta:
        constraints=[models.UniqueConstraint(fields=["enrollment","module"],name="unique_module_per_course_enrollment")]
        indexes=[models.Index(fields=["batch","module"],name="idx_enrmod_batch_mod")]
    def __str__(self): return f"{self.enrollment.student.name} — {self.module.name}"

class ClassSession(models.Model):
    class FacultyStatus(models.TextChoices):
        PRESENT="PRESENT","Present"
        ABSENT="ABSENT","Absent"
    batch=models.ForeignKey(Batch,on_delete=models.PROTECT,related_name="sessions"); date=models.DateField(db_index=True); starts_at=models.TimeField(); ends_at=models.TimeField()
    topic=models.CharField(max_length=250,blank=True); notes=models.TextField(blank=True); remarks=models.TextField(blank=True); created_by=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT)
    faculty_status=models.CharField(max_length=10,choices=FacultyStatus.choices,default=FacultyStatus.PRESENT,db_index=True)
    alternate_faculty=models.ForeignKey(Faculty,null=True,blank=True,on_delete=models.SET_NULL,related_name="substitute_sessions")
    faculty_marked_by=models.ForeignKey(settings.AUTH_USER_MODEL,null=True,blank=True,on_delete=models.SET_NULL,related_name="marked_faculty_sessions")
    faculty_marked_at=models.DateTimeField(null=True,blank=True)
    class Meta:
        ordering=["date","starts_at"]
        indexes=[
            models.Index(fields=["batch","date"],name="idx_session_batch_date"),
            models.Index(fields=["date","starts_at"],name="idx_session_date_start"),
        ]

class Attendance(models.Model):
    class Status(models.TextChoices):
        PRESENT="PRESENT","Present"; ABSENT="ABSENT","Absent"; LATE="LATE","Late"; LEAVE="LEAVE","Leave"
    session=models.ForeignKey(ClassSession,on_delete=models.PROTECT,related_name="attendance")
    enrollment=models.ForeignKey(Enrollment,null=True,blank=True,on_delete=models.PROTECT,related_name="legacy_attendance")
    enrollment_module=models.ForeignKey(EnrollmentModule,null=True,blank=True,on_delete=models.PROTECT,related_name="attendance")
    status=models.CharField(max_length=10,choices=Status.choices,default=Status.ABSENT,db_index=True); marked_by=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT)
    marked_at=models.DateTimeField(auto_now=True); remarks=models.CharField(max_length=500,blank=True)
    class Meta:
        constraints=[
            models.UniqueConstraint(fields=["session","enrollment"],name="unique_attendance_per_session_enrollment"),
            models.UniqueConstraint(fields=["session","enrollment_module"],name="unique_attendance_per_session_module_enrollment"),
            models.CheckConstraint(condition=(Q(enrollment__isnull=False)|Q(enrollment_module__isnull=False)),name="attendance_has_enrollment_target"),
        ]
        indexes=[
            models.Index(fields=["session","status"],name="idx_att_session_status"),
            models.Index(fields=["enrollment","status"],name="idx_att_enr_status"),
            models.Index(fields=["enrollment_module","status"],name="idx_att_enrmod_status"),
            models.Index(fields=["marked_at"],name="idx_att_marked_at"),
        ]
    @staticmethod
    def percentage(records):
        records=list(records)
        if not records: return 0
        points={"PRESENT":1,"LATE":0.5,"ABSENT":0,"LEAVE":0}
        return round(sum(points[r.status] for r in records)*100/len(records),2)

class FeeRecord(models.Model):
    enrollment=models.OneToOneField(Enrollment,on_delete=models.PROTECT,related_name="fee_record")
    total_fee=models.DecimalField(max_digits=10,decimal_places=2,validators=[MinValueValidator(0)]); discount_amount=models.DecimalField(max_digits=10,decimal_places=2,default=0,validators=[MinValueValidator(0)]); discount_reason=models.CharField(max_length=160,blank=True); due_date=models.DateField(null=True,blank=True,db_index=True)
    status=models.CharField(max_length=10,choices=[("OPEN","Pending"),("PAID","Paid"),("WAIVED","Waived")],default="OPEN",db_index=True)
    class Meta:
        ordering=["-due_date","-id"]
        indexes=[models.Index(fields=["status","due_date"],name="idx_fee_status_due")]
    @property
    def base_fee(self): return self.total_fee+self.discount_amount
    @property
    def total_paid(self):
        prefetched=getattr(self,"_prefetched_objects_cache",{}).get("payments")
        if prefetched is not None:
            return sum((p.amount for p in prefetched if p.reversed_at is None),0)
        return self.payments.filter(reversed_at__isnull=True).aggregate(total=Sum("amount"))["total"] or 0
    @property
    def balance(self): return max(self.total_fee-self.total_paid,0)

class Payment(models.Model):
    fee_record=models.ForeignKey(FeeRecord,on_delete=models.PROTECT,related_name="payments")
    amount=models.DecimalField(max_digits=10,decimal_places=2,validators=[MinValueValidator(0.01)]); paid_at=models.DateTimeField(default=timezone.now)
    method=models.CharField(max_length=8,choices=[("CASH","Cash"),("BANK","Bank transfer"),("CARD","Card"),("OTHER","Other")])
    reference=models.CharField(max_length=120,blank=True); recorded_by=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT)
    remarks=models.CharField(max_length=500,blank=True); reversed_at=models.DateTimeField(null=True,blank=True)
    reversed_by=models.ForeignKey(settings.AUTH_USER_MODEL,null=True,blank=True,on_delete=models.PROTECT,related_name="reversed_payments")
    class Meta:
        ordering=["-paid_at","-id"]
        indexes=[
            models.Index(fields=["fee_record","reversed_at"],name="idx_payment_fee_rev"),
            models.Index(fields=["reversed_at","paid_at"],name="idx_payment_rev_paid"),
            models.Index(fields=["method","reversed_at"],name="idx_payment_method_rev"),
        ]

class SyllabusTopic(models.Model):
    course=models.ForeignKey(Course,on_delete=models.CASCADE,related_name="topics"); title=models.CharField(max_length=250)
    position=models.PositiveIntegerField(default=0); planned_date=models.DateField(null=True,blank=True)
    class Meta:
        ordering=["position","id"]
        constraints=[models.UniqueConstraint(fields=["course","title"],name="unique_topic_per_course")]

class SyllabusProgress(models.Model):
    topic=models.ForeignKey(SyllabusTopic,on_delete=models.PROTECT,related_name="progress"); batch=models.ForeignKey(Batch,on_delete=models.PROTECT,related_name="syllabus_progress")
    completed=models.BooleanField(default=False); completed_at=models.DateTimeField(null=True,blank=True); updated_by=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT)
    class Meta: constraints=[models.UniqueConstraint(fields=["topic","batch"],name="unique_topic_progress_per_batch")]

class FacultyReport(models.Model):
    faculty=models.ForeignKey(Faculty,on_delete=models.PROTECT,related_name="reports"); batch=models.ForeignKey(Batch,null=True,blank=True,on_delete=models.PROTECT,related_name="faculty_reports")
    period_start=models.DateField(); period_end=models.DateField(); details=models.TextField()
    status=models.CharField(max_length=10,choices=[("DRAFT","Draft"),("SUBMITTED","Submitted"),("REVIEWED","Reviewed")],default="DRAFT")
    submitted_at=models.DateTimeField(null=True,blank=True); admin_remarks=models.TextField(blank=True)

class FacultyTask(models.Model):
    faculty=models.ForeignKey(Faculty,on_delete=models.PROTECT,related_name="tasks"); batch=models.ForeignKey(Batch,null=True,blank=True,on_delete=models.PROTECT,related_name="faculty_tasks")
    title=models.CharField(max_length=250); details=models.TextField(blank=True); status=models.CharField(max_length=12,choices=[("OPEN","Open"),("IN_PROGRESS","In progress"),("DONE","Done")],default="OPEN")
    due_date=models.DateField(null=True,blank=True); updated_at=models.DateTimeField(auto_now=True)

class StatusHistory(models.Model):
    student=models.ForeignKey(Student,null=True,blank=True,on_delete=models.PROTECT,related_name="status_history")
    enrollment=models.ForeignKey(Enrollment,null=True,blank=True,on_delete=models.PROTECT,related_name="status_history")
    previous_status=models.CharField(max_length=20,blank=True); new_status=models.CharField(max_length=20); changed_at=models.DateTimeField(auto_now_add=True)
    changed_by=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT); reason=models.TextField(blank=True)
    class Meta: constraints=[models.CheckConstraint(condition=(Q(student__isnull=False,enrollment__isnull=True)|Q(student__isnull=True,enrollment__isnull=False)),name="status_history_one_target")]

class AuditLog(models.Model):
    actor=models.ForeignKey(settings.AUTH_USER_MODEL,null=True,on_delete=models.SET_NULL); action=models.CharField(max_length=80); object_type=models.CharField(max_length=120)
    object_id=models.CharField(max_length=80); description=models.JSONField(default=dict); created_at=models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering=["-created_at"]
        indexes=[
            models.Index(fields=["object_type","object_id"],name="idx_audit_object"),
            models.Index(fields=["created_at"],name="idx_audit_created"),
        ]


class Announcement(models.Model):
    class Kind(models.TextChoices):
        NOTICE = "NOTICE", "Notice"
        EVENT = "EVENT", "Event"
        NEWS = "NEWS", "News"
        HOLIDAY = "HOLIDAY", "Holiday"

    class Audience(models.TextChoices):
        ALL = "ALL", "Everyone"
        STAFF = "STAFF", "Managing Staff"
        FACULTY = "FACULTY", "Faculty"
        STUDENTS = "STUDENTS", "Students"
        BATCH = "BATCH", "Specific Batch"

    title = models.CharField(max_length=200)
    message = models.TextField()
    kind = models.CharField(max_length=12, choices=Kind.choices, default=Kind.NOTICE, db_index=True)
    audience = models.CharField(max_length=12, choices=Audience.choices, default=Audience.ALL, db_index=True)
    batch = models.ForeignKey(Batch, null=True, blank=True, on_delete=models.CASCADE, related_name="announcements")
    event_date = models.DateField(null=True, blank=True, db_index=True)
    banner = models.FileField(upload_to="announcement_banners/", blank=True)
    is_pinned = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="announcements")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_pinned", "-created_at", "-id"]
        indexes = [models.Index(fields=["is_active", "audience", "created_at"], name="idx_ann_active_aud")]

    def __str__(self):
        return self.title


class Enquiry(models.Model):
    class Status(models.TextChoices):
        NEW = "NEW", "New"
        CONTACTED = "CONTACTED", "Contacted"
        DEMO_SCHEDULED = "DEMO_SCHEDULED", "Demo scheduled"
        FOLLOW_UP = "FOLLOW_UP", "Follow up"
        CONVERTED = "CONVERTED", "Converted"
        CLOSED = "CLOSED", "Closed"

    name = models.CharField(max_length=200, db_index=True)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    department = models.ForeignKey(Department, null=True, blank=True, on_delete=models.SET_NULL, related_name="enquiries")
    course = models.ForeignKey(Course, null=True, blank=True, on_delete=models.SET_NULL, related_name="enquiries")
    source = models.CharField(max_length=80, blank=True, default="Walk-in")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NEW, db_index=True)
    follow_up_date = models.DateField(null=True, blank=True, db_index=True)
    notes = models.TextField(blank=True)
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="assigned_enquiries")
    converted_student = models.ForeignKey(Student, null=True, blank=True, on_delete=models.SET_NULL, related_name="source_enquiries")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="created_enquiries")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["status", "follow_up_date"], name="idx_enq_status_followup")]

    def __str__(self):
        return self.name


class Assessment(models.Model):
    class Kind(models.TextChoices):
        TEST = "TEST", "Unit Test"
        ASSIGNMENT = "ASSIGNMENT", "Assignment"
        PROJECT = "PROJECT", "Project"
        FINAL_EXAM = "FINAL_EXAM", "Final Exam"

    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="assessments")
    module = models.ForeignKey(CourseModule, null=True, blank=True, on_delete=models.SET_NULL, related_name="assessments")
    batch = models.ForeignKey(Batch, null=True, blank=True, on_delete=models.SET_NULL, related_name="assessments")
    title = models.CharField(max_length=200)
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.TEST)
    max_marks = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("100.00"), validators=[MinValueValidator(1)])
    passing_marks = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("40.00"), validators=[MinValueValidator(0)])
    held_on = models.DateField(default=timezone.localdate, db_index=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="created_assessments")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-held_on", "-id"]
        indexes = [models.Index(fields=["course", "held_on"], name="idx_assess_course_date")]

    def __str__(self):
        return f"{self.course.name} - {self.title}"


class AssessmentScore(models.Model):
    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name="scores")
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="assessment_scores")
    marks_obtained = models.DecimalField(max_digits=6, decimal_places=2, validators=[MinValueValidator(0)])
    remarks = models.CharField(max_length=300, blank=True)
    graded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="graded_scores")
    graded_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-graded_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["assessment", "student"], name="unique_score_per_assessment_student")]

    def __str__(self):
        return f"{self.student.name} - {self.assessment.title}: {self.marks_obtained}"


class LeaveRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    requester = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="leave_requests")
    student = models.ForeignKey(Student, null=True, blank=True, on_delete=models.CASCADE, related_name="leave_requests")
    faculty = models.ForeignKey(Faculty, null=True, blank=True, on_delete=models.CASCADE, related_name="leave_requests")
    batch = models.ForeignKey(Batch, null=True, blank=True, on_delete=models.SET_NULL, related_name="leave_requests")
    start_date = models.DateField(db_index=True)
    end_date = models.DateField(db_index=True)
    reason = models.TextField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING, db_index=True)
    review_notes = models.CharField(max_length=400, blank=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_leaves")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["status", "start_date"], name="idx_leave_status_start")]

    def __str__(self):
        return f"{self.requester.username} ({self.start_date} to {self.end_date})"


class PushSubscription(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="push_subscriptions")
    endpoint = models.TextField()
    endpoint_hash = models.CharField(max_length=64, unique=True)
    p256dh = models.CharField(max_length=255)
    auth = models.CharField(max_length=255)
    user_agent = models.CharField(max_length=250, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]
        indexes = [models.Index(fields=["user", "is_active"], name="idx_push_user_active")]

    @staticmethod
    def hash_endpoint(endpoint):
        return hashlib.sha256(str(endpoint or "").encode("utf-8")).hexdigest()

    def save(self, *args, **kwargs):
        if self.endpoint:
            self.endpoint_hash = self.hash_endpoint(self.endpoint)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"PushSub #{self.pk} ({self.user.username})"
