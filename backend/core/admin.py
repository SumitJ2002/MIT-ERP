from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import *

@admin.register(User)
class ERPUserAdmin(UserAdmin):
    fieldsets=UserAdmin.fieldsets+(("ERP role",{"fields":("role",)}),)
    add_fieldsets=UserAdmin.add_fieldsets+(("ERP role",{"fields":("email","role")}),)

admin.site.register([Student,Faculty,Course,Batch,Enrollment,ClassSession,Attendance,FeeRecord,Payment,SyllabusTopic,SyllabusProgress,FacultyReport,FacultyTask,StatusHistory,AuditLog])
