from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Prefetch, Q
from django.db.models.deletion import ProtectedError
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.text import slugify
import secrets
import re
import uuid
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect
from django.utils.decorators import method_decorator
from rest_framework import permissions, status, viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .models import Attendance, Batch, ClassSession, Course, CourseModule, CourseModulePackage, Department, Enrollment, EnrollmentModule, Faculty, FeeRecord, Payment, Student
from .batch_sync import ensure_session_attendance_defaults, get_available_alternate_faculty, student_edit_window_state, sync_due_batches
from .permissions import AdminOrReadOnly, FeeAccessPermission
from .serializers import AttendanceSerializer, BatchSerializer, ClassSessionSerializer, CourseModulePackageSerializer, CourseModuleSerializer, CourseSerializer, DepartmentSerializer, EnrollmentSerializer, FacultySerializer, FeeRecordSerializer, PaymentSerializer, StudentSerializer, sync_fee_record_status

User = get_user_model()

def cache_ver(namespace):
    return cache.get(f"ver:{namespace}", 1)

def bump_cache(namespace):
    cache.set(f"ver:{namespace}", int(cache_ver(namespace)) + 1, None)

class CachedCatalogMixin:
    cache_namespace = "catalog"
    cascade_cache_namespaces = ()
    def list(self, request, *args, **kwargs):
        key = f"{self.cache_namespace}:v{cache_ver(self.cache_namespace)}:{request.get_full_path()}"
        cached = cache.get(key)
        if cached is not None:
            return Response(cached)
        response = super().list(request, *args, **kwargs)
        if response.status_code == 200:
            cache.set(key, response.data, 300)
        return response
    def _bump_all_namespaces(self):
        bump_cache(self.cache_namespace)
        for ns in self.cascade_cache_namespaces:
            bump_cache(ns)
    def perform_create(self, serializer):
        super().perform_create(serializer)
        self._bump_all_namespaces()
    def perform_update(self, serializer):
        super().perform_update(serializer)
        self._bump_all_namespaces()
    def perform_destroy(self, instance):
        super().perform_destroy(instance)
        self._bump_all_namespaces()

def authenticated_user_payload(user):
    student = getattr(user, "student_profile", None)
    faculty = getattr(user, "faculty_profile", None)
    profile = student or faculty
    display_name = (profile.name if profile else "") or user.get_full_name().strip() or user.username
    details = {"mobile": "", "admission_number": "", "department": "", "admission_date": None, "admission_recorded_at": None, "profile_status": "Active" if user.is_active else "Inactive"}
    if student:
        details.update({"mobile": student.mobile, "admission_number": student.admission_number, "department": student.department.name if student.department else "", "admission_date": student.admission_date, "admission_recorded_at": student.created_at, "profile_status": student.status.title()})
    elif faculty:
        details.update({"mobile": faculty.mobile, "department": faculty.department, "profile_status": "Active" if faculty.is_active else "Inactive"})
    return {"id":user.pk,"username":user.username,"display_name":display_name,"email":user.email,"role":user.role,"profile_picture":user.profile_picture.url if user.profile_picture else "",**details}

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
        while User.objects.filter(username__iexact=username).exists():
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
        return Response(authenticated_user_payload(request.user))

    def patch(self, request):
        user = request.user
        name = str(request.data.get("name", "")).strip()
        email = str(request.data.get("email", "")).strip()
        if not name:
            return Response({"name": ["Enter your name."]}, status=status.HTTP_400_BAD_REQUEST)
        if len(name) > 200:
            return Response({"name": ["Name must be 200 characters or fewer."]}, status=status.HTTP_400_BAD_REQUEST)
        mobile = str(request.data.get("mobile", "")).strip()
        if user.role in ("STUDENT", "FACULTY"):
            if len(mobile) > 30:
                return Response({"mobile": ["Mobile number must be 30 characters or fewer."]}, status=status.HTTP_400_BAD_REQUEST)
            if mobile and (not re.fullmatch(r"\+?[0-9\s().-]+", mobile) or not 7 <= len(re.findall(r"[0-9]", mobile)) <= 15):
                return Response({"mobile": ["Enter a valid phone number with 7 to 15 digits. A leading +, spaces, parentheses, periods, and hyphens are allowed."]}, status=status.HTTP_400_BAD_REQUEST)
        if not email or len(email) > 254:
            return Response({"email": ["Enter an email address of 254 characters or fewer."]}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_email(email)
        except ValidationError:
            return Response({"email": ["Enter a valid email address."]}, status=status.HTTP_400_BAD_REQUEST)
        if User.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
            return Response({"email": ["This email is already in use by another account."]}, status=status.HTTP_400_BAD_REQUEST)

        picture = request.FILES.get("profile_picture")
        picture_ext = ""
        if picture:
            if picture.size > 5 * 1024 * 1024:
                return Response({"profile_picture": ["Choose an image smaller than 5 MB."]}, status=status.HTTP_400_BAD_REQUEST)
            header = picture.read(12)
            picture.seek(0)
            if header.startswith(b"\x89PNG\r\n\x1a\n"):
                picture_ext = ".png"
            elif header.startswith(b"\xff\xd8\xff"):
                picture_ext = ".jpg"
            elif header.startswith((b"GIF87a", b"GIF89a")):
                picture_ext = ".gif"
            elif header.startswith(b"RIFF") and header[8:12] == b"WEBP":
                picture_ext = ".webp"
            if not picture_ext:
                return Response({"profile_picture": ["Upload a PNG, JPG, GIF, or WebP image."]}, status=status.HTTP_400_BAD_REQUEST)

        student = getattr(user, "student_profile", None)
        faculty = getattr(user, "faculty_profile", None)
        first_name, _, last_name = name.partition(" ")
        old_picture = user.profile_picture
        with transaction.atomic():
            user.email = email
            if student:
                student.name = name
                student.email = email
                fields = ["name", "email"]
                if user.role == "STUDENT":
                    student.mobile = mobile
                    fields.append("mobile")
                student.save(update_fields=fields)
            elif faculty:
                faculty.name = name
                faculty.email = email
                fields = ["name", "email"]
                if user.role == "FACULTY":
                    faculty.mobile = mobile
                    fields.append("mobile")
                faculty.save(update_fields=fields)
            else:
                user.first_name = first_name[:150]
                user.last_name = last_name[:150]
            fields = ["email"]
            if not student and not faculty:
                fields.extend(["first_name", "last_name"])
            if picture:
                user.profile_picture.save(f"{uuid.uuid4().hex}{picture_ext}", picture, save=False)
                fields.append("profile_picture")
            elif str(request.data.get("clear_profile_picture", "")).lower() == "true" and user.profile_picture:
                user.profile_picture.delete(save=False)
                fields.append("profile_picture")
            user.save(update_fields=fields)
        if old_picture and old_picture.name != user.profile_picture.name:
            old_picture.storage.delete(old_picture.name)
        return Response(authenticated_user_payload(user))

class MyCredentialsView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_credentials"
    def post(self, request):
        user = request.user
        if user.role not in ("STUDENT", "FACULTY"):
            return Response({"detail": "Only student and faculty accounts can change credentials here."}, status=status.HTTP_403_FORBIDDEN)
        current_password = str(request.data.get("current_password", ""))
        new_password = str(request.data.get("new_password", ""))
        confirm_password = str(request.data.get("confirm_password", ""))
        if not user.check_password(current_password):
            return Response({"current_password": ["The current password is incorrect."]}, status=status.HTTP_400_BAD_REQUEST)
        if not new_password:
            return Response({"new_password": ["Enter a new password."]}, status=status.HTTP_400_BAD_REQUEST)
        if new_password != confirm_password:
            return Response({"confirm_password": ["The new password and confirmation do not match."]}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(new_password, user)
        except ValidationError as error:
            return Response({"new_password": error.messages}, status=status.HTTP_400_BAD_REQUEST)

        fields = ["password"]
        if user.role == "FACULTY":
            username = str(request.data.get("new_username", "")).strip()
            if not username:
                return Response({"new_username": ["Enter a username."]}, status=status.HTTP_400_BAD_REQUEST)
            if len(username) > 150:
                return Response({"new_username": ["Username must be 150 characters or fewer."]}, status=status.HTTP_400_BAD_REQUEST)
            try:
                User._meta.get_field("username").run_validators(username)
            except ValidationError as error:
                return Response({"new_username": error.messages}, status=status.HTTP_400_BAD_REQUEST)
            if User.objects.filter(username__iexact=username).exclude(pk=user.pk).exists():
                return Response({"new_username": ["That username is already in use. Choose another one."]}, status=status.HTTP_400_BAD_REQUEST)
            user.username = username
            fields.append("username")

        user.set_password(new_password)
        user.save(update_fields=fields)
        update_session_auth_hash(request, user)
        return Response(authenticated_user_payload(user))

class CsrfView(APIView):
    authentication_classes=[]
    permission_classes=[permissions.AllowAny]
    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response({"csrfToken":get_token(request)})

class SessionLoginView(APIView):
    authentication_classes=[]
    permission_classes=[permissions.AllowAny]
    throttle_classes=[ScopedRateThrottle]
    throttle_scope="auth_login"
    @method_decorator(csrf_protect)
    def post(self, request):
        user=authenticate(request,username=request.data.get("username", ""),password=request.data.get("password", ""))
        if user is None or not user.is_active:
            return Response({"detail":"Invalid username or password."},status=status.HTTP_400_BAD_REQUEST)
        login(request,user)
        return Response(authenticated_user_payload(user))

class ThrottledTokenObtainPairView(TokenObtainPairView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_login"

class ThrottledTokenRefreshView(TokenRefreshView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_login"

class SessionLogoutView(APIView):
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)

class StudentViewSet(SafeProfileDeleteMixin, viewsets.ModelViewSet):
    serializer_class=StudentSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["admission_number","name","mobile","email","department__name"]
    filterset_fields=["status","department"]
    ordering_fields=["name","admission_number","admission_date"]
    def get_queryset(self):
        prefetches = ["enrollments__course"] if self.request.user.role == "FACULTY" else ["enrollments__course", "enrollments__fee_record__payments"]
        qs=Student.objects.select_related("user","department").prefetch_related(*prefetches).order_by("-created_at","-id")
        if self.request.user.role == "ADMIN":
            if self.action == "list" and self.request.query_params.get("status") != Student.Status.ARCHIVED:
                qs=qs.exclude(status=Student.Status.ARCHIVED)
            return qs
        qs=qs.exclude(status=Student.Status.ARCHIVED)
        if self.request.user.role=="STUDENT": return qs.filter(user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(Q(enrollments__selected_modules__batch__faculty__user=self.request.user)|Q(enrollments__batch__faculty__user=self.request.user)).distinct()
        return qs
    def destroy(self, request, *args, **kwargs):
        student=self.get_object()
        with transaction.atomic():
            student.status=Student.Status.ARCHIVED
            student.save(update_fields=["status"])
            if student.user_id:
                student.user.is_active=False
                student.user.save(update_fields=["is_active"])
        return Response(status=status.HTTP_204_NO_CONTENT)
    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, AdminOrReadOnly], url_path="restore")
    def restore(self, request, pk=None):
        student=self.get_object()
        if student.status != Student.Status.ARCHIVED:
            return Response({"detail":"Only archived students can be restored."},status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            student.status=Student.Status.ACTIVE
            student.save(update_fields=["status"])
            if student.user_id:
                student.user.is_active=True
                student.user.save(update_fields=["is_active"])
        return Response(self.get_serializer(student).data,status=status.HTTP_200_OK)
    @property
    def throttle_scope(self):
        return "auth_credentials" if self.action == "credentials" else None

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, AdminOrReadOnly], throttle_classes=[ScopedRateThrottle], url_path="credentials")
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
        qs=Faculty.objects.select_related("user").order_by("name","id")
        if self.request.user.role=="FACULTY": return qs.filter(user=self.request.user)
        if self.request.user.role=="STUDENT": return qs.filter(batches__module_enrollments__enrollment__student__user=self.request.user).distinct()
        return qs
    @property
    def throttle_scope(self):
        return "auth_credentials" if self.action == "credentials" else None

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, AdminOrReadOnly], throttle_classes=[ScopedRateThrottle], url_path="credentials")
    def credentials(self, request, pk=None):
        faculty = self.get_object()
        base = slugify(faculty.email.split("@")[0] if faculty.email else faculty.name) or "faculty"
        return reset_profile_credentials(faculty, "FACULTY", f"{base}-faculty")

class DepartmentViewSet(CachedCatalogMixin, SafeAcademicDeleteMixin, viewsets.ModelViewSet):
    cache_namespace="departments"
    cascade_cache_namespaces=("courses", "modules", "module_packages")
    protected_record_label="This department"
    queryset=Department.objects.all().order_by("name","id")
    serializer_class=DepartmentSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name","description"]
    filterset_fields=["is_active"]

def _user_teaches_session(user, session=None, batch=None):
    target_batch = batch or getattr(session, "batch", None)
    if target_batch and target_batch.faculty.filter(user=user).exists():
        return True
    alt = getattr(session, "alternate_faculty", None)
    return bool(alt and alt.user_id == user.id)


class AssignedTeachingPermission(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated: return False
        return request.method in permissions.SAFE_METHODS or request.user.role in ("ADMIN", "FACULTY")
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS or request.user.role == "ADMIN": return True
        session = obj if isinstance(obj, ClassSession) else getattr(obj, "session", None)
        batch = getattr(obj, "batch", None) or getattr(session, "batch", None)
        return _user_teaches_session(request.user, session=session, batch=batch)

class AttendancePermission(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        if request.method in permissions.SAFE_METHODS or request.user.role in ("ADMIN", "FACULTY"):
            return True
        if request.user.role == "STUDENT" and view.action in ("update", "partial_update"):
            return True
        return False

    def has_object_permission(self, request, view, obj):
        if request.user.role == "ADMIN":
            return True
        session = getattr(obj, "session", None)
        batch = getattr(obj, "batch", None) or getattr(session, "batch", None)
        if request.user.role == "FACULTY":
            return _user_teaches_session(request.user, session=session, batch=batch)
        if request.user.role == "STUDENT":
            own_user_id = None
            if obj.enrollment_module_id and obj.enrollment_module.enrollment_id and obj.enrollment_module.enrollment.student_id:
                own_user_id = obj.enrollment_module.enrollment.student.user_id
            elif obj.enrollment_id and obj.enrollment.student_id:
                own_user_id = obj.enrollment.student.user_id
            if request.method in permissions.SAFE_METHODS:
                if own_user_id == request.user.id:
                    return True
                return bool(batch and batch.module_enrollments.filter(enrollment__student__user=request.user).exists())
            if request.method in ("PUT", "PATCH"):
                return own_user_id == request.user.id
        return False

class ClassSessionViewSet(viewsets.ModelViewSet):
    serializer_class=ClassSessionSerializer
    permission_classes=[AssignedTeachingPermission]
    filterset_fields=["batch","date"]
    def get_queryset(self):
        if getattr(self, "action", None) in ("list", "retrieve", "details"):
            sync_due_batches(actor=self.request.user)
        qs=ClassSession.objects.select_related("batch","batch__course","batch__course__department","batch__module","alternate_faculty","faculty_marked_by").prefetch_related("batch__faculty")
        if self.request.user.role=="STUDENT": return qs.filter(batch__module_enrollments__enrollment__student__user=self.request.user).distinct()
        if self.request.user.role=="FACULTY": return qs.filter(Q(batch__faculty__user=self.request.user)|Q(alternate_faculty__user=self.request.user)).distinct()
        return qs
    def perform_create(self, serializer):
        batch=serializer.validated_data["batch"]
        if self.request.user.role == "FACULTY" and not batch.faculty.filter(user=self.request.user).exists(): raise PermissionDenied("You can only add sessions to your assigned batches.")
        session=serializer.save(created_by=self.request.user)
        ensure_session_attendance_defaults(session, self.request.user)
        bump_cache("attendance")
    def perform_update(self, serializer):
        batch=serializer.validated_data.get("batch", serializer.instance.batch)
        if self.request.user.role == "FACULTY" and not _user_teaches_session(self.request.user, session=serializer.instance, batch=batch): raise PermissionDenied("You can only update sessions for your assigned batches.")
        session=serializer.save()
        ensure_session_attendance_defaults(session, self.request.user)
        bump_cache("attendance")
    def _build_details_payload(self, session, request):
        window_state = student_edit_window_state(session)
        if window_state != "UPCOMING":
            ensure_session_attendance_defaults(session, request.user)
        att_qs = (
            Attendance.objects.filter(session=session)
            .select_related(
                "session__batch__module",
                "session__batch__course__department",
                "enrollment_module__enrollment__student__user",
                "enrollment_module__module",
                "enrollment_module__batch",
                "enrollment__student__user",
            )
            .prefetch_related("session__batch__faculty")
        )
        serialized_att = AttendanceSerializer(att_qs, many=True, context={"request": request}).data
        serialized_att.sort(key=lambda row: (not bool(row.get("is_own")), (row.get("student_name") or "").lower(), row.get("id") or 0))
        summary = {
            "total": len(serialized_att),
            "present": sum(1 for row in serialized_att if row.get("status") == "PRESENT"),
            "absent": sum(1 for row in serialized_att if row.get("status") == "ABSENT"),
            "late": sum(1 for row in serialized_att if row.get("status") == "LATE"),
            "leave": sum(1 for row in serialized_att if row.get("status") == "LEAVE"),
        }
        is_student_enrolled = bool(
            request.user.role == "STUDENT"
            and session.batch_id
            and EnrollmentModule.objects.filter(
                batch_id=session.batch_id,
                enrollment__status=Enrollment.Status.ACTIVE,
                enrollment__student__user=request.user,
            ).exists()
        )
        is_teaching = request.user.role == "FACULTY" and _user_teaches_session(request.user, session=session)
        can_mark_faculty = request.user.role == "ADMIN" or is_teaching or (is_student_enrolled and window_state == "ACTIVE")
        can_mark_own_attendance = bool(is_student_enrolled and window_state == "ACTIVE" and any(row.get("is_own") for row in serialized_att))
        can_mark_all_attendance = bool((request.user.role == "ADMIN" or is_teaching) and window_state != "UPCOMING")
        return {
            "session": ClassSessionSerializer(session, context={"request": request}).data,
            "attendance": serialized_att,
            "summary": summary,
            "available_alternate_faculty": get_available_alternate_faculty(session),
            "permissions": {
                "window_state": window_state,
                "is_student_enrolled": is_student_enrolled,
                "can_mark_faculty": can_mark_faculty,
                "can_mark_own_attendance": can_mark_own_attendance,
                "can_mark_all_attendance": can_mark_all_attendance,
            },
        }

    @action(detail=True, methods=["get"], url_path="details")
    def details(self, request, pk=None):
        session = self.get_object()
        return Response(self._build_details_payload(session, request), status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="faculty-attendance", permission_classes=[permissions.IsAuthenticated])
    def faculty_attendance(self, request, pk=None):
        session = get_object_or_404(
            ClassSession.objects.select_related(
                "batch", "batch__course", "batch__course__department", "batch__module", "alternate_faculty", "faculty_marked_by"
            ).prefetch_related("batch__faculty"),
            pk=pk,
        )
        window_state = student_edit_window_state(session)
        if request.user.role == "STUDENT":
            enrolled = EnrollmentModule.objects.filter(
                batch_id=session.batch_id,
                enrollment__status=Enrollment.Status.ACTIVE,
                enrollment__student__user=request.user,
            ).exists()
            if not enrolled:
                raise PermissionDenied("You are not enrolled in this session's batch.")
            if window_state == "UPCOMING":
                raise PermissionDenied("Faculty status can only be updated once the session has started.")
            if window_state == "ENDED":
                raise PermissionDenied("This session has ended. Ask faculty or admin to update faculty details.")
        elif request.user.role == "FACULTY":
            if not _user_teaches_session(request.user, session=session):
                raise PermissionDenied("You can only update sessions for your assigned batches.")
        elif request.user.role != "ADMIN":
            raise PermissionDenied("Permission denied.")

        next_status = str(request.data.get("faculty_status") or "").upper()
        if next_status not in (ClassSession.FacultyStatus.PRESENT, ClassSession.FacultyStatus.ABSENT):
            return Response({"faculty_status": "Choose PRESENT or ABSENT."}, status=status.HTTP_400_BAD_REQUEST)

        next_alternate = None
        if next_status == ClassSession.FacultyStatus.ABSENT:
            raw_alt = request.data.get("alternate_faculty")
            if raw_alt not in (None, "", "null"):
                try:
                    alt_id = int(raw_alt)
                except (TypeError, ValueError):
                    return Response({"alternate_faculty": "Choose a valid alternate faculty member."}, status=status.HTTP_400_BAD_REQUEST)
                available_ids = {item["id"] for item in get_available_alternate_faculty(session)}
                if alt_id not in available_ids:
                    return Response({"alternate_faculty": "Selected faculty is unavailable at this session time or already assigned."}, status=status.HTTP_400_BAD_REQUEST)
                next_alternate = Faculty.objects.filter(pk=alt_id, is_active=True).first()
                if not next_alternate:
                    return Response({"alternate_faculty": "Selected faculty could not be found."}, status=status.HTTP_400_BAD_REQUEST)

        session.faculty_status = next_status
        session.alternate_faculty = next_alternate
        session.faculty_marked_by = request.user
        session.faculty_marked_at = timezone.now()
        session.save(update_fields=["faculty_status", "alternate_faculty", "faculty_marked_by", "faculty_marked_at"])
        bump_cache("attendance")
        return Response(self._build_details_payload(session, request), status=status.HTTP_200_OK)

class AttendanceViewSet(viewsets.ModelViewSet):
    serializer_class=AttendanceSerializer
    permission_classes=[AttendancePermission]
    filterset_fields=["session","enrollment_module","status"]
    def get_queryset(self):
        if getattr(self, "action", None) in ("list", "retrieve", "report"):
            sync_due_batches(actor=self.request.user)
        qs=Attendance.objects.select_related(
            "session__batch__module",
            "session__batch__course__department",
            "session__alternate_faculty",
            "enrollment_module__enrollment__student__user",
            "enrollment_module__module",
            "enrollment_module__batch",
            "enrollment__student__user",
        ).prefetch_related("session__batch__faculty").order_by("-session__date","-id")
        if self.request.user.role=="STUDENT":
            return qs.filter(
                Q(session__batch__module_enrollments__enrollment__student__user=self.request.user)
                | Q(enrollment_module__enrollment__student__user=self.request.user)
                | Q(enrollment__student__user=self.request.user)
            ).distinct()
        if self.request.user.role=="FACULTY": return qs.filter(Q(session__batch__faculty__user=self.request.user)|Q(session__alternate_faculty__user=self.request.user)).distinct()
        return qs
    def perform_create(self, serializer):
        session=serializer.validated_data["session"]
        if self.request.user.role == "FACULTY" and not _user_teaches_session(self.request.user, session=session): raise PermissionDenied("You can only mark attendance for your assigned batches.")
        membership=serializer.validated_data["enrollment_module"]
        if membership.batch_id != session.batch_id: raise PermissionDenied("Attendance must match the selected module batch.")
        serializer.save(marked_by=self.request.user)
        bump_cache("attendance")
    def perform_update(self, serializer):
        serializer.save(marked_by=self.request.user)
        bump_cache("attendance")
    def perform_destroy(self, instance):
        super().perform_destroy(instance)
        bump_cache("attendance")
    @action(detail=False, methods=["post"], url_path="mark-session")
    def mark_session(self, request):
        if request.user.role not in ("ADMIN", "FACULTY"):
            raise PermissionDenied("Only faculty or admins can mark attendance for an entire session.")
        session_id=request.data.get("session")
        try: session=ClassSession.objects.select_related("batch","batch__module","alternate_faculty").get(pk=session_id)
        except (ClassSession.DoesNotExist,TypeError,ValueError): return Response({"session":"Choose a valid class session."},status=status.HTTP_400_BAD_REQUEST)
        if request.user.role=="FACULTY" and not _user_teaches_session(request.user, session=session): raise PermissionDenied("You can only mark attendance for your assigned batches.")
        if student_edit_window_state(session) == "UPCOMING":
            raise PermissionDenied("Attendance cannot be marked for a future planned session before it starts.")
        roster=list(EnrollmentModule.objects.filter(batch=session.batch,enrollment__status="ACTIVE").select_related("enrollment__student"))
        exceptions={}
        for key, state in (("present","PRESENT"),("late","LATE"),("leave","LEAVE"),("absent","ABSENT")):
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
                record,_=Attendance.objects.update_or_create(session=session,enrollment_module=membership,defaults={"status":exceptions.get(membership.id,Attendance.Status.ABSENT),"marked_by":request.user})
                records.append(record)
        bump_cache("attendance")
        return Response(AttendanceSerializer(records,many=True,context={"request":request}).data,status=status.HTTP_200_OK)
    @property
    def throttle_scope(self):
        return "report" if self.action == "report" else None

    def get_throttles(self):
        if self.action == "report":
            return [ScopedRateThrottle()]
        return super().get_throttles()

    @action(detail=False, methods=["get"], throttle_classes=[ScopedRateThrottle])
    def report(self, request):
        key = f"att_report:v{cache_ver('attendance')}:{request.user.role}:{request.user.id}"
        cached = cache.get(key)
        if cached is not None:
            return Response(cached)
        grouped={}
        records_qs = self.get_queryset().select_related("enrollment_module__enrollment__student","enrollment_module__module","session__batch")
        if request.user.role == "STUDENT":
            records_qs = records_qs.filter(Q(enrollment_module__enrollment__student__user=request.user) | Q(enrollment__student__user=request.user))
        for record in records_qs:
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
        cache.set(key, report, 300)
        return Response(report)

class FeeRecordViewSet(viewsets.ModelViewSet):
    serializer_class=FeeRecordSerializer
    permission_classes=[permissions.IsAuthenticated,FeeAccessPermission]
    filterset_fields=["status","enrollment"]
    def get_queryset(self):
        qs=FeeRecord.objects.select_related("enrollment","enrollment__student","enrollment__student__department","enrollment__course","enrollment__course__department").prefetch_related("payments").order_by("-id")
        if self.request.user.role=="ADMIN": return qs
        if self.request.user.role=="STUDENT": return qs.filter(enrollment__student__user=self.request.user)
        return qs.none()

class PaymentViewSet(viewsets.ModelViewSet):
    serializer_class=PaymentSerializer
    permission_classes=[permissions.IsAuthenticated,FeeAccessPermission]
    filterset_fields=["fee_record","method"]
    def get_queryset(self):
        qs=Payment.objects.select_related("fee_record","fee_record__enrollment","fee_record__enrollment__student","fee_record__enrollment__course").order_by("-paid_at","-id")
        if self.request.user.role=="ADMIN": return qs
        if self.request.user.role=="STUDENT": return qs.filter(fee_record__enrollment__student__user=self.request.user)
        return qs.none()
    def perform_create(self, serializer): serializer.save(recorded_by=self.request.user)
    def perform_destroy(self, instance):
        fee = instance.fee_record
        super().perform_destroy(instance)
        sync_fee_record_status(fee)

class CourseViewSet(CachedCatalogMixin, SafeAcademicDeleteMixin, viewsets.ModelViewSet):
    cache_namespace="courses"
    cascade_cache_namespaces=("modules", "module_packages")
    protected_record_label="This course"
    queryset=Course.objects.select_related("department").all().order_by("name","id")
    serializer_class=CourseSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name"]
    filterset_fields=["department","is_active"]

class CourseModuleViewSet(CachedCatalogMixin, SafeAcademicDeleteMixin, viewsets.ModelViewSet):
    cache_namespace="modules"
    cascade_cache_namespaces=("module_packages",)
    protected_record_label="This module"
    queryset=CourseModule.objects.select_related("course__department").all()
    serializer_class=CourseModuleSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    filterset_fields=["course"]
    search_fields=["name","course__name"]
    def destroy(self, request, *args, **kwargs):
        module=self.get_object()
        if module.packages.exists():
            return Response({"detail":"Remove this module from its fixed packages before deleting it."},status=status.HTTP_409_CONFLICT)
        return super().destroy(request,*args,**kwargs)

class CourseModulePackageViewSet(CachedCatalogMixin, viewsets.ModelViewSet):
    cache_namespace="module_packages"
    queryset=CourseModulePackage.objects.prefetch_related("modules","courses").select_related("course","course__department").all().order_by("course_id","name","id")
    serializer_class=CourseModulePackageSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    filterset_fields=["course","is_default"]

class BatchPermission(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated: return False
        return request.method in permissions.SAFE_METHODS or request.user.role in ("ADMIN", "FACULTY")
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS or request.user.role == "ADMIN": return True
        if request.method in ("PUT", "PATCH") and request.user.role == "FACULTY":
            return obj.faculty.filter(user=request.user).exists()
        return False

class BatchViewSet(SafeAcademicDeleteMixin, viewsets.ModelViewSet):
    serializer_class=BatchSerializer
    permission_classes=[BatchPermission]
    search_fields=["name","course__name"]
    filterset_fields=["course","module","status"]
    def get_queryset(self):
        if getattr(self, "action", None) in ("list", "retrieve"):
            sync_due_batches(actor=self.request.user)
        qs=Batch.objects.select_related("course","course__department","module").prefetch_related(
            "faculty",
            Prefetch("module_enrollments", queryset=EnrollmentModule.objects.select_related("enrollment__student")),
        ).order_by("-start_date","name","id")
        if self.request.user.role=="FACULTY": return qs.filter(faculty__user=self.request.user).distinct()
        if self.request.user.role=="STUDENT": return qs.filter(module_enrollments__enrollment__student__user=self.request.user).distinct()
        return qs
    def perform_create(self, serializer):
        batch=serializer.save()
        if self.request.user.role == "FACULTY":
            fac=Faculty.objects.filter(user=self.request.user).first()
            if fac: batch.faculty.add(fac)
        sync_due_batches(actor=self.request.user, batch_id=batch.id, force=True)
    def perform_update(self, serializer):
        batch=serializer.save()
        if self.request.user.role == "FACULTY":
            fac=Faculty.objects.filter(user=self.request.user).first()
            if fac and not batch.faculty.filter(pk=fac.pk).exists(): batch.faculty.add(fac)
        sync_due_batches(actor=self.request.user, batch_id=batch.id, force=True)

class EnrollmentViewSet(viewsets.ModelViewSet):
    serializer_class=EnrollmentSerializer
    permission_classes=[permissions.IsAuthenticated]
    filterset_fields=["student","course","status"]
    search_fields=["student__name","student__admission_number"]
    def get_queryset(self):
        prefetches = [Prefetch("selected_modules", queryset=EnrollmentModule.objects.select_related("module__course__department", "batch"))]
        if self.request.user.role != "FACULTY":
            prefetches.append("fee_record__payments")
        qs=Enrollment.objects.select_related("student","course","course__department","package","fee_record").prefetch_related(*prefetches).order_by("-enrolled_on","-id")
        if self.request.user.role=="STUDENT": return qs.filter(student__user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(selected_modules__batch__faculty__user=self.request.user).distinct()
        return qs
    def check_permissions(self, request):
        super().check_permissions(request)
        if request.method not in permissions.SAFE_METHODS and request.user.role!="ADMIN":
            raise PermissionDenied("Only admins can create or manage course enrollments. Please inform your admin to enroll in a course.")
    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request,obj)
        if request.user.role=="STUDENT":
            if request.method not in permissions.SAFE_METHODS:
                raise PermissionDenied("Students cannot modify enrollments. Please inform your admin.")
            if obj.student.user_id!=request.user.id:
                raise PermissionDenied("You can only access your own course enrollments.")
    def perform_create(self, serializer):
        serializer.save()
