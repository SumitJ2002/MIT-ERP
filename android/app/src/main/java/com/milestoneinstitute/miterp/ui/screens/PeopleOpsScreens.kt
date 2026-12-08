package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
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
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var departments by remember { mutableStateOf<List<DepartmentDto>>(emptyList()) }
    var search by remember { mutableStateOf("") }
    var showCreate by remember { mutableStateOf(false) }

    fun load() {
        scope.launch {
            loading = true
            errorMsg = null
            try {
                departments = container.api.getDepartments(pageSize = 200).results
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(user.id) { load() }

    val q = search.trim().lowercase()
    val filtered = departments.filter { q.isEmpty() || it.name.lowercase().contains(q) || it.description.lowercase().contains(q) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (!feedback.isNullOrBlank()) {
            item {
                Text(feedback.orEmpty(), color = colors.success, style = MaterialTheme.typography.bodySmall)
            }
        }
        if (errorMsg != null) {
            item { ErrorBanner(errorMsg.orEmpty(), onRetry = ::load) }
        }
        item {
            SectionHeader(
                title = "Departments",
                subtitle = "${filtered.size} departments",
                actionLabel = if (canManage) "New Dept" else null,
                onAction = { showCreate = true },
            )
            Spacer(modifier = Modifier.height(8.dp))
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
                            if (dept.description.isNotBlank()) {
                                Text(dept.description, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                        }
                        StatusBadge(text = if (dept.isActive) "ACTIVE" else "INACTIVE")
                    }
                }
            }
        }
    }

    if (showCreate) {
        var name by remember { mutableStateOf("") }
        var desc by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showCreate = false },
            title = { Text("Create Department") },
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
                            container.api.createDepartment(buildJsonObject {
                                put("name", name.trim())
                                put("description", desc.trim())
                            })
                            showCreate = false
                            feedback = "Created department $name."
                            load()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreate = false }) { Text("Cancel") } },
        )
    }
}

@Composable
fun FacultyScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canManage = role in setOf("ADMIN", "STAFF")
    val showOpsTab = role in setOf("ADMIN", "STAFF", "FACULTY")

    var activeTab by remember { mutableIntStateOf(0) } // 0=Directory, 1=Tasks & Reports
    var loading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var faculty by remember { mutableStateOf<List<FacultyDto>>(emptyList()) }
    var tasks by remember { mutableStateOf<List<FacultyTaskDto>>(emptyList()) }
    var reports by remember { mutableStateOf<List<FacultyReportDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }

    var search by remember { mutableStateOf("") }
    var showCreateFaculty by remember { mutableStateOf(false) }
    var showAddTask by remember { mutableStateOf(false) }
    var showAddReport by remember { mutableStateOf(false) }
    var issuedCreds by remember { mutableStateOf<CredentialResetResponse?>(null) }

    fun loadAll() {
        scope.launch {
            loading = true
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

        if (!feedback.isNullOrBlank()) {
            Surface(color = colors.successSoftBg, modifier = Modifier.fillMaxWidth()) {
                Row(modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(feedback.orEmpty(), color = colors.success, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    TextButton(onClick = { feedback = null }) { Text("Dismiss") }
                }
            }
        }
        if (errorMsg != null) {
            Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = ::loadAll) }
        }

        if (loading && faculty.isEmpty()) {
            LoadingScreen("Loading faculty...")
        } else if (activeTab == 0) {
            val q = search.trim().lowercase()
            val filtered = faculty.filter { q.isEmpty() || it.name.lowercase().contains(q) || it.department.lowercase().contains(q) || it.email.lowercase().contains(q) }
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    SectionHeader(
                        title = "Faculty",
                        subtitle = "${filtered.size} instructors",
                        actionLabel = if (canManage) "Add Faculty" else null,
                        onAction = { showCreateFaculty = true },
                    )
                    Spacer(modifier = Modifier.height(8.dp))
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
                            OutlinedButton(onClick = {
                                scope.launch {
                                    try {
                                        issuedCreds = container.api.resetFacultyCredentials(fac.id)
                                    } catch (t: Throwable) {
                                        errorMsg = ApiErrorParser.parse(t)
                                    }
                                }
                            }) { Text("Reset Credentials") }
                        }
                    }
                }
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
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("OPEN", "IN_PROGRESS", "DONE").forEach { st ->
                                OutlinedButton(
                                    enabled = t.status != st,
                                    onClick = {
                                        scope.launch {
                                            runCatching {
                                                container.api.updateFacultyTask(t.id, buildJsonObject { put("status", st) })
                                                loadAll()
                                            }
                                        }
                                    },
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                ) { Text(st.replace('_', ' '), style = MaterialTheme.typography.labelSmall) }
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
                        if (canManage && r.status != "REVIEWED") {
                            Spacer(modifier = Modifier.height(8.dp))
                            OutlinedButton(onClick = {
                                scope.launch {
                                    runCatching {
                                        container.api.updateFacultyReport(r.id, buildJsonObject { put("status", "REVIEWED") })
                                        loadAll()
                                    }
                                }
                            }) { Text("Mark Reviewed") }
                        }
                    }
                }
            }
        }
    }

    if (showCreateFaculty) {
        var name by remember { mutableStateOf("") }
        var dept by remember { mutableStateOf("") }
        var mobile by remember { mutableStateOf("") }
        var email by remember { mutableStateOf("") }
        var username by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("Faculty@123") }

        AlertDialog(
            onDismissRequest = { showCreateFaculty = false },
            title = { Text("Add Faculty Member") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = dept, onValueChange = { dept = it }, label = { Text("Department") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = username, onValueChange = { username = it }, label = { Text("Login Username *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password (min 8) *") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && username.isNotBlank() && password.length >= 8, onClick = {
                    scope.launch {
                        try {
                            container.api.createFaculty(buildJsonObject {
                                put("name", name.trim())
                                put("department", dept.trim())
                                put("mobile", mobile.trim())
                                put("email", email.trim())
                                put("account_username", username.trim())
                                put("account_password", password)
                            })
                            showCreateFaculty = false
                            feedback = "Created faculty profile $name."
                            loadAll()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreateFaculty = false }) { Text("Cancel") } },
        )
    }

    if (showAddTask) {
        var facId by remember { mutableStateOf(faculty.firstOrNull()?.id ?: 0) }
        var title by remember { mutableStateOf("") }
        var details by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAddTask = false },
            title = { Text("Assign Faculty Task") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (faculty.isNotEmpty()) FilterChipRow(faculty.map { "${it.id}" to it.name }, "$facId", onSelect = { facId = it.toIntOrNull() ?: facId })
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Task Title *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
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
                                put("details", details.trim())
                            })
                            showAddTask = false
                            feedback = "Task assigned."
                            loadAll()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Assign") }
            },
            dismissButton = { TextButton(onClick = { showAddTask = false }) { Text("Cancel") } },
        )
    }

    if (showAddReport) {
        var details by remember { mutableStateOf("") }
        var batchId by remember { mutableStateOf<Int?>(batches.firstOrNull()?.id) }
        var facId by remember { mutableStateOf<Int?>(faculty.firstOrNull()?.id) }
        AlertDialog(
            onDismissRequest = { showAddReport = false },
            title = { Text("Submit Faculty Report") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (canManage && faculty.isNotEmpty()) {
                        FilterChipRow(faculty.map { "${it.id}" to it.name }, facId?.toString() ?: "", onSelect = { facId = it.toIntOrNull() })
                    }
                    if (batches.isNotEmpty()) {
                        FilterChipRow(batches.map { "${it.id}" to it.name }, batchId?.toString() ?: "", onSelect = { batchId = it.toIntOrNull() })
                    }
                    OutlinedTextField(value = details, onValueChange = { details = it }, label = { Text("Report Summary *") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = details.isNotBlank(), onClick = {
                    scope.launch {
                        try {
                            val today = LocalDate.now().toString()
                            container.api.createFacultyReport(buildJsonObject {
                                if (canManage && facId != null) put("faculty", facId!!)
                                if (batchId != null) put("batch", batchId!!)
                                put("period_start", today)
                                put("period_end", today)
                                put("details", details.trim())
                                put("status", "SUBMITTED")
                            })
                            showAddReport = false
                            feedback = "Submitted faculty report."
                            loadAll()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showAddReport = false }) { Text("Cancel") } },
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
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var staffList by remember { mutableStateOf<List<ManagingStaffDto>>(emptyList()) }
    var search by remember { mutableStateOf("") }
    var showCreate by remember { mutableStateOf(false) }
    var issuedCreds by remember { mutableStateOf<CredentialResetResponse?>(null) }

    fun load() {
        scope.launch {
            loading = true
            errorMsg = null
            try {
                staffList = container.api.getManagingStaff(pageSize = 200).results
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(user.id) { load() }

    val q = search.trim().lowercase()
    val filtered = staffList.filter { q.isEmpty() || it.name.lowercase().contains(q) || it.designation.lowercase().contains(q) || (it.username ?: "").lowercase().contains(q) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (!feedback.isNullOrBlank()) {
            item { Text(feedback.orEmpty(), color = colors.success, style = MaterialTheme.typography.bodySmall) }
        }
        if (errorMsg != null) {
            item { ErrorBanner(errorMsg.orEmpty(), onRetry = ::load) }
        }
        item {
            SectionHeader(
                title = "Managing Staff",
                subtitle = "${filtered.size} administrative staff",
                actionLabel = "Add Staff",
                onAction = { showCreate = true },
            )
            Spacer(modifier = Modifier.height(8.dp))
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
                    OutlinedButton(onClick = {
                        scope.launch {
                            try {
                                issuedCreds = container.api.resetManagingStaffCredentials(st.id)
                            } catch (t: Throwable) {
                                errorMsg = ApiErrorParser.parse(t)
                            }
                        }
                    }) { Text("Reset Login Credentials") }
                }
            }
        }
    }

    if (showCreate) {
        var name by remember { mutableStateOf("") }
        var designation by remember { mutableStateOf("Operations Coordinator") }
        var mobile by remember { mutableStateOf("") }
        var email by remember { mutableStateOf("") }
        var username by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("Staff@1234") }

        AlertDialog(
            onDismissRequest = { showCreate = false },
            title = { Text("Add Managing Staff") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = designation, onValueChange = { designation = it }, label = { Text("Designation") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = username, onValueChange = { username = it }, label = { Text("Username *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password (min 8) *") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && username.isNotBlank() && password.length >= 8, onClick = {
                    scope.launch {
                        try {
                            container.api.createManagingStaff(buildJsonObject {
                                put("name", name.trim())
                                put("designation", designation.trim())
                                put("mobile", mobile.trim())
                                put("email", email.trim())
                                put("account_username", username.trim())
                                put("account_password", password)
                            })
                            showCreate = false
                            feedback = "Added staff member $name."
                            load()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreate = false }) { Text("Cancel") } },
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
fun NoticesScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val canManage = user.role.uppercase() in setOf("ADMIN", "STAFF")

    var loading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var itemsList by remember { mutableStateOf<List<AnnouncementDto>>(emptyList()) }
    var kindFilter by remember { mutableStateOf("ALL") }
    var showCreate by remember { mutableStateOf(false) }

    fun load() {
        scope.launch {
            loading = true
            errorMsg = null
            try {
                itemsList = container.api.getAnnouncements(pageSize = 100).results
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(user.id) { load() }

    val filtered = itemsList.filter { kindFilter == "ALL" || it.kind == kindFilter }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (!feedback.isNullOrBlank()) {
            item { Text(feedback.orEmpty(), color = colors.success, style = MaterialTheme.typography.bodySmall) }
        }
        if (errorMsg != null) {
            item { ErrorBanner(errorMsg.orEmpty(), onRetry = ::load) }
        }
        item {
            SectionHeader(
                title = "Notices & Events",
                subtitle = "${filtered.size} announcements",
                actionLabel = if (canManage) "Post Notice" else null,
                onAction = { showCreate = true },
            )
            Spacer(modifier = Modifier.height(8.dp))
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
                MitCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            StatusBadge(text = ann.kind)
                            StatusBadge(text = ann.audience, tone = BadgeTone.NEUTRAL)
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
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = {
                                scope.launch {
                                    runCatching {
                                        container.api.updateAnnouncement(ann.id, buildJsonObject { put("is_pinned", !ann.isPinned) })
                                        load()
                                    }
                                }
                            }) { Text(if (ann.isPinned) "Unpin" else "Pin") }
                            TextButton(onClick = {
                                scope.launch {
                                    runCatching {
                                        container.api.deleteAnnouncement(ann.id)
                                        feedback = "Deleted notice."
                                        load()
                                    }
                                }
                            }) { Text("Delete", color = colors.danger) }
                        }
                    }
                }
            }
        }
    }

    if (showCreate) {
        var title by remember { mutableStateOf("") }
        var message by remember { mutableStateOf("") }
        var kind by remember { mutableStateOf("NOTICE") }
        var audience by remember { mutableStateOf("ALL") }
        var pinned by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { showCreate = false },
            title = { Text("Post Notice or Event") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChipRow(listOf("NOTICE" to "Notice", "EVENT" to "Event", "NEWS" to "News", "HOLIDAY" to "Holiday"), kind, onSelect = { kind = it })
                    FilterChipRow(listOf("ALL" to "Everyone", "STUDENTS" to "Students", "FACULTY" to "Faculty", "STAFF" to "Staff"), audience, onSelect = { audience = it })
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Headline *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = message, onValueChange = { message = it }, label = { Text("Message *") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = pinned, onCheckedChange = { pinned = it })
                        Text("Pin to top")
                    }
                }
            },
            confirmButton = {
                Button(enabled = title.isNotBlank() && message.isNotBlank(), onClick = {
                    scope.launch {
                        try {
                            container.api.createAnnouncement(buildJsonObject {
                                put("title", title.trim())
                                put("message", message.trim())
                                put("kind", kind)
                                put("audience", audience)
                                put("is_pinned", pinned)
                                put("is_active", true)
                            })
                            showCreate = false
                            feedback = "Published announcement."
                            load()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Publish") }
            },
            dismissButton = { TextButton(onClick = { showCreate = false }) { Text("Cancel") } },
        )
    }
}
