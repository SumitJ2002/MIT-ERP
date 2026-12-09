package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.core.network.ApiErrorParser
import com.milestoneinstitute.miterp.core.network.dto.*
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.ui.components.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate

@Composable
fun StudentsScreen(
    container: AppContainer,
    user: UserProfileDto,
    onRecordCredential: (person: String, roleType: String, username: String, password: String) -> Unit = { _, _, _, _ -> },
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canManage = role in setOf("ADMIN", "STAFF")

    var activeTab by remember { mutableIntStateOf(0) } // 0=Directory, 1=Enrollments, 2=Enquiries
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var students by remember { mutableStateOf<List<StudentDto>>(emptyList()) }
    var departments by remember { mutableStateOf<List<DepartmentDto>>(emptyList()) }
    var courses by remember { mutableStateOf<List<CourseDto>>(emptyList()) }
    var packages by remember { mutableStateOf<List<CourseModulePackageDto>>(emptyList()) }
    var modules by remember { mutableStateOf<List<CourseModuleDto>>(emptyList()) }
    var enrollments by remember { mutableStateOf<List<EnrollmentDto>>(emptyList()) }
    var enquiries by remember { mutableStateOf<List<EnquiryDto>>(emptyList()) }

    // Directory Filters & Multi-select
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var deptFilter by remember { mutableStateOf<Int?>(null) }
    var sortKey by remember { mutableStateOf("NEWEST") } // NEWEST, NAME, ADMISSION, BALANCE
    var multiSelectMode by remember { mutableStateOf(false) }
    var selectedIds by remember { mutableStateOf<Set<Int>>(emptySet()) }
    var showBulkArchiveConfirm by remember { mutableStateOf(false) }

    // Enquiry Filters
    var enquirySearch by remember { mutableStateOf("") }
    var enquiryStatusFilter by remember { mutableStateOf("ALL") }

    // Dialogs
    var selectedStudent by remember { mutableStateOf<StudentDto?>(null) }
    var editingStudent by remember { mutableStateOf<StudentDto?>(null) }
    var enrollTargetStudent by remember { mutableStateOf<StudentDto?>(null) }
    var showAdmissionWizard by remember { mutableStateOf(false) }
    var prefillEnquiryForAdmission by remember { mutableStateOf<EnquiryDto?>(null) }
    var editingEnquiry by remember { mutableStateOf<EnquiryDto?>(null) }
    var showEnquiryModal by remember { mutableStateOf(false) }
    var deleteEnquiryTarget by remember { mutableStateOf<EnquiryDto?>(null) }
    var issuedCreds by remember { mutableStateOf<CredentialResetResponse?>(null) }

    fun loadAll(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val sDef = async {
                        container.api.getStudents(
                            pageSize = 200,
                            status = if (statusFilter == "ARCHIVED") "ARCHIVED" else null,
                        ).results
                    }
                    val dDef = async { container.api.getDepartments(pageSize = 100).results }
                    val cDef = async { container.api.getCourses(pageSize = 100).results }
                    val pDef = async { container.api.getModulePackages(pageSize = 200).results }
                    val mDef = async { container.api.getModules(pageSize = 300).results }
                    val eDef = async { container.api.getEnrollments(pageSize = 200).results }
                    val qDef = async {
                        if (canManage) runCatching { container.api.getEnquiries(pageSize = 200).results }.getOrDefault(emptyList())
                        else emptyList()
                    }
                    students = sDef.await()
                    departments = dDef.await()
                    courses = cDef.await()
                    packages = pDef.await()
                    modules = mDef.await()
                    enrollments = eDef.await()
                    enquiries = qDef.await()
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id, statusFilter) { loadAll() }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = activeTab, containerColor = colors.surface, contentColor = colors.brand) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Directory (${students.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Enrollments") })
            if (canManage) {
                Tab(selected = activeTab == 2, onClick = { activeTab = 2 }, text = { Text("Enquiries (${enquiries.size})") })
            }
        }

        if (!feedback.isNullOrBlank()) FeedbackBanner(feedback.orEmpty()) { feedback = null }
        if (errorMsg != null) Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() }) }

        if (loading && students.isEmpty()) {
            LoadingScreen("Loading student records...")
        } else {
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                when (activeTab) {
                    0 -> {
                        val q = searchQuery.trim().lowercase()
                        val filtered = students.filter { s ->
                            (statusFilter == "ALL" || s.status == statusFilter) &&
                                (deptFilter == null || s.department == deptFilter) &&
                                (q.isEmpty() || s.name.lowercase().contains(q) || s.admissionNumber.lowercase().contains(q) || s.mobile.contains(q) || s.departmentName.lowercase().contains(q))
                        }.let { list ->
                            when (sortKey) {
                                "NAME" -> list.sortedBy { it.name.lowercase() }
                                "ADMISSION" -> list.sortedBy { it.admissionNumber.lowercase() }
                                "BALANCE" -> list.sortedByDescending { it.feeSummary?.balance?.toDoubleOrNull() ?: 0.0 }
                                else -> list
                            }
                        }

                        val dirListState = rememberLazyListState()
                        Box(modifier = Modifier.fillMaxSize()) {
                            LazyColumn(
                                state = dirListState,
                                modifier = Modifier.fillMaxSize(),
                                contentPadding = PaddingValues(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                item {
                                    PageTitleCard(
                                        eyebrow = "Student Directory",
                                        title = "Students & Admissions",
                                        subtitle = "${filtered.size} matching profiles",
                                        icon = Icons.Outlined.School,
                                        actionLabel = if (canManage) "Admit Student" else null,
                                        onAction = { prefillEnquiryForAdmission = null; showAdmissionWizard = true },
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.End,
                                    ) {
                                        OutlinedButton(
                                            onClick = {
                                                shareCsvFile(
                                                    context = context,
                                                    fileName = "mit-students.csv",
                                                    headers = listOf("Admission #", "Name", "Mobile", "Email", "Department", "Status", "Balance"),
                                                    rows = filtered.map { s ->
                                                        listOf(s.admissionNumber, s.name, s.mobile, s.email, s.departmentName, s.status, s.feeSummary?.balance ?: "0")
                                                    },
                                                )
                                            },
                                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                                        ) {
                                            Icon(Icons.Outlined.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text("Export CSV (${filtered.size})")
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    MitSearchField(searchQuery, { searchQuery = it }, "Search name, admission #, mobile...")
                                Spacer(modifier = Modifier.height(8.dp))
                                FilterChipRow(
                                    options = listOf("ALL" to "Active List", "ACTIVE" to "Active", "INACTIVE" to "Inactive", "ARCHIVED" to "Archived"),
                                    selectedKey = statusFilter,
                                    onSelect = { statusFilter = it; selectedIds = emptySet() },
                                )
                                if (departments.isNotEmpty()) {
                                    Spacer(modifier = Modifier.height(6.dp))
                                    FilterChipRow(
                                        options = listOf("ALL" to "All Depts") + departments.map { "${it.id}" to it.name },
                                        selectedKey = deptFilter?.toString() ?: "ALL",
                                        onSelect = { deptFilter = if (it == "ALL") null else it.toIntOrNull() },
                                    )
                                }
                                Spacer(modifier = Modifier.height(6.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Box(modifier = Modifier.weight(1f)) {
                                        FilterChipRow(
                                            options = listOf("NEWEST" to "Newest", "NAME" to "A–Z", "ADMISSION" to "Adm #", "BALANCE" to "Due"),
                                            selectedKey = sortKey,
                                            onSelect = { sortKey = it },
                                        )
                                    }
                                    if (canManage && statusFilter != "ARCHIVED") {
                                        TextButton(onClick = {
                                            multiSelectMode = !multiSelectMode
                                            if (!multiSelectMode) selectedIds = emptySet()
                                        }) {
                                            Text(if (multiSelectMode) "Cancel Select" else "Select")
                                        }
                                    }
                                }
                                if (multiSelectMode && selectedIds.isNotEmpty()) {
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Button(
                                        onClick = { showBulkArchiveConfirm = true },
                                        colors = ButtonDefaults.buttonColors(containerColor = colors.danger, contentColor = colors.onBrand),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Text("Archive ${selectedIds.size} Selected Students")
                                    }
                                }
                            }

                            if (filtered.isEmpty()) {
                                item { EmptyState(title = "No matching students", message = "Adjust filters or admit a new student.") }
                            } else {
                                items(filtered, key = { it.id }) { st ->
                                    MitCard(onClick = {
                                        if (multiSelectMode) {
                                            selectedIds = if (st.id in selectedIds) selectedIds - st.id else selectedIds + st.id
                                        } else {
                                            selectedStudent = st
                                        }
                                    }) {
                                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            if (multiSelectMode) {
                                                Checkbox(
                                                    checked = st.id in selectedIds,
                                                    onCheckedChange = { c -> selectedIds = if (c) selectedIds + st.id else selectedIds - st.id },
                                                )
                                            }
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(st.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                                Text("${st.admissionNumber} · ${st.departmentName}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                            }
                                            StatusBadge(text = st.status)
                                        }
                                        st.feeSummary?.let { fee ->
                                            Spacer(modifier = Modifier.height(8.dp))
                                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Text(fee.courseName ?: "Enrollment", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                                Text(
                                                    text = "Bal: ${formatInr(fee.balance)}",
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = if ((fee.balance.toDoubleOrNull() ?: 0.0) > 0) colors.warn else colors.success,
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                            ScrollToTopFab(
                                listState = dirListState,
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .padding(16.dp),
                            )
                        }
                    }

                    1 -> {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                SectionHeader(title = "Enrollments", subtitle = "${enrollments.size} course enrollments")
                            }
                            items(enrollments, key = { it.id }) { enr ->
                                MitCard {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(enr.studentName, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                            Text("${enr.courseName} · ${enr.packageName} · ${enr.enrolledOn}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                        }
                                        StatusBadge(text = enr.status)
                                    }
                                    if (enr.modules.isNotEmpty()) {
                                        Spacer(modifier = Modifier.height(8.dp))
                                        enr.modules.forEach { m ->
                                            Text(
                                                "• ${m.moduleName}" + (m.batchName?.let { " → Batch: $it" } ?: " (Unassigned batch)"),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = colors.muted,
                                            )
                                        }
                                    }
                                    if (canManage) {
                                        Spacer(modifier = Modifier.height(8.dp))
                                        FilterChipRow(
                                            options = listOf("ACTIVE" to "Active", "PAUSED" to "Paused", "COMPLETED" to "Completed", "CANCELLED" to "Cancelled"),
                                            selectedKey = enr.status,
                                            onSelect = { nextStatus ->
                                                if (nextStatus != enr.status) {
                                                    scope.launch {
                                                        runCatching {
                                                            container.api.updateEnrollment(enr.id, buildJsonObject { put("status", nextStatus) })
                                                            feedback = "Enrollment marked $nextStatus."
                                                            loadAll(true)
                                                        }
                                                    }
                                                }
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }

                    2 -> {
                        val eq = enquirySearch.trim().lowercase()
                        val filteredEnq = enquiries.filter { e ->
                            (enquiryStatusFilter == "ALL" || e.status == enquiryStatusFilter) &&
                                (eq.isEmpty() || e.name.lowercase().contains(eq) || e.phone.contains(eq) || (e.courseName ?: "").lowercase().contains(eq) || e.notes.lowercase().contains(eq))
                        }

                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                SectionHeader(
                                    title = "Admissions Enquiries",
                                    subtitle = "${filteredEnq.size} leads",
                                    actionLabel = "Log Lead",
                                    onAction = { editingEnquiry = null; showEnquiryModal = true },
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                MitSearchField(enquirySearch, { enquirySearch = it }, "Search lead, phone, course, notes...")
                                Spacer(modifier = Modifier.height(8.dp))
                                FilterChipRow(
                                    options = listOf(
                                        "ALL" to "All",
                                        "NEW" to "New",
                                        "CONTACTED" to "Contacted",
                                        "DEMO_SCHEDULED" to "Demo",
                                        "FOLLOW_UP" to "Follow Up",
                                        "CONVERTED" to "Converted",
                                        "CLOSED" to "Closed",
                                    ),
                                    selectedKey = enquiryStatusFilter,
                                    onSelect = { enquiryStatusFilter = it },
                                )
                            }
                            if (filteredEnq.isEmpty()) {
                                item { EmptyState(title = "No enquiries found", message = "Tap Log Lead to capture a walk-in or phone enquiry.") }
                            } else {
                                items(filteredEnq, key = { it.id }) { enq ->
                                    MitCard {
                                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(enq.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                                Text(
                                                    listOfNotNull(enq.phone.ifBlank { null }, enq.courseName, enq.source.ifBlank { null }).joinToString(" · "),
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = colors.muted,
                                                )
                                                if (!enq.followUpDate.isNullOrBlank()) {
                                                    Text("Follow-up: ${enq.followUpDate}", style = MaterialTheme.typography.labelSmall, color = colors.brand)
                                                }
                                            }
                                            StatusBadge(text = enq.status)
                                        }
                                        if (enq.notes.isNotBlank()) {
                                            Spacer(modifier = Modifier.height(6.dp))
                                            Text(enq.notes, style = MaterialTheme.typography.bodySmall, color = colors.ink)
                                        }
                                        Spacer(modifier = Modifier.height(8.dp))
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            OutlinedButton(onClick = { editingEnquiry = enq; showEnquiryModal = true }) { Text("Edit") }
                                            if (enq.status != "CONVERTED") {
                                                Button(onClick = {
                                                    prefillEnquiryForAdmission = enq
                                                    showAdmissionWizard = true
                                                }) { Text("Convert") }
                                            }
                                            TextButton(onClick = { deleteEnquiryTarget = enq }) { Text("Delete", color = colors.danger) }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showBulkArchiveConfirm) {
        ConfirmActionDialog(
            title = "Archive Selected Students",
            message = "Archive ${selectedIds.size} selected student profiles? They will be moved to Archived.",
            confirmLabel = "Archive All",
            onDismiss = { showBulkArchiveConfirm = false },
            onConfirm = {
                scope.launch {
                    try {
                        selectedIds.forEach { id -> container.api.archiveStudent(id) }
                        feedback = "Archived ${selectedIds.size} students."
                        selectedIds = emptySet()
                        multiSelectMode = false
                        showBulkArchiveConfirm = false
                        loadAll(true)
                    } catch (t: Throwable) {
                        showBulkArchiveConfirm = false
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    selectedStudent?.let { st ->
        StudentDetailDialog(
            container = container,
            student = st,
            studentEnrollments = enrollments.filter { it.student == st.id },
            canManage = canManage,
            onDismiss = { selectedStudent = null },
            onEditStudent = { selectedStudent = null; editingStudent = st },
            onEnrollCourse = { selectedStudent = null; enrollTargetStudent = st },
            onCredentialsIssued = { creds ->
                issuedCreds = creds
                onRecordCredential(creds.person, "STUDENT", creds.username, creds.password)
            },
            onArchiveOrRestore = { archive ->
                scope.launch {
                    try {
                        if (archive) container.api.archiveStudent(st.id)
                        else container.api.restoreStudent(st.id)
                        selectedStudent = null
                        feedback = if (archive) "Archived ${st.name}." else "Restored ${st.name}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    editingStudent?.let { st ->
        EditStudentDialog(
            student = st,
            departments = departments,
            onDismiss = { editingStudent = null },
            onSave = { body, onErr ->
                scope.launch {
                    try {
                        container.api.updateStudent(st.id, body)
                        editingStudent = null
                        feedback = "Updated ${st.name}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        onErr(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }

    enrollTargetStudent?.let { st ->
        AddEnrollmentDialog(
            container = container,
            student = st,
            courses = courses,
            packages = packages,
            modules = modules,
            onDismiss = { enrollTargetStudent = null },
            onCompleted = {
                enrollTargetStudent = null
                feedback = "Enrolled ${st.name} in new course."
                loadAll(true)
            },
        )
    }

    if (showAdmissionWizard) {
        AdmissionWizardDialog(
            container = container,
            departments = departments,
            courses = courses,
            packages = packages,
            modules = modules,
            prefillEnquiry = prefillEnquiryForAdmission,
            onDismiss = { showAdmissionWizard = false },
            onCompleted = { createdStudent, rawPassword ->
                showAdmissionWizard = false
                onRecordCredential(createdStudent.name, "STUDENT", createdStudent.admissionNumber, rawPassword)
                val srcEnq = prefillEnquiryForAdmission
                if (srcEnq != null) {
                    scope.launch {
                        runCatching { container.api.convertEnquiry(srcEnq.id, EnquiryConvertRequest(studentId = createdStudent.id)) }
                        loadAll(true)
                    }
                } else {
                    loadAll(true)
                }
                feedback = "Admitted ${createdStudent.name} (#${createdStudent.admissionNumber})."
            },
        )
    }

    if (showEnquiryModal) {
        EnquiryFormDialog(
            existing = editingEnquiry,
            departments = departments,
            courses = courses,
            onDismiss = { showEnquiryModal = false },
            onSave = { body ->
                scope.launch {
                    try {
                        if (editingEnquiry != null) container.api.updateEnquiry(editingEnquiry!!.id, body)
                        else container.api.createEnquiry(body)
                        showEnquiryModal = false
                        feedback = if (editingEnquiry != null) "Updated enquiry." else "Enquiry logged."
                        loadAll(true)
                    } catch (t: Throwable) {
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    deleteEnquiryTarget?.let { enq ->
        ConfirmActionDialog(
            title = "Delete Enquiry",
            message = "Delete admissions enquiry for '${enq.name}'?",
            onDismiss = { deleteEnquiryTarget = null },
            onConfirm = {
                scope.launch {
                    try {
                        container.api.deleteEnquiry(enq.id)
                        deleteEnquiryTarget = null
                        feedback = "Deleted enquiry."
                        loadAll(true)
                    } catch (t: Throwable) {
                        deleteEnquiryTarget = null
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    issuedCreds?.let { creds ->
        AlertDialog(
            onDismissRequest = { issuedCreds = null },
            title = { Text("Credentials Issued") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    DetailRow("Person", creds.person)
                    DetailRow("Username", creds.username)
                    DetailRow("New Password", creds.password)
                }
            },
            confirmButton = { Button(onClick = { issuedCreds = null }) { Text("Done") } },
        )
    }
}

@Composable
private fun StudentDetailDialog(
    container: AppContainer,
    student: StudentDto,
    studentEnrollments: List<EnrollmentDto>,
    canManage: Boolean,
    onDismiss: () -> Unit,
    onEditStudent: () -> Unit,
    onEnrollCourse: () -> Unit,
    onCredentialsIssued: (CredentialResetResponse) -> Unit,
    onArchiveOrRestore: (archive: Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val colors = LocalMitColors.current
    var eligibility by remember { mutableStateOf<CertificateEligibilityResponse?>(null) }
    var history by remember { mutableStateOf<List<StatusHistoryDto>>(emptyList()) }
    var err by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(student.id) {
        runCatching { eligibility = container.api.getCertificateEligibility(student.id) }
        runCatching { history = container.api.getStatusHistory(student = student.id).results }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(student.name)
                Text("${student.admissionNumber} · ${student.departmentName}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
            }
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth().heightIn(max = 440.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (err != null) ErrorBanner(message = err.orEmpty())
                DetailRow("Status", student.status)
                DetailRow("Username", student.username ?: student.admissionNumber)
                DetailRow("Mobile", student.mobile)
                DetailRow("Email", student.email)
                DetailRow("Admission Date", student.admissionDate)

                if (studentEnrollments.isNotEmpty()) {
                    HorizontalDivider()
                    Text("Courses (${studentEnrollments.size})", style = MaterialTheme.typography.titleSmall)
                    studentEnrollments.forEach { e ->
                        Text("• ${e.courseName} (${e.status}) · ${e.packageName}", style = MaterialTheme.typography.bodySmall)
                    }
                }

                student.feeSummary?.let { f ->
                    HorizontalDivider()
                    Text("Fee Summary (${f.courseName ?: "Course"})", style = MaterialTheme.typography.titleSmall)
                    DetailRow("Total Fee", formatInr(f.totalFee))
                    DetailRow("Paid", formatInr(f.totalPaid))
                    DetailRow("Balance", formatInr(f.balance))
                }

                eligibility?.enrollments?.takeIf { it.isNotEmpty() }?.let { list ->
                    HorizontalDivider()
                    Text("Certificate Eligibility", style = MaterialTheme.typography.titleSmall)
                    list.forEach { row ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(row.courseName, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                            StatusBadge(text = if (row.eligible) "ELIGIBLE" else "PENDING", tone = if (row.eligible) BadgeTone.SUCCESS else BadgeTone.WARN)
                        }
                        if (row.reasons.isNotEmpty()) Text(row.reasons.joinToString(" · "), style = MaterialTheme.typography.labelSmall, color = colors.muted)
                    }
                }

                if (history.isNotEmpty()) {
                    HorizontalDivider()
                    Text("Status History", style = MaterialTheme.typography.titleSmall)
                    history.take(5).forEach { h ->
                        Text("${h.previousStatus} → ${h.newStatus} (${h.changedAt.take(10)})", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }

                if (canManage) {
                    HorizontalDivider()
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = onEditStudent, modifier = Modifier.weight(1f)) { Text("Edit Profile") }
                        OutlinedButton(onClick = onEnrollCourse, modifier = Modifier.weight(1f)) { Text("+ Enroll") }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    try {
                                        onCredentialsIssued(container.api.resetStudentCredentials(student.id))
                                    } catch (t: Throwable) {
                                        err = ApiErrorParser.parse(t)
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f),
                        ) { Text("Reset Login") }
                        OutlinedButton(
                            onClick = { onArchiveOrRestore(student.status != "ARCHIVED") },
                            modifier = Modifier.weight(1f),
                        ) { Text(if (student.status == "ARCHIVED") "Restore" else "Archive") }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}

@Composable
private fun EditStudentDialog(
    student: StudentDto,
    departments: List<DepartmentDto>,
    onDismiss: () -> Unit,
    onSave: (kotlinx.serialization.json.JsonObject, (String) -> Unit) -> Unit,
) {
    var name by remember { mutableStateOf(student.name) }
    var mobile by remember { mutableStateOf(student.mobile) }
    var email by remember { mutableStateOf(student.email) }
    var status by remember { mutableStateOf(student.status) }
    var deptId by remember { mutableStateOf(student.department ?: departments.firstOrNull()?.id ?: 0) }
    var err by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Edit ${student.name}") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (departments.isNotEmpty()) {
                    FilterChipRow(departments.map { "${it.id}" to it.name }, "$deptId") { deptId = it.toIntOrNull() ?: deptId }
                }
                FilterChipRow(listOf("ACTIVE" to "Active", "INACTIVE" to "Inactive"), status) { status = it }
            }
        },
        confirmButton = {
            Button(enabled = name.isNotBlank() && deptId > 0, onClick = {
                onSave(
                    buildJsonObject {
                        put("name", name.trim())
                        put("mobile", mobile.trim())
                        put("email", email.trim())
                        put("department", deptId)
                        put("status", status)
                    },
                ) { e -> err = e }
            }) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun AddEnrollmentDialog(
    container: AppContainer,
    student: StudentDto,
    courses: List<CourseDto>,
    packages: List<CourseModulePackageDto>,
    modules: List<CourseModuleDto>,
    onDismiss: () -> Unit,
    onCompleted: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var courseId by remember { mutableStateOf(courses.firstOrNull()?.id ?: 0) }
    var selectionType by remember { mutableStateOf("FIXED") }
    var selectedPkgId by remember { mutableStateOf<Int?>(null) }
    var selectedModuleIds by remember { mutableStateOf<Set<Int>>(emptySet()) }
    var discountAmount by remember { mutableStateOf("0") }
    var discountReason by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    val coursePackages = remember(courseId, packages) { packages.filter { it.course == courseId || courseId in it.courses } }
    val courseModules = remember(courseId, modules) { modules.filter { it.course == courseId } }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Enroll ${student.name}") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                FilterChipRow(courses.map { "${it.id}" to "${it.name} (${formatInr(it.standardFee)})" }, "$courseId") {
                    courseId = it.toIntOrNull() ?: courseId
                    selectedPkgId = null
                    selectedModuleIds = emptySet()
                }
                FilterChipRow(listOf("FIXED" to "Fixed Package", "CUSTOM" to "Custom Modules"), selectionType) { selectionType = it }
                if (selectionType == "FIXED" && coursePackages.isNotEmpty()) {
                    FilterChipRow(
                        options = listOf("ALL" to "All Modules") + coursePackages.map { "${it.id}" to "${it.name} (${formatInr(it.effectiveFee)})" },
                        selectedKey = selectedPkgId?.toString() ?: "ALL",
                        onSelect = { selectedPkgId = if (it == "ALL") null else it.toIntOrNull() },
                    )
                } else if (selectionType == "CUSTOM") {
                    courseModules.forEach { m ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = m.id in selectedModuleIds, onCheckedChange = { c ->
                                selectedModuleIds = if (c) selectedModuleIds + m.id else selectedModuleIds - m.id
                            })
                            Text(m.name, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                OutlinedTextField(value = discountAmount, onValueChange = { discountAmount = it }, label = { Text("Discount Amount") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = discountReason, onValueChange = { discountReason = it }, label = { Text("Discount Reason") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = !busy && courseId > 0, onClick = {
                busy = true
                err = null
                scope.launch {
                    try {
                        container.api.createEnrollment(
                            buildJsonObject {
                                put("student", student.id)
                                put("course", courseId)
                                put("selection_type", selectionType)
                                put("enrolled_on", LocalDate.now().toString())
                                if (selectionType == "FIXED" && selectedPkgId != null) put("package", selectedPkgId!!)
                                if (selectionType == "CUSTOM" && selectedModuleIds.isNotEmpty()) put("module_ids", JsonArray(selectedModuleIds.map { JsonPrimitive(it) }))
                                val disc = discountAmount.toDoubleOrNull() ?: 0.0
                                if (disc > 0) {
                                    put("discount_amount", discountAmount.trim())
                                    put("discount_reason", discountReason.trim())
                                }
                            },
                        )
                        onCompleted()
                    } catch (t: Throwable) {
                        err = ApiErrorParser.parse(t)
                        busy = false
                    }
                }
            }) { Text(if (busy) "Enrolling..." else "Confirm Enrollment") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun AdmissionWizardDialog(
    container: AppContainer,
    departments: List<DepartmentDto>,
    courses: List<CourseDto>,
    packages: List<CourseModulePackageDto>,
    modules: List<CourseModuleDto>,
    prefillEnquiry: EnquiryDto?,
    onDismiss: () -> Unit,
    onCompleted: (StudentDto, String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var step by remember { mutableIntStateOf(0) }
    var admissionNumber by remember { mutableStateOf("") }
    var name by remember { mutableStateOf(prefillEnquiry?.name ?: "") }
    var mobile by remember { mutableStateOf(prefillEnquiry?.phone ?: "") }
    var email by remember { mutableStateOf(prefillEnquiry?.email ?: "") }
    var deptId by remember { mutableStateOf(prefillEnquiry?.department ?: departments.firstOrNull()?.id ?: 0) }
    var password by remember { mutableStateOf("Student@123") }

    var courseId by remember { mutableStateOf(prefillEnquiry?.course ?: courses.firstOrNull()?.id ?: 0) }
    var selectionType by remember { mutableStateOf("FIXED") }
    var selectedPkgId by remember { mutableStateOf<Int?>(null) }
    var selectedModuleIds by remember { mutableStateOf<Set<Int>>(emptySet()) }

    var discountAmount by remember { mutableStateOf("0") }
    var discountReason by remember { mutableStateOf("") }
    var initialPayment by remember { mutableStateOf("") }
    var paymentMethod by remember { mutableStateOf("CASH") }

    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }

    val coursePackages = remember(courseId, packages) { packages.filter { it.course == courseId || courseId in it.courses } }
    val courseModules = remember(courseId, modules) { modules.filter { it.course == courseId } }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text("Student Admission")
                Text("Step ${step + 1} of 3", style = MaterialTheme.typography.bodySmall)
            }
        },
        text = {
            Column(modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(message = err.orEmpty())
                when (step) {
                    0 -> {
                        OutlinedTextField(value = admissionNumber, onValueChange = { admissionNumber = it }, label = { Text("Admission Number *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Initial Login Password (min 8) *") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                        PasswordStrengthChecklist(password = password)
                        if (departments.isNotEmpty()) {
                            Text("Department", style = MaterialTheme.typography.labelMedium)
                            FilterChipRow(departments.map { "${it.id}" to it.name }, "$deptId") { deptId = it.toIntOrNull() ?: deptId }
                        }
                    }
                    1 -> {
                        Text("Select Course", style = MaterialTheme.typography.labelMedium)
                        FilterChipRow(courses.map { "${it.id}" to "${it.name} (${formatInr(it.standardFee)})" }, "$courseId") {
                            courseId = it.toIntOrNull() ?: courseId
                            selectedPkgId = null
                            selectedModuleIds = emptySet()
                        }
                        FilterChipRow(listOf("FIXED" to "Fixed Package", "CUSTOM" to "Custom Modules"), selectionType) { selectionType = it }
                        if (selectionType == "FIXED" && coursePackages.isNotEmpty()) {
                            FilterChipRow(
                                options = listOf("ALL" to "All Modules") + coursePackages.map { "${it.id}" to "${it.name} (${formatInr(it.effectiveFee)})" },
                                selectedKey = selectedPkgId?.toString() ?: "ALL",
                                onSelect = { selectedPkgId = if (it == "ALL") null else it.toIntOrNull() },
                            )
                        } else if (selectionType == "CUSTOM") {
                            courseModules.forEach { m ->
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(checked = m.id in selectedModuleIds, onCheckedChange = { c ->
                                        selectedModuleIds = if (c) selectedModuleIds + m.id else selectedModuleIds - m.id
                                    })
                                    Text(m.name, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                    2 -> {
                        val baseFee = courseCoursesFee(courseId, selectionType, selectedPkgId, courses, packages)
                        Text("Course Base Fee: ${formatInr(baseFee)}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        OutlinedTextField(value = discountAmount, onValueChange = { discountAmount = it }, label = { Text("Discount Amount") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = discountReason, onValueChange = { discountReason = it }, label = { Text("Discount Reason (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = initialPayment, onValueChange = { initialPayment = it }, label = { Text("Initial Payment (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        FilterChipRow(listOf("CASH" to "Cash", "BANK" to "Bank", "CARD" to "Card", "OTHER" to "Other"), paymentMethod) { paymentMethod = it }
                    }
                }
            }
        },
        confirmButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (step > 0) TextButton(onClick = { step-- }) { Text("Back") }
                if (step < 2) {
                    Button(enabled = (step != 0 || (admissionNumber.isNotBlank() && name.isNotBlank() && password.length >= 8 && deptId > 0)), onClick = { step++ }) { Text("Next") }
                } else {
                    Button(enabled = !busy, onClick = {
                        busy = true
                        err = null
                        scope.launch {
                            try {
                                val body = buildJsonObject {
                                    put("admission_number", admissionNumber.trim())
                                    put("name", name.trim())
                                    put("department", deptId)
                                    put("mobile", mobile.trim())
                                    put("email", email.trim())
                                    put("admission_date", LocalDate.now().toString())
                                    put("account_username", admissionNumber.trim())
                                    put("account_password", password)
                                    if (courseId > 0) {
                                        put("course", courseId)
                                        put("selection_type", selectionType)
                                        if (selectionType == "FIXED" && selectedPkgId != null) put("package", selectedPkgId!!)
                                        if (selectionType == "CUSTOM" && selectedModuleIds.isNotEmpty()) put("module_ids", JsonArray(selectedModuleIds.map { JsonPrimitive(it) }))
                                    }
                                    val disc = discountAmount.toDoubleOrNull() ?: 0.0
                                    if (disc > 0) { put("discount_amount", discountAmount.trim()); put("discount_reason", discountReason.trim()) }
                                    val pay = initialPayment.toDoubleOrNull()
                                    if (pay != null && pay > 0) { put("payment_amount", initialPayment.trim()); put("payment_method", paymentMethod) }
                                }
                                onCompleted(container.api.createStudent(body), password)
                            } catch (t: Throwable) {
                                err = ApiErrorParser.parse(t)
                                busy = false
                            }
                        }
                    }) { Text(if (busy) "Admitting..." else "Admit Student") }
                }
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

private fun courseCoursesFee(
    courseId: Int,
    selectionType: String,
    pkgId: Int?,
    courses: List<CourseDto>,
    packages: List<CourseModulePackageDto>,
): Double {
    if (selectionType == "FIXED" && pkgId != null) {
        val pkg = packages.firstOrNull { it.id == pkgId }
        if (pkg != null) return pkg.effectiveFee.toDoubleOrNull() ?: 0.0
    }
    return courses.firstOrNull { it.id == courseId }?.standardFee?.toDoubleOrNull() ?: 0.0
}

@Composable
private fun EnquiryFormDialog(
    existing: EnquiryDto?,
    departments: List<DepartmentDto>,
    courses: List<CourseDto>,
    onDismiss: () -> Unit,
    onSave: (kotlinx.serialization.json.JsonObject) -> Unit,
) {
    var name by remember { mutableStateOf(existing?.name ?: "") }
    var phone by remember { mutableStateOf(existing?.phone ?: "") }
    var email by remember { mutableStateOf(existing?.email ?: "") }
    var source by remember { mutableStateOf(existing?.source ?: "Walk-in") }
    var status by remember { mutableStateOf(existing?.status ?: "NEW") }
    var followUpDate by remember { mutableStateOf(existing?.followUpDate ?: "") }
    var notes by remember { mutableStateOf(existing?.notes ?: "") }
    var courseId by remember { mutableStateOf(existing?.course ?: courses.firstOrNull()?.id) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (existing == null) "Log Admissions Enquiry" else "Edit Enquiry") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Prospective Student Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = source, onValueChange = { source = it }, label = { Text("Source (Walk-in / Referral / Call)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (existing != null) {
                    FilterChipRow(
                        options = listOf("NEW" to "New", "CONTACTED" to "Contacted", "DEMO_SCHEDULED" to "Demo", "FOLLOW_UP" to "Follow Up", "CLOSED" to "Closed"),
                        selectedKey = status,
                        onSelect = { status = it },
                    )
                    OutlinedTextField(value = followUpDate, onValueChange = { followUpDate = it }, label = { Text("Follow-up Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
                if (courses.isNotEmpty()) {
                    FilterChipRow(courses.map { "${it.id}" to it.name }, courseId?.toString() ?: "") { courseId = it.toIntOrNull() }
                }
                OutlinedTextField(value = notes, onValueChange = { notes = it }, label = { Text("Counselor Notes") }, minLines = 2, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = name.isNotBlank(), onClick = {
                val dept = courses.firstOrNull { it.id == courseId }?.department ?: departments.firstOrNull()?.id
                onSave(
                    buildJsonObject {
                        put("name", name.trim())
                        put("phone", phone.trim())
                        put("email", email.trim())
                        put("source", source.trim())
                        put("status", status)
                        if (followUpDate.isNotBlank()) put("follow_up_date", followUpDate.trim())
                        put("notes", notes.trim())
                        if (dept != null) put("department", dept)
                        if (courseId != null) put("course", courseId!!)
                    },
                )
            }) { Text(if (existing == null) "Save Lead" else "Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
