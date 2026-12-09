package com.milestoneinstitute.miterp.core.network

import com.milestoneinstitute.miterp.core.network.dto.*
import kotlinx.serialization.json.JsonObject
import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface MitErpApi {

    @GET("api/v1/health/")
    suspend fun health(): HealthResponse

    // Auth & Self Profile
    @POST("api/v1/auth/token/")
    suspend fun login(@Body body: LoginRequest): TokenPairResponse

    @POST("api/v1/auth/token/refresh/")
    suspend fun refreshToken(@Body body: RefreshRequest): RefreshResponse

    @GET("api/v1/auth/me/")
    suspend fun getMe(): UserProfileDto

    @PATCH("api/v1/auth/me/")
    suspend fun updateMe(@Body body: JsonObject): UserProfileDto

    @Multipart
    @PATCH("api/v1/auth/me/")
    suspend fun updateMeMultipart(
        @Part("name") name: RequestBody,
        @Part("email") email: RequestBody,
        @Part("mobile") mobile: RequestBody,
        @Part profilePicture: MultipartBody.Part?,
    ): UserProfileDto

    @POST("api/v1/auth/credentials/")
    suspend fun changeMyCredentials(@Body body: ChangeCredentialsRequest): DetailMessageResponse

    @POST("api/v1/auth/password-reset/")
    suspend fun requestPasswordReset(@Body body: PasswordResetRequestBody): DetailMessageResponse

    @POST("api/v1/auth/password-reset/confirm/")
    suspend fun confirmPasswordReset(@Body body: PasswordResetConfirmBody): DetailMessageResponse

    // Students
    @GET("api/v1/students/")
    suspend fun getStudents(
        @Query("page") page: Int? = null,
        @Query("page_size") pageSize: Int? = 200,
        @Query("search") search: String? = null,
        @Query("status") status: String? = null,
        @Query("department") department: Int? = null,
        @Query("ordering") ordering: String? = null,
    ): PaginatedResponse<StudentDto>

    @POST("api/v1/students/")
    suspend fun createStudent(@Body body: JsonObject): StudentDto

    @PATCH("api/v1/students/{id}/")
    suspend fun updateStudent(@Path("id") id: Int, @Body body: JsonObject): StudentDto

    @DELETE("api/v1/students/{id}/")
    suspend fun archiveStudent(@Path("id") id: Int)

    @POST("api/v1/students/{id}/restore/")
    suspend fun restoreStudent(@Path("id") id: Int): StudentDto

    @POST("api/v1/students/{id}/credentials/")
    suspend fun resetStudentCredentials(@Path("id") id: Int): CredentialResetResponse

    @GET("api/v1/students/{id}/certificate-eligibility/")
    suspend fun getCertificateEligibility(@Path("id") id: Int): CertificateEligibilityResponse

    // Faculty
    @GET("api/v1/faculty/")
    suspend fun getFaculty(
        @Query("page") page: Int? = null,
        @Query("page_size") pageSize: Int? = 200,
        @Query("search") search: String? = null,
        @Query("is_active") isActive: Boolean? = null,
        @Query("department") department: String? = null,
    ): PaginatedResponse<FacultyDto>

    @POST("api/v1/faculty/")
    suspend fun createFaculty(@Body body: JsonObject): FacultyDto

    @PATCH("api/v1/faculty/{id}/")
    suspend fun updateFaculty(@Path("id") id: Int, @Body body: JsonObject): FacultyDto

    @DELETE("api/v1/faculty/{id}/")
    suspend fun deleteFaculty(@Path("id") id: Int)

    @POST("api/v1/faculty/{id}/credentials/")
    suspend fun resetFacultyCredentials(@Path("id") id: Int): CredentialResetResponse

    // Managing Staff
    @GET("api/v1/managing-staff/")
    suspend fun getManagingStaff(
        @Query("page") page: Int? = null,
        @Query("page_size") pageSize: Int? = 200,
        @Query("search") search: String? = null,
        @Query("is_active") isActive: Boolean? = null,
    ): PaginatedResponse<ManagingStaffDto>

    @POST("api/v1/managing-staff/")
    suspend fun createManagingStaff(@Body body: JsonObject): ManagingStaffDto

    @PATCH("api/v1/managing-staff/{id}/")
    suspend fun updateManagingStaff(@Path("id") id: Int, @Body body: JsonObject): ManagingStaffDto

    @DELETE("api/v1/managing-staff/{id}/")
    suspend fun deleteManagingStaff(@Path("id") id: Int)

    @POST("api/v1/managing-staff/{id}/credentials/")
    suspend fun resetManagingStaffCredentials(@Path("id") id: Int): CredentialResetResponse

    // Departments
    @GET("api/v1/departments/")
    suspend fun getDepartments(
        @Query("page_size") pageSize: Int? = 200,
        @Query("search") search: String? = null,
        @Query("is_active") isActive: Boolean? = null,
    ): PaginatedResponse<DepartmentDto>

    @POST("api/v1/departments/")
    suspend fun createDepartment(@Body body: JsonObject): DepartmentDto

    @PATCH("api/v1/departments/{id}/")
    suspend fun updateDepartment(@Path("id") id: Int, @Body body: JsonObject): DepartmentDto

    @DELETE("api/v1/departments/{id}/")
    suspend fun deleteDepartment(@Path("id") id: Int)

    // Courses
    @GET("api/v1/courses/")
    suspend fun getCourses(
        @Query("page_size") pageSize: Int? = 200,
        @Query("search") search: String? = null,
        @Query("department") department: Int? = null,
        @Query("is_active") isActive: Boolean? = null,
    ): PaginatedResponse<CourseDto>

    @POST("api/v1/courses/")
    suspend fun createCourse(@Body body: JsonObject): CourseDto

    @PATCH("api/v1/courses/{id}/")
    suspend fun updateCourse(@Path("id") id: Int, @Body body: JsonObject): CourseDto

    @DELETE("api/v1/courses/{id}/")
    suspend fun deleteCourse(@Path("id") id: Int)

    // Modules & Packages
    @GET("api/v1/modules/")
    suspend fun getModules(
        @Query("page_size") pageSize: Int? = 300,
        @Query("course") course: Int? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<CourseModuleDto>

    @POST("api/v1/modules/")
    suspend fun createModule(@Body body: JsonObject): CourseModuleDto

    @PATCH("api/v1/modules/{id}/")
    suspend fun updateModule(@Path("id") id: Int, @Body body: JsonObject): CourseModuleDto

    @DELETE("api/v1/modules/{id}/")
    suspend fun deleteModule(@Path("id") id: Int)

    @GET("api/v1/module-packages/")
    suspend fun getModulePackages(
        @Query("page_size") pageSize: Int? = 200,
        @Query("course") course: Int? = null,
    ): PaginatedResponse<CourseModulePackageDto>

    @POST("api/v1/module-packages/")
    suspend fun createModulePackage(@Body body: JsonObject): CourseModulePackageDto

    @PATCH("api/v1/module-packages/{id}/")
    suspend fun updateModulePackage(@Path("id") id: Int, @Body body: JsonObject): CourseModulePackageDto

    @DELETE("api/v1/module-packages/{id}/")
    suspend fun deleteModulePackage(@Path("id") id: Int)

    // Batches & Enrollments
    @GET("api/v1/batches/")
    suspend fun getBatches(
        @Query("page_size") pageSize: Int? = 200,
        @Query("course") course: Int? = null,
        @Query("module") module: Int? = null,
        @Query("status") status: String? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<BatchDto>

    @POST("api/v1/batches/")
    suspend fun createBatch(@Body body: JsonObject): BatchDto

    @PATCH("api/v1/batches/{id}/")
    suspend fun updateBatch(@Path("id") id: Int, @Body body: JsonObject): BatchDto

    @DELETE("api/v1/batches/{id}/")
    suspend fun deleteBatch(@Path("id") id: Int)

    @GET("api/v1/enrollments/")
    suspend fun getEnrollments(
        @Query("page_size") pageSize: Int? = 200,
        @Query("student") student: Int? = null,
        @Query("course") course: Int? = null,
        @Query("status") status: String? = null,
    ): PaginatedResponse<EnrollmentDto>

    @POST("api/v1/enrollments/")
    suspend fun createEnrollment(@Body body: JsonObject): EnrollmentDto

    @PATCH("api/v1/enrollments/{id}/")
    suspend fun updateEnrollment(@Path("id") id: Int, @Body body: JsonObject): EnrollmentDto

    // Sessions & Attendance
    @GET("api/v1/sessions/")
    suspend fun getSessions(
        @Query("page_size") pageSize: Int? = 300,
        @Query("batch") batch: Int? = null,
        @Query("date") date: String? = null,
    ): PaginatedResponse<ClassSessionDto>

    @POST("api/v1/sessions/")
    suspend fun createSession(@Body body: JsonObject): ClassSessionDto

    @PATCH("api/v1/sessions/{id}/")
    suspend fun updateSession(@Path("id") id: Int, @Body body: JsonObject): ClassSessionDto

    @DELETE("api/v1/sessions/{id}/")
    suspend fun deleteSession(@Path("id") id: Int)

    @GET("api/v1/sessions/{id}/details/")
    suspend fun getSessionDetails(@Path("id") id: Int): SessionDetailsResponse

    @GET("api/v1/sessions/check-conflicts/")
    suspend fun checkSessionConflicts(
        @Query("batch") batch: Int,
        @Query("date") date: String,
        @Query("starts_at") startsAt: String,
        @Query("ends_at") endsAt: String,
        @Query("exclude") exclude: Int? = null,
    ): SessionConflictResponse

    @POST("api/v1/sessions/{id}/faculty-attendance/")
    suspend fun markSessionFacultyAttendance(
        @Path("id") id: Int,
        @Body body: FacultyAttendanceRequest,
    ): SessionDetailsResponse

    @GET("api/v1/attendance/")
    suspend fun getAttendance(
        @Query("page") page: Int? = null,
        @Query("page_size") pageSize: Int? = 300,
        @Query("session") session: Int? = null,
        @Query("status") status: String? = null,
        @Query("date") date: String? = null,
        @Query("date_from") dateFrom: String? = null,
        @Query("date_to") dateTo: String? = null,
        @Query("batch") batch: Int? = null,
        @Query("department") department: String? = null,
        @Query("course") course: String? = null,
        @Query("student") student: Int? = null,
    ): PaginatedResponse<AttendanceDto>

    @PATCH("api/v1/attendance/{id}/")
    suspend fun updateAttendance(@Path("id") id: Int, @Body body: JsonObject): AttendanceDto

    @POST("api/v1/attendance/mark-session/")
    suspend fun markSessionAttendance(@Body body: MarkSessionRequest): List<AttendanceDto>

    @GET("api/v1/attendance/report/")
    suspend fun getAttendanceReport(): List<AttendanceReportRowDto>

    // Fees & Payments
    @GET("api/v1/fee-records/")
    suspend fun getFeeRecords(
        @Query("page_size") pageSize: Int? = 200,
        @Query("status") status: String? = null,
        @Query("student") student: Int? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<FeeRecordDto>

    @PATCH("api/v1/fee-records/{id}/")
    suspend fun updateFeeRecord(@Path("id") id: Int, @Body body: JsonObject): FeeRecordDto

    @GET("api/v1/payments/")
    suspend fun getPayments(
        @Query("page_size") pageSize: Int? = 200,
        @Query("fee_record") feeRecord: Int? = null,
        @Query("method") method: String? = null,
    ): PaginatedResponse<PaymentDto>

    @POST("api/v1/payments/")
    suspend fun createPayment(@Body body: PaymentCreateRequest): PaymentDto

    @PATCH("api/v1/payments/{id}/")
    suspend fun updatePayment(@Path("id") id: Int, @Body body: JsonObject): PaymentDto

    @DELETE("api/v1/payments/{id}/")
    suspend fun deletePayment(@Path("id") id: Int)

    @POST("api/v1/payments/{id}/reverse/")
    suspend fun reversePayment(@Path("id") id: Int, @Body body: ReversePaymentRequest): PaymentDto

    // Syllabus
    @GET("api/v1/syllabus-topics/")
    suspend fun getSyllabusTopics(
        @Query("page_size") pageSize: Int? = 300,
        @Query("course") course: Int? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<SyllabusTopicDto>

    @POST("api/v1/syllabus-topics/")
    suspend fun createSyllabusTopic(@Body body: JsonObject): SyllabusTopicDto

    @DELETE("api/v1/syllabus-topics/{id}/")
    suspend fun deleteSyllabusTopic(@Path("id") id: Int)

    @GET("api/v1/syllabus-progress/")
    suspend fun getSyllabusProgress(
        @Query("page_size") pageSize: Int? = 300,
        @Query("batch") batch: Int? = null,
        @Query("topic") topic: Int? = null,
        @Query("completed") completed: Boolean? = null,
    ): PaginatedResponse<SyllabusProgressDto>

    @POST("api/v1/syllabus-progress/")
    suspend fun createSyllabusProgress(@Body body: JsonObject): SyllabusProgressDto

    @PATCH("api/v1/syllabus-progress/{id}/")
    suspend fun updateSyllabusProgress(@Path("id") id: Int, @Body body: JsonObject): SyllabusProgressDto

    // Faculty Tasks & Reports
    @GET("api/v1/faculty-tasks/")
    suspend fun getFacultyTasks(
        @Query("page_size") pageSize: Int? = 200,
        @Query("faculty") faculty: Int? = null,
        @Query("batch") batch: Int? = null,
        @Query("status") status: String? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<FacultyTaskDto>

    @POST("api/v1/faculty-tasks/")
    suspend fun createFacultyTask(@Body body: JsonObject): FacultyTaskDto

    @PATCH("api/v1/faculty-tasks/{id}/")
    suspend fun updateFacultyTask(@Path("id") id: Int, @Body body: JsonObject): FacultyTaskDto

    @DELETE("api/v1/faculty-tasks/{id}/")
    suspend fun deleteFacultyTask(@Path("id") id: Int)

    @GET("api/v1/faculty-reports/")
    suspend fun getFacultyReports(
        @Query("page_size") pageSize: Int? = 200,
        @Query("faculty") faculty: Int? = null,
        @Query("batch") batch: Int? = null,
        @Query("status") status: String? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<FacultyReportDto>

    @POST("api/v1/faculty-reports/")
    suspend fun createFacultyReport(@Body body: JsonObject): FacultyReportDto

    @PATCH("api/v1/faculty-reports/{id}/")
    suspend fun updateFacultyReport(@Path("id") id: Int, @Body body: JsonObject): FacultyReportDto

    // Notices & Events
    @GET("api/v1/announcements/")
    suspend fun getAnnouncements(
        @Query("page_size") pageSize: Int? = 100,
        @Query("kind") kind: String? = null,
        @Query("audience") audience: String? = null,
        @Query("is_pinned") isPinned: Boolean? = null,
        @Query("is_active") isActive: Boolean? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<AnnouncementDto>

    @POST("api/v1/announcements/")
    suspend fun createAnnouncement(@Body body: JsonObject): AnnouncementDto

    @Multipart
    @POST("api/v1/announcements/")
    suspend fun createAnnouncementMultipart(
        @Part("title") title: RequestBody,
        @Part("message") message: RequestBody,
        @Part("kind") kind: RequestBody,
        @Part("audience") audience: RequestBody,
        @Part("is_pinned") isPinned: RequestBody,
        @Part("is_active") isActive: RequestBody,
        @Part("event_date") eventDate: RequestBody?,
        @Part("batch") batch: RequestBody?,
        @Part banner: MultipartBody.Part?,
    ): AnnouncementDto

    @PATCH("api/v1/announcements/{id}/")
    suspend fun updateAnnouncement(@Path("id") id: Int, @Body body: JsonObject): AnnouncementDto

    @DELETE("api/v1/announcements/{id}/")
    suspend fun deleteAnnouncement(@Path("id") id: Int)

    // Enquiries
    @GET("api/v1/enquiries/")
    suspend fun getEnquiries(
        @Query("page_size") pageSize: Int? = 200,
        @Query("status") status: String? = null,
        @Query("department") department: Int? = null,
        @Query("course") course: Int? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<EnquiryDto>

    @POST("api/v1/enquiries/")
    suspend fun createEnquiry(@Body body: JsonObject): EnquiryDto

    @PATCH("api/v1/enquiries/{id}/")
    suspend fun updateEnquiry(@Path("id") id: Int, @Body body: JsonObject): EnquiryDto

    @DELETE("api/v1/enquiries/{id}/")
    suspend fun deleteEnquiry(@Path("id") id: Int)

    @POST("api/v1/enquiries/{id}/convert/")
    suspend fun convertEnquiry(@Path("id") id: Int, @Body body: EnquiryConvertRequest): EnquiryDto

    // Assessments & Scores
    @GET("api/v1/assessments/")
    suspend fun getAssessments(
        @Query("page_size") pageSize: Int? = 200,
        @Query("course") course: Int? = null,
        @Query("batch") batch: Int? = null,
        @Query("kind") kind: String? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<AssessmentDto>

    @POST("api/v1/assessments/")
    suspend fun createAssessment(@Body body: JsonObject): AssessmentDto

    @DELETE("api/v1/assessments/{id}/")
    suspend fun deleteAssessment(@Path("id") id: Int)

    @GET("api/v1/assessment-scores/")
    suspend fun getAssessmentScores(
        @Query("page_size") pageSize: Int? = 300,
        @Query("assessment") assessment: Int? = null,
        @Query("student") student: Int? = null,
    ): PaginatedResponse<AssessmentScoreDto>

    @POST("api/v1/assessment-scores/")
    suspend fun createAssessmentScore(@Body body: JsonObject): AssessmentScoreDto

    @PATCH("api/v1/assessment-scores/{id}/")
    suspend fun updateAssessmentScore(@Path("id") id: Int, @Body body: JsonObject): AssessmentScoreDto

    // Leave Requests
    @GET("api/v1/leave-requests/")
    suspend fun getLeaveRequests(
        @Query("page_size") pageSize: Int? = 200,
        @Query("status") status: String? = null,
        @Query("batch") batch: Int? = null,
        @Query("search") search: String? = null,
    ): PaginatedResponse<LeaveRequestDto>

    @POST("api/v1/leave-requests/")
    suspend fun createLeaveRequest(@Body body: JsonObject): LeaveRequestDto

    @POST("api/v1/leave-requests/{id}/review/")
    suspend fun reviewLeaveRequest(@Path("id") id: Int, @Body body: LeaveReviewRequest): LeaveRequestDto

    // Audit Logs & Status History
    @GET("api/v1/audit-logs/")
    suspend fun getAuditLogs(
        @Query("page") page: Int? = 1,
        @Query("page_size") pageSize: Int? = 50,
        @Query("scope") scope: String? = null,
        @Query("actor_role") actorRole: String? = null,
        @Query("category") category: String? = null,
        @Query("action") action: String? = null,
        @Query("search") search: String? = null,
        @Query("date") date: String? = null,
    ): PaginatedResponse<AuditLogDto>

    @GET("api/v1/status-history/")
    suspend fun getStatusHistory(
        @Query("page_size") pageSize: Int? = 100,
        @Query("student") student: Int? = null,
        @Query("enrollment") enrollment: Int? = null,
    ): PaginatedResponse<StatusHistoryDto>
}
