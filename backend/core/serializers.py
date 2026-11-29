from rest_framework import serializers
from django.contrib.auth import get_user_model
from django.db import transaction
from .models import Attendance, Batch, ClassSession, Course, CourseModule, CourseModulePackage, Department, Enrollment, EnrollmentModule, Faculty, FeeRecord, Payment, Student

User = get_user_model()

class AccountProvisioningSerializer(serializers.ModelSerializer):
    account_username = serializers.CharField(write_only=True, max_length=150)
    account_password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)
    account_role = None

    @transaction.atomic
    def create(self, validated_data):
        requested_username = validated_data.pop("account_username")
        username = validated_data.get("admission_number") if self.account_role == "STUDENT" else requested_username
        if self.account_role == "STUDENT" and User.objects.filter(username=username).exists():
            raise serializers.ValidationError({"admission_number":"This admission number has already been used. Enter a different admission number."})
        if self.account_role != "STUDENT":
            suffix = 1
            while User.objects.filter(username=username).exists():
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
    class Meta:
        model=Student
        fields=["id","user","username","admission_number","name","department","department_name","status","mobile","email","admission_date","created_at","account_username","account_password"]
        read_only_fields=["created_at", "user"]
    def validate_admission_number(self, value):
        if self.instance and value != self.instance.admission_number:
            raise serializers.ValidationError("Admission numbers cannot be changed after they are assigned.")
        existing_students=Student.objects.filter(admission_number=value)
        if self.instance: existing_students=existing_students.exclude(pk=self.instance.pk)
        if existing_students.exists():
            raise serializers.ValidationError("This admission number is already assigned. Enter a different admission number.")
        existing_users=User.objects.filter(username=value)
        if self.instance and self.instance.user_id:
            existing_users=existing_users.exclude(pk=self.instance.user_id)
        if existing_users.exists():
            raise serializers.ValidationError("This admission number has already been used. Enter a different admission number.")
        return value
    def get_department_name(self, student):
        return student.department.name if student.department_id else "Unassigned"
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
    course_name=serializers.CharField(source="course.name",read_only=True)
    modules=serializers.PrimaryKeyRelatedField(queryset=CourseModule.objects.all(),many=True)
    class Meta:
        model=CourseModulePackage
        fields=["id","course","course_name","name","modules","is_default"]
    def validate(self, attrs):
        course=attrs.get("course",getattr(self.instance,"course",None))
        modules=attrs.get("modules",self.instance.modules.all() if self.instance else [])
        if any(module.course_id != course.id for module in modules):
            raise serializers.ValidationError("Every package module must belong to its course.")
        return attrs

class BatchSerializer(serializers.ModelSerializer):
    module=serializers.PrimaryKeyRelatedField(queryset=CourseModule.objects.all(),required=True)
    module_name=serializers.CharField(source="module.name",read_only=True)
    course=serializers.PrimaryKeyRelatedField(read_only=True)
    enrollment_modules=serializers.ListField(child=serializers.IntegerField(),write_only=True,required=False)
    class Meta:
        model=Batch
        fields=["id","course","module","module_name","name","start_date","end_date","schedule","faculty","status","enrollment_modules"]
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
        return instance

class EnrollmentSerializer(serializers.ModelSerializer):
    student=serializers.PrimaryKeyRelatedField(queryset=Student.objects.all(),required=False)
    agreed_fee=serializers.DecimalField(max_digits=10,decimal_places=2,min_value=0,required=False)
    module_ids=serializers.ListField(child=serializers.IntegerField(),write_only=True,required=False)
    modules=serializers.SerializerMethodField()
    course_name=serializers.CharField(source="course.name",read_only=True)
    package_name=serializers.SerializerMethodField()
    class Meta:
        model=Enrollment
        fields=["id","student","course","course_name","selection_type","package","package_name","module_ids","modules","enrolled_on","agreed_fee","status"]
        read_only_fields=["package"]
    def validate(self, attrs):
        if self.instance and any(field in attrs for field in ("student","course","selection_type","package")):
            raise serializers.ValidationError("Student, course, and module selection are fixed after enrollment.")
        if not attrs.get("student") and not (self.context.get("request") and self.context["request"].user.role=="STUDENT"):
            raise serializers.ValidationError({"student":"Select a student."})
        if attrs.get("agreed_fee") is None and not (self.context.get("request") and self.context["request"].user.role=="STUDENT"):
            raise serializers.ValidationError({"agreed_fee":"Enter the agreed course fee."})
        course=attrs.get("course",getattr(self.instance,"course",None))
        selection=attrs.get("selection_type",getattr(self.instance,"selection_type",Enrollment.SelectionType.CUSTOM))
        module_ids=self.initial_data.get("module_ids",[])
        if selection==Enrollment.SelectionType.FIXED:
            package_id=self.initial_data.get("package")
            try: package=CourseModulePackage.objects.get(pk=package_id,course=course)
            except CourseModulePackage.DoesNotExist: raise serializers.ValidationError({"package":"Choose a fixed package for this course."})
            attrs["package"]=package
            attrs["selected_module_ids"]=[module.id for module in package.modules.all()]
        else:
            if not module_ids: raise serializers.ValidationError({"module_ids":"Choose at least one course module."})
            modules=CourseModule.objects.filter(id__in=module_ids,course=course)
            if modules.count()!=len(set(module_ids)): raise serializers.ValidationError({"module_ids":"All selected modules must belong to this course."})
            attrs["package"]=None
            attrs["selected_module_ids"]=list(modules.values_list("id",flat=True))
        attrs.pop("module_ids",None)
        return attrs
    @transaction.atomic
    def create(self, validated_data):
        module_ids=validated_data.pop("selected_module_ids")
        enrollment=super().create(validated_data)
        EnrollmentModule.objects.bulk_create([EnrollmentModule(enrollment=enrollment,module_id=module_id) for module_id in module_ids])
        return enrollment
    def get_modules(self, enrollment):
        return [{"id":row.id,"module":row.module_id,"module_name":row.module.name,"department":row.module.course.department.name if row.module.course.department_id else "Unassigned","batch":row.batch_id,"batch_name":row.batch.name if row.batch_id else None} for row in enrollment.selected_modules.select_related("module__course__department","batch")]
    def get_package_name(self, enrollment):
        return enrollment.package.name if enrollment.package_id else "Custom modules"

class ClassSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model=ClassSession
        fields="__all__"
        read_only_fields=["created_by"]

class AttendanceSerializer(serializers.ModelSerializer):
    enrollment_module=serializers.PrimaryKeyRelatedField(queryset=EnrollmentModule.objects.select_related("batch").all(),required=False,allow_null=True)
    enrollment=serializers.PrimaryKeyRelatedField(read_only=True)
    student_name=serializers.CharField(source="enrollment_module.enrollment.student.name",read_only=True)
    module_name=serializers.CharField(source="enrollment_module.module.name",read_only=True)
    batch_name=serializers.CharField(source="enrollment_module.batch.name",read_only=True)
    session_date=serializers.DateField(source="session.date",read_only=True)
    session_starts_at=serializers.TimeField(source="session.starts_at",read_only=True)
    session_ends_at=serializers.TimeField(source="session.ends_at",read_only=True)
    session_topic=serializers.CharField(source="session.topic",read_only=True)
    class Meta:
        model=Attendance
        fields="__all__"
        read_only_fields=["marked_by","marked_at","enrollment"]
    def validate(self, attrs):
        session = attrs.get("session", getattr(self.instance, "session", None))
        membership = attrs.get("enrollment_module", getattr(self.instance, "enrollment_module", None))
        if not membership:
            raise serializers.ValidationError({"enrollment_module":"Select a student enrolled in this module batch."})
        if session and membership and (membership.batch_id != session.batch_id or membership.module_id != session.batch.module_id):
            raise serializers.ValidationError("Attendance enrollment must belong to the session module batch.")
        return attrs

class FeeRecordSerializer(serializers.ModelSerializer):
    total_paid=serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    balance=serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    class Meta:
        model=FeeRecord
        fields=["id","enrollment","total_fee","due_date","status","total_paid","balance"]

class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model=Payment
        fields="__all__"
        read_only_fields=["recorded_by","reversed_at","reversed_by"]
