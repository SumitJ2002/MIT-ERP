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
    regular_ids = {fac.id for fac in session.batch.faculty.all()}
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
            busy_ids.update(fac.id for fac in other.batch.faculty.all())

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


def get_session_faculty_conflicts(batch, ses_date, starts_at, ends_at, exclude_session_id=None):
    """Return any overlapping sessions on ses_date assigned to any faculty of batch."""
    if not (batch and ses_date and starts_at and ends_at):
        return []
    faculty_map = {fac.id: fac.name for fac in batch.faculty.all()}
    if not faculty_map:
        return []
    same_day = (
        ClassSession.objects.filter(date=ses_date)
        .select_related("batch", "alternate_faculty")
        .prefetch_related("batch__faculty")
    )
    if exclude_session_id:
        same_day = same_day.exclude(pk=exclude_session_id)
    conflicts = []
    seen = set()
    for other in same_day:
        if not _sessions_overlap(starts_at, ends_at, other.starts_at, other.ends_at):
            continue
        other_fac_ids = set()
        if other.alternate_faculty_id:
            other_fac_ids.add(other.alternate_faculty_id)
        if other.faculty_status != ClassSession.FacultyStatus.ABSENT and other.batch_id:
            other_fac_ids.update(f.id for f in other.batch.faculty.all())
        for overlap_id in other_fac_ids & faculty_map.keys():
            key = (overlap_id, other.id)
            if key in seen:
                continue
            seen.add(key)
            conflicts.append({
                "faculty_id": overlap_id,
                "faculty_name": faculty_map[overlap_id],
                "session_id": other.id,
                "batch_name": other.batch.name if other.batch_id else "",
                "topic": other.topic or "Class session",
                "starts_at": other.starts_at.strftime("%H:%M") if other.starts_at else "",
                "ends_at": other.ends_at.strftime("%H:%M") if other.ends_at else "",
            })
    return conflicts


def ensure_sessions_attendance_defaults_bulk(batch_id, sessions, actor, now=None):
    """Create missing ABSENT attendance rows across many sessions in one batch query."""
    if not batch_id or not sessions or not actor:
        return 0
    due_session_ids = [
        ses.id for ses in sessions
        if ses and ses.id and student_edit_window_state(ses, now=now) != "UPCOMING"
    ]
    if not due_session_ids:
        return 0
    membership_ids = list(
        EnrollmentModule.objects.filter(
            batch_id=batch_id,
            enrollment__status=Enrollment.Status.ACTIVE,
        ).values_list("id", flat=True)
    )
    if not membership_ids:
        return 0
    existing_pairs = set(
        Attendance.objects.filter(
            session_id__in=due_session_ids,
            enrollment_module_id__isnull=False,
        ).values_list("session_id", "enrollment_module_id")
    )
    to_create = [
        Attendance(
            session_id=session_id,
            enrollment_module_id=membership_id,
            status=Attendance.Status.ABSENT,
            marked_by=actor,
        )
        for session_id in due_session_ids
        for membership_id in membership_ids
        if (session_id, membership_id) not in existing_pairs
    ]
    if to_create:
        Attendance.objects.bulk_create(to_create, ignore_conflicts=True)
    return len(to_create)


def ensure_session_attendance_defaults(session, actor, now=None):
    if not session or not session.batch_id or not actor:
        return 0
    return ensure_sessions_attendance_defaults_bulk(session.batch_id, [session], actor, now=now)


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
            existing_rows = list(ClassSession.objects.filter(batch=batch).values_list("date", "starts_at"))
            session_count = len(existing_rows)
            existing_dates = {d for d, _ in existing_rows}
            existing_slots = set(existing_rows)
            sessions_to_create = []
            day = batch.start_date
            while day <= end_bound:
                day_slots = [slot for slot in slots if day.weekday() in slot[0]]
                single_slot_day = len(day_slots) == 1
                for _, start_t, end_t in day_slots:
                    start_dt = timezone.make_aware(datetime.combine(day, start_t), now_local.tzinfo)
                    if now_local < start_dt:
                        continue
                    exists = (day in existing_dates) if single_slot_day else ((day, start_t) in existing_slots)
                    if exists:
                        continue
                    session_count += 1
                    topic = f"Session {session_count} - {batch.name}"[:250]
                    sessions_to_create.append(
                        ClassSession(
                            batch=batch,
                            date=day,
                            starts_at=start_t,
                            ends_at=end_t,
                            topic=topic,
                            created_by=creator,
                        )
                    )
                    existing_dates.add(day)
                    existing_slots.add((day, start_t))
                day += timedelta(days=1)
            if sessions_to_create:
                ClassSession.objects.bulk_create(sessions_to_create)
                created_count = len(sessions_to_create)

    if batch.start_date and batch.start_date <= end_bound:
        creator = _resolve_session_creator(batch, fallback_actor)
        if creator:
            due_sessions = list(ClassSession.objects.filter(batch=batch, date__lte=end_bound))
            ensure_sessions_attendance_defaults_bulk(batch.id, due_sessions, creator, now=now_local)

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
