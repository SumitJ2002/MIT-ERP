from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect
from django.utils.decorators import method_decorator
from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Batch, Course, Enrollment, Faculty, Student
from .permissions import AdminOrReadOnly
from .serializers import BatchSerializer, CourseSerializer, EnrollmentSerializer, FacultySerializer, StudentSerializer

class WhoAmIView(APIView):
    def get(self, request):
        return Response({"id":request.user.pk,"email":request.user.email,"role":request.user.role})

class CsrfView(APIView):
    authentication_classes=[]
    permission_classes=[permissions.AllowAny]
    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response({"csrfToken":get_token(request)})

class SessionLoginView(APIView):
    authentication_classes=[]
    permission_classes=[permissions.AllowAny]
    @method_decorator(csrf_protect)
    def post(self, request):
        user=authenticate(request,username=request.data.get("username", ""),password=request.data.get("password", ""))
        if user is None or not user.is_active:
            return Response({"detail":"Invalid username or password."},status=status.HTTP_400_BAD_REQUEST)
        login(request,user)
        return Response({"id":user.pk,"email":user.email,"role":user.role})

class SessionLogoutView(APIView):
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)

class StudentViewSet(viewsets.ModelViewSet):
    serializer_class=StudentSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["admission_number","name","mobile","email"]
    filterset_fields=["status"]
    ordering_fields=["name","admission_number","admission_date"]
    def get_queryset(self):
        qs=Student.objects.select_related("user")
        if self.request.user.role=="STUDENT": return qs.filter(user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(enrollments__batch__faculty__user=self.request.user).distinct()
        return qs

class FacultyViewSet(viewsets.ModelViewSet):
    serializer_class=FacultySerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name","email","department"]
    filterset_fields=["is_active","department"]
    ordering_fields=["name","department","email"]
    def get_queryset(self):
        qs=Faculty.objects.select_related("user")
        if self.request.user.role=="FACULTY": return qs.filter(user=self.request.user)
        if self.request.user.role=="STUDENT": return qs.filter(batches__enrollments__student__user=self.request.user).distinct()
        return qs

class CourseViewSet(viewsets.ModelViewSet):
    queryset=Course.objects.all()
    serializer_class=CourseSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name"]

class BatchViewSet(viewsets.ModelViewSet):
    serializer_class=BatchSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    search_fields=["name","course__name"]
    filterset_fields=["course","status"]
    def get_queryset(self):
        qs=Batch.objects.select_related("course").prefetch_related("faculty")
        if self.request.user.role=="FACULTY": return qs.filter(faculty__user=self.request.user).distinct()
        if self.request.user.role=="STUDENT": return qs.filter(enrollments__student__user=self.request.user).distinct()
        return qs

class EnrollmentViewSet(viewsets.ModelViewSet):
    serializer_class=EnrollmentSerializer
    permission_classes=[permissions.IsAuthenticated,AdminOrReadOnly]
    filterset_fields=["batch","status"]
    search_fields=["student__name","student__admission_number"]
    def get_queryset(self):
        qs=Enrollment.objects.select_related("student","batch","batch__course")
        if self.request.user.role=="STUDENT": return qs.filter(student__user=self.request.user)
        if self.request.user.role=="FACULTY": return qs.filter(batch__faculty__user=self.request.user).distinct()
        return qs
