from django.contrib.auth import authenticate, login, logout
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models.deletion import ProtectedError
from django.utils.text import slugify
import secrets
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect
from django.utils.decorators import method_decorator
from rest_framework import permissions, status, viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Attendance, Batch, ClassSession, Course, CourseModule, CourseModulePackage, Department, Enrollment, EnrollmentModule, Faculty, FeeRecord, Payment, Student
from .permissions import AdminOrReadOnly
from .serializers import AttendanceSerializer, BatchSerializer, ClassSessionSerializer, CourseModulePackageSerializer, CourseModuleSerializer, CourseSerializer, DepartmentSerializer, EnrollmentSerializer, FacultySerializer, FeeRecordSerializer, PaymentSerializer, StudentSerializer

User = get_user_model()

def reset_profile_credentials(profile, role, preferred_username):
    password = secrets.token_urlsafe(12) + "A1!"
    user = profile.user
    if user:
        user.set_password(password)
        user.save(update_fields=["password"])
    else:
        username = preferred_username[:140]
        base = username
        suffix = 1
        while User.objects.filter(username=username).exists():
            username = f"{base[:140-len(str(suffix))-1]}-{suffix}"
            suffix += 1
        email = profile.email or f"{username}@{role.lower()}.local"
        user = User.objects.create_user(username=username, email=email, password=password, role=role)
        profile.user = user
        profile.save(update_fields=["user"])
    return Response({"username": user.username, "password": password, "person": profile.name, "type": role.title()})

class SafeProfileDeleteMixin:
    def destroy(self, request, *args, **kwargs):
        profile = self.get_object()
        account = profile.user
        try:
            with transaction.atomic():
                profile.delete()
                if account:
                    account.is_active = False
                    account.save(update_fields=["is_active"])
        except ProtectedError:
            return Response({"detail": "This profile is linked to academic records and cannot be deleted yet."}, status=status.HTTP_409_CONFLICT)
        return Response(status=status.HTTP_204_NO_CONTENT)

class SafeAcademicDeleteMixin:
    protected_record_label = "This record"
    def destroy(self, request, *args, **kwargs):
        record=self.get_object()
        try:
            with transaction.atomic():
                record.delete()
        except ProtectedError:
            return Response({"detail":f"{self.protected_record_label} is linked to existing academic records and cannot be deleted yet."},status=status.HTTP_409_CONFLICT)
        return Response(status=status.HTTP_204_NO_CONTENT)

class WhoAmIView(APIView):
    def get(self, request):
        return Response({"id":request.user.pk,"email":request.user.email,"role":request.user.role})

class CsrfView(APIView):
    authentication_classes=[]
    permission_classes=[permissions.AllowAny]
    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response({"csrfToken":get_token(request)})

class SessionLoginView(APIView):
    authentication_classes=[]
    permission_classes=[permissions.AllowAny]
    @method_decorator(csrf_protect)
    def post(self, request):
        user=authenticate(request,username=request.data.get("username", ""),password=request.data.get("password", ""))
        if user is None or not user.is_active:
            return Response({"detail":"Invalid username or password."},status=status.HTTP_400_BAD_REQUEST)
        login(request,user)
        return Response({"id":user.pk,"email":user.email,"role":user.role})

class SessionLogoutView(APIView):
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)

class StudentViewSet(SafeProfileDeleteMixin, viewsets.ModelViewSet):
    serializer_class=StudentSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["admission_number","name","mobile","email"]
    filterset_fields=["status"]
    ordering_fields=["name","admission_number","admission_date"]
    def get_queryset(self):
        qs=Student.objects.select_related("user")
        if self.request.user.role=="STUDENT": return qs.filter(user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(enrollments__selected_modules__batch__faculty__user=self.request.user).distinct()
        return qs
    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, AdminOrReadOnly], url_path="credentials")
    def credentials(self, request, pk=None):
        student = self.get_object()
        return reset_profile_credentials(student, "STUDENT", student.admission_number)

class FacultyViewSet(SafeProfileDeleteMixin, viewsets.ModelViewSet):
    serializer_class=FacultySerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name","email","department"]
    filterset_fields=["is_active","department"]
    ordering_fields=["name","department","email"]
    def get_queryset(self):
        qs=Faculty.objects.select_related("user")
        if self.request.user.role=="FACULTY": return qs.filter(user=self.request.user)
        if self.request.user.role=="STUDENT": return qs.filter(batches__module_enrollments__enrollment__student__user=self.request.user).distinct()
        return qs
    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, AdminOrReadOnly], url_path="credentials")
    def credentials(self, request, pk=None):
        faculty = self.get_object()
        base = slugify(faculty.email.split("@")[0] if faculty.email else faculty.name) or "faculty"
        return reset_profile_credentials(faculty, "FACULTY", f"{base}-faculty")

class DepartmentViewSet(SafeAcademicDeleteMixin,viewsets.ModelViewSet):
    protected_record_label="This department"
    queryset=Department.objects.all()
    serializer_class=DepartmentSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name","description"]
    filterset_fields=["is_active"]

class AssignedTeachingPermission(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated: return False
        return request.method in permissions.SAFE_METHODS or request.user.role in ("ADMIN", "FACULTY")
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS or request.user.role == "ADMIN": return True
        batch = getattr(obj, "batch", None) or getattr(getattr(obj, "session", None), "batch", None)
        return bool(batch and batch.faculty.filter(user=request.user).exists())

class ClassSessionViewSet(viewsets.ModelViewSet):
    serializer_class=ClassSessionSerializer
    permission_classes=[AssignedTeachingPermission]
    filterset_fields=["batch","date"]
    def get_queryset(self):
        qs=ClassSession.objects.select_related("batch","batch__course")
        if self.request.user.role=="STUDENT": return qs.filter(batch__module_enrollments__enrollment__student__user=self.request.user).distinct()
        if self.request.user.role=="FACULTY": return qs.filter(batch__faculty__user=self.request.user).distinct()
        return qs
    def perform_create(self, serializer):
        batch=serializer.validated_data["batch"]
        if self.request.user.role == "FACULTY" and not batch.faculty.filter(user=self.request.user).exists(): raise PermissionDenied("You can only add sessions to your assigned batches.")
        serializer.save(created_by=self.request.user)

class AttendanceViewSet(viewsets.ModelViewSet):
    serializer_class=AttendanceSerializer
    permission_classes=[AssignedTeachingPermission]
    filterset_fields=["session","enrollment_module","status"]
    def get_queryset(self):
        qs=Attendance.objects.select_related("session","enrollment_module__enrollment__student","enrollment_module__module","enrollment_module__batch")
        if self.request.user.role=="STUDENT": return qs.filter(enrollment_module__enrollment__student__user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(session__batch__faculty__user=self.request.user).distinct()
        return qs
    def perform_create(self, serializer):
        session=serializer.validated_data["session"]
        if self.request.user.role == "FACULTY" and not session.batch.faculty.filter(user=self.request.user).exists(): raise PermissionDenied("You can only mark attendance for your assigned batches.")
        membership=serializer.validated_data["enrollment_module"]
        if membership.batch_id != session.batch_id: raise PermissionDenied("Attendance must match the selected module batch.")
        serializer.save(marked_by=self.request.user)
    @action(detail=False, methods=["post"], url_path="mark-session")
    def mark_session(self, request):
        session_id=request.data.get("session")
        try: session=ClassSession.objects.select_related("batch","batch__module").get(pk=session_id)
        except (ClassSession.DoesNotExist,TypeError,ValueError): return Response({"session":"Choose a valid class session."},status=status.HTTP_400_BAD_REQUEST)
        if request.user.role=="FACULTY" and not session.batch.faculty.filter(user=request.user).exists(): raise PermissionDenied("You can only mark attendance for your assigned batches.")
        roster=list(EnrollmentModule.objects.filter(batch=session.batch,enrollment__status="ACTIVE").select_related("enrollment__student"))
        exceptions={}
        for key, state in (("absent","ABSENT"),("late","LATE"),("leave","LEAVE")):
            raw_ids=request.data.get(key,[])
            if not isinstance(raw_ids,list): return Response({key:"Provide a list of module enrollment IDs."},status=status.HTTP_400_BAD_REQUEST)
            for membership_id in raw_ids:
                try: membership_id=int(membership_id)
                except (TypeError,ValueError): return Response({key:"Each value must be a valid module enrollment ID."},status=status.HTTP_400_BAD_REQUEST)
                if membership_id in exceptions: return Response({"detail":"A student cannot have multiple attendance statuses for one session."},status=status.HTTP_400_BAD_REQUEST)
                exceptions[membership_id]=state
        roster_ids={row.id for row in roster}
        if not set(exceptions).issubset(roster_ids): return Response({"detail":"Attendance can only be marked for the selected session's batch roster."},status=status.HTTP_400_BAD_REQUEST)
        records=[]
        with transaction.atomic():
            for membership in roster:
                record,_=Attendance.objects.update_or_create(session=session,enrollment_module=membership,defaults={"status":exceptions.get(membership.id,"PRESENT"),"marked_by":request.user})
                records.append(record)
        return Response(AttendanceSerializer(records,many=True).data,status=status.HTTP_200_OK)
    @action(detail=False, methods=["get"])
    def report(self, request):
        grouped={}
        for record in self.get_queryset().select_related("enrollment_module__enrollment__student","enrollment_module__module","session__batch"):
            membership=record.enrollment_module
            if not membership: continue
            row=grouped.setdefault(membership.id, {"module_enrollment":membership.id,"student":membership.enrollment.student.name,"module":membership.module.name,"batch":membership.batch.name if membership.batch else record.session.batch.name,"records":[]})
            row["records"].append(record)
        report=[]
        for row in grouped.values():
            records=row.pop("records")
            row["sessions_counted"]=len(records)
            row["attendance_percentage"]=Attendance.percentage(records)
            report.append(row)
        return Response(report)

class FeeRecordViewSet(viewsets.ModelViewSet):
    serializer_class=FeeRecordSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    filterset_fields=["status","enrollment"]
    def get_queryset(self):
        qs=FeeRecord.objects.select_related("enrollment","enrollment__student","enrollment__course")
        if self.request.user.role=="STUDENT": return qs.filter(enrollment__student__user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(enrollment__selected_modules__batch__faculty__user=self.request.user).distinct()
        return qs

class PaymentViewSet(viewsets.ModelViewSet):
    serializer_class=PaymentSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    filterset_fields=["fee_record","method"]
    def get_queryset(self):
        qs=Payment.objects.select_related("fee_record","fee_record__enrollment","fee_record__enrollment__student")
        if self.request.user.role=="STUDENT": return qs.filter(fee_record__enrollment__student__user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(fee_record__enrollment__selected_modules__batch__faculty__user=self.request.user).distinct()
        return qs
    def perform_create(self, serializer): serializer.save(recorded_by=self.request.user)

class CourseViewSet(SafeAcademicDeleteMixin,viewsets.ModelViewSet):
    protected_record_label="This course"
    queryset=Course.objects.select_related("department").all()
    serializer_class=CourseSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name"]
    filterset_fields=["department","is_active"]

class CourseModuleViewSet(SafeAcademicDeleteMixin,viewsets.ModelViewSet):
    protected_record_label="This module"
    queryset=CourseModule.objects.select_related("course").all()
    serializer_class=CourseModuleSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    filterset_fields=["course"]
    search_fields=["name","course__name"]
    def destroy(self, request, *args, **kwargs):
        module=self.get_object()
        if module.packages.exists():
            return Response({"detail":"Remove this module from its fixed packages before deleting it."},status=status.HTTP_409_CONFLICT)
        return super().destroy(request,*args,**kwargs)

class CourseModulePackageViewSet(viewsets.ModelViewSet):
    queryset=CourseModulePackage.objects.prefetch_related("modules").select_related("course").all()
    serializer_class=CourseModulePackageSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    filterset_fields=["course","is_default"]

class BatchViewSet(viewsets.ModelViewSet):
    serializer_class=BatchSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name","course__name"]
    filterset_fields=["course","module","status"]
    def get_queryset(self):
        qs=Batch.objects.select_related("course").prefetch_related("faculty")
        if self.request.user.role=="FACULTY": return qs.filter(faculty__user=self.request.user).distinct()
        if self.request.user.role=="STUDENT": return qs.filter(module_enrollments__enrollment__student__user=self.request.user).distinct()
        return qs

class EnrollmentViewSet(viewsets.ModelViewSet):
    serializer_class=EnrollmentSerializer
    permission_classes=[permissions.IsAuthenticated]
    filterset_fields=["course","status"]
    search_fields=["student__name","student__admission_number"]
    def get_queryset(self):
        qs=Enrollment.objects.select_related("student","course","package").prefetch_related("selected_modules__module","selected_modules__batch")
        if self.request.user.role=="STUDENT": return qs.filter(student__user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(selected_modules__batch__faculty__user=self.request.user).distinct()
        return qs
    def check_permissions(self, request):
        super().check_permissions(request)
        if request.method not in permissions.SAFE_METHODS and (request.user.role!="ADMIN" and not (request.user.role=="STUDENT" and request.method=="POST")):
            raise PermissionDenied("Only admins and students can enroll in a course.")
    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request,obj)
        if request.user.role=="STUDENT":
            if request.method not in permissions.SAFE_METHODS:
                raise PermissionDenied("Students can create enrollments; admins manage existing enrollments.")
            if obj.student.user_id!=request.user.id:
                raise PermissionDenied("You can only access your own course enrollments.")
    def perform_create(self, serializer):
        if self.request.user.role=="STUDENT":
            student=Student.objects.filter(user=self.request.user).first()
            if not student: raise PermissionDenied("Your account is not linked to a student profile.")
            serializer.save(student=student,agreed_fee=serializer.validated_data["course"].standard_fee,status=Enrollment.Status.ACTIVE)
        else:
            serializer.save()
