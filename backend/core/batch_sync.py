from datetime import datetime, time, timedelta
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from .models import Attendance, Batch, ClassSession, Enrollment, EnrollmentModule, Faculty

WEEKDAY_MAP = {
    "mon": 0, "monday": 0,
    "tue": 1, "tuesday": 1,
    "wed": 2, "wednesday": 2,
    "thu": 3, "thursday": 3,
    "fri": 4, "friday": 4,
    "sat": 5, "saturday": 5,
    "sun": 6, "sunday": 6,
}


def session_window_bounds(session):
    tz = timezone.get_current_timezone()
    start_dt = timezone.make_aware(datetime.combine(session.date, session.starts_at), tz)
    end_dt = timezone.make_aware(datetime.combine(session.date, session.ends_at), tz)
    if end_dt < start_dt:
        end_dt += timedelta(days=1)
    return start_dt, end_dt


def student_edit_window_state(session, now=None):
    if not session:
        return "ENDED"
    current = timezone.localtime(now or timezone.now())
    start_dt, end_dt = session_window_bounds(session)
    if current < start_dt:
        return "UPCOMING"
    if current > end_dt:
        return "ENDED"
    return "ACTIVE"


def _sessions_overlap(start_a, end_a, start_b, end_b):
    if not (start_a and end_a and start_b and end_b):
        return False

    def to_range(start_t, end_t):
        start_m = start_t.hour * 60 + start_t.minute
        end_m = end_t.hour * 60 + end_t.minute
        if end_m <= start_m:
            end_m += 24 * 60
        return start_m, end_m

    sa, ea = to_range(start_a, end_a)
    sb, eb = to_range(start_b, end_b)
    return sa < eb and sb < ea


def get_available_alternate_faculty(session):
    if not session or not session.batch_id:
        return []
    regular_ids = set(session.batch.faculty.values_list("id", flat=True))
    busy_ids = set()
    same_day_sessions = (
        ClassSession.objects.filter(date=session.date)
        .exclude(pk=session.pk)
        .prefetch_related("batch__faculty")
    )
    for other in same_day_sessions:
        if not _sessions_overlap(session.starts_at, session.ends_at, other.starts_at, other.ends_at):
            continue
        if other.alternate_faculty_id:
            busy_ids.add(other.alternate_faculty_id)
        if other.faculty_status != ClassSession.FacultyStatus.ABSENT and other.batch_id:
            busy_ids.update(other.batch.faculty.values_list("id", flat=True))

    session_dept = ""
    if session.batch.course_id and session.batch.course.department_id:
        session_dept = session.batch.course.department.name

    candidates = list(Faculty.objects.filter(is_active=True).exclude(id__in=(regular_ids | busy_ids)))
    candidates.sort(key=lambda fac: (fac.department != session_dept, (fac.name or "").lower(), fac.id))
    return [
        {
            "id": fac.id,
            "name": fac.name,
            "department": fac.department or "General",
            "same_department": bool(session_dept and fac.department == session_dept),
        }
        for fac in candidates
    ]


def ensure_session_attendance_defaults(session, actor, now=None):
    if not session or not session.batch_id or not actor:
        return 0
    if student_edit_window_state(session, now=now) == "UPCOMING":
        return 0
    existing_ids = set(
        Attendance.objects.filter(session=session, enrollment_module_id__isnull=False)
        .values_list("enrollment_module_id", flat=True)
    )
    memberships = EnrollmentModule.objects.filter(
        batch_id=session.batch_id,
        enrollment__status=Enrollment.Status.ACTIVE,
    ).exclude(id__in=existing_ids)
    to_create = [
        Attendance(
            session=session,
            enrollment_module=membership,
            status=Attendance.Status.ABSENT,
            marked_by=actor,
        )
        for membership in memberships
    ]
    if to_create:
        Attendance.objects.bulk_create(to_create, ignore_conflicts=True)
    return len(to_create)


def _parse_time_value(raw):
    if isinstance(raw, time):
        return raw
    text = str(raw or "").strip()
    if not text:
        return None
    for fmt in ("%H:%M", "%H:%M:%S"):
        try:
            return datetime.strptime(text, fmt).time()
        except ValueError:
            continue
    return None


def _parse_schedule_slots(batch):
    slots = []
    for item in batch.schedule or []:
        if not isinstance(item, dict):
            continue
        start_t = _parse_time_value(item.get("starts_at"))
        end_t = _parse_time_value(item.get("ends_at"))
        if not start_t or not end_t:
            continue
        raw_days = item.get("days") or []
        days = {WEEKDAY_MAP[str(day).strip().lower()] for day in raw_days if str(day).strip().lower() in WEEKDAY_MAP}
        if not days and batch.start_date:
            days = {batch.start_date.weekday()}
        if days:
            slots.append((days, start_t, end_t))
    return slots


def _resolve_session_creator(batch, fallback_actor=None):
    for faculty in batch.faculty.all():
        if faculty.user_id:
            return faculty.user
    if fallback_actor and getattr(fallback_actor, "is_authenticated", False):
        return fallback_actor
    User = get_user_model()
    return (
        User.objects.filter(is_active=True, role=User.Role.ADMIN).order_by("id").first()
        or User.objects.order_by("id").first()
    )


def _sync_locked_batch(batch_id, now_local, fallback_actor=None):
    batch = (
        Batch.objects.select_for_update()
        .select_related("course", "module")
        .prefetch_related("faculty__user")
        .filter(pk=batch_id)
        .first()
    )
    if not batch or batch.status in (Batch.Status.COMPLETED, Batch.Status.CANCELLED):
        return 0, False

    today_local = now_local.date()
    end_bound = min(today_local, batch.end_date) if batch.end_date else today_local
    slots = _parse_schedule_slots(batch)
    created_count = 0

    if slots and batch.start_date and batch.start_date <= end_bound:
        creator = _resolve_session_creator(batch, fallback_actor)
        if creator:
            session_count = ClassSession.objects.filter(batch=batch).count()
            day = batch.start_date
            while day <= end_bound:
                day_slots = [slot for slot in slots if day.weekday() in slot[0]]
                single_slot_day = len(day_slots) == 1
                for _, start_t, end_t in day_slots:
                    start_dt = timezone.make_aware(datetime.combine(day, start_t), now_local.tzinfo)
                    if now_local < start_dt:
                        continue
                    exists = (
                        ClassSession.objects.filter(batch=batch, date=day).exists()
                        if single_slot_day
                        else ClassSession.objects.filter(batch=batch, date=day, starts_at=start_t).exists()
                    )
                    if exists:
                        continue
                    session_count += 1
                    topic = f"Session {session_count} - {batch.name}"[:250]
                    session = ClassSession.objects.create(
                        batch=batch,
                        date=day,
                        starts_at=start_t,
                        ends_at=end_t,
                        topic=topic,
                        created_by=creator,
                    )
                    ensure_session_attendance_defaults(session, creator, now=now_local)
                    created_count += 1
                day += timedelta(days=1)

    if batch.start_date and batch.start_date <= end_bound:
        creator = _resolve_session_creator(batch, fallback_actor)
        if creator:
            for existing_ses in ClassSession.objects.filter(batch=batch, date__lte=end_bound):
                if student_edit_window_state(existing_ses, now=now_local) != "UPCOMING":
                    ensure_session_attendance_defaults(existing_ses, creator, now=now_local)

    marked_overdue = False
    if (
        batch.end_date is not None
        and today_local > batch.end_date
        and batch.status in (Batch.Status.PLANNED, Batch.Status.ACTIVE)
    ):
        batch.status = Batch.Status.CROSSES_VALIDATION
        batch.save(update_fields=["status"])
        marked_overdue = True

    return created_count, marked_overdue


def sync_due_batches(now=None, actor=None, batch_id=None, force=False):
    now_local = timezone.localtime(now or timezone.now())
    minute_key = now_local.strftime("%Y-%m-%d:%H:%M")

    if batch_id is None and now is None and not force:
        if cache.get("mit_batch_sync_minute") == minute_key:
            return {"sessions_created": 0, "batches_overdue": 0}

    eligible_statuses = (
        Batch.Status.PLANNED,
        Batch.Status.ACTIVE,
        Batch.Status.CROSSES_VALIDATION,
    )
    query = Batch.objects.filter(status__in=eligible_statuses)
    if batch_id is not None:
        query = query.filter(pk=batch_id)
    batch_ids = list(query.values_list("id", flat=True))

    total_created = 0
    total_overdue = 0
    for bid in batch_ids:
        with transaction.atomic():
            created_count, marked_overdue = _sync_locked_batch(bid, now_local, fallback_actor=actor)
            total_created += created_count
            if marked_overdue:
                total_overdue += 1

    if total_created:
        cache.set("ver:attendance", int(cache.get("ver:attendance", 1)) + 1, None)

    if batch_id is None and now is None:
        cache.set("mit_batch_sync_minute", minute_key, 65)

    return {"sessions_created": total_created, "batches_overdue": total_overdue}
