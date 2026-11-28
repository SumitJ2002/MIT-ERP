from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from core.views import StudentViewSet, FacultyViewSet, DepartmentViewSet, CourseViewSet, CourseModuleViewSet, CourseModulePackageViewSet, BatchViewSet, EnrollmentViewSet, ClassSessionViewSet, AttendanceViewSet, FeeRecordViewSet, PaymentViewSet, WhoAmIView, MyCredentialsView, CsrfView, SessionLoginView, SessionLogoutView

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
urlpatterns = [path("admin/", admin.site.urls), path("api/v1/auth/csrf/", CsrfView.as_view()), path("api/v1/auth/session/", SessionLoginView.as_view()), path("api/v1/auth/logout/", SessionLogoutView.as_view()), path("api/v1/auth/token/", TokenObtainPairView.as_view()), path("api/v1/auth/token/refresh/", TokenRefreshView.as_view()), path("api/v1/auth/me/", WhoAmIView.as_view()), path("api/v1/auth/credentials/", MyCredentialsView.as_view()), path("api/v1/attendance/report/", AttendanceViewSet.as_view({"get":"report"})), path("api/v1/attendance/mark-session/", AttendanceViewSet.as_view({"post":"mark_session"})), path("api/v1/", include(r.urls)), path("api/schema/", SpectacularAPIView.as_view(), name="schema"), path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"))]
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
