from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from core.views import StudentViewSet, FacultyViewSet, CourseViewSet, BatchViewSet, EnrollmentViewSet, WhoAmIView, CsrfView, SessionLoginView, SessionLogoutView

r = DefaultRouter()
r.register("students", StudentViewSet, basename="student")
r.register("faculty", FacultyViewSet, basename="faculty")
r.register("courses", CourseViewSet, basename="course")
r.register("batches", BatchViewSet, basename="batch")
r.register("enrollments", EnrollmentViewSet, basename="enrollment")
urlpatterns = [path("admin/", admin.site.urls), path("api/v1/auth/csrf/", CsrfView.as_view()), path("api/v1/auth/session/", SessionLoginView.as_view()), path("api/v1/auth/logout/", SessionLogoutView.as_view()), path("api/v1/auth/token/", TokenObtainPairView.as_view()), path("api/v1/auth/token/refresh/", TokenRefreshView.as_view()), path("api/v1/auth/me/", WhoAmIView.as_view()), path("api/v1/", include(r.urls)), path("api/schema/", SpectacularAPIView.as_view(), name="schema"), path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"))]
