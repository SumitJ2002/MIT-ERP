import os
from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.http import HttpResponse, JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve as django_static_serve
from rest_framework.routers import DefaultRouter
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from core.security import install_admin_security
from core.views import (
    AnnouncementViewSet,
    AssessmentScoreViewSet,
    AssessmentViewSet,
    AttendanceViewSet,
    AuditLogViewSet,
    BatchViewSet,
    ClassSessionViewSet,
    CourseModulePackageViewSet,
    CourseModuleViewSet,
    CourseViewSet,
    CsrfView,
    DepartmentViewSet,
    EnquiryViewSet,
    EnrollmentViewSet,
    FacultyReportViewSet,
    FacultyTaskViewSet,
    FacultyViewSet,
    FeeRecordViewSet,
    LeaveRequestViewSet,
    ManagingStaffViewSet,
    MyCredentialsView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    PaymentViewSet,
    PushConfigView,
    PushSubscribeView,
    PushUnsubscribeView,
    SessionLoginView,
    SessionLogoutView,
    StatusHistoryViewSet,
    StudentViewSet,
    SyllabusProgressViewSet,
    SyllabusTopicViewSet,
    ThrottledTokenObtainPairView,
    ThrottledTokenRefreshView,
    WhoAmIView,
)


def api_not_found(request, *args, **kwargs):
    return JsonResponse({"detail": "API endpoint not found."}, status=404)

r = DefaultRouter()
r.register("students", StudentViewSet, basename="student")
r.register("faculty", FacultyViewSet, basename="faculty")
r.register("managing-staff", ManagingStaffViewSet, basename="managing-staff")
r.register("departments", DepartmentViewSet, basename="department")
r.register("courses", CourseViewSet, basename="course")
r.register("modules", CourseModuleViewSet, basename="module")
r.register("module-packages", CourseModulePackageViewSet, basename="module-package")
r.register("batches", BatchViewSet, basename="batch")
r.register("enrollments", EnrollmentViewSet, basename="enrollment")
r.register("sessions", ClassSessionViewSet, basename="session")
r.register("attendance", AttendanceViewSet, basename="attendance")
r.register("fee-records", FeeRecordViewSet, basename="fee-record")
r.register("payments", PaymentViewSet, basename="payment")
r.register("audit-logs", AuditLogViewSet, basename="audit-log")
r.register("syllabus-topics", SyllabusTopicViewSet, basename="syllabus-topic")
r.register("syllabus-progress", SyllabusProgressViewSet, basename="syllabus-progress")
r.register("faculty-tasks", FacultyTaskViewSet, basename="faculty-task")
r.register("faculty-reports", FacultyReportViewSet, basename="faculty-report")
r.register("status-history", StatusHistoryViewSet, basename="status-history")
r.register("announcements", AnnouncementViewSet, basename="announcement")
r.register("enquiries", EnquiryViewSet, basename="enquiry")
r.register("assessments", AssessmentViewSet, basename="assessment")
r.register("assessment-scores", AssessmentScoreViewSet, basename="assessment-score")
r.register("leave-requests", LeaveRequestViewSet, basename="leave-request")
urlpatterns = [
    path("api/v1/health/", lambda _req: JsonResponse({"status": "ok"})),
    path("api/v1/auth/csrf/", CsrfView.as_view()),
    path("api/v1/auth/session/", SessionLoginView.as_view()),
    path("api/v1/auth/logout/", SessionLogoutView.as_view()),
    path("api/v1/auth/token/", ThrottledTokenObtainPairView.as_view()),
    path("api/v1/auth/token/refresh/", ThrottledTokenRefreshView.as_view()),
    path("api/v1/auth/me/", WhoAmIView.as_view()),
    path("api/v1/auth/credentials/", MyCredentialsView.as_view()),
    path("api/v1/auth/password-reset/", PasswordResetRequestView.as_view()),
    path("api/v1/auth/password-reset/confirm/", PasswordResetConfirmView.as_view()),
    path("api/v1/push/config/", PushConfigView.as_view()),
    path("api/v1/push/subscribe/", PushSubscribeView.as_view()),
    path("api/v1/push/unsubscribe/", PushUnsubscribeView.as_view()),
    path("api/v1/attendance/report/", AttendanceViewSet.as_view({"get":"report"})),
    path("api/v1/attendance/mark-session/", AttendanceViewSet.as_view({"post":"mark_session"})),
    path("api/v1/", include(r.urls)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema")),
    re_path(r"^api/.*$", api_not_found),
]
if settings.ADMIN_URL:
    install_admin_security(admin.site)
    urlpatterns.insert(0, path(settings.ADMIN_URL, admin.site.urls))
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
else:
    urlpatterns += [
        re_path(r"^media/(?P<path>.*)$", django_static_serve, {"document_root": settings.MEDIA_ROOT}),
    ]


def assetlinks_view(_request):
    package_name = os.getenv("ANDROID_PWA_PACKAGE_NAME", "com.milestoneinstitute.miterp").strip()
    raw_prints = os.getenv("ANDROID_PWA_SHA256_FINGERPRINTS", "")
    fingerprints = [fp.strip().upper() for fp in raw_prints.split(",") if fp.strip()]
    statements = (
        [
            {
                "relation": ["delegate_permission/common.handle_all_urls"],
                "target": {
                    "namespace": "android_app",
                    "package_name": package_name,
                    "sha256_cert_fingerprints": fingerprints,
                },
            }
        ]
        if package_name and fingerprints
        else []
    )
    response = JsonResponse(statements, safe=False)
    response["Cache-Control"] = "public, max-age=300"
    return response


def spa_index_view(_request):
    index_path = settings.FRONTEND_DIST_DIR / "index.html"
    if index_path.is_file():
        response = HttpResponse(index_path.read_text(encoding="utf-8"), content_type="text/html; charset=utf-8")
        response["Cache-Control"] = "no-cache, no-store, must-revalidate"
        return response
    return JsonResponse({"detail": "Frontend build not found. Run npm --prefix web run build or use the Vite dev server."}, status=404)


urlpatterns += [
    path(".well-known/assetlinks.json", assetlinks_view),
    re_path(r"^(?!api/|admin/|static/|media/|assets/|\.well-known/).*$", spa_index_view),
]
