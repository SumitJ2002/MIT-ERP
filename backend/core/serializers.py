from rest_framework import serializers
from .models import Batch, Course, Enrollment, Faculty, Student

class StudentSerializer(serializers.ModelSerializer):
    class Meta:
        model=Student
        fields="__all__"
        read_only_fields=["created_at"]
    def validate_user(self, user):
        if user and user.role != "STUDENT":
            raise serializers.ValidationError("Linked account must have the Student role.")
        return user

class FacultySerializer(serializers.ModelSerializer):
    class Meta:
        model=Faculty
        fields="__all__"
    def validate_user(self, user):
        if user and user.role != "FACULTY":
            raise serializers.ValidationError("Linked account must have the Faculty role.")
        return user

class CourseSerializer(serializers.ModelSerializer):
    class Meta:
        model=Course
        fields="__all__"

class BatchSerializer(serializers.ModelSerializer):
    class Meta:
        model=Batch
        fields="__all__"

class EnrollmentSerializer(serializers.ModelSerializer):
    course=serializers.IntegerField(source="batch.course_id",read_only=True)
    class Meta:
        model=Enrollment
        fields=["id","student","course","batch","enrolled_on","agreed_fee","status"]
