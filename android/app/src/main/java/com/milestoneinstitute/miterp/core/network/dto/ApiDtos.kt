package com.milestoneinstitute.miterp.core.network.dto

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

@Serializable
data class PaginatedResponse<T>(
    val count: Int = 0,
    val next: String? = null,
    val previous: String? = null,
    val results: List<T> = emptyList(),
)

@Serializable
data class TokenPairResponse(
    val access: String,
    val refresh: String,
)

@Serializable
data class RefreshResponse(
    val access: String,
    val refresh: String? = null,
)

@Serializable
data class LoginRequest(
    val username: String,
    val password: String,
)

@Serializable
data class RefreshRequest(
    val refresh: String,
)

@Serializable
data class UserProfileDto(
    val id: Int,
    val username: String,
    @SerialName("display_name") val displayName: String = "",
    val email: String = "",
    val role: String = "",
    @SerialName("profile_picture") val profilePicture: String = "",
    val mobile: String = "",
    @SerialName("admission_number") val admissionNumber: String = "",
    val department: String = "",
    @SerialName("admission_date") val admissionDate: String? = null,
    @SerialName("admission_recorded_at") val admissionRecordedAt: String? = null,
    @SerialName("profile_status") val profileStatus: String = "Active",
)

@Serializable
data class DetailMessageResponse(
    val detail: String = "",
)

@Serializable
data class ChangeCredentialsRequest(
    @SerialName("current_password") val currentPassword: String,
    @SerialName("new_password") val newPassword: String,
    @SerialName("confirm_password") val confirmPassword: String,
    @SerialName("new_username") val newUsername: String? = null,
)

@Serializable
data class CredentialResetResponse(
    val username: String,
    val password: String,
    val person: String,
    val type: String,
)

@Serializable
data class PasswordResetRequestBody(
    val identifier: String,
)

@Serializable
data class PasswordResetConfirmBody(
    val uid: String,
    val token: String,
    @SerialName("new_password") val newPassword: String,
    @SerialName("confirm_password") val confirmPassword: String,
)

@Serializable
data class DepartmentDto(
    val id: Int,
    val name: String,
    val description: String = "",
    @SerialName("is_active") val isActive: Boolean = true,
)

@Serializable
data class CourseDto(
    val id: Int,
    val name: String,
    val department: Int? = null,
    @SerialName("department_name") val departmentName: String = "Unassigned",
    val description: String = "",
    @SerialName("duration_months") val durationMonths: Int? = null,
    @SerialName("duration_weeks") val durationWeeks: Int? = null,
    @SerialName("standard_fee") val standardFee: String = "0.00",
    @SerialName("is_active") val isActive: Boolean = true,
)

@Serializable
data class CourseModuleDto(
    val id: Int,
    val course: Int,
    @SerialName("course_name") val courseName: String = "",
    @SerialName("department_name") val departmentName: String = "Unassigned",
    val name: String,
    val position: Int = 0,
    val description: String = "",
)

@Serializable
data class CourseModulePackageDto(
    val id: Int,
    val course: Int? = null,
    @SerialName("course_name") val courseName: String = "",
    val courses: List<Int> = emptyList(),
    @SerialName("course_names") val courseNames: List<String> = emptyList(),
    val name: String,
    val modules: List<Int> = emptyList(),
    @SerialName("module_names") val moduleNames: List<String> = emptyList(),
    val fee: String = "0.00",
    @SerialName("effective_fee") val effectiveFee: String = "0.00",
    @SerialName("is_default") val isDefault: Boolean = false,
)

@Serializable
data class FeeSummaryDto(
    val id: Int? = null,
    @SerialName("enrollment_id") val enrollmentId: Int? = null,
    @SerialName("course_name") val courseName: String? = null,
    @SerialName("base_fee") val baseFee: String = "0.00",
    @SerialName("discount_amount") val discountAmount: String = "0.00",
    @SerialName("discount_reason") val discountReason: String = "",
    @SerialName("total_fee") val totalFee: String = "0.00",
    @SerialName("total_paid") val totalPaid: String = "0.00",
    val balance: String = "0.00",
    val status: String = "OPEN",
    @SerialName("due_date") val dueDate: String? = null,
)

@Serializable
data class StudentDto(
    val id: Int,
    val user: Int? = null,
    val username: String? = null,
    @SerialName("admission_number") val admissionNumber: String,
    val name: String,
    val department: Int? = null,
    @SerialName("department_name") val departmentName: String = "Unassigned",
    val status: String = "ACTIVE",
    val mobile: String = "",
    val email: String = "",
    @SerialName("admission_date") val admissionDate: String = "",
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("fee_summary") val feeSummary: FeeSummaryDto? = null,
)

@Serializable
data class FacultyDto(
    val id: Int,
    val user: Int? = null,
    val name: String,
    val mobile: String = "",
    val email: String = "",
    val department: String = "",
    @SerialName("is_active") val isActive: Boolean = true,
)

@Serializable
data class ManagingStaffDto(
    val id: Int,
    val user: Int? = null,
    val username: String? = null,
    val name: String,
    val mobile: String = "",
    val email: String = "",
    val designation: String = "",
    @SerialName("is_active") val isActive: Boolean = true,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class BatchSlotDto(
    val day: String = "",
    val start: String = "",
    val end: String = "",
)

@Serializable
data class BatchDto(
    val id: Int,
    val course: Int? = null,
    @SerialName("course_name") val courseName: String = "",
    @SerialName("department_name") val departmentName: String = "Unassigned",
    val module: Int? = null,
    @SerialName("module_name") val moduleName: String = "",
    val name: String,
    @SerialName("start_date") val startDate: String = "",
    @SerialName("end_date") val endDate: String? = null,
    val schedule: List<BatchSlotDto> = emptyList(),
    val faculty: List<Int> = emptyList(),
    @SerialName("faculty_names") val facultyNames: List<String> = emptyList(),
    val students: List<String> = emptyList(),
    @SerialName("enrollment_module_ids") val enrollmentModuleIds: List<Int> = emptyList(),
    val status: String = "PLANNED",
)

@Serializable
data class EnrollmentModuleSummaryDto(
    val id: Int,
    val module: Int,
    @SerialName("module_name") val moduleName: String = "",
    val department: String = "Unassigned",
    val batch: Int? = null,
    @SerialName("batch_name") val batchName: String? = null,
    @SerialName("batch_status") val batchStatus: String? = null,
)

@Serializable
data class EnrollmentDto(
    val id: Int,
    val student: Int? = null,
    @SerialName("student_name") val studentName: String = "",
    val course: Int? = null,
    @SerialName("course_name") val courseName: String = "",
    @SerialName("department_name") val departmentName: String = "Unassigned",
    @SerialName("selection_type") val selectionType: String = "FIXED",
    @SerialName("package") val packageId: Int? = null,
    @SerialName("package_name") val packageName: String = "",
    val modules: List<EnrollmentModuleSummaryDto> = emptyList(),
    @SerialName("enrolled_on") val enrolledOn: String = "",
    @SerialName("agreed_fee") val agreedFee: String? = null,
    @SerialName("fee_summary") val feeSummary: FeeSummaryDto? = null,
    val status: String = "ACTIVE",
)

@Serializable
data class ClassSessionDto(
    val id: Int,
    val batch: Int,
    @SerialName("batch_name") val batchName: String = "",
    @SerialName("module_name") val moduleName: String = "",
    @SerialName("course_name") val courseName: String = "",
    @SerialName("department_name") val departmentName: String = "Unassigned",
    @SerialName("faculty_names") val facultyNames: List<String> = emptyList(),
    val date: String = "",
    @SerialName("starts_at") val startsAt: String = "",
    @SerialName("ends_at") val endsAt: String = "",
    val topic: String = "",
    val notes: String = "",
    val remarks: String = "",
    @SerialName("session_status") val sessionStatus: String = "PLANNED",
    @SerialName("faculty_status") val facultyStatus: String = "PRESENT",
    @SerialName("alternate_faculty") val alternateFaculty: Int? = null,
    @SerialName("alternate_faculty_name") val alternateFacultyName: String? = null,
    @SerialName("faculty_marked_by_name") val facultyMarkedByName: String? = null,
    @SerialName("faculty_marked_at") val facultyMarkedAt: String? = null,
    @SerialName("can_mark_faculty") val canMarkFaculty: Boolean = false,
)

@Serializable
data class AttendanceDto(
    val id: Int,
    val session: Int,
    @SerialName("enrollment_module") val enrollmentModule: Int? = null,
    val enrollment: Int? = null,
    @SerialName("student_name") val studentName: String = "Student",
    @SerialName("module_name") val moduleName: String = "",
    @SerialName("batch_id") val batchId: Int? = null,
    @SerialName("batch_name") val batchName: String = "",
    @SerialName("course_name") val courseName: String = "",
    @SerialName("department_name") val departmentName: String = "Unassigned",
    @SerialName("session_date") val sessionDate: String = "",
    @SerialName("session_starts_at") val sessionStartsAt: String = "",
    @SerialName("session_ends_at") val sessionEndsAt: String = "",
    @SerialName("session_topic") val sessionTopic: String = "",
    val status: String = "ABSENT",
    @SerialName("marked_at") val markedAt: String = "",
    val remarks: String = "",
    @SerialName("is_own") val isOwn: Boolean = false,
    @SerialName("can_student_edit") val canStudentEdit: Boolean = false,
    @SerialName("student_edit_window_status") val studentEditWindowStatus: String = "ENDED",
)

@Serializable
data class SessionSummaryCountsDto(
    val total: Int = 0,
    val present: Int = 0,
    val absent: Int = 0,
    val late: Int = 0,
    val leave: Int = 0,
)

@Serializable
data class SessionPermissionsDto(
    @SerialName("window_state") val windowState: String = "ENDED",
    @SerialName("is_student_enrolled") val isStudentEnrolled: Boolean = false,
    @SerialName("can_mark_faculty") val canMarkFaculty: Boolean = false,
    @SerialName("can_mark_own_attendance") val canMarkOwnAttendance: Boolean = false,
    @SerialName("can_mark_all_attendance") val canMarkAllAttendance: Boolean = false,
)

@Serializable
data class AvailableAlternateFacultyDto(
    val id: Int,
    val name: String,
    val department: String = "",
)

@Serializable
data class SessionDetailsResponse(
    val session: ClassSessionDto,
    val attendance: List<AttendanceDto> = emptyList(),
    val summary: SessionSummaryCountsDto = SessionSummaryCountsDto(),
    @SerialName("available_alternate_faculty") val availableAlternateFaculty: List<AvailableAlternateFacultyDto> = emptyList(),
    val permissions: SessionPermissionsDto = SessionPermissionsDto(),
)

@Serializable
data class SessionConflictItemDto(
    @SerialName("faculty_id") val facultyId: Int? = null,
    @SerialName("faculty_name") val facultyName: String = "",
    @SerialName("batch_name") val batchName: String = "",
    val topic: String = "",
    @SerialName("starts_at") val startsAt: String = "",
    @SerialName("ends_at") val endsAt: String = "",
)

@Serializable
data class SessionConflictResponse(
    val conflicts: List<SessionConflictItemDto> = emptyList(),
)

@Serializable
data class MarkSessionRequest(
    val session: Int,
    val present: List<Int> = emptyList(),
    val late: List<Int> = emptyList(),
    val leave: List<Int> = emptyList(),
    val absent: List<Int> = emptyList(),
)

@Serializable
data class FacultyAttendanceRequest(
    @SerialName("faculty_status") val facultyStatus: String,
    @SerialName("alternate_faculty") val alternateFaculty: Int? = null,
)

@Serializable
data class AttendanceReportRowDto(
    @SerialName("module_enrollment") val moduleEnrollment: Int,
    val student: String,
    val module: String,
    val batch: String,
    @SerialName("sessions_counted") val sessionsCounted: Int = 0,
    @SerialName("attendance_percentage") val attendancePercentage: Double = 0.0,
)

@Serializable
data class FeePaymentInlineDto(
    val id: Int,
    val amount: String,
    @SerialName("paid_at") val paidAt: String? = null,
    val method: String = "CASH",
    val reference: String = "",
    val remarks: String = "",
)

@Serializable
data class FeeRecordDto(
    val id: Int,
    val enrollment: Int,
    @SerialName("student_id") val studentId: Int? = null,
    @SerialName("student_name") val studentName: String = "",
    @SerialName("admission_number") val admissionNumber: String = "",
    @SerialName("department_name") val departmentName: String = "Unassigned",
    @SerialName("course_name") val courseName: String? = null,
    @SerialName("base_fee") val baseFee: String = "0.00",
    @SerialName("discount_amount") val discountAmount: String = "0.00",
    @SerialName("discount_reason") val discountReason: String = "",
    @SerialName("total_fee") val totalFee: String = "0.00",
    @SerialName("due_date") val dueDate: String? = null,
    val status: String = "OPEN",
    @SerialName("total_paid") val totalPaid: String = "0.00",
    val balance: String = "0.00",
    @SerialName("is_overdue") val isOverdue: Boolean = false,
    @SerialName("payment_count") val paymentCount: Int = 0,
    val payments: List<FeePaymentInlineDto> = emptyList(),
)

@Serializable
data class PaymentDto(
    val id: Int,
    @SerialName("fee_record") val feeRecord: Int,
    @SerialName("student_id") val studentId: Int? = null,
    @SerialName("student_name") val studentName: String = "",
    @SerialName("admission_number") val admissionNumber: String = "",
    @SerialName("course_name") val courseName: String? = null,
    @SerialName("fee_total") val feeTotal: String = "0.00",
    @SerialName("fee_balance") val feeBalance: String = "0.00",
    val amount: String = "0.00",
    @SerialName("paid_at") val paidAt: String = "",
    val method: String = "CASH",
    val reference: String = "",
    val remarks: String = "",
    @SerialName("reversed_at") val reversedAt: String? = null,
    @SerialName("reversed_by") val reversedBy: Int? = null,
    @SerialName("reversed_by_name") val reversedByName: String? = null,
)

@Serializable
data class PaymentCreateRequest(
    @SerialName("fee_record") val feeRecord: Int,
    val amount: String,
    val method: String,
    val reference: String = "",
    val remarks: String = "",
)

@Serializable
data class ReversePaymentRequest(
    val reason: String = "",
)

@Serializable
data class AuditLogDto(
    val id: Int,
    @SerialName("created_at") val createdAt: String = "",
    val action: String = "",
    val category: String = "DATA",
    @SerialName("object_type") val objectType: String = "",
    @SerialName("object_id") val objectId: String = "",
    @SerialName("actor_id") val actorId: Int? = null,
    @SerialName("actor_username") val actorUsername: String = "",
    @SerialName("actor_name") val actorName: String = "",
    @SerialName("actor_role") val actorRole: String = "",
    @SerialName("is_own") val isOwn: Boolean = false,
    val summary: String = "",
    val ip: String = "",
    val details: JsonElement? = null,
)

@Serializable
data class SyllabusTopicDto(
    val id: Int,
    val course: Int,
    @SerialName("course_name") val courseName: String = "",
    val title: String,
    val position: Int = 0,
    @SerialName("planned_date") val plannedDate: String? = null,
)

@Serializable
data class SyllabusProgressDto(
    val id: Int,
    val topic: Int,
    @SerialName("topic_title") val topicTitle: String = "",
    @SerialName("course_id") val courseId: Int? = null,
    val batch: Int,
    @SerialName("batch_name") val batchName: String = "",
    val completed: Boolean = false,
    @SerialName("completed_at") val completedAt: String? = null,
    @SerialName("updated_by") val updatedBy: Int? = null,
    @SerialName("updated_by_name") val updatedByName: String? = null,
)

@Serializable
data class FacultyTaskDto(
    val id: Int,
    val faculty: Int,
    @SerialName("faculty_name") val facultyName: String = "",
    val batch: Int? = null,
    @SerialName("batch_name") val batchName: String? = null,
    val title: String,
    val details: String = "",
    val status: String = "OPEN",
    @SerialName("due_date") val dueDate: String? = null,
    @SerialName("updated_at") val updatedAt: String = "",
)

@Serializable
data class FacultyReportDto(
    val id: Int,
    val faculty: Int? = null,
    @SerialName("faculty_name") val facultyName: String = "",
    val batch: Int? = null,
    @SerialName("batch_name") val batchName: String? = null,
    @SerialName("period_start") val periodStart: String = "",
    @SerialName("period_end") val periodEnd: String = "",
    val details: String = "",
    val status: String = "DRAFT",
    @SerialName("submitted_at") val submittedAt: String? = null,
    @SerialName("admin_remarks") val adminRemarks: String = "",
)

@Serializable
data class StatusHistoryDto(
    val id: Int,
    val student: Int? = null,
    val enrollment: Int? = null,
    @SerialName("previous_status") val previousStatus: String = "",
    @SerialName("new_status") val newStatus: String = "",
    @SerialName("changed_at") val changedAt: String = "",
    @SerialName("changed_by") val changedBy: Int? = null,
    @SerialName("changed_by_name") val changedByName: String = "",
    val reason: String = "",
)

@Serializable
data class AnnouncementDto(
    val id: Int,
    val title: String,
    val message: String,
    val kind: String = "NOTICE",
    val audience: String = "ALL",
    val batch: Int? = null,
    @SerialName("batch_name") val batchName: String? = null,
    @SerialName("event_date") val eventDate: String? = null,
    val banner: String = "",
    @SerialName("is_pinned") val isPinned: Boolean = false,
    @SerialName("is_active") val isActive: Boolean = true,
    @SerialName("created_by") val createdBy: Int? = null,
    @SerialName("created_by_name") val createdByName: String = "",
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class EnquiryDto(
    val id: Int,
    val name: String,
    val phone: String = "",
    val email: String = "",
    val department: Int? = null,
    @SerialName("department_name") val departmentName: String? = null,
    val course: Int? = null,
    @SerialName("course_name") val courseName: String? = null,
    val source: String = "Walk-in",
    val status: String = "NEW",
    @SerialName("follow_up_date") val followUpDate: String? = null,
    val notes: String = "",
    @SerialName("assigned_to") val assignedTo: Int? = null,
    @SerialName("converted_student") val convertedStudent: Int? = null,
    @SerialName("converted_student_name") val convertedStudentName: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
)

@Serializable
data class EnquiryConvertRequest(
    @SerialName("student_id") val studentId: Int? = null,
)

@Serializable
data class AssessmentDto(
    val id: Int,
    val course: Int,
    @SerialName("course_name") val courseName: String = "",
    val module: Int? = null,
    @SerialName("module_name") val moduleName: String? = null,
    val batch: Int? = null,
    @SerialName("batch_name") val batchName: String? = null,
    val title: String,
    val kind: String = "TEST",
    @SerialName("max_marks") val maxMarks: String = "100.00",
    @SerialName("passing_marks") val passingMarks: String = "40.00",
    @SerialName("held_on") val heldOn: String = "",
    @SerialName("score_count") val scoreCount: Int = 0,
)

@Serializable
data class AssessmentScoreDto(
    val id: Int,
    val assessment: Int,
    @SerialName("assessment_title") val assessmentTitle: String = "",
    @SerialName("course_name") val courseName: String = "",
    @SerialName("max_marks") val maxMarks: String = "100.00",
    @SerialName("passing_marks") val passingMarks: String = "40.00",
    val student: Int,
    @SerialName("student_name") val studentName: String = "",
    @SerialName("admission_number") val admissionNumber: String = "",
    @SerialName("marks_obtained") val marksObtained: String = "0.00",
    val passed: Boolean = false,
    val remarks: String = "",
    @SerialName("graded_at") val gradedAt: String = "",
)

@Serializable
data class LeaveRequestDto(
    val id: Int,
    val requester: Int? = null,
    @SerialName("requester_name") val requesterName: String = "",
    @SerialName("requester_role") val requesterRole: String = "",
    val student: Int? = null,
    val faculty: Int? = null,
    val batch: Int? = null,
    @SerialName("batch_name") val batchName: String? = null,
    @SerialName("start_date") val startDate: String = "",
    @SerialName("end_date") val endDate: String = "",
    val reason: String = "",
    val status: String = "PENDING",
    @SerialName("review_notes") val reviewNotes: String = "",
    @SerialName("reviewed_by") val reviewedBy: Int? = null,
    @SerialName("reviewed_by_name") val reviewedByName: String? = null,
    @SerialName("reviewed_at") val reviewedAt: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class LeaveReviewRequest(
    val status: String,
    @SerialName("review_notes") val reviewNotes: String = "",
)

@Serializable
data class CertificateEnrollmentStatusDto(
    @SerialName("enrollment_id") val enrollmentId: Int,
    @SerialName("course_id") val courseId: Int? = null,
    @SerialName("course_name") val courseName: String = "",
    @SerialName("enrolled_on") val enrolledOn: String? = null,
    @SerialName("batches_completed") val batchesCompleted: Boolean = false,
    @SerialName("fees_cleared") val feesCleared: Boolean = false,
    val balance: String = "0.00",
    @SerialName("attendance_rate") val attendanceRate: Double = 0.0,
    @SerialName("attendance_sessions") val attendanceSessions: Int = 0,
    @SerialName("assessments_passed") val assessmentsPassed: Int = 0,
    @SerialName("assessments_total") val assessmentsTotal: Int = 0,
    val eligible: Boolean = false,
    val reasons: List<String> = emptyList(),
)

@Serializable
data class CertificateEligibilityResponse(
    @SerialName("student_id") val studentId: Int,
    @SerialName("student_name") val studentName: String,
    @SerialName("admission_number") val admissionNumber: String,
    val enrollments: List<CertificateEnrollmentStatusDto> = emptyList(),
)

@Serializable
data class HealthResponse(
    val status: String = "ok",
    val service: String = "",
)
