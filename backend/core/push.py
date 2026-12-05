import json
import logging
import sys
import threading

from django.conf import settings
from django.db import close_old_connections
from django.db.models import Q

from .models import Batch, EnrollmentModule, PushSubscription, User

logger = logging.getLogger(__name__)


def is_push_configured():
    return bool(getattr(settings, "VAPID_PUBLIC_KEY", "") and getattr(settings, "VAPID_PRIVATE_KEY", ""))


def get_vapid_claims():
    subject = getattr(settings, "VAPID_ADMIN_EMAIL", "") or "mailto:no-reply@milestone.ac.in"
    if not subject.startswith(("mailto:", "https://")):
        subject = f"mailto:{subject}"
    return {"sub": subject}


def _send_single_push(subscription_info, payload_json):
    from pywebpush import webpush

    webpush(
        subscription_info={
            "endpoint": subscription_info["endpoint"],
            "keys": {
                "p256dh": subscription_info["p256dh"],
                "auth": subscription_info["auth"],
            },
        },
        data=payload_json,
        vapid_private_key=settings.VAPID_PRIVATE_KEY,
        vapid_claims=get_vapid_claims(),
        ttl=86400,
        timeout=10,
    )


def _deliver_batch(subscriptions, payload, cleanup_connections=False):
    from pywebpush import WebPushException

    payload_json = json.dumps(payload)
    gone_ids = []
    for sub in subscriptions:
        try:
            _send_single_push(sub, payload_json)
        except WebPushException as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                gone_ids.append(sub["id"])
            else:
                logger.warning("WebPush delivery failed for sub %s (status=%s): %s", sub["id"], status_code, exc)
        except Exception as exc:
            logger.warning("WebPush unexpected error for sub %s: %s", sub["id"], exc)

    if gone_ids:
        try:
            if cleanup_connections:
                close_old_connections()
            PushSubscription.objects.filter(id__in=gone_ids).update(is_active=False)
        except Exception:
            pass
        finally:
            if cleanup_connections:
                close_old_connections()


def dispatch_push_to_users(user_ids, *, title, body, url="/", tag="mit-erp-notice", async_send=None):
    """Send a Web Push payload to all active subscriptions of the target users without blocking request latency."""
    if not is_push_configured() or not user_ids:
        return 0
    clean_ids = {int(uid) for uid in user_ids if uid}
    if not clean_ids:
        return 0
    subscriptions = list(
        PushSubscription.objects.filter(user_id__in=clean_ids, is_active=True).values(
            "id", "endpoint", "p256dh", "auth"
        )
    )
    if not subscriptions:
        return 0

    payload = {
        "title": str(title or "MIT-ERP")[:120],
        "body": str(body or "")[:240],
        "url": str(url or "/"),
        "tag": str(tag or "mit-erp"),
        "icon": "/pwa-192x192.png",
        "badge": "/notification-badge.png",
    }

    if async_send is None:
        in_tests = "test" in sys.argv or getattr(settings, "TESTING", False)
        async_send = not in_tests

    if async_send:
        worker = threading.Thread(
            target=_deliver_batch,
            args=(subscriptions, payload, True),
            name="mit-erp-webpush",
            daemon=True,
        )
        worker.start()
    else:
        _deliver_batch(subscriptions, payload, cleanup_connections=False)
    return len(subscriptions)


def get_announcement_recipient_user_ids(announcement):
    """Resolve user IDs allowed to see `announcement` strictly matching AnnouncementViewSet role scoping."""
    if not announcement or not announcement.is_active:
        return set()
    audience = announcement.audience
    qs = User.objects.filter(is_active=True)
    if audience == "ALL":
        ids = set(qs.values_list("id", flat=True))
    elif audience == "STUDENTS":
        ids = set(qs.filter(role=User.Role.STUDENT).values_list("id", flat=True))
    elif audience == "FACULTY":
        ids = set(qs.filter(role=User.Role.FACULTY).values_list("id", flat=True))
    elif audience == "STAFF":
        ids = set(qs.filter(role__in=[User.Role.ADMIN, User.Role.STAFF]).values_list("id", flat=True))
    elif audience == "BATCH" and announcement.batch_id:
        student_uids = set(
            EnrollmentModule.objects.filter(
                batch_id=announcement.batch_id,
                enrollment__student__user__is_active=True,
            ).values_list("enrollment__student__user_id", flat=True)
        )
        faculty_uids = set(
            Batch.objects.filter(id=announcement.batch_id, faculty__user__is_active=True).values_list(
                "faculty__user_id", flat=True
            )
        )
        manager_uids = set(qs.filter(role__in=[User.Role.ADMIN, User.Role.STAFF]).values_list("id", flat=True))
        ids = student_uids | faculty_uids | manager_uids
    else:
        ids = set()

    if announcement.created_by_id:
        ids.discard(announcement.created_by_id)
    return {uid for uid in ids if uid}


def notify_announcement(announcement):
    user_ids = get_announcement_recipient_user_ids(announcement)
    return dispatch_push_to_users(
        user_ids,
        title=f"{announcement.get_kind_display()}: {announcement.title}",
        body=announcement.message,
        url="/?section=Notices+%26+Events",
        tag=f"mit-erp-ann-{announcement.id}",
    )


def notify_faculty_task(task):
    uid = getattr(getattr(task, "faculty", None), "user_id", None)
    if not uid:
        return 0
    return dispatch_push_to_users(
        {uid},
        title=f"Faculty Task: {task.title}",
        body=task.details or "A new operational task has been assigned to you.",
        url="/?section=Faculty&view=operations",
        tag=f"mit-erp-task-{task.id}",
    )


def notify_leave_submitted(leave):
    manager_ids = set(
        User.objects.filter(is_active=True, role__in=[User.Role.ADMIN, User.Role.STAFF]).values_list("id", flat=True)
    )
    if leave.student_id and leave.batch_id:
        manager_ids |= set(
            Batch.objects.filter(id=leave.batch_id, faculty__user__is_active=True).values_list(
                "faculty__user_id", flat=True
            )
        )
    manager_ids.discard(leave.requester_id)
    requester_name = (
        getattr(leave.student, "name", None)
        or getattr(leave.faculty, "name", None)
        or getattr(leave.requester, "username", "Member")
    )
    return dispatch_push_to_users(
        manager_ids,
        title=f"Leave Request: {requester_name}",
        body=f"{leave.start_date} to {leave.end_date} · {leave.reason}",
        url="/?section=Attendance&view=leave",
        tag=f"mit-erp-leave-new-{leave.id}",
    )


def notify_leave_reviewed(leave):
    if not leave.requester_id:
        return 0
    return dispatch_push_to_users(
        {leave.requester_id},
        title=f"Leave Request {leave.status.title()}",
        body=f"{leave.start_date} to {leave.end_date}" + (f" · {leave.review_notes}" if leave.review_notes else ""),
        url="/?section=Attendance&view=leave",
        tag=f"mit-erp-leave-{leave.id}",
    )
