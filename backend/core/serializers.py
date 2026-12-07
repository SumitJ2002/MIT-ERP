from decimal import Decimal
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone
from .batch_sync import ensure_session_attendance_defaults, ensure_sessions_attendance_defaults_bulk, get_available_alternate_faculty, get_session_faculty_conflicts, student_edit_window_state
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
    StatusHistory,
    Student,
    SyllabusProgress,
    SyllabusTopic,
)

User = get_user_model()


def is_faculty_context(serializer):
    req = serializer.context.get("request") if hasattr(serializer, "context") else None
    user = getattr(req, "user", None)
    return bool(user and getattr(user, "is_authenticated", False) and getattr(user, "role", None) == "FACULTY")


def compute_enrollment_base_fee(course, selection_type, package=None, module_ids=None):
    if not course:
        return Decimal("0.00")
    if selection_type == Enrollment.SelectionType.FIXED and package is not None:
        if package.is_default:
            pkg_courses = list(package.courses.all())
            return sum((c.standard_fee or Decimal("0.00")) for c in pkg_courses) if pkg_courses else course.standard_fee
        if package.fee is not None and package.fee >= 0:
            return package.fee
    return course.standard_fee


def apply_discount(base_fee, discount_amount=Decimal("0.00"), discount_reason=""):
    base = Decimal(str(base_fee or 0))
    discount = Decimal(str(discount_amount or 0))
    if discount < 0:
        raise serializers.ValidationError({"discount_amount": "Discount amount cannot be negative."})
    if discount > base:
        raise serializers.ValidationError({"discount_amount": f"Discount cannot exceed the base fee ({base:.2f})."})
    net_total = max(base - discount, Decimal("0.00"))
    return base, discount, (discount_reason or "").strip(), net_total


def serialize_fee_summary(enrollment):
    try:
        fee = enrollment.fee_record
        paid = fee.total_paid
        bal = max(fee.total_fee - paid, Decimal("0.00"))
        return {
            "id": fee.id,
            "enrollment_id": enrollment.id,
            "course_name": enrollment.course.name if enrollment.course_id else None,
            "base_fee": str(fee.base_fee),
            "discount_amount": str(fee.discount_amount),
            "discount_reason": fee.discount_reason,
            "total_fee": str(fee.total_fee),
            "total_paid": str(paid),
            "balance": str(bal),
            "status": fee.status,
            "due_date": fee.due_date,
        }
    except FeeRecord.DoesNotExist:
        return {
            "id": None,
            "enrollment_id": enrollment.id,
            "course_name": enrollment.course.name if enrollment.course_id else None,
            "base_fee": str(enrollment.agreed_fee),
            "discount_amount": "0.00",
            "discount_reason": "",
            "total_fee": str(enrollment.agreed_fee),
            "total_paid": "0.00",
            "balance": str(enrollment.agreed_fee),
            "status": "OPEN",
            "due_date": None,
        }

class AccountProvisioningSerializer(serializers.ModelSerializer):
    account_username = serializers.CharField(write_only=True, max_length=150)
    account_password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)
    account_role = None

    @transaction.atomic
    def create(self, validated_data):
        requested_username = validated_data.pop("account_username")
        username = validated_data.get("admission_number") if self.account_role == "STUDENT" else requested_username
        if self.account_role == "STUDENT" and User.objects.filter(username__iexact=username).exists():
            raise serializers.ValidationError({"admission_number":"This admission number has already been used. Enter a different admission number."})
        if self.account_role != "STUDENT":
            suffix = 1
            while User.objects.filter(username__iexact=username).exists():
                suffix_text = f"-{suffix}"
                username = f"{requested_username[:150-len(suffix_text)]}{suffix_text}"
                suffix += 1
        password = validated_data.pop("account_password")
        email = (validated_data.get("email") or "").strip() or f"{username}@{self.account_role.lower()}.local"
        if User.objects.filter(email=email).exists():
            raise serializers.ValidationError({"email":"An account with this email already exists."})
        user = User.objects.create_user(username=username, email=email, password=password, role=self.account_role)
        return super().create({**validated_data, "user": user})

class StudentSerializer(AccountProvisioningSerializer):
    account_role = "STUDENT"
    username=serializers.CharField(source="user.username",read_only=True,allow_null=True)
    admission_number=serializers.CharField(max_length=40,validators=[])
    department=serializers.PrimaryKeyRelatedField(queryset=Department.objects.all(),required=True)
    department_name=serializers.SerializerMethodField()
    fee_summary=serializers.SerializerMethodField()
    base_fee=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=0,required=False,write_only=True)
    discount_amount=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=0,required=False,write_only=True)
    discount_reason=serializers.CharField(max_length=160,required=False,allow_blank=True,write_only=True)
    total_fee=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=0,required=False,write_only=True)
    fee_due_date=serializers.DateField(required=False,allow_null=True,write_only=True)
    payment_amount=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=Decimal("0.01"),required=False,write_only=True)
    payment_method=serializers.ChoiceField(choices=["CASH","BANK","CARD","OTHER"],required=False,write_only=True,default="CASH")
    payment_reference=serializers.CharField(max_length=120,required=False,allow_blank=True,write_only=True)
    course=serializers.PrimaryKeyRelatedField(queryset=Course.objects.all(),required=False,allow_null=True,write_only=True)
    package=serializers.PrimaryKeyRelatedField(queryset=CourseModulePackage.objects.all(),required=False,allow_null=True,write_only=True)
    selection_type=serializers.ChoiceField(choices=Enrollment.SelectionType.choices,required=False,write_only=True,default=Enrollment.SelectionType.FIXED)
    module_ids=serializers.ListField(child=serializers.IntegerField(),required=False,write_only=True)
    enrollment_id=serializers.IntegerField(required=False,write_only=True)
    enrolled_on=serializers.DateField(required=False,allow_null=True,write_only=True)
    class Meta:
        model=Student
        fields=["id","user","username","admission_number","name","department","department_name","status","mobile","email","admission_date","created_at","account_username","account_password","fee_summary","base_fee","discount_amount","discount_reason","total_fee","fee_due_date","payment_amount","payment_method","payment_reference","course","package","selection_type","module_ids","enrollment_id","enrolled_on"]
        read_only_fields=["created_at", "user"]
    def validate_admission_number(self, value):
        if self.instance and value != self.instance.admission_number:
            raise serializers.ValidationError("Admission numbers cannot be changed after they are assigned.")
        existing_students=Student.objects.filter(admission_number=value)
        if self.instance: existing_students=existing_students.exclude(pk=self.instance.pk)
        if existing_students.exists():
            raise serializers.ValidationError("This admission number is already assigned. Enter a different admission number.")
        existing_users=User.objects.filter(username__iexact=value)
        if self.instance and self.instance.user_id:
            existing_users=existing_users.exclude(pk=self.instance.user_id)
        if existing_users.exists():
            raise serializers.ValidationError("This admission number has already been used. Enter a different admission number.")
        return value
    def get_department_name(self, student):
        return student.department.name if student.department_id else "Unassigned"
    def get_fee_summary(self, student):
        if is_faculty_context(self):
            return None
        prefetched = getattr(student, "_prefetched_objects_cache", {}).get("enrollments")
        if prefetched is not None:
            enr = max(prefetched, key=lambda e: (e.enrolled_on, e.id), default=None)
        else:
            enr = student.enrollments.select_related("course", "fee_record").order_by("-enrolled_on", "-id").first()
        if not enr:
            return None
        return serialize_fee_summary(enr)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if is_faculty_context(self):
            data.pop("fee_summary", None)
        return data
    def _resolve_course_modules(self, course, selection_type, package, module_ids):
        if selection_type == Enrollment.SelectionType.FIXED:
            if package is not None:
                if package.course_id != course.id and not package.courses.filter(pk=course.id).exists():
                    raise serializers.ValidationError({"package": "Choose a fixed package belonging to this course."})
                selected_mod_ids = list(package.modules.values_list("id", flat=True))
            else:
                selected_mod_ids = list(CourseModule.objects.filter(course=course).values_list("id", flat=True))
            if not selected_mod_ids:
                raise serializers.ValidationError({"course": "This course has no modules yet. Add modules to the course first."})
            return selected_mod_ids
        if not module_ids:
            raise serializers.ValidationError({"module_ids": "Choose at least one course module."})
        mods = CourseModule.objects.filter(id__in=module_ids, course=course)
        if mods.count() != len(set(module_ids)):
            raise serializers.ValidationError({"module_ids": "All selected modules must belong to this course."})
        return list(mods.values_list("id", flat=True))

    def _provision_enrollment(
        self,
        *,
        student,
        course,
        selection_type,
        package,
        selected_mod_ids,
        enrolled_on,
        has_base_fee,
        base_fee,
        has_discount,
        discount_amount,
        discount_reason,
        has_total_fee,
        total_fee,
        fee_due_date,
        payment_amount,
        payment_method,
        payment_reference,
    ):
        computed_base = compute_enrollment_base_fee(course, selection_type, package, selected_mod_ids)
        if has_base_fee and base_fee is not None:
            effective_base = base_fee
        elif has_total_fee and total_fee is not None and not has_discount:
            effective_base = total_fee
        else:
            effective_base = computed_base
        _, disc_amt, disc_reason, net_total = apply_discount(effective_base, discount_amount, discount_reason)
        enr = Enrollment.objects.create(
            student=student,
            course=course,
            package=package if selection_type == Enrollment.SelectionType.FIXED else None,
            selection_type=selection_type,
            enrolled_on=enrolled_on,
            agreed_fee=net_total,
            status=Enrollment.Status.ACTIVE,
        )
        EnrollmentModule.objects.bulk_create([EnrollmentModule(enrollment=enr, module_id=mid) for mid in selected_mod_ids])
        fee = FeeRecord.objects.create(
            enrollment=enr,
            total_fee=net_total,
            discount_amount=disc_amt,
            discount_reason=disc_reason,
            due_date=fee_due_date,
        )
        if payment_amount is not None:
            if payment_amount > net_total:
                raise serializers.ValidationError({"payment_amount": f"Initial payment cannot exceed net fee (₹{net_total:.2f})."})
            req = self.context.get("request")
            Payment.objects.create(
                fee_record=fee,
                amount=payment_amount,
                method=payment_method,
                reference=payment_reference,
                recorded_by=req.user if req and req.user.is_authenticated else student.user,
            )
        fee.status = "PAID" if fee.total_paid >= fee.total_fee else "OPEN"
        fee.save()
        return enr

    @transaction.atomic
    def create(self, validated_data):
        validated_data.pop("enrollment_id", None)
        enrolled_on = validated_data.pop("enrolled_on", None)
        course = validated_data.pop("course", None)
        package = validated_data.pop("package", None)
        selection_type = validated_data.pop("selection_type", Enrollment.SelectionType.FIXED)
        module_ids = validated_data.pop("module_ids", [])
        has_base_fee = "base_fee" in validated_data
        base_fee = validated_data.pop("base_fee", None)
        has_discount = "discount_amount" in validated_data
        discount_amount = validated_data.pop("discount_amount", Decimal("0.00"))
        discount_reason = validated_data.pop("discount_reason", "")
        has_total_fee = "total_fee" in validated_data
        total_fee = validated_data.pop("total_fee", None)
        fee_due_date = validated_data.pop("fee_due_date", None)
        payment_amount = validated_data.pop("payment_amount", None)
        payment_method = validated_data.pop("payment_method", "CASH")
        payment_reference = validated_data.pop("payment_reference", "")

        selected_mod_ids = self._resolve_course_modules(course, selection_type, package, module_ids) if course else []
        student = super().create(validated_data)

        if course:
            self._provision_enrollment(
                student=student,
                course=course,
                selection_type=selection_type,
                package=package,
                selected_mod_ids=selected_mod_ids,
                enrolled_on=enrolled_on or student.admission_date,
                has_base_fee=has_base_fee,
                base_fee=base_fee,
                has_discount=has_discount,
                discount_amount=discount_amount,
                discount_reason=discount_reason,
                has_total_fee=has_total_fee,
                total_fee=total_fee,
                fee_due_date=fee_due_date,
                payment_amount=payment_amount,
                payment_method=payment_method,
                payment_reference=payment_reference,
            )
        return student

    @transaction.atomic
    def update(self, instance, validated_data):
        enrollment_id = validated_data.pop("enrollment_id", None)
        enrolled_on = validated_data.pop("enrolled_on", None)
        course = validated_data.pop("course", None)
        package = validated_data.pop("package", None)
        selection_type = validated_data.pop("selection_type", Enrollment.SelectionType.FIXED)
        module_ids = validated_data.pop("module_ids", [])
        has_base_fee = "base_fee" in validated_data
        base_fee = validated_data.pop("base_fee", None)
        has_discount = "discount_amount" in validated_data
        discount_amount = validated_data.pop("discount_amount", None)
        has_discount_reason = "discount_reason" in validated_data
        discount_reason = validated_data.pop("discount_reason", None)
        has_total_fee = "total_fee" in validated_data
        total_fee = validated_data.pop("total_fee", None)
        has_due_date = "fee_due_date" in validated_data
        fee_due_date = validated_data.pop("fee_due_date", None)
        payment_amount = validated_data.pop("payment_amount", None)
        payment_method = validated_data.pop("payment_method", "CASH")
        payment_reference = validated_data.pop("payment_reference", "")

        selected_mod_ids = self._resolve_course_modules(course, selection_type, package, module_ids) if course else []
        student = super().update(instance, validated_data)

        if course:
            self._provision_enrollment(
                student=student,
                course=course,
                selection_type=selection_type,
                package=package,
                selected_mod_ids=selected_mod_ids,
                enrolled_on=enrolled_on or timezone.localdate(),
                has_base_fee=has_base_fee,
                base_fee=base_fee,
                has_discount=has_discount,
                discount_amount=discount_amount if discount_amount is not None else Decimal("0.00"),
                discount_reason=discount_reason or "",
                has_total_fee=has_total_fee,
                total_fee=total_fee,
                fee_due_date=fee_due_date,
                payment_amount=payment_amount,
                payment_method=payment_method,
                payment_reference=payment_reference,
            )
            return student

        if has_base_fee or has_discount or has_discount_reason or has_total_fee or has_due_date or payment_amount is not None:
            if enrollment_id is not None:
                enr = student.enrollments.filter(pk=enrollment_id).first()
                if not enr:
                    raise serializers.ValidationError({"enrollment_id": "Selected enrollment does not belong to this student."})
            else:
                enr = student.enrollments.order_by("-enrolled_on", "-id").first()
            if not enr:
                raise serializers.ValidationError({"total_fee": "Enroll this student in a course before managing fees."})
            fee, _ = FeeRecord.objects.get_or_create(
                enrollment=enr,
                defaults={"total_fee": enr.agreed_fee, "due_date": fee_due_date if has_due_date else None},
            )
            if has_base_fee or has_discount or has_discount_reason:
                next_base = base_fee if (has_base_fee and base_fee is not None) else fee.base_fee
                next_discount = discount_amount if (has_discount and discount_amount is not None) else fee.discount_amount
                next_reason = discount_reason if has_discount_reason else fee.discount_reason
                _, disc_amt, disc_reason, net_total = apply_discount(next_base, next_discount, next_reason)
                fee.discount_amount = disc_amt
                fee.discount_reason = disc_reason
                fee.total_fee = net_total
                enr.agreed_fee = net_total
                enr.save(update_fields=["agreed_fee"])
            elif has_total_fee and total_fee is not None:
                fee.total_fee = total_fee
                fee.discount_amount = Decimal("0.00")
                fee.discount_reason = ""
                enr.agreed_fee = total_fee
                enr.save(update_fields=["agreed_fee"])
            if has_due_date:
                fee.due_date = fee_due_date
            if payment_amount is not None:
                req = self.context.get("request")
                Payment.objects.create(
                    fee_record=fee,
                    amount=payment_amount,
                    method=payment_method,
                    reference=payment_reference,
                    recorded_by=req.user if req and req.user.is_authenticated else student.user,
                )
            fee.status = "PAID" if fee.total_paid >= fee.total_fee else ("WAIVED" if fee.status == "WAIVED" else "OPEN")
            fee.save()
        return student
    def validate_user(self, user):
        if user and user.role != "STUDENT":
            raise serializers.ValidationError("Linked account must have the Student role.")
        return user

class FacultySerializer(AccountProvisioningSerializer):
    account_role = "FACULTY"
    class Meta:
        model=Faculty
        fields="__all__"
        read_only_fields=["user"]
    def validate_user(self, user):
        if user and user.role != "FACULTY":
            raise serializers.ValidationError("Linked account must have the Faculty role.")
        return user


class ManagingStaffSerializer(AccountProvisioningSerializer):
    account_role = "STAFF"
    username = serializers.CharField(source="user.username", read_only=True, allow_null=True)

    class Meta:
        model = ManagingStaff
        fields = "__all__"
        read_only_fields = ["user", "created_at"]

    def validate_user(self, user):
        if user and user.role != "STAFF":
            raise serializers.ValidationError("Linked account must have the Managing Staff role.")
        return user

class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model=Department
        fields="__all__"

class CourseSerializer(serializers.ModelSerializer):
    duration_weeks=serializers.SerializerMethodField()
    department=serializers.PrimaryKeyRelatedField(queryset=Department.objects.all(),required=True)
    department_name=serializers.SerializerMethodField()
    class Meta:
        model=Course
        fields=["id","name","department","department_name","description","duration_months","duration_weeks","standard_fee","is_active"]
        validators=[]
    def validate(self, attrs):
        department=attrs.get("department",getattr(self.instance,"department",None))
        name=attrs.get("name",getattr(self.instance,"name",None))
        existing=Course.objects.filter(department=department,name=name)
        if self.instance: existing=existing.exclude(pk=self.instance.pk)
        if name and existing.exists():
            raise serializers.ValidationError({"name":"A course with this name already exists in this department."})
        return attrs
    def get_department_name(self, course):
        return course.department.name if course.department_id else "Unassigned"
    def get_duration_weeks(self, course):
        if course.duration_weeks is not None:
            return course.duration_weeks
        if course.duration_months is not None:
            return round(course.duration_months * 52 / 12)
        return None
    def update(self, instance, validated_data):
        course = super().update(instance, validated_data)
        CourseModulePackage.objects.filter(course=course, is_default=True).update(fee=course.standard_fee)
        return course

class CourseModuleSerializer(serializers.ModelSerializer):
    course_name=serializers.CharField(source="course.name",read_only=True)
    department_name=serializers.SerializerMethodField()
    class Meta:
        model=CourseModule
        fields="__all__"
    def get_department_name(self, module):
        return module.course.department.name if module.course.department_id else "Unassigned"
    def validate(self, attrs):
        course=attrs.get("course",getattr(self.instance,"course",None))
        if self.instance and course != self.instance.course and (
            self.instance.enrollments.exists() or self.instance.batches.exists() or self.instance.packages.exists()
        ):
            raise serializers.ValidationError({"course":"A module linked to enrollments, batches, or packages cannot be moved to another course."})
        return attrs

class CourseModulePackageSerializer(serializers.ModelSerializer):
    course=serializers.PrimaryKeyRelatedField(queryset=Course.objects.all(),required=False)
    course_name=serializers.CharField(source="course.name",read_only=True)
    courses=serializers.PrimaryKeyRelatedField(queryset=Course.objects.all(),many=True,required=False)
    course_names=serializers.SerializerMethodField()
    modules=serializers.PrimaryKeyRelatedField(queryset=CourseModule.objects.all(),many=True)
    module_names=serializers.SerializerMethodField()
    effective_fee=serializers.SerializerMethodField()
    class Meta:
        model=CourseModulePackage
        fields=["id","course","course_name","courses","course_names","name","modules","module_names","fee","effective_fee","is_default"]
        validators=[]
    def get_course_names(self, package):
        names = [c.name for c in package.courses.all()]
        if names:
            return names
        return [package.course.name] if package.course_id else []
    def get_module_names(self, package):
        return [module.name for module in package.modules.all()]
    def get_effective_fee(self, package):
        if package.is_default:
            pkg_courses = list(package.courses.all())
            fee = sum((c.standard_fee or Decimal("0.00")) for c in pkg_courses) if pkg_courses else (package.course.standard_fee if package.course_id else Decimal("0.00"))
        else:
            fee = package.fee
        return f"{(fee or Decimal('0.00')):.2f}"
    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not data.get("courses") and instance.course_id:
            data["courses"] = [instance.course_id]
        return data
    def validate(self, attrs):
        if "courses" in attrs and attrs["courses"]:
            courses_list = list(attrs["courses"])
            attrs["course"] = courses_list[0]
        elif attrs.get("course"):
            courses_list = [attrs["course"]]
            attrs["courses"] = courses_list
        elif self.instance:
            courses_list = list(self.instance.courses.all()) or ([self.instance.course] if self.instance.course_id else [])
        else:
            courses_list = []
        if not courses_list:
            raise serializers.ValidationError({"courses": "Select at least one course."})
        allowed_ids = {c.id for c in courses_list}
        modules = attrs.get("modules", self.instance.modules.all() if self.instance else [])
        if any(module.course_id not in allowed_ids for module in modules):
            raise serializers.ValidationError({"modules": "Every package module must belong to the selected course(s)."})
        name = attrs.get("name", getattr(self.instance, "name", None))
        primary_course = attrs.get("course", getattr(self.instance, "course", courses_list[0]))
        if name and primary_course:
            dup = CourseModulePackage.objects.filter(course=primary_course, name=name)
            if self.instance:
                dup = dup.exclude(pk=self.instance.pk)
            if dup.exists():
                raise serializers.ValidationError({"name": "A package with this name already exists for the primary course."})
        is_default = attrs.get("is_default", getattr(self.instance, "is_default", False))
        if is_default:
            attrs["fee"] = sum((c.standard_fee or Decimal("0.00")) for c in courses_list)
        elif not self.instance and "fee" not in attrs:
            raise serializers.ValidationError({"fee": "Enter a fee for a customized package."})
        return attrs

class BatchSerializer(serializers.ModelSerializer):
    module=serializers.PrimaryKeyRelatedField(queryset=CourseModule.objects.all(),required=True)
    module_name=serializers.CharField(source="module.name",read_only=True)
    course=serializers.PrimaryKeyRelatedField(read_only=True)
    course_name=serializers.CharField(source="course.name",read_only=True)
    department_name=serializers.SerializerMethodField()
    enrollment_modules=serializers.ListField(child=serializers.IntegerField(),write_only=True,required=False)
    students=serializers.SerializerMethodField()
    faculty_names=serializers.SerializerMethodField()
    enrollment_module_ids=serializers.SerializerMethodField()
    class Meta:
        model=Batch
        fields=["id","course","course_name","department_name","module","module_name","name","start_date","end_date","schedule","faculty","faculty_names","students","enrollment_module_ids","status","enrollment_modules"]
    def get_department_name(self, batch):
        if batch.course_id and batch.course.department_id:
            return batch.course.department.name
        return "Unassigned"
    def get_students(self, batch):
        return [em.enrollment.student.name for em in batch.module_enrollments.all()]
    def get_faculty_names(self, batch):
        return [fac.name for fac in batch.faculty.all()]
    def get_enrollment_module_ids(self, batch):
        return [em.id for em in batch.module_enrollments.all()]
    def validate(self, attrs):
        module=attrs.get("module",getattr(self.instance,"module",None))
        if self.instance and module != self.instance.module and self.instance.module_enrollments.exists():
            raise serializers.ValidationError({"module":"A batch with assigned students cannot be changed to another module."})
        ids=self.initial_data.get("enrollment_modules",[])
        if ids:
            memberships=EnrollmentModule.objects.filter(id__in=ids)
            if memberships.count()!=len(set(ids)) or memberships.exclude(module=module).exists():
                raise serializers.ValidationError({"enrollment_modules":"Choose only students enrolled in this module."})
            if memberships.filter(batch__isnull=False).exclude(batch=self.instance).exists():
                raise serializers.ValidationError({"enrollment_modules":"A selected module enrollment is already assigned to a batch."})
        return attrs
    def create(self, validated_data):
        memberships=validated_data.pop("enrollment_modules",[])
        validated_data["course"]=validated_data["module"].course
        batch=super().create(validated_data)
        EnrollmentModule.objects.filter(id__in=memberships).update(batch=batch)
        return batch
    def update(self, instance, validated_data):
        memberships=validated_data.pop("enrollment_modules",None)
        if "module" in validated_data: validated_data["course"]=validated_data["module"].course
        instance=super().update(instance,validated_data)
        if memberships is not None:
            EnrollmentModule.objects.filter(batch=instance).update(batch=None)
            EnrollmentModule.objects.filter(id__in=memberships).update(batch=instance)
            request = self.context.get("request")
            actor = request.user if request and request.user.is_authenticated else None
            if actor:
                sessions = list(instance.sessions.all())
                if sessions:
                    ensure_sessions_attendance_defaults_bulk(instance.id, sessions, actor)
            else:
                sessions = list(instance.sessions.select_related("created_by").all())
                by_creator = {}
                for session in sessions:
                    if session.created_by:
                        by_creator.setdefault(session.created_by_id, (session.created_by, []))[1].append(session)
                for creator, group in by_creator.values():
                    ensure_sessions_attendance_defaults_bulk(instance.id, group, creator)
        return instance

class EnrollmentSerializer(serializers.ModelSerializer):
    student=serializers.PrimaryKeyRelatedField(queryset=Student.objects.all(),required=False)
    student_name=serializers.CharField(source="student.name",read_only=True)
    agreed_fee=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=0,required=False)
    base_fee=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=0,required=False,write_only=True)
    discount_amount=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=0,required=False,write_only=True)
    discount_reason=serializers.CharField(max_length=160,required=False,allow_blank=True,write_only=True)
    module_ids=serializers.ListField(child=serializers.IntegerField(),write_only=True,required=False)
    modules=serializers.SerializerMethodField()
    course_name=serializers.CharField(source="course.name",read_only=True)
    department_name=serializers.SerializerMethodField()
    package_name=serializers.SerializerMethodField()
    fee_summary=serializers.SerializerMethodField()
    class Meta:
        model=Enrollment
        fields=["id","student","student_name","course","course_name","department_name","selection_type","package","package_name","module_ids","modules","enrolled_on","agreed_fee","base_fee","discount_amount","discount_reason","fee_summary","status"]
        read_only_fields=["package"]
    def validate(self, attrs):
        if self.instance and any(field in attrs for field in ("student","course","selection_type","package")):
            raise serializers.ValidationError("Student, course, and module selection are fixed after enrollment.")
        req = self.context.get("request")
        is_student = bool(req and req.user.is_authenticated and req.user.role == "STUDENT")
        if not attrs.get("student") and not is_student:
            raise serializers.ValidationError({"student":"Select a student."})
        if is_student and (
            attrs.get("discount_amount") not in (None, Decimal("0"), Decimal("0.00"))
            or (attrs.get("discount_reason") or "").strip()
            or "agreed_fee" in attrs
            or "base_fee" in attrs
        ):
            raise PermissionDenied("Only admins can set custom fee overrides or discounts.")
        course=attrs.get("course",getattr(self.instance,"course",None))
        selection=attrs.get("selection_type",getattr(self.instance,"selection_type",Enrollment.SelectionType.CUSTOM))
        module_ids=self.initial_data.get("module_ids",[])
        if not self.instance:
            if selection==Enrollment.SelectionType.FIXED:
                package_id=self.initial_data.get("package")
                if package_id:
                    try: package=CourseModulePackage.objects.filter(Q(pk=package_id) & (Q(course=course) | Q(courses=course))).distinct().get()
                    except CourseModulePackage.DoesNotExist: raise serializers.ValidationError({"package":"Choose a fixed package for this course."})
                    attrs["package"]=package
                    attrs["selected_module_ids"]=[module.id for module in package.modules.all()]
                else:
                    all_module_ids=list(CourseModule.objects.filter(course=course).values_list("id",flat=True))
                    if not all_module_ids:
                        raise serializers.ValidationError({"course":"This course has no modules yet. Add modules to the course first."})
                    attrs["package"]=None
                    attrs["selected_module_ids"]=all_module_ids
            else:
                if not module_ids: raise serializers.ValidationError({"module_ids":"Choose at least one course module."})
                modules=CourseModule.objects.filter(id__in=module_ids,course=course)
                if modules.count()!=len(set(module_ids)): raise serializers.ValidationError({"module_ids":"All selected modules must belong to this course."})
                attrs["package"]=None
                attrs["selected_module_ids"]=list(modules.values_list("id",flat=True))
            has_base_fee = "base_fee" in attrs and attrs["base_fee"] is not None
            raw_base = attrs.pop("base_fee", None)
            has_discount = "discount_amount" in attrs
            disc_amt = attrs.pop("discount_amount", Decimal("0.00"))
            disc_reason = attrs.pop("discount_reason", "")
            computed_base = compute_enrollment_base_fee(course, selection, attrs.get("package"), attrs["selected_module_ids"])
            if has_base_fee:
                effective_base = raw_base
            elif attrs.get("agreed_fee") is not None and not has_discount:
                effective_base = attrs["agreed_fee"]
            else:
                effective_base = computed_base
            _, clean_disc, clean_reason, net_total = apply_discount(effective_base, disc_amt, disc_reason)
            if "agreed_fee" not in attrs or has_base_fee or has_discount:
                attrs["agreed_fee"] = net_total
            attrs["_discount_amount"] = clean_disc
            attrs["_discount_reason"] = clean_reason
        else:
            attrs.pop("base_fee", None)
            attrs.pop("discount_amount", None)
            attrs.pop("discount_reason", None)
        attrs.pop("module_ids",None)
        return attrs
    @transaction.atomic
    def create(self, validated_data):
        module_ids=validated_data.pop("selected_module_ids")
        disc_amt=validated_data.pop("_discount_amount", Decimal("0.00"))
        disc_reason=validated_data.pop("_discount_reason", "")
        enrollment=super().create(validated_data)
        EnrollmentModule.objects.bulk_create([EnrollmentModule(enrollment=enrollment,module_id=module_id) for module_id in module_ids])
        FeeRecord.objects.get_or_create(
            enrollment=enrollment,
            defaults={
                "total_fee":enrollment.agreed_fee,
                "discount_amount":disc_amt,
                "discount_reason":disc_reason,
                "status":"PAID" if enrollment.agreed_fee == 0 else "OPEN",
            },
        )
        return enrollment
    def get_modules(self, enrollment):
        return [{"id":row.id,"module":row.module_id,"module_name":row.module.name,"department":row.module.course.department.name if row.module.course.department_id else "Unassigned","batch":row.batch_id,"batch_name":row.batch.name if row.batch_id else None,"batch_status":row.batch.status if row.batch_id else None} for row in enrollment.selected_modules.all()]
    def get_department_name(self, enrollment):
        if enrollment.course_id and enrollment.course.department_id:
            return enrollment.course.department.name
        return "Unassigned"
    def get_package_name(self, enrollment):
        if enrollment.package_id:
            return enrollment.package.name
        return "All course modules" if enrollment.selection_type == Enrollment.SelectionType.FIXED else "Custom modules"
    def get_fee_summary(self, enrollment):
        if is_faculty_context(self):
            return None
        return serialize_fee_summary(enrollment)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if is_faculty_context(self):
            data.pop("agreed_fee", None)
            data.pop("fee_summary", None)
        return data

class ClassSessionSerializer(serializers.ModelSerializer):
    batch_name=serializers.CharField(source="batch.name",read_only=True)
    module_name=serializers.CharField(source="batch.module.name",read_only=True)
    course_name=serializers.CharField(source="batch.course.name",read_only=True)
    department_name=serializers.SerializerMethodField()
    faculty_names=serializers.SerializerMethodField()
    session_status=serializers.SerializerMethodField()
    alternate_faculty_name=serializers.CharField(source="alternate_faculty.name",read_only=True,allow_null=True)
    faculty_marked_by_name=serializers.SerializerMethodField()
    can_mark_faculty=serializers.SerializerMethodField()
    class Meta:
        model=ClassSession
        fields="__all__"
        read_only_fields=["created_by","faculty_marked_by","faculty_marked_at"]
    def get_department_name(self, session):
        if session.batch_id and session.batch.course_id and session.batch.course.department_id:
            return session.batch.course.department.name
        return "Unassigned"
    def get_faculty_names(self, session):
        return [fac.name for fac in session.batch.faculty.all()]
    def get_session_status(self, session):
        state = student_edit_window_state(session)
        return "PLANNED" if state == "UPCOMING" else "ONGOING" if state == "ACTIVE" else "COMPLETED"
    def get_faculty_marked_by_name(self, session):
        marker = getattr(session, "faculty_marked_by", None)
        if not marker:
            return None
        full = f"{marker.first_name} {marker.last_name}".strip()
        return full or marker.username
    def get_can_mark_faculty(self, session):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        if request.user.role in ("ADMIN", "STAFF", "FACULTY"):
            return True
        if request.user.role == "STUDENT":
            return student_edit_window_state(session) == "ACTIVE"
        return False
    def validate(self, attrs):
        faculty_status = attrs.get("faculty_status", getattr(self.instance, "faculty_status", ClassSession.FacultyStatus.PRESENT))
        alt = attrs.get("alternate_faculty", getattr(self.instance, "alternate_faculty", None))
        if faculty_status != ClassSession.FacultyStatus.ABSENT:
            attrs["alternate_faculty"] = None
        elif alt is not None:
            if not alt.is_active:
                raise serializers.ValidationError({"alternate_faculty": "Choose an active faculty member as alternate."})
            if self.instance:
                avail_ids = {item["id"] for item in get_available_alternate_faculty(self.instance)}
                if alt.id not in avail_ids:
                    raise serializers.ValidationError({"alternate_faculty": "Selected faculty is not available at this session time."})
        batch = attrs.get("batch", getattr(self.instance, "batch", None))
        ses_date = attrs.get("date", getattr(self.instance, "date", None))
        starts_at = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        ends_at = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        allow_conflict = str(self.initial_data.get("allow_conflict", "")).lower() in ("true", "1", "yes")
        if batch and ses_date and starts_at and ends_at and not allow_conflict:
            conflicts = get_session_faculty_conflicts(
                batch, ses_date, starts_at, ends_at,
                exclude_session_id=self.instance.pk if self.instance else None,
            )
            if conflicts:
                first = conflicts[0]
                raise serializers.ValidationError({
                    "detail": f"Faculty schedule conflict: {first['faculty_name']} already has '{first['topic']}' ({first['batch_name']}) from {first['starts_at']} to {first['ends_at']} on {ses_date}."
                })
        return attrs
    def update(self, instance, validated_data):
        touch_faculty = any(field in validated_data for field in ("faculty_status", "alternate_faculty"))
        session = super().update(instance, validated_data)
        if touch_faculty:
            request = self.context.get("request")
            actor = request.user if request and request.user.is_authenticated else None
            session.faculty_marked_by = actor
            session.faculty_marked_at = timezone.now()
            session.save(update_fields=["faculty_marked_by", "faculty_marked_at"])
        return session

class AttendanceSerializer(serializers.ModelSerializer):
    enrollment_module=serializers.PrimaryKeyRelatedField(queryset=EnrollmentModule.objects.select_related("batch").all(),required=False,allow_null=True)
    enrollment=serializers.PrimaryKeyRelatedField(read_only=True)
    student_name=serializers.SerializerMethodField()
    module_name=serializers.SerializerMethodField()
    batch_id=serializers.IntegerField(source="session.batch_id",read_only=True)
    batch_name=serializers.SerializerMethodField()
    course_name=serializers.SerializerMethodField()
    department_name=serializers.SerializerMethodField()
    session_date=serializers.DateField(source="session.date",read_only=True)
    session_starts_at=serializers.TimeField(source="session.starts_at",read_only=True)
    session_ends_at=serializers.TimeField(source="session.ends_at",read_only=True)
    session_topic=serializers.CharField(source="session.topic",read_only=True)
    is_own=serializers.SerializerMethodField()
    can_student_edit=serializers.SerializerMethodField()
    student_edit_window_status=serializers.SerializerMethodField()
    class Meta:
        model=Attendance
        fields="__all__"
        read_only_fields=["marked_by","marked_at","enrollment"]
    def _record_user_id(self, obj):
        if obj.enrollment_module_id and obj.enrollment_module.enrollment_id and obj.enrollment_module.enrollment.student_id:
            return obj.enrollment_module.enrollment.student.user_id
        if obj.enrollment_id and obj.enrollment.student_id:
            return obj.enrollment.student.user_id
        return None
    def get_is_own(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and self._record_user_id(obj) == request.user.id)
    def get_student_edit_window_status(self, obj):
        return student_edit_window_state(obj.session) if obj.session_id else "ENDED"
    def get_can_student_edit(self, obj):
        request = self.context.get("request")
        if not (request and request.user.is_authenticated and request.user.role == "STUDENT"):
            return False
        return self.get_is_own(obj) and self.get_student_edit_window_status(obj) == "ACTIVE"
    def get_student_name(self, obj):
        if obj.enrollment_module_id and obj.enrollment_module.enrollment_id and obj.enrollment_module.enrollment.student_id:
            return obj.enrollment_module.enrollment.student.name
        if obj.enrollment_id and obj.enrollment.student_id:
            return obj.enrollment.student.name
        return "Student"
    def get_module_name(self, obj):
        if obj.enrollment_module_id and obj.enrollment_module.module_id:
            return obj.enrollment_module.module.name
        if obj.session_id and obj.session.batch_id and obj.session.batch.module_id:
            return obj.session.batch.module.name
        return ""
    def get_batch_name(self, obj):
        if obj.session_id and obj.session.batch_id:
            return obj.session.batch.name
        if obj.enrollment_module_id and obj.enrollment_module.batch_id:
            return obj.enrollment_module.batch.name
        return "Unassigned batch"
    def get_course_name(self, obj):
        if obj.session_id and obj.session.batch_id and obj.session.batch.course_id:
            return obj.session.batch.course.name
        return ""
    def get_department_name(self, obj):
        if obj.session_id and obj.session.batch_id and obj.session.batch.course_id and obj.session.batch.course.department_id:
            return obj.session.batch.course.department.name
        return "Unassigned"
    def validate(self, attrs):
        request = self.context.get("request")
        session = attrs.get("session", getattr(self.instance, "session", None))
        membership = attrs.get("enrollment_module", getattr(self.instance, "enrollment_module", None))
        if session and student_edit_window_state(session) == "UPCOMING":
            raise PermissionDenied("Attendance cannot be marked for a future planned session before it starts.")
        if request and request.user.is_authenticated and request.user.role == "STUDENT":
            if not self.instance:
                raise PermissionDenied("Students cannot create attendance records directly.")
            if self._record_user_id(self.instance) != request.user.id:
                raise PermissionDenied("Students can only update their own attendance.")
            if "session" in attrs and attrs["session"] != self.instance.session:
                raise serializers.ValidationError({"session": "Students cannot change the session on an attendance record."})
            if "enrollment_module" in attrs and attrs["enrollment_module"] != self.instance.enrollment_module:
                raise serializers.ValidationError({"enrollment_module": "Students cannot change the student on an attendance record."})
            window_state = student_edit_window_state(self.instance.session)
            if window_state == "UPCOMING":
                raise PermissionDenied("You can only update your attendance once the session has started.")
            if window_state == "ENDED":
                raise PermissionDenied("This session has ended. Ask your faculty or admin to update attendance.")
            next_status = attrs.get("status", self.instance.status)
            if next_status not in (Attendance.Status.PRESENT, Attendance.Status.ABSENT):
                raise serializers.ValidationError({"status": "Students can only mark themselves Present or Absent."})
            return attrs
        if not membership:
            raise serializers.ValidationError({"enrollment_module":"Select a student enrolled in this module batch."})
        if session and membership and (membership.batch_id != session.batch_id or membership.module_id != session.batch.module_id):
            raise serializers.ValidationError("Attendance enrollment must belong to the session module batch.")
        return attrs

def sync_fee_record_status(fee):
    if not fee:
        return fee
    getattr(fee, "_prefetched_objects_cache", {}).pop("payments", None)
    if fee.status == "WAIVED":
        return fee
    next_status = "PAID" if fee.total_paid >= fee.total_fee else "OPEN"
    if fee.status != next_status:
        fee.status = next_status
        fee.save(update_fields=["status"])
    return fee


class FeeRecordSerializer(serializers.ModelSerializer):
    student_id=serializers.IntegerField(source="enrollment.student_id",read_only=True)
    student_name=serializers.CharField(source="enrollment.student.name",read_only=True)
    admission_number=serializers.CharField(source="enrollment.student.admission_number",read_only=True)
    course_name=serializers.CharField(source="enrollment.course.name",read_only=True,allow_null=True)
    department_name=serializers.SerializerMethodField()
    payment_count=serializers.SerializerMethodField()
    payments=serializers.SerializerMethodField()
    base_fee=serializers.DecimalField(max_digits=12,decimal_places=2,min_value=0,required=False)
    total_fee=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=0,required=False)
    total_paid=serializers.DecimalField(max_digits=12,decimal_places=2,read_only=True)
    balance=serializers.DecimalField(max_digits=12,decimal_places=2,read_only=True)
    is_overdue=serializers.SerializerMethodField()
    class Meta:
        model=FeeRecord
        fields=["id","enrollment","student_id","student_name","admission_number","department_name","course_name","base_fee","discount_amount","discount_reason","total_fee","due_date","status","total_paid","balance","is_overdue","payment_count","payments"]
    def get_is_overdue(self, obj):
        return bool(obj.due_date and obj.status != "WAIVED" and obj.balance > 0 and obj.due_date < timezone.localdate())
    def get_department_name(self, obj):
        enr = getattr(obj, "enrollment", None)
        if not enr:
            return "Unassigned"
        if enr.course_id and enr.course.department_id:
            return enr.course.department.name
        if enr.student_id and enr.student.department_id:
            return enr.student.department.name
        return "Unassigned"
    def _active_payments(self, obj):
        prefetched = getattr(obj, "_prefetched_objects_cache", {}).get("payments")
        rows = prefetched if prefetched is not None else obj.payments.all()
        active = [p for p in rows if p.reversed_at is None]
        active.sort(key=lambda p: (p.paid_at, p.id), reverse=True)
        return active
    def get_payment_count(self, obj):
        return len(self._active_payments(obj))
    def get_payments(self, obj):
        return [
            {
                "id": p.id,
                "amount": str(p.amount),
                "paid_at": p.paid_at.isoformat() if p.paid_at else None,
                "method": p.method,
                "reference": p.reference,
                "remarks": p.remarks,
            }
            for p in self._active_payments(obj)
        ]
    def validate(self, attrs):
        has_base = "base_fee" in attrs
        raw_base = attrs.pop("base_fee", None)
        has_discount = "discount_amount" in attrs
        has_total = "total_fee" in attrs
        if has_base or has_discount:
            if has_base and raw_base is not None:
                effective_base = raw_base
            elif self.instance:
                effective_base = self.instance.base_fee
            else:
                enr = attrs.get("enrollment")
                effective_base = enr.agreed_fee if enr else attrs.get("total_fee", Decimal("0.00"))
            disc = attrs.get("discount_amount", getattr(self.instance, "discount_amount", Decimal("0.00")))
            reason = attrs.get("discount_reason", getattr(self.instance, "discount_reason", ""))
            _, clean_disc, clean_reason, net_total = apply_discount(effective_base, disc, reason)
            attrs["discount_amount"] = clean_disc
            attrs["discount_reason"] = clean_reason
            attrs["total_fee"] = net_total
        elif not has_total and not self.instance:
            enr = attrs.get("enrollment")
            attrs["total_fee"] = enr.agreed_fee if enr else Decimal("0.00")
        return attrs
    @transaction.atomic
    def create(self, validated_data):
        fee = super().create(validated_data)
        fee.enrollment.agreed_fee = fee.total_fee
        fee.enrollment.save(update_fields=["agreed_fee"])
        sync_fee_record_status(fee)
        return fee
    @transaction.atomic
    def update(self, instance, validated_data):
        fee = super().update(instance, validated_data)
        fee.enrollment.agreed_fee = fee.total_fee
        fee.enrollment.save(update_fields=["agreed_fee"])
        sync_fee_record_status(fee)
        return fee

class PaymentSerializer(serializers.ModelSerializer):
    student_id=serializers.IntegerField(source="fee_record.enrollment.student_id",read_only=True)
    student_name=serializers.CharField(source="fee_record.enrollment.student.name",read_only=True)
    admission_number=serializers.CharField(source="fee_record.enrollment.student.admission_number",read_only=True)
    course_name=serializers.CharField(source="fee_record.enrollment.course.name",read_only=True,allow_null=True)
    fee_total=serializers.DecimalField(source="fee_record.total_fee",max_digits=12,decimal_places=2,read_only=True)
    fee_balance=serializers.DecimalField(source="fee_record.balance",max_digits=12,decimal_places=2,read_only=True)
    reversed_by_name=serializers.SerializerMethodField()
    class Meta:
        model=Payment
        fields="__all__"
        read_only_fields=["recorded_by","reversed_at","reversed_by"]
    def get_reversed_by_name(self, obj):
        if not obj.reversed_by_id or not obj.reversed_by:
            return None
        full = f"{obj.reversed_by.first_name} {obj.reversed_by.last_name}".strip()
        return full or obj.reversed_by.username
    def _validate_and_lock_fee_balance(self, fee_id, amount, exclude_payment_id=None, is_reversed=False):
        fee = FeeRecord.objects.select_for_update().get(pk=fee_id)
        if not is_reversed and fee.status == "WAIVED":
            raise serializers.ValidationError({"fee_record": "Cannot record a payment on a waived fee record."})
        if not is_reversed and amount is not None:
            paid_qs = fee.payments.filter(reversed_at__isnull=True)
            if exclude_payment_id is not None:
                paid_qs = paid_qs.exclude(pk=exclude_payment_id)
            already_paid = paid_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
            remaining = max(fee.total_fee - already_paid, Decimal("0.00"))
            if amount > remaining:
                raise serializers.ValidationError({"amount": f"Payment amount exceeds remaining fee balance (₹{remaining:.2f})."})
        return fee

    @transaction.atomic
    def create(self, validated_data):
        fee_record = validated_data["fee_record"]
        fee = self._validate_and_lock_fee_balance(fee_record.pk, validated_data.get("amount"))
        validated_data["fee_record"] = fee
        payment = super().create(validated_data)
        sync_fee_record_status(fee)
        return payment

    @transaction.atomic
    def update(self, instance, validated_data):
        fee_record = validated_data.get("fee_record", instance.fee_record)
        next_amount = validated_data.get("amount", instance.amount)
        fee = self._validate_and_lock_fee_balance(
            fee_record.pk,
            next_amount,
            exclude_payment_id=instance.pk,
            is_reversed=instance.reversed_at is not None,
        )
        validated_data["fee_record"] = fee
        payment = super().update(instance, validated_data)
        sync_fee_record_status(fee)
        return payment


class AuditLogSerializer(serializers.ModelSerializer):
    actor_id = serializers.IntegerField(source="actor.pk", read_only=True, allow_null=True)
    actor_username = serializers.SerializerMethodField()
    actor_name = serializers.SerializerMethodField()
    actor_role = serializers.SerializerMethodField()
    is_own = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    summary = serializers.SerializerMethodField()
    ip = serializers.SerializerMethodField()
    details = serializers.JSONField(source="description", read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "created_at",
            "action",
            "category",
            "object_type",
            "object_id",
            "actor_id",
            "actor_username",
            "actor_name",
            "actor_role",
            "is_own",
            "summary",
            "ip",
            "details",
        ]

    def _desc(self, obj):
        return obj.description if isinstance(obj.description, dict) else {}

    def get_actor_username(self, obj) -> str:
        if obj.actor_id and obj.actor:
            return obj.actor.username
        return str(self._desc(obj).get("actor_username") or "")

    def get_actor_name(self, obj) -> str:
        desc = self._desc(obj)
        if desc.get("actor_name"):
            return str(desc["actor_name"])
        if obj.actor_id and obj.actor:
            student = getattr(obj.actor, "student_profile", None)
            faculty = getattr(obj.actor, "faculty_profile", None)
            staff = getattr(obj.actor, "staff_profile", None)
            profile = student or faculty or staff
            full_name = f"{obj.actor.first_name} {obj.actor.last_name}".strip()
            return (profile.name if profile else "") or full_name or obj.actor.username
        return "Guest / System"

    def get_actor_role(self, obj) -> str:
        if obj.actor_id and obj.actor:
            return (obj.actor.role or ("ADMIN" if obj.actor.is_staff else "SYSTEM")).upper()
        return str(self._desc(obj).get("actor_role") or "SYSTEM").upper()

    def get_is_own(self, obj) -> bool:
        request = self.context.get("request")
        return bool(request and getattr(request.user, "is_authenticated", False) and obj.actor_id == request.user.pk)

    def get_category(self, obj) -> str:
        desc = self._desc(obj)
        if desc.get("category") in ("DATA", "ACCESS"):
            return desc["category"]
        if str(obj.action or "").upper() in {
            "LOGIN_SUCCESS", "LOGIN_FAILED", "LOGOUT", "TOKEN_ISSUED",
            "ACCESS_DENIED", "ADMIN_LOGIN_SUCCESS", "ADMIN_LOGIN_FAILED",
            "ADMIN_LOGIN_BLOCKED", "REPORT_VIEWED", "CREDENTIAL_RESET", "CREDENTIAL_UPDATE",
        }:
            return "ACCESS"
        return "DATA"

    def get_summary(self, obj) -> str:
        desc = self._desc(obj)
        if desc.get("summary"):
            return str(desc["summary"])
        return f"{obj.action} {obj.object_type}" + (f" #{obj.object_id}" if obj.object_id else "")

    def get_ip(self, obj) -> str:
        return str(self._desc(obj).get("ip") or "")


class SyllabusTopicSerializer(serializers.ModelSerializer):
    course_name = serializers.CharField(source="course.name", read_only=True)

    class Meta:
        model = SyllabusTopic
        fields = ["id", "course", "course_name", "title", "position", "planned_date"]


class SyllabusProgressSerializer(serializers.ModelSerializer):
    topic_title = serializers.CharField(source="topic.title", read_only=True)
    batch_name = serializers.CharField(source="batch.name", read_only=True)
    course_id = serializers.IntegerField(source="topic.course_id", read_only=True)
    updated_by_name = serializers.SerializerMethodField()

    class Meta:
        model = SyllabusProgress
        fields = ["id", "topic", "topic_title", "course_id", "batch", "batch_name", "completed", "completed_at", "updated_by", "updated_by_name"]
        read_only_fields = ["completed_at", "updated_by"]

    def get_updated_by_name(self, obj):
        if not obj.updated_by_id or not obj.updated_by:
            return None
        return f"{obj.updated_by.first_name} {obj.updated_by.last_name}".strip() or obj.updated_by.username


class FacultyTaskSerializer(serializers.ModelSerializer):
    faculty_name = serializers.CharField(source="faculty.name", read_only=True)
    batch_name = serializers.CharField(source="batch.name", read_only=True, allow_null=True)

    class Meta:
        model = FacultyTask
        fields = ["id", "faculty", "faculty_name", "batch", "batch_name", "title", "details", "status", "due_date", "updated_at"]
        read_only_fields = ["updated_at"]


class FacultyReportSerializer(serializers.ModelSerializer):
    faculty_name = serializers.CharField(source="faculty.name", read_only=True)
    batch_name = serializers.CharField(source="batch.name", read_only=True, allow_null=True)

    class Meta:
        model = FacultyReport
        fields = ["id", "faculty", "faculty_name", "batch", "batch_name", "period_start", "period_end", "details", "status", "submitted_at", "admin_remarks"]
        read_only_fields = ["submitted_at"]
        extra_kwargs = {"faculty": {"required": False}}


class StatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = StatusHistory
        fields = ["id", "student", "enrollment", "previous_status", "new_status", "changed_at", "changed_by", "changed_by_name", "reason"]
        read_only_fields = fields

    def get_changed_by_name(self, obj):
        if not obj.changed_by_id or not obj.changed_by:
            return "System"
        return f"{obj.changed_by.first_name} {obj.changed_by.last_name}".strip() or obj.changed_by.username


class AnnouncementSerializer(serializers.ModelSerializer):
    batch_name = serializers.CharField(source="batch.name", read_only=True, allow_null=True)
    banner = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Announcement
        fields = ["id", "title", "message", "kind", "audience", "batch", "batch_name", "event_date", "banner", "is_pinned", "is_active", "created_by", "created_by_name", "created_at"]
        read_only_fields = ["banner", "created_by", "created_at"]

    def get_banner(self, obj):
        return obj.banner.url if obj.banner else ""

    def get_created_by_name(self, obj):
        if not obj.created_by_id or not obj.created_by:
            return "Institute Admin"
        return f"{obj.created_by.first_name} {obj.created_by.last_name}".strip() or obj.created_by.username


class EnquirySerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True, allow_null=True)
    course_name = serializers.CharField(source="course.name", read_only=True, allow_null=True)
    converted_student_name = serializers.CharField(source="converted_student.name", read_only=True, allow_null=True)

    class Meta:
        model = Enquiry
        fields = ["id", "name", "phone", "email", "department", "department_name", "course", "course_name", "source", "status", "follow_up_date", "notes", "assigned_to", "converted_student", "converted_student_name", "created_by", "created_at", "updated_at"]
        read_only_fields = ["created_by", "created_at", "updated_at"]


class AssessmentSerializer(serializers.ModelSerializer):
    course_name = serializers.CharField(source="course.name", read_only=True)
    module_name = serializers.CharField(source="module.name", read_only=True, allow_null=True)
    batch_name = serializers.CharField(source="batch.name", read_only=True, allow_null=True)
    score_count = serializers.SerializerMethodField()

    class Meta:
        model = Assessment
        fields = ["id", "course", "course_name", "module", "module_name", "batch", "batch_name", "title", "kind", "max_marks", "passing_marks", "held_on", "score_count", "created_by", "created_at"]
        read_only_fields = ["created_by", "created_at"]

    def get_score_count(self, obj):
        prefetched = getattr(obj, "_prefetched_objects_cache", {}).get("scores")
        return len(prefetched) if prefetched is not None else obj.scores.count()


class AssessmentScoreSerializer(serializers.ModelSerializer):
    assessment_title = serializers.CharField(source="assessment.title", read_only=True)
    course_name = serializers.CharField(source="assessment.course.name", read_only=True)
    max_marks = serializers.DecimalField(source="assessment.max_marks", max_digits=6, decimal_places=2, read_only=True)
    passing_marks = serializers.DecimalField(source="assessment.passing_marks", max_digits=6, decimal_places=2, read_only=True)
    student_name = serializers.CharField(source="student.name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    passed = serializers.SerializerMethodField()

    class Meta:
        model = AssessmentScore
        fields = ["id", "assessment", "assessment_title", "course_name", "max_marks", "passing_marks", "student", "student_name", "admission_number", "marks_obtained", "passed", "remarks", "graded_by", "graded_at"]
        read_only_fields = ["graded_by", "graded_at"]

    def get_passed(self, obj):
        return bool(obj.assessment_id and obj.marks_obtained >= obj.assessment.passing_marks)

    def validate(self, attrs):
        assessment = attrs.get("assessment", getattr(self.instance, "assessment", None))
        marks = attrs.get("marks_obtained", getattr(self.instance, "marks_obtained", None))
        if assessment and marks is not None and marks > assessment.max_marks:
            raise serializers.ValidationError({"marks_obtained": f"Marks cannot exceed maximum ({assessment.max_marks})."})
        return attrs


class LeaveRequestSerializer(serializers.ModelSerializer):
    requester_name = serializers.SerializerMethodField()
    requester_role = serializers.CharField(source="requester.role", read_only=True)
    batch_name = serializers.CharField(source="batch.name", read_only=True, allow_null=True)
    reviewed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = LeaveRequest
        fields = ["id", "requester", "requester_name", "requester_role", "student", "faculty", "batch", "batch_name", "start_date", "end_date", "reason", "status", "review_notes", "reviewed_by", "reviewed_by_name", "reviewed_at", "created_at"]
        read_only_fields = ["requester", "student", "faculty", "status", "review_notes", "reviewed_by", "reviewed_at", "created_at"]

    def get_requester_name(self, obj):
        if obj.student_id and obj.student:
            return obj.student.name
        if obj.faculty_id and obj.faculty:
            return obj.faculty.name
        if obj.requester_id and obj.requester:
            return f"{obj.requester.first_name} {obj.requester.last_name}".strip() or obj.requester.username
        return "User"

    def get_reviewed_by_name(self, obj):
        if not obj.reviewed_by_id or not obj.reviewed_by:
            return None
        return f"{obj.reviewed_by.first_name} {obj.reviewed_by.last_name}".strip() or obj.reviewed_by.username

    def validate(self, attrs):
        start_d = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end_d = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start_d and end_d and end_d < start_d:
            raise serializers.ValidationError({"end_date": "End date cannot be earlier than start date."})
        return attrs
