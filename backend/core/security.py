import hashlib
import logging
from functools import wraps

from django.conf import settings
from django.core.cache import cache
from django.http import HttpResponse

from .audit import record_audit_log

logger = logging.getLogger(__name__)


def _short_hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8", errors="ignore")).hexdigest()[:24]


def _client_ip(request) -> str:
    forwarded = (request.META.get("HTTP_X_FORWARDED_FOR") or "").split(",")[0].strip()
    remote = (request.META.get("REMOTE_ADDR") or "").strip()
    if forwarded and remote:
        return f"{remote}:{forwarded}"
    return remote or forwarded or "unknown"


def _bump_counter(key: str, timeout: int) -> int:
    cache.add(key, 0, timeout=timeout)
    try:
        return cache.incr(key)
    except ValueError:
        cache.set(key, 1, timeout=timeout)
        return 1


def install_admin_security(admin_site) -> None:
    """Wrap Django Admin's login view with a cache-backed brute-force lockout."""
    original_login = admin_site.login
    if getattr(original_login, "_mit_protected", False):
        return

    @wraps(original_login)
    def rate_limited_login(request, extra_context=None):
        if request.method == "POST":
            max_attempts = max(1, int(getattr(settings, "ADMIN_LOGIN_MAX_ATTEMPTS", 5)))
            lockout_seconds = max(30, int(getattr(settings, "ADMIN_LOGIN_LOCKOUT_SECONDS", 900)))
            username = (request.POST.get("username") or "").strip().lower()
            ip_key = f"mit:admin_login:ip:{_short_hash(_client_ip(request))}"
            user_key = f"mit:admin_login:user:{_short_hash(username)}" if username else ""

            ip_hits = int(cache.get(ip_key) or 0)
            user_hits = int(cache.get(user_key) or 0) if user_key else 0
            if ip_hits >= max_attempts or user_hits >= max_attempts:
                logger.warning(
                    "Blocked Django admin login brute-force attempt (ip_hits=%s user_hits=%s)",
                    ip_hits,
                    user_hits,
                )
                record_audit_log(
                    actor=None,
                    action="ADMIN_LOGIN_BLOCKED",
                    object_type="DjangoAdmin",
                    object_id=username or "",
                    summary=f"Blocked Django Admin brute-force attempt for '{username or 'unknown'}'",
                    category="ACCESS",
                    request=request,
                    details={"attempted_username": username, "ip_hits": ip_hits, "user_hits": user_hits},
                )
                response = HttpResponse(
                    "Too many failed admin login attempts. Please try again later.",
                    status=429,
                    content_type="text/plain",
                )
                response["Retry-After"] = str(lockout_seconds)
                return response

            response = original_login(request, extra_context)
            user = getattr(request, "user", None)
            if user is not None and user.is_authenticated and user.is_staff and response.status_code in (302, 303):
                cache.delete(ip_key)
                if user_key:
                    cache.delete(user_key)
                record_audit_log(
                    actor=user,
                    action="ADMIN_LOGIN_SUCCESS",
                    object_type="DjangoAdmin",
                    object_id=str(user.pk),
                    summary=f"Signed in to Django Admin as {user.username}",
                    category="ACCESS",
                    request=request,
                )
            else:
                _bump_counter(ip_key, lockout_seconds)
                if user_key:
                    _bump_counter(user_key, lockout_seconds)
                record_audit_log(
                    actor=None,
                    action="ADMIN_LOGIN_FAILED",
                    object_type="DjangoAdmin",
                    object_id=username or "",
                    summary=f"Failed Django Admin login for '{username or 'unknown'}'",
                    category="ACCESS",
                    request=request,
                    details={"attempted_username": username},
                )
            return response

        return original_login(request, extra_context)

    rate_limited_login._mit_protected = True
    admin_site.login = rate_limited_login
