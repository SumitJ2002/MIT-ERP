package com.milestoneinstitute.miterp.ui.screens

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.core.network.ApiErrorParser
import com.milestoneinstitute.miterp.core.network.dto.*
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.ui.components.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.time.LocalDate

@Composable
fun DepartmentsScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val canManage = user.role.uppercase() in setOf("ADMIN", "STAFF")

    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var departments by remember { mutableStateOf<List<DepartmentDto>>(emptyList()) }
    var search by remember { mutableStateOf("") }

    var editingDept by remember { mutableStateOf<DepartmentDto?>(null) }
    var showDeptModal by remember { mutableStateOf(false) }
    var deleteDeptTarget by remember { mutableStateOf<DepartmentDto?>(null) }

    fun load(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                departments = container.api.getDepartments(pageSize = 200).results
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id) { load() }

    val q = search.trim().lowercase()
    val filtered = departments.filter { q.isEmpty() || it.name.lowercase().contains(q) || it.description.lowercase().contains(q) }
    val listState = rememberLazyListState()

    MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { load(true) }) {
        Box(modifier = Modifier.fillMaxSize()) {
            LazyColumn(
                state = listState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (!feedback.isNullOrBlank()) item { FeedbackBanner(feedback.orEmpty()) { feedback = null } }
                if (errorMsg != null) item { ErrorBanner(errorMsg.orEmpty(), onRetry = { load() }) }

                item {
                    PageTitleCard(
                        eyebrow = "Academic Divisions",
                        title = "Departments",
                        subtitle = "${filtered.size} departments",
                        icon = Icons.Outlined.AccountTree,
                        actionLabel = if (canManage) "New Dept" else null,
                        onAction = { editingDept = null; showDeptModal = true },
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    MitSearchField(search, { search = it }, "Search departments...")
                }
            if (loading && departments.isEmpty()) {
                item { LoadingScreen("Loading departments...") }
            } else {
                items(filtered, key = { it.id }) { dept ->
                    MitCard {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(dept.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                if (dept.description.isNotBlank()) Text(dept.description, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            StatusBadge(text = if (dept.isActive) "ACTIVE" else "INACTIVE")
                        }
                        if (canManage) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = { editingDept = dept; showDeptModal = true }) { Text("Edit") }
                                TextButton(onClick = {
                                    scope.launch {
                                        runCatching {
                                            container.api.updateDepartment(dept.id, buildJsonObject { put("is_active", !dept.isActive) })
                                            load(true)
                                        }
                                    }
                                }) { Text(if (dept.isActive) "Deactivate" else "Activate") }
                                TextButton(onClick = { deleteDeptTarget = dept }) { Text("Delete", color = colors.danger) }
                            }
                        }
                    }
                }
            }
        }
            ScrollToTopFab(
                listState = listState,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(16.dp),
            )
        }
    }

    if (showDeptModal) {
        var name by remember { mutableStateOf(editingDept?.name ?: "") }
        var desc by remember { mutableStateOf(editingDept?.description ?: "") }
        AlertDialog(
            onDismissRequest = { showDeptModal = false },
            title = { Text(if (editingDept == null) "Create Department" else "Edit Department") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Department Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank(), onClick = {
                    scope.launch {
                        try {
                            val body = buildJsonObject { put("name", name.trim()); put("description", desc.trim()) }
                            if (editingDept != null) container.api.updateDepartment(editingDept!!.id, body)
                            else container.api.createDepartment(body)
                            showDeptModal = false
                            feedback = if (editingDept != null) "Updated department." else "Created department $name."
                            load(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text(if (editingDept == null) "Create" else "Save") }
            },
            dismissButton = { TextButton(onClick = { showDeptModal = false }) { Text("Cancel") } },
        )
    }

    deleteDeptTarget?.let { d ->
        ConfirmActionDialog("Delete Department", "Delete department '${d.name}'?", onDismiss = { deleteDeptTarget = null }) {
            scope.launch {
                try {
                    container.api.deleteDepartment(d.id)
                    deleteDeptTarget = null
                    feedback = "Deleted department."
                    load(true)
                } catch (t: Throwable) {
                    deleteDeptTarget = null
                    errorMsg = ApiErrorParser.parse(t)
                }
            }
        }
    }
}

@Composable
fun FacultyScreen(
    container: AppContainer,
    user: UserProfileDto,
    onRecordCredential: (person: String, roleType: String, username: String, password: String) -> Unit = { _, _, _, _ -> },
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canManage = role in setOf("ADMIN", "STAFF")
    val showOpsTab = role in setOf("ADMIN", "STAFF", "FACULTY")

    var activeTab by remember { mutableIntStateOf(0) } // 0=Directory, 1=Tasks & Reports
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var faculty by remember { mutableStateOf<List<FacultyDto>>(emptyList()) }
    var tasks by remember { mutableStateOf<List<FacultyTaskDto>>(emptyList()) }
    var reports by remember { mutableStateOf<List<FacultyReportDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }

    var search by remember { mutableStateOf("") }
    var editingFaculty by remember { mutableStateOf<FacultyDto?>(null) }
    var showFacultyModal by remember { mutableStateOf(false) }
    var deleteFacultyTarget by remember { mutableStateOf<FacultyDto?>(null) }

    var showAddTask by remember { mutableStateOf(false) }
    var deleteTaskTarget by remember { mutableStateOf<FacultyTaskDto?>(null) }
    var showAddReport by remember { mutableStateOf(false) }
    var reviewReportTarget by remember { mutableStateOf<FacultyReportDto?>(null) }
    var issuedCreds by remember { mutableStateOf<CredentialResetResponse?>(null) }

    fun loadAll(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val fDef = async { container.api.getFaculty(pageSize = 200).results }
                    val tDef = async {
                        if (showOpsTab) runCatching { container.api.getFacultyTasks(pageSize = 200).results }.getOrDefault(emptyList())
                        else emptyList()
                    }
                    val rDef = async {
                        if (showOpsTab) runCatching { container.api.getFacultyReports(pageSize = 200).results }.getOrDefault(emptyList())
                        else emptyList()
                    }
                    val bDef = async { runCatching { container.api.getBatches(pageSize = 100).results }.getOrDefault(emptyList()) }
                    faculty = fDef.await()
                    tasks = tDef.await()
                    reports = rDef.await()
                    batches = bDef.await()
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id) { loadAll() }

    Column(modifier = Modifier.fillMaxSize()) {
        if (showOpsTab) {
            TabRow(selectedTabIndex = activeTab, containerColor = colors.surface, contentColor = colors.brand) {
                Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Directory (${faculty.size})") })
                Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Tasks & Reports") })
            }
        }

        if (!feedback.isNullOrBlank()) FeedbackBanner(feedback.orEmpty()) { feedback = null }
        if (errorMsg != null) Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() }) }

        if (loading && faculty.isEmpty()) {
            LoadingScreen("Loading faculty...")
        } else {
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                if (activeTab == 0) {
                    val q = search.trim().lowercase()
                    val filtered = faculty.filter { q.isEmpty() || it.name.lowercase().contains(q) || it.department.lowercase().contains(q) || it.email.lowercase().contains(q) }
                    val facListState = rememberLazyListState()
                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = facListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "Instructors & Operations",
                                    title = "Faculty Directory",
                                    subtitle = "${filtered.size} instructors",
                                    icon = Icons.Outlined.SupervisorAccount,
                                    actionLabel = if (canManage) "Add Faculty" else null,
                                    onAction = { editingFaculty = null; showFacultyModal = true },
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                MitSearchField(search, { search = it }, "Search faculty, department, email...")
                            }
                        items(filtered, key = { it.id }) { fac ->
                            MitCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(fac.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                        Text(listOfNotNull(fac.department.ifBlank { null }, fac.mobile.ifBlank { null }).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                        if (fac.email.isNotBlank()) Text(fac.email, style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                    }
                                    StatusBadge(text = if (fac.isActive) "ACTIVE" else "INACTIVE")
                                }
                                if (canManage) {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        OutlinedButton(onClick = { editingFaculty = fac; showFacultyModal = true }) { Text("Edit") }
                                        OutlinedButton(onClick = {
                                            scope.launch {
                                                try {
                                                    val res = container.api.resetFacultyCredentials(fac.id)
                                                    issuedCreds = res
                                                    onRecordCredential(res.person, "FACULTY", res.username, res.password)
                                                } catch (t: Throwable) {
                                                    errorMsg = ApiErrorParser.parse(t)
                                                }
                                            }
                                        }) { Text("Credentials") }
                                        TextButton(onClick = { deleteFacultyTarget = fac }) { Text("Delete", color = colors.danger) }
                                    }
                                }
                            }
                        }
                    }
                        ScrollToTopFab(
                            listState = facListState,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(16.dp),
                        )
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        item {
                            SectionHeader(
                                title = "Faculty Tasks",
                                subtitle = "${tasks.size} assigned tasks",
                                actionLabel = if (canManage) "Assign Task" else null,
                                onAction = { showAddTask = true },
                            )
                        }
                        items(tasks, key = { "task-${it.id}" }) { t ->
                            MitCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(t.title, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                        Text("${t.facultyName}" + (t.dueDate?.let { " · Due $it" } ?: ""), style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                    }
                                    StatusBadge(text = t.status)
                                }
                                if (t.details.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(t.details, style = MaterialTheme.typography.bodySmall)
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf("OPEN", "IN_PROGRESS", "DONE").forEach { st ->
                                        OutlinedButton(
                                            enabled = t.status != st,
                                            onClick = {
                                                scope.launch {
                                                    runCatching {
                                                        container.api.updateFacultyTask(t.id, buildJsonObject { put("status", st) })
                                                        loadAll(true)
                                                    }
                                                }
                                            },
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                        ) { Text(st.replace('_', ' '), style = MaterialTheme.typography.labelSmall) }
                                    }
                                    if (canManage) {
                                        TextButton(onClick = { deleteTaskTarget = t }) { Text("Delete", color = colors.danger) }
                                    }
                                }
                            }
                        }

                        item {
                            Spacer(modifier = Modifier.height(6.dp))
                            SectionHeader(
                                title = "Periodic Reports",
                                subtitle = "${reports.size} reports",
                                actionLabel = if (role == "FACULTY" || canManage) "Submit Report" else null,
                                onAction = { showAddReport = true },
                            )
                        }
                        items(reports, key = { "rep-${it.id}" }) { r ->
                            MitCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(r.facultyName, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                        Text("${r.periodStart} to ${r.periodEnd}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                    }
                                    StatusBadge(text = r.status)
                                }
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(r.details, style = MaterialTheme.typography.bodySmall, color = colors.ink)
                                if (r.adminRemarks.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text("Admin Remarks: ${r.adminRemarks}", style = MaterialTheme.typography.bodySmall, color = colors.brand)
                                }
                                if (canManage && r.status != "REVIEWED") {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    OutlinedButton(onClick = { reviewReportTarget = r }) { Text("Review Report") }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showFacultyModal) {
        var name by remember { mutableStateOf(editingFaculty?.name ?: "") }
        var dept by remember { mutableStateOf(editingFaculty?.department ?: "") }
        var mobile by remember { mutableStateOf(editingFaculty?.mobile ?: "") }
        var email by remember { mutableStateOf(editingFaculty?.email ?: "") }
        var isActive by remember { mutableStateOf(editingFaculty?.isActive ?: true) }
        var username by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("Faculty@123") }

        AlertDialog(
            onDismissRequest = { showFacultyModal = false },
            title = { Text(if (editingFaculty == null) "Add Faculty Member" else "Edit Faculty") },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = dept, onValueChange = { dept = it }, label = { Text("Department") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    if (editingFaculty == null) {
                        OutlinedTextField(value = username, onValueChange = { username = it }, label = { Text("Login Username *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password (min 8) *") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                        PasswordStrengthChecklist(password = password)
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Switch(checked = isActive, onCheckedChange = { isActive = it })
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Active Instructor")
                        }
                    }
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && (editingFaculty != null || (username.isNotBlank() && password.length >= 8)), onClick = {
                    scope.launch {
                        try {
                            val body = buildJsonObject {
                                put("name", name.trim())
                                put("department", dept.trim())
                                put("mobile", mobile.trim())
                                put("email", email.trim())
                                put("is_active", isActive)
                                if (editingFaculty == null) {
                                    put("account_username", username.trim())
                                    put("account_password", password)
                                }
                            }
                            if (editingFaculty != null) {
                                container.api.updateFaculty(editingFaculty!!.id, body)
                            } else {
                                container.api.createFaculty(body)
                                onRecordCredential(name.trim(), "FACULTY", username.trim(), password)
                            }
                            showFacultyModal = false
                            feedback = if (editingFaculty != null) "Updated faculty profile." else "Created faculty profile $name."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text(if (editingFaculty == null) "Create" else "Save") }
            },
            dismissButton = { TextButton(onClick = { showFacultyModal = false }) { Text("Cancel") } },
        )
    }

    deleteFacultyTarget?.let { f ->
        ConfirmActionDialog("Delete Faculty", "Delete '${f.name}'?", onDismiss = { deleteFacultyTarget = null }) {
            scope.launch {
                try {
                    container.api.deleteFaculty(f.id)
                    deleteFacultyTarget = null
                    feedback = "Deleted faculty."
                    loadAll(true)
                } catch (t: Throwable) {
                    deleteFacultyTarget = null
                    errorMsg = ApiErrorParser.parse(t)
                }
            }
        }
    }

    if (showAddTask) {
        var facId by remember { mutableStateOf(faculty.firstOrNull()?.id ?: 0) }
        var title by remember { mutableStateOf("") }
        var details by remember { mutableStateOf("") }
        var dueDate by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAddTask = false },
            title = { Text("Assign Faculty Task") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (faculty.isNotEmpty()) FilterChipRow(faculty.map { "${it.id}" to it.name }, "$facId", onSelect = { facId = it.toIntOrNull() ?: facId })
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Task Title *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = dueDate, onValueChange = { dueDate = it }, label = { Text("Due Date (YYYY-MM-DD, optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = details, onValueChange = { details = it }, label = { Text("Details") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = facId > 0 && title.isNotBlank(), onClick = {
                    scope.launch {
                        try {
                            container.api.createFacultyTask(buildJsonObject {
                                put("faculty", facId)
                                put("title", title.trim())
                                if (dueDate.isNotBlank()) put("due_date", dueDate.trim())
                                put("details", details.trim())
                            })
                            showAddTask = false
                            feedback = "Task assigned."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Assign") }
            },
            dismissButton = { TextButton(onClick = { showAddTask = false }) { Text("Cancel") } },
        )
    }

    deleteTaskTarget?.let { t ->
        ConfirmActionDialog("Delete Task", "Delete task '${t.title}'?", onDismiss = { deleteTaskTarget = null }) {
            scope.launch {
                try {
                    container.api.deleteFacultyTask(t.id)
                    deleteTaskTarget = null
                    feedback = "Deleted task."
                    loadAll(true)
                } catch (err: Throwable) {
                    deleteTaskTarget = null
                    errorMsg = ApiErrorParser.parse(err)
                }
            }
        }
    }

    if (showAddReport) {
        var details by remember { mutableStateOf("") }
        var batchId by remember { mutableStateOf<Int?>(batches.firstOrNull()?.id) }
        var facId by remember { mutableStateOf<Int?>(faculty.firstOrNull()?.id) }
        var periodStart by remember { mutableStateOf(LocalDate.now().withDayOfMonth(1).toString()) }
        var periodEnd by remember { mutableStateOf(LocalDate.now().toString()) }

        AlertDialog(
            onDismissRequest = { showAddReport = false },
            title = { Text("Submit Faculty Report") },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (canManage && faculty.isNotEmpty()) FilterChipRow(faculty.map { "${it.id}" to it.name }, facId?.toString() ?: "", onSelect = { facId = it.toIntOrNull() })
                    if (batches.isNotEmpty()) FilterChipRow(batches.map { "${it.id}" to it.name }, batchId?.toString() ?: "", onSelect = { batchId = it.toIntOrNull() })
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = periodStart, onValueChange = { periodStart = it }, label = { Text("From") }, singleLine = true, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = periodEnd, onValueChange = { periodEnd = it }, label = { Text("To") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                    OutlinedTextField(value = details, onValueChange = { details = it }, label = { Text("Report Summary *") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = details.isNotBlank(), onClick = {
                    scope.launch {
                        try {
                            container.api.createFacultyReport(buildJsonObject {
                                if (canManage && facId != null) put("faculty", facId!!)
                                if (batchId != null) put("batch", batchId!!)
                                put("period_start", periodStart.trim())
                                put("period_end", periodEnd.trim())
                                put("details", details.trim())
                                put("status", "SUBMITTED")
                            })
                            showAddReport = false
                            feedback = "Submitted faculty report."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showAddReport = false }) { Text("Cancel") } },
        )
    }

    reviewReportTarget?.let { rep ->
        var remarks by remember { mutableStateOf(rep.adminRemarks) }
        AlertDialog(
            onDismissRequest = { reviewReportTarget = null },
            title = { Text("Review Report · ${rep.facultyName}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(rep.details, style = MaterialTheme.typography.bodySmall)
                    OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Admin Remarks") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        try {
                            container.api.updateFacultyReport(rep.id, buildJsonObject {
                                put("status", "REVIEWED")
                                put("admin_remarks", remarks.trim())
                            })
                            reviewReportTarget = null
                            feedback = "Marked report as reviewed."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Mark Reviewed") }
            },
            dismissButton = { TextButton(onClick = { reviewReportTarget = null }) { Text("Cancel") } },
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
fun ManagingStaffScreen(
    container: AppContainer,
    user: UserProfileDto,
    onRecordCredential: (person: String, roleType: String, username: String, password: String) -> Unit = { _, _, _, _ -> },
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var staffList by remember { mutableStateOf<List<ManagingStaffDto>>(emptyList()) }
    var search by remember { mutableStateOf("") }

    var editingStaff by remember { mutableStateOf<ManagingStaffDto?>(null) }
    var showStaffModal by remember { mutableStateOf(false) }
    var deleteStaffTarget by remember { mutableStateOf<ManagingStaffDto?>(null) }
    var issuedCreds by remember { mutableStateOf<CredentialResetResponse?>(null) }

    fun load(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                staffList = container.api.getManagingStaff(pageSize = 200).results
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id) { load() }

    val q = search.trim().lowercase()
    val filtered = staffList.filter { q.isEmpty() || it.name.lowercase().contains(q) || it.designation.lowercase().contains(q) || (it.username ?: "").lowercase().contains(q) }
    val staffListState = rememberLazyListState()

    MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { load(true) }) {
        Box(modifier = Modifier.fillMaxSize()) {
            LazyColumn(
                state = staffListState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (!feedback.isNullOrBlank()) item { FeedbackBanner(feedback.orEmpty()) { feedback = null } }
                if (errorMsg != null) item { ErrorBanner(errorMsg.orEmpty(), onRetry = { load() }) }

                item {
                    PageTitleCard(
                        eyebrow = "Institute Administration",
                        title = "Managing Staff",
                        subtitle = "${filtered.size} administrative staff",
                        icon = Icons.Outlined.Badge,
                        actionLabel = "Add Staff",
                        onAction = { editingStaff = null; showStaffModal = true },
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    MitSearchField(search, { search = it }, "Search name, designation, username...")
                }
            if (loading && staffList.isEmpty()) {
                item { LoadingScreen("Loading managing staff...") }
            } else {
                items(filtered, key = { it.id }) { st ->
                    MitCard {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(st.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                Text(listOfNotNull(st.designation.ifBlank { null }, st.username?.let { "@$it" }).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                if (st.email.isNotBlank()) Text(st.email, style = MaterialTheme.typography.labelSmall, color = colors.muted)
                            }
                            StatusBadge(text = if (st.isActive) "ACTIVE" else "INACTIVE")
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedButton(onClick = { editingStaff = st; showStaffModal = true }) { Text("Edit") }
                            OutlinedButton(onClick = {
                                scope.launch {
                                    try {
                                        val res = container.api.resetManagingStaffCredentials(st.id)
                                        issuedCreds = res
                                        onRecordCredential(res.person, "STAFF", res.username, res.password)
                                    } catch (t: Throwable) {
                                        errorMsg = ApiErrorParser.parse(t)
                                    }
                                }
                            }) { Text("Credentials") }
                            TextButton(onClick = { deleteStaffTarget = st }) { Text("Delete", color = colors.danger) }
                        }
                    }
                }
            }
        }
            ScrollToTopFab(
                listState = staffListState,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(16.dp),
            )
        }
    }

    if (showStaffModal) {
        val rolePresets = remember {
            listOf(
                "Admissions Manager",
                "Fees & Discounts",
                "Student Support",
                "Operations Coordinator",
                "Events & News",
            )
        }
        var name by remember { mutableStateOf(editingStaff?.name ?: "") }
        var designation by remember { mutableStateOf(editingStaff?.designation ?: "Operations Coordinator") }
        var mobile by remember { mutableStateOf(editingStaff?.mobile ?: "") }
        var email by remember { mutableStateOf(editingStaff?.email ?: "") }
        var isActive by remember { mutableStateOf(editingStaff?.isActive ?: true) }
        var username by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("Staff@1234") }

        val selectedTokens = remember(designation) {
            designation.split(",").map { it.trim() }.filter { it.isNotBlank() }
        }

        AlertDialog(
            onDismissRequest = { showStaffModal = false },
            title = { Text(if (editingStaff == null) "Add Managing Staff" else "Edit Staff Profile") },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Text("Role / Designation Presets (multi-select)", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    @OptIn(ExperimentalLayoutApi::class)
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        rolePresets.forEach { preset ->
                            val isSelected = selectedTokens.any { it.equals(preset, ignoreCase = true) }
                            FilterChip(
                                selected = isSelected,
                                onClick = {
                                    val updated = if (isSelected) {
                                        selectedTokens.filterNot { it.equals(preset, ignoreCase = true) }
                                    } else {
                                        selectedTokens + preset
                                    }
                                    designation = updated.joinToString(", ")
                                },
                                label = { Text(preset, style = MaterialTheme.typography.labelSmall) },
                            )
                        }
                    }
                    OutlinedTextField(value = designation, onValueChange = { designation = it }, label = { Text("Designation (comma-separated)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    if (editingStaff == null) {
                        OutlinedTextField(value = username, onValueChange = { username = it }, label = { Text("Username *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password (min 8) *") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                        PasswordStrengthChecklist(password = password)
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Switch(checked = isActive, onCheckedChange = { isActive = it })
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Active Staff")
                        }
                    }
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && (editingStaff != null || (username.isNotBlank() && password.length >= 8)), onClick = {
                    scope.launch {
                        try {
                            val body = buildJsonObject {
                                put("name", name.trim())
                                put("designation", designation.trim())
                                put("mobile", mobile.trim())
                                put("email", email.trim())
                                put("is_active", isActive)
                                if (editingStaff == null) {
                                    put("account_username", username.trim())
                                    put("account_password", password)
                                }
                            }
                            if (editingStaff != null) {
                                container.api.updateManagingStaff(editingStaff!!.id, body)
                            } else {
                                container.api.createManagingStaff(body)
                                onRecordCredential(name.trim(), "STAFF", username.trim(), password)
                            }
                            showStaffModal = false
                            feedback = if (editingStaff != null) "Updated staff profile." else "Added staff member $name."
                            load(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text(if (editingStaff == null) "Create" else "Save") }
            },
            dismissButton = { TextButton(onClick = { showStaffModal = false }) { Text("Cancel") } },
        )
    }

    deleteStaffTarget?.let { st ->
        ConfirmActionDialog("Delete Staff", "Delete '${st.name}'?", onDismiss = { deleteStaffTarget = null }) {
            scope.launch {
                try {
                    container.api.deleteManagingStaff(st.id)
                    deleteStaffTarget = null
                    feedback = "Deleted staff profile."
                    load(true)
                } catch (t: Throwable) {
                    deleteStaffTarget = null
                    errorMsg = ApiErrorParser.parse(t)
                }
            }
        }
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
fun NoticesScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val canManage = user.role.uppercase() in setOf("ADMIN", "STAFF")

    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var itemsList by remember { mutableStateOf<List<AnnouncementDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var bannerUrls by remember { mutableStateOf<Map<Int, String>>(emptyMap()) }
    var kindFilter by remember { mutableStateOf("ALL") }

    var editingNotice by remember { mutableStateOf<AnnouncementDto?>(null) }
    var showCreateModal by remember { mutableStateOf(false) }
    var deleteNoticeTarget by remember { mutableStateOf<AnnouncementDto?>(null) }

    fun load(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val annDef = async { container.api.getAnnouncements(pageSize = 100).results }
                    val batDef = async { runCatching { container.api.getBatches(pageSize = 100).results }.getOrDefault(emptyList()) }
                    val list = annDef.await()
                    itemsList = list
                    batches = batDef.await()
                    val map = mutableMapOf<Int, String>()
                    list.forEach { ann ->
                        if (ann.banner.isNotBlank()) map[ann.id] = container.apiClient.resolveMediaUrl(ann.banner)
                    }
                    bannerUrls = map
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id) { load() }

    val filtered = itemsList.filter { kindFilter == "ALL" || it.kind == kindFilter }
    val noticesListState = rememberLazyListState()

    MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { load(true) }) {
        Box(modifier = Modifier.fillMaxSize()) {
            LazyColumn(
                state = noticesListState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (!feedback.isNullOrBlank()) item { FeedbackBanner(feedback.orEmpty()) { feedback = null } }
                if (errorMsg != null) item { ErrorBanner(errorMsg.orEmpty(), onRetry = { load() }) }

                item {
                    PageTitleCard(
                        eyebrow = "Institute Circulars",
                        title = "Notices & Events",
                        subtitle = "${filtered.size} announcements",
                        icon = Icons.Outlined.Campaign,
                        actionLabel = if (canManage) "Post Notice" else null,
                        onAction = { editingNotice = null; showCreateModal = true },
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    FilterChipRow(
                        options = listOf("ALL" to "All", "NOTICE" to "Notice", "EVENT" to "Event", "NEWS" to "News", "HOLIDAY" to "Holiday"),
                        selectedKey = kindFilter,
                        onSelect = { kindFilter = it },
                    )
                }
            if (loading && itemsList.isEmpty()) {
                item { LoadingScreen("Loading notices...") }
            } else if (filtered.isEmpty()) {
                item { EmptyState(icon = Icons.Outlined.Campaign, title = "No announcements", message = "Institute circulars and event notices appear here.") }
            } else {
                items(filtered, key = { it.id }) { ann ->
                    val bUrl = bannerUrls[ann.id]
                    MitCard {
                        if (!bUrl.isNullOrBlank()) {
                            AsyncImage(
                                model = bUrl,
                                contentDescription = ann.title,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxWidth().height(140.dp).clip(RoundedCornerShape(10.dp)),
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                StatusBadge(text = ann.kind)
                                StatusBadge(text = ann.audience, tone = BadgeTone.NEUTRAL)
                                if (!ann.isActive) StatusBadge(text = "INACTIVE", tone = BadgeTone.DANGER)
                            }
                            if (ann.isPinned) Icon(Icons.Outlined.PushPin, contentDescription = "Pinned", tint = colors.brand, modifier = Modifier.size(16.dp))
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(ann.title, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(ann.message, style = MaterialTheme.typography.bodyMedium, color = colors.ink)
                        if (!ann.eventDate.isNullOrBlank()) {
                            Spacer(modifier = Modifier.height(6.dp))
                            Text("Event Date: ${ann.eventDate}", style = MaterialTheme.typography.labelSmall, color = colors.brand)
                        }
                        if (canManage) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                OutlinedButton(onClick = { editingNotice = ann; showCreateModal = true }) { Text("Edit") }
                                OutlinedButton(onClick = {
                                    scope.launch {
                                        runCatching {
                                            container.api.updateAnnouncement(ann.id, buildJsonObject { put("is_pinned", !ann.isPinned) })
                                            load(true)
                                        }
                                    }
                                }) { Text(if (ann.isPinned) "Unpin" else "Pin") }
                                TextButton(onClick = { deleteNoticeTarget = ann }) { Text("Delete", color = colors.danger) }
                            }
                        }
                    }
                }
            }
        }
            ScrollToTopFab(
                listState = noticesListState,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(16.dp),
            )
        }
    }

    if (showCreateModal) {
        var title by remember { mutableStateOf(editingNotice?.title ?: "") }
        var message by remember { mutableStateOf(editingNotice?.message ?: "") }
        var kind by remember { mutableStateOf(editingNotice?.kind ?: "NOTICE") }
        var audience by remember { mutableStateOf(editingNotice?.audience ?: "ALL") }
        var selectedBatchId by remember { mutableStateOf<Int?>(editingNotice?.batch ?: batches.firstOrNull()?.id) }
        var eventDate by remember { mutableStateOf(editingNotice?.eventDate ?: "") }
        var pinned by remember { mutableStateOf(editingNotice?.isPinned ?: false) }
        var isActive by remember { mutableStateOf(editingNotice?.isActive ?: true) }
        var pendingCropUri by remember { mutableStateOf<Uri?>(null) }
        var croppedBannerBitmap by remember { mutableStateOf<Bitmap?>(null) }
        var cameraTempUri by remember { mutableStateOf<Uri?>(null) }

        val bannerPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null) pendingCropUri = uri
        }
        val bannerCameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
            if (success && cameraTempUri != null) {
                pendingCropUri = cameraTempUri
            }
        }

        if (pendingCropUri != null) {
            ImageCropPreviewDialog(
                context = context,
                imageUri = pendingCropUri!!,
                defaultSquare = false,
                onDismiss = { pendingCropUri = null },
                onConfirmBitmap = { bmp ->
                    croppedBannerBitmap = bmp
                    pendingCropUri = null
                },
            )
        }

        AlertDialog(
            onDismissRequest = { showCreateModal = false },
            title = { Text(if (editingNotice == null) "Post Notice or Event" else "Edit Announcement") },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChipRow(listOf("NOTICE" to "Notice", "EVENT" to "Event", "NEWS" to "News", "HOLIDAY" to "Holiday"), kind, onSelect = { kind = it })
                    FilterChipRow(listOf("ALL" to "Everyone", "STUDENTS" to "Students", "FACULTY" to "Faculty", "STAFF" to "Staff", "BATCH" to "Batch"), audience, onSelect = { audience = it })
                    if (audience == "BATCH" && batches.isNotEmpty()) {
                        FilterChipRow(batches.map { "${it.id}" to it.name }, selectedBatchId?.toString() ?: "", onSelect = { selectedBatchId = it.toIntOrNull() })
                    }
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Headline *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = eventDate, onValueChange = { eventDate = it }, label = { Text("Event Date (YYYY-MM-DD, optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = message, onValueChange = { message = it }, label = { Text("Message *") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                    if (editingNotice == null) {
                        Text("Banner Image (optional)", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                        if (croppedBannerBitmap != null) {
                            Image(
                                bitmap = croppedBannerBitmap!!.asImageBitmap(),
                                contentDescription = "Cropped Banner",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(110.dp)
                                    .clip(RoundedCornerShape(8.dp)),
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedButton(onClick = { bannerPicker.launch("image/*") }, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Outlined.Image, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(if (croppedBannerBitmap != null) "Re-pick" else "Gallery")
                            }
                            OutlinedButton(onClick = {
                                val temp = createCameraTempUri(context)
                                cameraTempUri = temp
                                bannerCameraLauncher.launch(temp)
                            }, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Outlined.PhotoCamera, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Camera")
                            }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = pinned, onCheckedChange = { pinned = it })
                        Text("Pin to top", modifier = Modifier.weight(1f))
                        Checkbox(checked = isActive, onCheckedChange = { isActive = it })
                        Text("Active")
                    }
                }
            },
            confirmButton = {
                Button(enabled = title.isNotBlank() && message.isNotBlank(), onClick = {
                    scope.launch {
                        try {
                            if (editingNotice == null && croppedBannerBitmap != null) {
                                val textType = "text/plain".toMediaType()
                                val part = bitmapToMultipartPart(croppedBannerBitmap!!, "banner", "banner.jpg")
                                container.api.createAnnouncementMultipart(
                                    title = title.trim().toRequestBody(textType),
                                    message = message.trim().toRequestBody(textType),
                                    kind = kind.toRequestBody(textType),
                                    audience = audience.toRequestBody(textType),
                                    isPinned = pinned.toString().toRequestBody(textType),
                                    isActive = isActive.toString().toRequestBody(textType),
                                    eventDate = eventDate.trim().takeIf { it.isNotBlank() }?.toRequestBody(textType),
                                    batch = if (audience == "BATCH" && selectedBatchId != null) selectedBatchId.toString().toRequestBody(textType) else null,
                                    banner = part,
                                )
                            } else {
                                val body = buildJsonObject {
                                    put("title", title.trim())
                                    put("message", message.trim())
                                    put("kind", kind)
                                    put("audience", audience)
                                    if (audience == "BATCH" && selectedBatchId != null) put("batch", selectedBatchId!!)
                                    if (eventDate.isNotBlank()) put("event_date", eventDate.trim())
                                    put("is_pinned", pinned)
                                    put("is_active", isActive)
                                }
                                if (editingNotice != null) container.api.updateAnnouncement(editingNotice!!.id, body)
                                else container.api.createAnnouncement(body)
                            }
                            showCreateModal = false
                            feedback = if (editingNotice != null) "Updated announcement." else "Published announcement."
                            load(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text(if (editingNotice == null) "Publish" else "Save") }
            },
            dismissButton = { TextButton(onClick = { showCreateModal = false }) { Text("Cancel") } },
        )
    }

    deleteNoticeTarget?.let { ann ->
        ConfirmActionDialog("Delete Announcement", "Delete notice '${ann.title}'?", onDismiss = { deleteNoticeTarget = null }) {
            scope.launch {
                try {
                    container.api.deleteAnnouncement(ann.id)
                    deleteNoticeTarget = null
                    feedback = "Deleted notice."
                    load(true)
                } catch (t: Throwable) {
                    deleteNoticeTarget = null
                    errorMsg = ApiErrorParser.parse(t)
                }
            }
        }
    }
}
