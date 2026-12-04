from datetime import date, datetime, time
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from rest_framework import status
from rest_framework.exceptions import PermissionDenied as DrfPermissionDenied
from rest_framework.views import exception_handler as drf_default_exception_handler

from .models import AuditLog

ACCESS_ACTIONS = frozenset({
    "LOGIN_SUCCESS",
    "LOGIN_FAILED",
    "LOGOUT",
    "TOKEN_ISSUED",
    "ACCESS_DENIED",
    "ADMIN_LOGIN_SUCCESS",
    "ADMIN_LOGIN_FAILED",
    "ADMIN_LOGIN_BLOCKED",
    "REPORT_VIEWED",
    "CREDENTIAL_RESET",
    "CREDENTIAL_UPDATE",
    "PASSWORD_RESET_REQUEST",
    "PASSWORD_RESET_CONFIRM",
})

SENSITIVE_KEYS = frozenset({
    "password",
    "current_password",
    "new_password",
    "confirm_password",
    "account_password",
    "token",
    "access",
    "refresh",
    "secret",
})


def client_ip_from_request(request):
    if not request or not hasattr(request, "META"):
        return ""
    forwarded = (request.META.get("HTTP_X_FORWARDED_FOR") or "").split(",")[0].strip()
    remote = (request.META.get("REMOTE_ADDR") or "").strip()
    if forwarded and remote and forwarded != remote:
        return f"{forwarded} ({remote})"
    return forwarded or remote or ""


def sanitize_value(value, depth=0):
    if depth > 3:
        return str(value)
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, Decimal):
        return f"{value:.2f}"
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, dict):
        cleaned = {}
        for k, v in value.items():
            key = str(k)
            if key.lower() in SENSITIVE_KEYS:
                cleaned[key] = "***"
            else:
                cleaned[key] = sanitize_value(v, depth + 1)
        return cleaned
    if isinstance(value, (list, tuple, set)):
        return [sanitize_value(item, depth + 1) for item in list(value)[:30]]
    return str(value)[:240]


def describe_actor(actor):
    if not actor or not getattr(actor, "is_authenticated", False):
        return {
            "actor_role": "SYSTEM",
            "actor_name": "Guest / System",
            "actor_username": "",
        }
    role = (getattr(actor, "role", None) or ("ADMIN" if getattr(actor, "is_staff", False) else "SYSTEM")).upper()
    student = getattr(actor, "student_profile", None)
    faculty = getattr(actor, "faculty_profile", None)
    staff = getattr(actor, "staff_profile", None)
    profile = student or faculty or staff
    full_name = f"{getattr(actor, 'first_name', '')} {getattr(actor, 'last_name', '')}".strip()
    name = (getattr(profile, "name", "") if profile else "") or full_name or getattr(actor, "username", "") or "User"
    return {
        "actor_role": role,
        "actor_name": name,
        "actor_username": getattr(actor, "username", "") or "",
    }


def record_audit_log(
    *,
    actor=None,
    action,
    object_type,
    object_id="",
    summary="",
    category=None,
    request=None,
    details=None,
):
    auth_actor = actor if (actor and getattr(actor, "is_authenticated", False) and getattr(actor, "pk", None)) else None
    actor_meta = describe_actor(auth_actor)
    resolved_action = str(action or "EVENT").upper()[:80]
    resolved_category = category or ("ACCESS" if resolved_action in ACCESS_ACTIONS else "DATA")
    payload = {
        "category": resolved_category,
        "summary": str(summary or f"{resolved_action} {object_type}")[:300],
        **actor_meta,
    }
    ip = client_ip_from_request(request)
    if ip:
        payload["ip"] = ip[:80]
    if request is not None:
        payload["method"] = getattr(request, "method", "") or ""
        payload["path"] = (getattr(request, "path", "") or "")[:180]
    if isinstance(details, dict):
        for k, v in sanitize_value(details).items():
            if k not in payload:
                payload[k] = v
    try:
        return AuditLog.objects.create(
            actor=auth_actor,
            action=resolved_action,
            object_type=str(object_type or "Record")[:120],
            object_id=str(object_id or "")[:80],
            description=payload,
        )
    except Exception:
        return None


def snapshot_instance(instance):
    if instance is None or not getattr(instance, "pk", None):
        return {}
    snap = {}
    for field in instance._meta.concrete_fields:
        if field.attname == "password":
            continue
        snap[field.name] = sanitize_value(getattr(instance, field.attname, None))
    return snap


def compute_instance_diff(before, after_instance):
    after = snapshot_instance(after_instance)
    diff = {}
    for key, after_val in after.items():
        if key in ("created_at", "marked_at", "updated_at"):
            continue
        before_val = before.get(key)
        if before_val != after_val:
            diff[key] = {"from": before_val, "to": after_val}
    return diff


def summarize_instance_label(instance):
    if instance is None:
        return "Record"
    for attr in ("name", "title", "topic", "admission_number", "username"):
        val = getattr(instance, attr, None)
        if val:
            return str(val)[:120]
    if hasattr(instance, "enrollment_id") and hasattr(instance, "total_fee"):
        student_name = getattr(getattr(getattr(instance, "enrollment", None), "student", None), "name", None)
        course_name = getattr(getattr(getattr(instance, "enrollment", None), "course", None), "name", None)
        if student_name or course_name:
            return f"{student_name or 'Student'} - {course_name or 'Fee'}"[:120]
    if hasattr(instance, "fee_record_id") and hasattr(instance, "amount"):
        return f"₹{instance.amount} ({getattr(instance, 'method', '')})"[:120]
    if hasattr(instance, "session_id") and hasattr(instance, "status"):
        stu_name = ""
        if getattr(instance, "enrollment_module_id", None) and instance.enrollment_module.enrollment_id:
            stu_name = instance.enrollment_module.enrollment.student.name
        elif getattr(instance, "enrollment_id", None) and instance.enrollment.student_id:
            stu_name = instance.enrollment.student.name
        return f"{stu_name or 'Student'} -> {instance.status}"[:120]
    if hasattr(instance, "student_id") and hasattr(instance, "course_id"):
        return f"{getattr(instance.student, 'name', 'Student')} - {getattr(instance.course, 'name', 'Course')}"[:120]
    return f"{instance.__class__.__name__} #{instance.pk}"


def drf_audit_exception_handler(exc, context):
    response = drf_default_exception_handler(exc, context)
    if response is not None and response.status_code == status.HTTP_403_FORBIDDEN:
        request = context.get("request")
        view = context.get("view")
        user = getattr(request, "user", None)
        if request is not None and isinstance(exc, (DrfPermissionDenied, DjangoPermissionDenied)):
            detail = ""
            if isinstance(response.data, dict):
                detail = str(response.data.get("detail") or "")
            obj_type = getattr(getattr(getattr(view, "queryset", None), "model", None), "__name__", None) or view.__class__.__name__
            record_audit_log(
                actor=user,
                action="ACCESS_DENIED",
                object_type=obj_type,
                object_id=str(getattr(view, "kwargs", {}).get("pk", "")),
                summary=f"Blocked {request.method} access to {request.path}" + (f": {detail}" if detail else ""),
                category="ACCESS",
                request=request,
                details={"status_code": response.status_code, "reason": detail},
            )
    return response
