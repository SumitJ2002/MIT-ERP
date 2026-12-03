from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse
from django.urls import include, path, re_path
from rest_framework.routers import DefaultRouter
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from core.security import install_admin_security
from core.views import StudentViewSet, FacultyViewSet, DepartmentViewSet, CourseViewSet, CourseModuleViewSet, CourseModulePackageViewSet, BatchViewSet, EnrollmentViewSet, ClassSessionViewSet, AttendanceViewSet, FeeRecordViewSet, PaymentViewSet, WhoAmIView, MyCredentialsView, CsrfView, SessionLoginView, SessionLogoutView, ThrottledTokenObtainPairView, ThrottledTokenRefreshView


def api_not_found(request, *args, **kwargs):
    return JsonResponse({"detail": "API endpoint not found."}, status=404)

r = DefaultRouter()
r.register("students", StudentViewSet, basename="student")
r.register("faculty", FacultyViewSet, basename="faculty")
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
urlpatterns = [path("api/v1/auth/csrf/", CsrfView.as_view()), path("api/v1/auth/session/", SessionLoginView.as_view()), path("api/v1/auth/logout/", SessionLogoutView.as_view()), path("api/v1/auth/token/", ThrottledTokenObtainPairView.as_view()), path("api/v1/auth/token/refresh/", ThrottledTokenRefreshView.as_view()), path("api/v1/auth/me/", WhoAmIView.as_view()), path("api/v1/auth/credentials/", MyCredentialsView.as_view()), path("api/v1/attendance/report/", AttendanceViewSet.as_view({"get":"report"})), path("api/v1/attendance/mark-session/", AttendanceViewSet.as_view({"post":"mark_session"})), path("api/v1/", include(r.urls)), path("api/schema/", SpectacularAPIView.as_view(), name="schema"), path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema")), re_path(r"^api/.*$", api_not_found)]
if settings.ADMIN_URL:
    install_admin_security(admin.site)
    urlpatterns.insert(0, path(settings.ADMIN_URL, admin.site.urls))
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
