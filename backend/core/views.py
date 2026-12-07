from datetime import datetime, time, timedelta
from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Prefetch, Q
from django.db.models.deletion import ProtectedError
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.utils.text import slugify
import hashlib
import secrets
import re
import uuid
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect
from django.utils.decorators import method_decorator
from rest_framework import permissions, status, viewsets
from rest_framework.exceptions import PermissionDenied, ValidationError as DrfValidationError
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .audit import (
    ACCESS_ACTIONS,
    compute_instance_diff,
    record_audit_log,
    snapshot_instance,
    summarize_instance_label,
)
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
)
from .batch_sync import ensure_session_attendance_defaults, get_available_alternate_faculty, get_session_faculty_conflicts, student_edit_window_state, sync_due_batches
from .push import is_push_configured, notify_announcement, notify_faculty_task, notify_leave_reviewed, notify_leave_submitted
from .permissions import AdminOrReadOnly, FeeAccessPermission, IsAdminRole, MANAGER_ROLES
from .serializers import (
    AnnouncementSerializer,
    AssessmentScoreSerializer,
    AssessmentSerializer,
    AttendanceSerializer,
    AuditLogSerializer,
    BatchSerializer,
    ClassSessionSerializer,
    CourseModulePackageSerializer,
    CourseModuleSerializer,
    CourseSerializer,
    DepartmentSerializer,
    EnquirySerializer,
    EnrollmentSerializer,
    FacultyReportSerializer,
    FacultySerializer,
    FacultyTaskSerializer,
    FeeRecordSerializer,
    LeaveRequestSerializer,
    ManagingStaffSerializer,
    PaymentSerializer,
    StatusHistorySerializer,
    StudentSerializer,
    SyllabusProgressSerializer,
    SyllabusTopicSerializer,
    sync_fee_record_status,
)

User = get_user_model()

def cache_ver(namespace):
    return cache.get(f"ver:{namespace}", 1)

def bump_cache(namespace):
    cache.set(f"ver:{namespace}", int(cache_ver(namespace)) + 1, None)

def _detect_uploaded_image_extension(file_obj):
    """Validate size (<= 5 MB) and image magic header, returning (ext, error_message)."""
    if file_obj.size > 5 * 1024 * 1024:
        return None, "Choose an image smaller than 5 MB."
    header = file_obj.read(12)
    file_obj.seek(0)
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png", ""
    if header.startswith(b"\xff\xd8\xff"):
        return ".jpg", ""
    if header.startswith((b"GIF87a", b"GIF89a")):
        return ".gif", ""
    if header.startswith(b"RIFF") and header[8:12] == b"WEBP":
        return ".webp", ""
    return None, "Upload a PNG, JPG, GIF, or WebP image."


class IdempotencyMixin:
    """Deduplicate retried POST create requests carrying an X-Idempotency-Key header."""

    def create(self, request, *args, **kwargs):
        raw_key = str(request.headers.get("X-Idempotency-Key", "") or "").strip()
        if not raw_key or not getattr(request.user, "is_authenticated", False):
            return super().create(request, *args, **kwargs)
        digest = hashlib.sha256(f"{request.user.pk}:{request.path}:{raw_key[:128]}".encode("utf-8")).hexdigest()
        cache_key = f"idem:{digest}"
        if not cache.add(cache_key, {"state": "pending"}, timeout=120):
            entry = cache.get(cache_key)
            if isinstance(entry, dict):
                if entry.get("state") == "pending":
                    return Response(
                        {"detail": "This request is already being processed. Please wait a moment."},
                        status=status.HTTP_409_CONFLICT,
                    )
                if entry.get("state") == "done":
                    return Response(entry["data"], status=entry["status"])
        try:
            response = super().create(request, *args, **kwargs)
        except Exception:
            cache.delete(cache_key)
            raise
        if 200 <= response.status_code < 300:
            cache.set(cache_key, {"state": "done", "status": response.status_code, "data": response.data}, timeout=600)
        else:
            cache.delete(cache_key)
        return response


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
    staff = getattr(user, "staff_profile", None)
    profile = student or faculty or staff
    display_name = (profile.name if profile else "") or user.get_full_name().strip() or user.username
    details = {"mobile": "", "admission_number": "", "department": "", "admission_date": None, "admission_recorded_at": None, "profile_status": "Active" if user.is_active else "Inactive"}
    if student:
        details.update({"mobile": student.mobile, "admission_number": student.admission_number, "department": student.department.name if student.department else "", "admission_date": student.admission_date, "admission_recorded_at": student.created_at, "profile_status": student.status.title()})
    elif faculty:
        details.update({"mobile": faculty.mobile, "department": faculty.department, "profile_status": "Active" if faculty.is_active else "Inactive"})
    elif staff:
        details.update({"mobile": staff.mobile, "department": staff.designation, "profile_status": "Active" if staff.is_active else "Inactive"})
    return {"id":user.pk,"username":user.username,"display_name":display_name,"email":user.email,"role":user.role,"profile_picture":user.profile_picture.url if user.profile_picture else "",**details}

class AuditLogMixin:
    def _audit_create(self, instance, request=None):
        if instance is None:
            return
        req = request or getattr(self, "request", None)
        label = summarize_instance_label(instance)
        record_audit_log(
            actor=getattr(req, "user", None),
            action="CREATE",
            object_type=instance.__class__.__name__,
            object_id=str(getattr(instance, "pk", "")),
            summary=f"Created {instance.__class__.__name__}: {label}",
            category="DATA",
            request=req,
            details={"fields": snapshot_instance(instance)},
        )

    def _audit_update(self, before_snap, instance, request=None, action="UPDATE", summary=None):
        if instance is None:
            return
        req = request or getattr(self, "request", None)
        label = summarize_instance_label(instance)
        diff = compute_instance_diff(before_snap or {}, instance)
        if not diff and action == "UPDATE":
            return
        record_audit_log(
            actor=getattr(req, "user", None),
            action=action,
            object_type=instance.__class__.__name__,
            object_id=str(getattr(instance, "pk", "")),
            summary=summary or f"Updated {instance.__class__.__name__}: {label}",
            category="DATA",
            request=req,
            details={"changes": diff, "changed_fields": list(diff.keys())},
        )

    def _audit_delete(self, object_type, object_id, label, before_snap=None, request=None):
        req = request or getattr(self, "request", None)
        record_audit_log(
            actor=getattr(req, "user", None),
            action="DELETE",
            object_type=object_type,
            object_id=str(object_id or ""),
            summary=f"Deleted {object_type}: {label}",
            category="DATA",
            request=req,
            details={"deleted_fields": before_snap or {}},
        )

    def perform_create(self, serializer):
        super().perform_create(serializer)
        self._audit_create(serializer.instance)

    def perform_update(self, serializer):
        before = snapshot_instance(serializer.instance)
        super().perform_update(serializer)
        self._audit_update(before, serializer.instance)

    def perform_destroy(self, instance):
        obj_type = instance.__class__.__name__
        obj_id = instance.pk
        label = summarize_instance_label(instance)
        before = snapshot_instance(instance)
        super().perform_destroy(instance)
        self._audit_delete(obj_type, obj_id, label, before)


def reset_profile_credentials(profile, role, preferred_username, actor=None, request=None):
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
    record_audit_log(
        actor=actor or getattr(request, "user", None),
        action="CREDENTIAL_RESET",
        object_type=profile.__class__.__name__,
        object_id=str(profile.pk),
        summary=f"Issued login credentials for {profile.name} ({user.username})",
        category="ACCESS",
        request=request,
        details={"target_username": user.username, "target_role": role.upper()},
    )
    role_label = "Managing Staff" if role.upper() == "STAFF" else role.title()
    return Response({"username": user.username, "password": password, "person": profile.name, "type": role_label})

class SafeProfileDeleteMixin:
    def destroy(self, request, *args, **kwargs):
        profile = self.get_object()
        account = profile.user
        obj_type = profile.__class__.__name__
        obj_id = profile.pk
        label = summarize_instance_label(profile)
        before = snapshot_instance(profile)
        try:
            with transaction.atomic():
                profile.delete()
                if account:
                    account.is_active = False
                    account.save(update_fields=["is_active"])
        except ProtectedError:
            return Response({"detail": "This profile is linked to academic records and cannot be deleted yet."}, status=status.HTTP_409_CONFLICT)
        record_audit_log(
            actor=request.user,
            action="DELETE",
            object_type=obj_type,
            object_id=str(obj_id),
            summary=f"Deleted {obj_type}: {label}",
            category="DATA",
            request=request,
            details={"deleted_fields": before},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

class SafeAcademicDeleteMixin:
    protected_record_label = "This record"
    def destroy(self, request, *args, **kwargs):
        record=self.get_object()
        obj_type = record.__class__.__name__
        obj_id = record.pk
        label = summarize_instance_label(record)
        before = snapshot_instance(record)
        try:
            with transaction.atomic():
                record.delete()
        except ProtectedError:
            return Response({"detail":f"{self.protected_record_label} is linked to existing academic records and cannot be deleted yet."},status=status.HTTP_409_CONFLICT)
        record_audit_log(
            actor=request.user,
            action="DELETE",
            object_type=obj_type,
            object_id=str(obj_id),
            summary=f"Deleted {obj_type}: {label}",
            category="DATA",
            request=request,
            details={"deleted_fields": before},
        )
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
        if user.role in ("STUDENT", "FACULTY", "STAFF"):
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
            picture_ext, img_err = _detect_uploaded_image_extension(picture)
            if img_err:
                return Response({"profile_picture": [img_err]}, status=status.HTTP_400_BAD_REQUEST)

        student = getattr(user, "student_profile", None)
        faculty = getattr(user, "faculty_profile", None)
        staff = getattr(user, "staff_profile", None)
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
            elif staff:
                staff.name = name
                staff.email = email
                fields = ["name", "email"]
                if user.role == "STAFF":
                    staff.mobile = mobile
                    fields.append("mobile")
                staff.save(update_fields=fields)
            else:
                user.first_name = first_name[:150]
                user.last_name = last_name[:150]
            fields = ["email"]
            if not student and not faculty and not staff:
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
        record_audit_log(
            actor=user,
            action="PROFILE_UPDATE",
            object_type="User",
            object_id=str(user.pk),
            summary=f"Updated own profile ({user.username})",
            category="DATA",
            request=request,
            details={"updated_fields": fields, "name": name, "email": email},
        )
        return Response(authenticated_user_payload(user))

class MyCredentialsView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_credentials"
    def post(self, request):
        user = request.user
        if user.role not in ("STUDENT", "FACULTY", "STAFF"):
            return Response({"detail": "Only student, faculty, and managing staff accounts can change credentials here."}, status=status.HTTP_403_FORBIDDEN)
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
        if user.role in ("FACULTY", "STAFF"):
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
        record_audit_log(
            actor=user,
            action="CREDENTIAL_UPDATE",
            object_type="User",
            object_id=str(user.pk),
            summary=f"Updated account security credentials ({user.username})",
            category="ACCESS",
            request=request,
            details={"updated_fields": [f for f in fields if f != "password"]},
        )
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
        attempted = str(request.data.get("username", "") or "").strip()
        user=authenticate(request,username=request.data.get("username", ""),password=request.data.get("password", ""))
        if user is None or not user.is_active:
            record_audit_log(
                actor=None,
                action="LOGIN_FAILED",
                object_type="Auth",
                object_id=attempted[:80],
                summary=f"Failed workspace login attempt for '{attempted or 'unknown'}'",
                category="ACCESS",
                request=request,
                details={"attempted_username": attempted},
            )
            return Response({"detail":"Invalid username or password."},status=status.HTTP_400_BAD_REQUEST)
        login(request,user)
        record_audit_log(
            actor=user,
            action="LOGIN_SUCCESS",
            object_type="Auth",
            object_id=str(user.pk),
            summary=f"Signed in to MIT-ERP ({user.username})",
            category="ACCESS",
            request=request,
        )
        return Response(authenticated_user_payload(user))

class ThrottledTokenObtainPairView(TokenObtainPairView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_login"
    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        attempted = str(request.data.get("username", "") or "").strip()
        if response.status_code == 200:
            tok_user = User.objects.filter(username=attempted).first()
            record_audit_log(
                actor=tok_user,
                action="TOKEN_ISSUED",
                object_type="Auth",
                object_id=str(tok_user.pk) if tok_user else attempted[:80],
                summary=f"Issued JWT token pair for '{attempted}'",
                category="ACCESS",
                request=request,
            )
        else:
            record_audit_log(
                actor=None,
                action="LOGIN_FAILED",
                object_type="Auth",
                object_id=attempted[:80],
                summary=f"Failed JWT token login for '{attempted or 'unknown'}'",
                category="ACCESS",
                request=request,
                details={"attempted_username": attempted},
            )
        return response

class ThrottledTokenRefreshView(TokenRefreshView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_login"

class SessionLogoutView(APIView):
    def post(self, request):
        actor = request.user
        logout(request)
        record_audit_log(
            actor=actor,
            action="LOGOUT",
            object_type="Auth",
            object_id=str(getattr(actor, "pk", "") or ""),
            summary=f"Signed out ({getattr(actor, 'username', 'user')})",
            category="ACCESS",
            request=request,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

class StudentViewSet(IdempotencyMixin, SafeProfileDeleteMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class=StudentSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["admission_number","name","mobile","email","department__name"]
    filterset_fields=["status","department"]
    ordering_fields=["name","admission_number","admission_date"]
    def get_queryset(self):
        prefetches = ["enrollments__course"] if self.request.user.role == "FACULTY" else ["enrollments__course", "enrollments__fee_record__payments"]
        qs=Student.objects.select_related("user","department").prefetch_related(*prefetches).order_by("-created_at","-id")
        if self.request.user.role in MANAGER_ROLES:
            if self.action == "list" and self.request.query_params.get("status") != Student.Status.ARCHIVED:
                qs=qs.exclude(status=Student.Status.ARCHIVED)
            return qs


        qs=qs.exclude(status=Student.Status.ARCHIVED)
        if self.request.user.role=="STUDENT": return qs.filter(user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(Q(enrollments__selected_modules__batch__faculty__user=self.request.user)|Q(enrollments__batch__faculty__user=self.request.user)).distinct()
        return qs


    def destroy(self, request, *args, **kwargs):
        student=self.get_object()
        prev_status = student.status
        with transaction.atomic():
            student.status=Student.Status.ARCHIVED
            student.save(update_fields=["status"])
            if student.user_id:
                student.user.is_active=False
                student.user.save(update_fields=["is_active"])
            if prev_status != Student.Status.ARCHIVED:
                StatusHistory.objects.create(
                    student=student,
                    previous_status=prev_status,
                    new_status=Student.Status.ARCHIVED,
                    changed_by=request.user,
                    reason="Archived student profile",
                )
        record_audit_log(
            actor=request.user,
            action="ARCHIVE",
            object_type="Student",
            object_id=str(student.pk),
            summary=f"Archived student {student.name} (#{student.admission_number})",
            category="DATA",
            request=request,
            details={"admission_number": student.admission_number, "name": student.name},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)
    def perform_update(self, serializer):
        prev_status = serializer.instance.status
        before = snapshot_instance(serializer.instance)
        student = serializer.save()
        if prev_status != student.status:
            StatusHistory.objects.create(
                student=student,
                previous_status=prev_status,
                new_status=student.status,
                changed_by=self.request.user,
                reason="Profile status updated",
            )
        self._audit_update(before, student)
    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, AdminOrReadOnly], url_path="restore")
    def restore(self, request, pk=None):
        student=self.get_object()
        if student.status != Student.Status.ARCHIVED:
            return Response({"detail":"Only archived students can be restored."},status=status.HTTP_400_BAD_REQUEST)
        prev_status = student.status
        with transaction.atomic():
            student.status=Student.Status.ACTIVE
            student.save(update_fields=["status"])
            if student.user_id:
                student.user.is_active=True
                student.user.save(update_fields=["is_active"])
            StatusHistory.objects.create(
                student=student,
                previous_status=prev_status,
                new_status=Student.Status.ACTIVE,
                changed_by=request.user,
                reason="Restored from archive",
            )
        record_audit_log(
            actor=request.user,
            action="RESTORE",
            object_type="Student",
            object_id=str(student.pk),
            summary=f"Restored student {student.name} (#{student.admission_number}) from archive",
            category="DATA",
            request=request,
            details={"admission_number": student.admission_number, "name": student.name},
        )
        return Response(self.get_serializer(student).data,status=status.HTTP_200_OK)
    @action(detail=True, methods=["get"], permission_classes=[permissions.IsAuthenticated], url_path="certificate-eligibility")
    def certificate_eligibility(self, request, pk=None):
        student = self.get_object()
        if request.user.role == "STUDENT" and student.user_id != request.user.id:
            raise PermissionDenied("You can only view your own certificate eligibility.")
        if request.user.role == "FACULTY":
            raise PermissionDenied("Faculty accounts cannot access student certificate fee checks.")
        enrollments = student.enrollments.select_related("course", "fee_record").prefetch_related("selected_modules__batch", "fee_record__payments")
        all_att = Attendance.objects.filter(
            Q(enrollment__student=student) | Q(enrollment_module__enrollment__student=student)
        ).select_related("session__batch")
        all_scores = list(AssessmentScore.objects.filter(student=student).select_related("assessment"))
        rows = []
        for enr in enrollments:
            batches = [em.batch for em in enr.selected_modules.all() if em.batch_id]
            batch_ids = {b.id for b in batches}
            all_batches_completed = bool(batches) and all(b.status == Batch.Status.COMPLETED for b in batches)
            fee = getattr(enr, "fee_record", None)
            balance = float(fee.balance) if fee else float(enr.agreed_fee or 0)
            fees_cleared = (fee.status == "WAIVED") if fee else balance <= 0
            if not fees_cleared:
                fees_cleared = balance <= 0
            enr_att = [a for a in all_att if (a.enrollment_id == enr.id) or (a.enrollment_module_id and a.enrollment_module.enrollment_id == enr.id)]
            att_total = len(enr_att)
            att_attended = sum(1 for a in enr_att if a.status in ("PRESENT", "LATE"))
            att_rate = round((att_attended / att_total) * 100, 1) if att_total else 100.0
            enr_scores = [s for s in all_scores if s.assessment.course_id == enr.course_id or (s.assessment.batch_id in batch_ids)]
            assess_total = len(enr_scores)
            assess_passed = sum(1 for s in enr_scores if s.marks_obtained >= s.assessment.passing_marks)
            assessments_ok = assess_total == 0 or assess_passed == assess_total
            eligible = all_batches_completed and fees_cleared and att_rate >= 75.0 and assessments_ok
            reasons = []
            if not batches:
                reasons.append("No batch assigned yet")
            elif not all_batches_completed:
                reasons.append("Assigned batch is not yet marked Completed")
            if not fees_cleared:
                reasons.append(f"Outstanding fee balance ₹{balance:.2f}")
            if att_rate < 75.0:
                reasons.append(f"Attendance {att_rate}% is below 75%")
            if not assessments_ok:
                reasons.append(f"Passed {assess_passed}/{assess_total} assessments")
            rows.append({
                "enrollment_id": enr.id,
                "course_id": enr.course_id,
                "course_name": enr.course.name if enr.course_id else "Course",
                "enrolled_on": enr.enrolled_on.isoformat() if enr.enrolled_on else None,
                "batches_completed": all_batches_completed,
                "fees_cleared": fees_cleared,
                "balance": f"{balance:.2f}",
                "attendance_rate": att_rate,
                "attendance_sessions": att_total,
                "assessments_passed": assess_passed,
                "assessments_total": assess_total,
                "eligible": eligible,
                "reasons": reasons,
            })
        return Response({"student_id": student.id, "student_name": student.name, "admission_number": student.admission_number, "enrollments": rows})
    @property
    def throttle_scope(self):
        return "auth_credentials" if self.action == "credentials" else None

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, AdminOrReadOnly], throttle_classes=[ScopedRateThrottle], url_path="credentials")
    def credentials(self, request, pk=None):
        student = self.get_object()
        return reset_profile_credentials(student, "STUDENT", student.admission_number, actor=request.user, request=request)

class FacultyViewSet(IdempotencyMixin, SafeProfileDeleteMixin, AuditLogMixin, viewsets.ModelViewSet):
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
        return reset_profile_credentials(faculty, "FACULTY", f"{base}-faculty", actor=request.user, request=request)


class ManagingStaffViewSet(IdempotencyMixin, SafeProfileDeleteMixin, AuditLogMixin, viewsets.ModelViewSet):
    """Admin-only CRUD & login management for Managing Staff accounts."""

    serializer_class = ManagingStaffSerializer
    permission_classes = [permissions.IsAuthenticated, IsAdminRole]
    search_fields = ["name", "email", "designation"]
    filterset_fields = ["is_active", "designation"]
    ordering_fields = ["name", "designation", "email", "created_at"]
    queryset = ManagingStaff.objects.select_related("user").order_by("name", "id")

    @property
    def throttle_scope(self):
        return "auth_credentials" if self.action == "credentials" else None

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[permissions.IsAuthenticated, IsAdminRole],
        throttle_classes=[ScopedRateThrottle],
        url_path="credentials",
    )
    def credentials(self, request, pk=None):
        staff = self.get_object()
        base = slugify(staff.email.split("@")[0] if staff.email else staff.name) or "staff"
        return reset_profile_credentials(staff, "STAFF", f"{base}-staff", actor=request.user, request=request)

class DepartmentViewSet(IdempotencyMixin, CachedCatalogMixin, SafeAcademicDeleteMixin, AuditLogMixin, viewsets.ModelViewSet):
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
        return request.method in permissions.SAFE_METHODS or request.user.role in (*MANAGER_ROLES, "FACULTY")
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS or request.user.role in MANAGER_ROLES: return True
        session = obj if isinstance(obj, ClassSession) else getattr(obj, "session", None)
        batch = getattr(obj, "batch", None) or getattr(session, "batch", None)
        return _user_teaches_session(request.user, session=session, batch=batch)

class AttendancePermission(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        if request.method in permissions.SAFE_METHODS or request.user.role in (*MANAGER_ROLES, "FACULTY"):
            return True
        if request.user.role == "STUDENT" and view.action in ("update", "partial_update"):
            return True
        return False

    def has_object_permission(self, request, view, obj):
        if request.user.role in MANAGER_ROLES:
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

class ClassSessionViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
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
        self._audit_create(session)
    def perform_update(self, serializer):
        batch=serializer.validated_data.get("batch", serializer.instance.batch)
        if self.request.user.role == "FACULTY" and not _user_teaches_session(self.request.user, session=serializer.instance, batch=batch): raise PermissionDenied("You can only update sessions for your assigned batches.")
        before = snapshot_instance(serializer.instance)
        session=serializer.save()
        ensure_session_attendance_defaults(session, self.request.user)
        bump_cache("attendance")
        self._audit_update(before, session)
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
        can_mark_faculty = request.user.role in MANAGER_ROLES or is_teaching or (is_student_enrolled and window_state == "ACTIVE")
        can_mark_own_attendance = bool(is_student_enrolled and window_state == "ACTIVE" and any(row.get("is_own") for row in serialized_att))
        can_mark_all_attendance = bool((request.user.role in MANAGER_ROLES or is_teaching) and window_state != "UPCOMING")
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

    @action(detail=False, methods=["get"], permission_classes=[permissions.IsAuthenticated], url_path="check-conflicts")
    def check_conflicts(self, request):
        batch_id = request.query_params.get("batch")
        date_str = request.query_params.get("date")
        starts_str = request.query_params.get("starts_at")
        ends_str = request.query_params.get("ends_at")
        exclude_id = request.query_params.get("exclude")
        if not (batch_id and date_str and starts_str and ends_str):
            return Response({"conflicts": []})
        batch = Batch.objects.prefetch_related("faculty").filter(pk=batch_id).first()
        if not batch:
            return Response({"conflicts": []})
        try:
            ses_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            starts_t = time.fromisoformat(starts_str)
            ends_t = time.fromisoformat(ends_str)
        except ValueError:
            return Response({"conflicts": []})
        conflicts = get_session_faculty_conflicts(batch, ses_date, starts_t, ends_t, exclude_session_id=exclude_id)
        return Response({"conflicts": conflicts})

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
        elif request.user.role not in MANAGER_ROLES:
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

        before_fac_status = session.faculty_status
        before_alt_id = session.alternate_faculty_id
        session.faculty_status = next_status
        session.alternate_faculty = next_alternate
        session.faculty_marked_by = request.user
        session.faculty_marked_at = timezone.now()
        session.save(update_fields=["faculty_status", "alternate_faculty", "faculty_marked_by", "faculty_marked_at"])
        bump_cache("attendance")
        alt_text = f" (Alternate: {next_alternate.name})" if next_alternate else ""
        record_audit_log(
            actor=request.user,
            action="FACULTY_STATUS",
            object_type="ClassSession",
            object_id=str(session.pk),
            summary=f"Marked session faculty {next_status} for {session.batch.name}{alt_text}",
            category="DATA",
            request=request,
            details={
                "session_topic": session.topic,
                "date": session.date,
                "from_faculty_status": before_fac_status,
                "to_faculty_status": next_status,
                "from_alternate_faculty_id": before_alt_id,
                "alternate_faculty": next_alternate.name if next_alternate else None,
            },
        )
        return Response(self._build_details_payload(session, request), status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"], permission_classes=[permissions.IsAuthenticated], url_path="check-conflicts")
    def check_conflicts(self, request):
        batch_id = request.query_params.get("batch")
        date_str = request.query_params.get("date")
        starts_str = request.query_params.get("starts_at")
        ends_str = request.query_params.get("ends_at")
        exclude_id = request.query_params.get("exclude")
        if not (batch_id and date_str and starts_str and ends_str):
            return Response({"conflicts": []})
        batch = Batch.objects.prefetch_related("faculty").filter(pk=batch_id).first()
        if not batch:
            return Response({"conflicts": []})
        try:
            ses_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            starts_t = time.fromisoformat(starts_str)
            ends_t = time.fromisoformat(ends_str)
        except ValueError:
            return Response({"conflicts": []})
        conflicts = get_session_faculty_conflicts(batch, ses_date, starts_t, ends_t, exclude_session_id=exclude_id)
        return Response({"conflicts": conflicts})

class AttendanceViewSet(AuditLogMixin, viewsets.ModelViewSet):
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
        self._audit_create(serializer.instance)
    def perform_update(self, serializer):
        before = snapshot_instance(serializer.instance)
        serializer.save(marked_by=self.request.user)
        bump_cache("attendance")
        self._audit_update(before, serializer.instance, action="MARK_ATTENDANCE", summary=f"Marked attendance for {summarize_instance_label(serializer.instance)}")
    def perform_destroy(self, instance):
        obj_id = instance.pk
        label = summarize_instance_label(instance)
        before = snapshot_instance(instance)
        super().perform_destroy(instance)
        bump_cache("attendance")
        self._audit_delete("Attendance", obj_id, label, before)
    @action(detail=False, methods=["post"], url_path="mark-session")
    def mark_session(self, request):
        if request.user.role not in (*MANAGER_ROLES, "FACULTY"):
            raise PermissionDenied("Only faculty, managing staff, or admins can mark attendance for an entire session.")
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
        record_audit_log(
            actor=request.user,
            action="MARK_ATTENDANCE",
            object_type="ClassSession",
            object_id=str(session.pk),
            summary=f"Bulk marked session attendance ({len(records)} students) for {session.batch.name}",
            category="DATA",
            request=request,
            details={
                "session_date": session.date,
                "students_updated": len(records),
                "counts": {
                    "PRESENT": sum(1 for r in records if r.status == Attendance.Status.PRESENT),
                    "LATE": sum(1 for r in records if r.status == Attendance.Status.LATE),
                    "LEAVE": sum(1 for r in records if r.status == Attendance.Status.LEAVE),
                    "ABSENT": sum(1 for r in records if r.status == Attendance.Status.ABSENT),
                },
            },
        )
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
        record_audit_log(
            actor=request.user,
            action="REPORT_VIEWED",
            object_type="AttendanceReport",
            object_id="",
            summary=f"Viewed attendance report ({len(report)} rows)",
            category="ACCESS",
            request=request,
            details={"rows": len(report)},
        )
        return Response(report)

class FeeRecordViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class=FeeRecordSerializer
    permission_classes=[permissions.IsAuthenticated,FeeAccessPermission]
    filterset_fields=["status","enrollment"]
    def get_queryset(self):
        qs=FeeRecord.objects.select_related("enrollment","enrollment__student","enrollment__student__department","enrollment__course","enrollment__course__department").prefetch_related("payments").order_by("-id")
        if self.request.user.role in MANAGER_ROLES: return qs
        if self.request.user.role=="STUDENT": return qs.filter(enrollment__student__user=self.request.user)
        return qs.none()

class PaymentViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class=PaymentSerializer
    permission_classes=[permissions.IsAuthenticated,FeeAccessPermission]
    filterset_fields=["fee_record","method"]
    def get_queryset(self):
        qs=Payment.objects.select_related("fee_record","fee_record__enrollment","fee_record__enrollment__student","fee_record__enrollment__course","reversed_by").prefetch_related("fee_record__payments").order_by("-paid_at","-id")
        if self.request.user.role in MANAGER_ROLES: return qs
        if self.request.user.role=="STUDENT": return qs.filter(fee_record__enrollment__student__user=self.request.user)
        return qs.none()
    def perform_create(self, serializer):
        serializer.save(recorded_by=self.request.user)
        self._audit_create(serializer.instance)
    def perform_destroy(self, instance):
        fee = instance.fee_record
        obj_id = instance.pk
        label = summarize_instance_label(instance)
        before = snapshot_instance(instance)
        super().perform_destroy(instance)
        sync_fee_record_status(fee)
        self._audit_delete("Payment", obj_id, label, before)
    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, FeeAccessPermission], url_path="reverse")
    def reverse(self, request, pk=None):
        payment = self.get_object()
        if request.user.role not in MANAGER_ROLES:
            raise PermissionDenied("Only admins or managing staff can reverse payments.")
        if payment.reversed_at is not None:
            return Response({"detail": "This payment has already been reversed."}, status=status.HTTP_400_BAD_REQUEST)
        reason = str(request.data.get("reason", "") or "").strip()
        with transaction.atomic():
            payment.reversed_at = timezone.now()
            payment.reversed_by = request.user
            if reason:
                payment.remarks = f"{payment.remarks} · Reversed: {reason}".strip(" ·")[:500]
            payment.save(update_fields=["reversed_at", "reversed_by", "remarks"])
            sync_fee_record_status(payment.fee_record)
        record_audit_log(
            actor=request.user,
            action="PAYMENT_REVERSED",
            object_type="Payment",
            object_id=str(payment.pk),
            summary=f"Reversed payment #{payment.pk} (₹{payment.amount}) for {payment.fee_record.enrollment.student.name}",
            category="DATA",
            request=request,
            details={"amount": payment.amount, "reason": reason},
        )
        return Response(self.get_serializer(payment).data, status=status.HTTP_200_OK)

class CourseViewSet(IdempotencyMixin, CachedCatalogMixin, SafeAcademicDeleteMixin, AuditLogMixin, viewsets.ModelViewSet):
    cache_namespace="courses"
    cascade_cache_namespaces=("modules", "module_packages")
    protected_record_label="This course"
    queryset=Course.objects.select_related("department").all().order_by("name","id")
    serializer_class=CourseSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name"]
    filterset_fields=["department","is_active"]

class CourseModuleViewSet(IdempotencyMixin, CachedCatalogMixin, SafeAcademicDeleteMixin, AuditLogMixin, viewsets.ModelViewSet):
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

class CourseModulePackageViewSet(IdempotencyMixin, CachedCatalogMixin, AuditLogMixin, viewsets.ModelViewSet):
    cache_namespace="module_packages"
    queryset=CourseModulePackage.objects.prefetch_related("modules","courses").select_related("course","course__department").all().order_by("course_id","name","id")
    serializer_class=CourseModulePackageSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    filterset_fields=["course","is_default"]

class BatchPermission(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated: return False
        return request.method in permissions.SAFE_METHODS or request.user.role in (*MANAGER_ROLES, "FACULTY")
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS or request.user.role in MANAGER_ROLES: return True
        if request.method in ("PUT", "PATCH") and request.user.role == "FACULTY":
            return obj.faculty.filter(user=request.user).exists()
        return False

class BatchViewSet(IdempotencyMixin, SafeAcademicDeleteMixin, AuditLogMixin, viewsets.ModelViewSet):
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
        self._audit_create(batch)
    def perform_update(self, serializer):
        before = snapshot_instance(serializer.instance)
        batch=serializer.save()
        if self.request.user.role == "FACULTY":
            fac=Faculty.objects.filter(user=self.request.user).first()
            if fac and not batch.faculty.filter(pk=fac.pk).exists(): batch.faculty.add(fac)
        sync_due_batches(actor=self.request.user, batch_id=batch.id, force=True)
        self._audit_update(before, batch)

class EnrollmentViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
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
        if request.method not in permissions.SAFE_METHODS and request.user.role not in MANAGER_ROLES:
            raise PermissionDenied("Only admins or managing staff can create or manage course enrollments. Please inform your admin to enroll in a course.")
    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request,obj)
        if request.user.role=="STUDENT":
            if request.method not in permissions.SAFE_METHODS:
                raise PermissionDenied("Students cannot modify enrollments. Please inform your admin.")
            if obj.student.user_id!=request.user.id:
                raise PermissionDenied("You can only access your own course enrollments.")
    def perform_create(self, serializer):
        serializer.save()
        self._audit_create(serializer.instance)

    def perform_update(self, serializer):
        prev_status = serializer.instance.status
        before = snapshot_instance(serializer.instance)
        enrollment = serializer.save()
        if prev_status != enrollment.status:
            StatusHistory.objects.create(
                enrollment=enrollment,
                previous_status=prev_status,
                new_status=enrollment.status,
                changed_by=self.request.user,
                reason="Enrollment status updated",
            )
        self._audit_update(before, enrollment)


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AuditLogSerializer
    permission_classes = [permissions.IsAuthenticated, IsAdminRole]
    search_fields = ["actor__username", "actor__first_name", "actor__last_name", "action", "object_type", "object_id"]
    filterset_fields = ["action", "object_type", "actor"]
    ordering_fields = ["created_at", "id", "action", "object_type"]

    def get_queryset(self):
        qs = AuditLog.objects.select_related(
            "actor", "actor__student_profile", "actor__faculty_profile", "actor__staff_profile"
        ).order_by("-created_at", "-id")
        params = self.request.query_params
        scope = (params.get("scope") or "").lower()
        if scope == "mine":
            qs = qs.filter(actor=self.request.user)
        elif scope == "others":
            qs = qs.filter(Q(actor__isnull=True) | ~Q(actor=self.request.user))

        actor_role = (params.get("actor_role") or "").upper()
        if actor_role == "SYSTEM":
            qs = qs.filter(actor__isnull=True)
        elif actor_role in ("ADMIN", "STAFF", "FACULTY", "STUDENT"):
            qs = qs.filter(actor__role=actor_role)

        category = (params.get("category") or "").upper()
        if category == "ACCESS":
            qs = qs.filter(action__in=ACCESS_ACTIONS)
        elif category == "DATA":
            qs = qs.exclude(action__in=ACCESS_ACTIONS)

        tz = timezone.get_current_timezone()
        date_exact = (params.get("date") or "").strip()
        date_from = (params.get("date_from") or "").strip()
        date_to = (params.get("date_to") or "").strip()
        for bound_mode, raw_val in (("exact", date_exact), ("from", date_from), ("to", date_to)):
            if not raw_val:
                continue
            try:
                parsed = datetime.strptime(raw_val, "%Y-%m-%d").date()
            except ValueError:
                continue
            start_dt = timezone.make_aware(datetime.combine(parsed, time.min), tz)
            end_dt = timezone.make_aware(datetime.combine(parsed + timedelta(days=1), time.min), tz)
            if bound_mode == "exact":
                qs = qs.filter(created_at__gte=start_dt, created_at__lt=end_dt)
            elif bound_mode == "from":
                qs = qs.filter(created_at__gte=start_dt)
            elif bound_mode == "to":
                qs = qs.filter(created_at__lt=end_dt)
        return qs


class PasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_reset"

    def post(self, request):
        identifier = str(request.data.get("identifier") or request.data.get("email") or "").strip()
        if not identifier:
            return Response({"detail": "Enter your username or registered email address."}, status=status.HTTP_400_BAD_REQUEST)
        matched = list(
            User.objects.filter(Q(username__iexact=identifier) | Q(email__iexact=identifier), is_active=True)[:3]
        )
        origin = request.META.get("HTTP_ORIGIN") or request.build_absolute_uri("/").rstrip("/")
        for account in matched:
            if not account.email:
                continue
            uid = urlsafe_base64_encode(force_bytes(account.pk))
            token = default_token_generator.make_token(account)
            reset_url = f"{origin}/?reset_uid={uid}&reset_token={token}"
            send_mail(
                subject="MIT-ERP Password Reset",
                message=(
                    f"Hello {account.first_name or account.username},\n\n"
                    f"Use this link to reset your MIT-ERP password (valid for 1 hour):\n{reset_url}\n\n"
                    f"Or enter these verification details in the app:\nUID: {uid}\nToken: {token}\n"
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[account.email],
                fail_silently=True,
            )
            record_audit_log(
                actor=account,
                action="PASSWORD_RESET_REQUEST",
                object_type="Auth",
                object_id=str(account.pk),
                summary=f"Requested password reset for {account.username}",
                category="ACCESS",
                request=request,
            )
        return Response({"detail": "If an active account matches those details, password reset instructions have been sent."})


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_reset"

    def post(self, request):
        uid = str(request.data.get("uid", "") or "").strip()
        token = str(request.data.get("token", "") or "").strip()
        new_password = str(request.data.get("new_password", "") or "")
        confirm_password = str(request.data.get("confirm_password", "") or "")
        if not (uid and token):
            return Response({"detail": "Reset link or verification code is invalid."}, status=status.HTTP_400_BAD_REQUEST)
        if not new_password:
            return Response({"new_password": ["Enter a new password."]}, status=status.HTTP_400_BAD_REQUEST)
        if new_password != confirm_password:
            return Response({"confirm_password": ["Passwords do not match."]}, status=status.HTTP_400_BAD_REQUEST)
        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.filter(pk=user_id, is_active=True).first()
        except Exception:
            user = None
        if not user or not default_token_generator.check_token(user, token):
            return Response({"detail": "Reset link is invalid or has expired."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(new_password, user)
        except ValidationError as error:
            return Response({"new_password": error.messages}, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(new_password)
        user.save(update_fields=["password"])
        record_audit_log(
            actor=user,
            action="PASSWORD_RESET_CONFIRM",
            object_type="Auth",
            object_id=str(user.pk),
            summary=f"Completed password reset ({user.username})",
            category="ACCESS",
            request=request,
        )
        return Response({"detail": "Password reset successfully. You can now sign in with your new password."})


class SyllabusTopicViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    queryset = SyllabusTopic.objects.select_related("course").order_by("course_id", "position", "id")
    serializer_class = SyllabusTopicSerializer
    permission_classes = [permissions.IsAuthenticated, AdminOrReadOnly]
    filterset_fields = ["course"]
    search_fields = ["title", "course__name"]


class SyllabusProgressViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class = SyllabusProgressSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["batch", "topic", "completed"]

    def get_queryset(self):
        qs = SyllabusProgress.objects.select_related("topic", "batch", "updated_by").order_by("topic__position", "id")
        if self.request.user.role == "FACULTY":
            return qs.filter(batch__faculty__user=self.request.user).distinct()
        if self.request.user.role == "STUDENT":
            return qs.filter(batch__module_enrollments__enrollment__student__user=self.request.user).distinct()
        return qs

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.method not in permissions.SAFE_METHODS and request.user.role not in (*MANAGER_ROLES, "FACULTY"):
            raise PermissionDenied("Only admins, managing staff, or assigned faculty can update syllabus progress.")

    def _assert_batch_access(self, batch):
        if self.request.user.role == "FACULTY" and not batch.faculty.filter(user=self.request.user).exists():
            raise PermissionDenied("You can only update syllabus progress for your assigned batches.")

    def perform_create(self, serializer):
        self._assert_batch_access(serializer.validated_data["batch"])
        completed = bool(serializer.validated_data.get("completed", False))
        instance = serializer.save(
            updated_by=self.request.user,
            completed_at=timezone.now() if completed else None,
        )
        self._audit_create(instance)

    def perform_update(self, serializer):
        self._assert_batch_access(serializer.validated_data.get("batch", serializer.instance.batch))
        before = snapshot_instance(serializer.instance)
        completed = bool(serializer.validated_data.get("completed", serializer.instance.completed))
        instance = serializer.save(
            updated_by=self.request.user,
            completed_at=timezone.now() if completed else None,
        )
        self._audit_update(before, instance)


class FacultyTaskViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class = FacultyTaskSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["faculty", "batch", "status"]
    search_fields = ["title", "details", "faculty__name"]

    def get_queryset(self):
        qs = FacultyTask.objects.select_related("faculty", "batch").order_by("-updated_at", "-id")
        if self.request.user.role == "FACULTY":
            return qs.filter(faculty__user=self.request.user)
        if self.request.user.role == "STUDENT":
            return qs.none()
        return qs

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.user.role == "STUDENT":
            raise PermissionDenied("Students cannot access faculty tasks.")
        if request.method in ("POST", "DELETE") and request.user.role not in MANAGER_ROLES:
            raise PermissionDenied("Only admins or managing staff can assign or delete faculty tasks.")

    def perform_create(self, serializer):
        task = serializer.save()
        self._audit_create(task)
        notify_faculty_task(task)

    def perform_update(self, serializer):
        if self.request.user.role == "FACULTY":
            if serializer.instance.faculty.user_id != self.request.user.id:
                raise PermissionDenied("You can only update your own assigned tasks.")
            allowed = {"status"}
            if set(serializer.validated_data.keys()) - allowed:
                raise PermissionDenied("Faculty can only update task completion status.")
        before = snapshot_instance(serializer.instance)
        task = serializer.save()
        self._audit_update(before, task)


class FacultyReportViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class = FacultyReportSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["faculty", "batch", "status"]
    search_fields = ["details", "admin_remarks", "faculty__name"]

    def get_queryset(self):
        qs = FacultyReport.objects.select_related("faculty", "batch").order_by("-period_end", "-id")
        if self.request.user.role == "FACULTY":
            return qs.filter(faculty__user=self.request.user)
        if self.request.user.role == "STUDENT":
            return qs.none()
        return qs

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.user.role == "STUDENT":
            raise PermissionDenied("Students cannot access faculty reports.")

    def perform_create(self, serializer):
        if self.request.user.role == "FACULTY":
            fac = Faculty.objects.filter(user=self.request.user).first()
            if not fac:
                raise PermissionDenied("No faculty profile linked to this account.")
            rep_status = serializer.validated_data.get("status", "DRAFT")
            if rep_status not in ("DRAFT", "SUBMITTED"):
                rep_status = "SUBMITTED"
            rep = serializer.save(
                faculty=fac,
                status=rep_status,
                submitted_at=timezone.now() if rep_status == "SUBMITTED" else None,
                admin_remarks="",
            )
        else:
            rep = serializer.save(
                submitted_at=timezone.now() if serializer.validated_data.get("status") in ("SUBMITTED", "REVIEWED") else None,
            )
        self._audit_create(rep)

    def perform_update(self, serializer):
        if self.request.user.role == "FACULTY":
            if serializer.instance.faculty.user_id != self.request.user.id:
                raise PermissionDenied("You can only update your own reports.")
            if serializer.instance.status == "REVIEWED":
                raise PermissionDenied("Reviewed reports cannot be modified.")
            serializer.validated_data.pop("admin_remarks", None)
            if serializer.validated_data.get("status") == "REVIEWED":
                serializer.validated_data["status"] = "SUBMITTED"
        before = snapshot_instance(serializer.instance)
        rep = serializer.save()
        if rep.status in ("SUBMITTED", "REVIEWED") and not rep.submitted_at:
            rep.submitted_at = timezone.now()
            rep.save(update_fields=["submitted_at"])
        self._audit_update(before, rep)


class StatusHistoryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = StatusHistorySerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["student", "enrollment"]

    def get_queryset(self):
        qs = StatusHistory.objects.select_related("student", "enrollment", "changed_by").order_by("-changed_at", "-id")
        if self.request.user.role in MANAGER_ROLES:
            return qs
        if self.request.user.role == "STUDENT":
            return qs.filter(Q(student__user=self.request.user) | Q(enrollment__student__user=self.request.user))
        return qs.none()


class AnnouncementViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class = AnnouncementSerializer
    permission_classes = [permissions.IsAuthenticated, AdminOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_fields = ["kind", "audience", "is_pinned", "is_active"]
    search_fields = ["title", "message"]

    def get_queryset(self):
        qs = Announcement.objects.select_related("batch", "created_by").order_by("-is_pinned", "-created_at", "-id")
        user = self.request.user
        if user.role in MANAGER_ROLES:
            return qs
        qs = qs.filter(is_active=True)
        if user.role == "FACULTY":
            batch_ids = Batch.objects.filter(faculty__user=user).values_list("id", flat=True)
            return qs.filter(Q(audience__in=["ALL", "FACULTY"]) | Q(audience="BATCH", batch_id__in=batch_ids))
        if user.role == "STUDENT":
            batch_ids = EnrollmentModule.objects.filter(enrollment__student__user=user, batch__isnull=False).values_list("batch_id", flat=True)
            return qs.filter(Q(audience__in=["ALL", "STUDENTS"]) | Q(audience="BATCH", batch_id__in=batch_ids))
        return qs.none()

    def _validated_banner(self):
        banner = self.request.FILES.get("banner")
        if not banner:
            return None, None
        banner_ext, img_err = _detect_uploaded_image_extension(banner)
        if img_err:
            raise DrfValidationError({"banner": [img_err]})
        return banner, banner_ext

    def perform_create(self, serializer):
        banner, banner_ext = self._validated_banner()
        ann = serializer.save(created_by=self.request.user)
        if banner:
            ann.banner.save(f"{uuid.uuid4().hex}{banner_ext}", banner, save=True)
        self._audit_create(ann)
        notify_announcement(ann)

    def perform_update(self, serializer):
        was_active = serializer.instance.is_active
        before = snapshot_instance(serializer.instance)
        old_banner_name = serializer.instance.banner.name if serializer.instance.banner else ""
        old_storage = serializer.instance.banner.storage if old_banner_name else None
        banner, banner_ext = self._validated_banner()
        clear_banner = str(self.request.data.get("clear_banner", "")).lower() == "true"
        ann = serializer.save()
        if banner:
            ann.banner.save(f"{uuid.uuid4().hex}{banner_ext}", banner, save=True)
            if old_banner_name and old_banner_name != ann.banner.name:
                old_storage.delete(old_banner_name)
        elif clear_banner and ann.banner:
            ann.banner.delete(save=True)
        self._audit_update(before, ann)
        if not was_active and ann.is_active:
            notify_announcement(ann)

    def perform_destroy(self, instance):
        old_name = instance.banner.name if instance.banner else ""
        old_storage = instance.banner.storage if old_name else None
        super().perform_destroy(instance)
        if old_name and old_storage:
            old_storage.delete(old_name)


class EnquiryViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class = EnquirySerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["status", "department", "course"]
    search_fields = ["name", "phone", "email", "source", "notes"]

    def get_queryset(self):
        if self.request.user.role not in MANAGER_ROLES:
            return Enquiry.objects.none()
        return Enquiry.objects.select_related("department", "course", "converted_student", "assigned_to").order_by("-created_at", "-id")

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.user.role not in MANAGER_ROLES:
            raise PermissionDenied("Only admins or managing staff can access student enquiries.")

    def perform_create(self, serializer):
        enq = serializer.save(created_by=self.request.user)
        self._audit_create(enq)

    @action(detail=True, methods=["post"], url_path="convert")
    def convert(self, request, pk=None):
        enq = self.get_object()
        student_id = request.data.get("student_id")
        student = Student.objects.filter(pk=student_id).first() if student_id else None
        prev = enq.status
        enq.status = Enquiry.Status.CONVERTED
        if student:
            enq.converted_student = student
        enq.save(update_fields=["status", "converted_student", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="ENQUIRY_CONVERTED",
            object_type="Enquiry",
            object_id=str(enq.pk),
            summary=f"Converted enquiry '{enq.name}' ({prev} -> CONVERTED)",
            category="DATA",
            request=request,
            details={"student_id": student.id if student else None},
        )
        return Response(self.get_serializer(enq).data)


class AssessmentViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class = AssessmentSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["course", "module", "batch", "kind"]
    search_fields = ["title", "course__name"]

    def get_queryset(self):
        qs = Assessment.objects.select_related("course", "module", "batch").prefetch_related("scores").order_by("-held_on", "-id")
        user = self.request.user
        if user.role in MANAGER_ROLES:
            return qs
        if user.role == "FACULTY":
            return qs.filter(Q(batch__faculty__user=user) | Q(created_by=user)).distinct()
        if user.role == "STUDENT":
            return qs.filter(
                Q(course__enrollments__student__user=user)
                | Q(batch__module_enrollments__enrollment__student__user=user)
            ).distinct()
        return qs.none()

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.method not in permissions.SAFE_METHODS and request.user.role not in (*MANAGER_ROLES, "FACULTY"):
            raise PermissionDenied("Only admins, managing staff, or faculty can manage assessments.")

    def perform_create(self, serializer):
        batch = serializer.validated_data.get("batch")
        if self.request.user.role == "FACULTY" and batch and not batch.faculty.filter(user=self.request.user).exists():
            raise PermissionDenied("You can only create assessments for your assigned batches.")
        item = serializer.save(created_by=self.request.user)
        self._audit_create(item)


class AssessmentScoreViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class = AssessmentScoreSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["assessment", "student"]

    def get_queryset(self):
        qs = AssessmentScore.objects.select_related("assessment__course", "student").order_by("-graded_at", "-id")
        user = self.request.user
        if user.role in MANAGER_ROLES:
            return qs
        if user.role == "FACULTY":
            return qs.filter(Q(assessment__batch__faculty__user=user) | Q(assessment__created_by=user)).distinct()
        if user.role == "STUDENT":
            return qs.filter(student__user=user)
        return qs.none()

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.method not in permissions.SAFE_METHODS and request.user.role not in (*MANAGER_ROLES, "FACULTY"):
            raise PermissionDenied("Only admins, managing staff, or faculty can enter assessment scores.")

    def perform_create(self, serializer):
        item = serializer.save(graded_by=self.request.user)
        self._audit_create(item)

    def perform_update(self, serializer):
        before = snapshot_instance(serializer.instance)
        item = serializer.save(graded_by=self.request.user)
        self._audit_update(before, item)


class LeaveRequestViewSet(IdempotencyMixin, AuditLogMixin, viewsets.ModelViewSet):
    serializer_class = LeaveRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["status", "student", "faculty", "batch"]
    search_fields = ["reason", "requester__username", "student__name", "faculty__name"]

    def get_queryset(self):
        qs = LeaveRequest.objects.select_related("requester", "student", "faculty", "batch", "reviewed_by").order_by("-created_at", "-id")
        user = self.request.user
        if user.role in MANAGER_ROLES:
            return qs
        if user.role == "FACULTY":
            return qs.filter(Q(requester=user) | Q(batch__faculty__user=user)).distinct()
        if user.role == "STUDENT":
            return qs.filter(requester=user)
        return qs.none()

    def perform_create(self, serializer):
        user = self.request.user
        student = Student.objects.filter(user=user).first() if user.role == "STUDENT" else None
        faculty = Faculty.objects.filter(user=user).first() if user.role == "FACULTY" else None
        item = serializer.save(requester=user, student=student, faculty=faculty, status=LeaveRequest.Status.PENDING)
        self._audit_create(item)
        notify_leave_submitted(item)

    @action(detail=True, methods=["post"], url_path="review")
    def review(self, request, pk=None):
        leave = self.get_object()
        if request.user.role not in (*MANAGER_ROLES, "FACULTY"):
            raise PermissionDenied("Only admins, managing staff, or faculty can review leave requests.")
        if request.user.role == "FACULTY":
            if leave.requester_id == request.user.id:
                raise PermissionDenied("You cannot review your own leave request.")
            if not (leave.batch_id and leave.batch.faculty.filter(user=request.user).exists()):
                raise PermissionDenied("Faculty can only review student leave requests in their own batches.")
        decision = str(request.data.get("status", "") or "").upper()
        if decision not in (LeaveRequest.Status.APPROVED, LeaveRequest.Status.REJECTED):
            return Response({"status": "Choose APPROVED or REJECTED."}, status=status.HTTP_400_BAD_REQUEST)
        notes = str(request.data.get("review_notes", "") or "").strip()
        with transaction.atomic():
            leave.status = decision
            leave.review_notes = notes[:400]
            leave.reviewed_by = request.user
            leave.reviewed_at = timezone.now()
            leave.save(update_fields=["status", "review_notes", "reviewed_by", "reviewed_at"])
            if decision == LeaveRequest.Status.APPROVED and leave.student_id:
                att_qs = Attendance.objects.filter(
                    Q(enrollment__student_id=leave.student_id) | Q(enrollment_module__enrollment__student_id=leave.student_id),
                    session__date__gte=leave.start_date,
                    session__date__lte=leave.end_date,
                )
                if leave.batch_id:
                    att_qs = att_qs.filter(session__batch_id=leave.batch_id)
                att_qs.update(status=Attendance.Status.LEAVE, marked_by=request.user, marked_at=timezone.now())
                bump_cache("attendance")
        record_audit_log(
            actor=request.user,
            action="LEAVE_REVIEWED",
            object_type="LeaveRequest",
            object_id=str(leave.pk),
            summary=f"{decision} leave request #{leave.pk}",
            category="DATA",
            request=request,
            details={"decision": decision, "review_notes": notes},
        )
        notify_leave_reviewed(leave)
        return Response(self.get_serializer(leave).data)


class PushConfigView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        enabled = is_push_configured()
        return Response(
            {
                "enabled": enabled,
                "public_key": settings.VAPID_PUBLIC_KEY if enabled else "",
                "subscribed_count": PushSubscription.objects.filter(user=request.user, is_active=True).count(),
            }
        )


class PushSubscribeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not is_push_configured():
            return Response({"detail": "Web Push is not configured on the server."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        endpoint = str(request.data.get("endpoint", "") or "").strip()
        keys = request.data.get("keys") or {}
        p256dh = str((keys.get("p256dh") if isinstance(keys, dict) else "") or "").strip()
        auth = str((keys.get("auth") if isinstance(keys, dict) else "") or "").strip()
        if not endpoint.startswith(("https://", "http://localhost", "http://127.0.0.1")) or len(endpoint) > 2000:
            return Response({"endpoint": "A valid push subscription endpoint URL is required."}, status=status.HTTP_400_BAD_REQUEST)
        if not p256dh or not auth:
            return Response({"keys": "Push encryption keys (p256dh and auth) are required."}, status=status.HTTP_400_BAD_REQUEST)
        endpoint_hash = PushSubscription.hash_endpoint(endpoint)
        ua = str(request.META.get("HTTP_USER_AGENT", "") or "")[:250]
        sub, _created = PushSubscription.objects.update_or_create(
            endpoint_hash=endpoint_hash,
            defaults={
                "user": request.user,
                "endpoint": endpoint,
                "p256dh": p256dh,
                "auth": auth,
                "user_agent": ua,
                "is_active": True,
            },
        )
        return Response({"status": "subscribed", "id": sub.id}, status=status.HTTP_201_CREATED if _created else status.HTTP_200_OK)


class PushUnsubscribeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        endpoint = str(request.data.get("endpoint", "") or "").strip()
        qs = PushSubscription.objects.filter(user=request.user, is_active=True)
        if endpoint:
            qs = qs.filter(endpoint_hash=PushSubscription.hash_endpoint(endpoint))
        updated = qs.update(is_active=False)
        return Response({"status": "unsubscribed", "count": updated})
