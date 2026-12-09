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
fun BatchesSessionsScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canManageBatches = role in setOf("ADMIN", "STAFF")
    val canManageSessions = role in setOf("ADMIN", "STAFF", "FACULTY")

    var activeTab by remember { mutableIntStateOf(0) } // 0=By Batch, 1=All Sessions
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var sessions by remember { mutableStateOf<List<ClassSessionDto>>(emptyList()) }
    var modules by remember { mutableStateOf<List<CourseModuleDto>>(emptyList()) }
    var facultyList by remember { mutableStateOf<List<FacultyDto>>(emptyList()) }
    var enrollments by remember { mutableStateOf<List<EnrollmentDto>>(emptyList()) }

    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var dateFilter by remember { mutableStateOf("") }
    var expandedBatchId by remember { mutableStateOf<Int?>(null) }

    var openSessionId by remember { mutableStateOf<Int?>(null) }
    var batchDialogTarget by remember { mutableStateOf<BatchDto?>(null) }
    var showBatchForm by remember { mutableStateOf(false) }
    var detailBatch by remember { mutableStateOf<BatchDto?>(null) }
    var deleteBatchTarget by remember { mutableStateOf<BatchDto?>(null) }

    var sessionFormTarget by remember { mutableStateOf<ClassSessionDto?>(null) }
    var showSessionForm by remember { mutableStateOf(false) }
    var prefillBatchForSession by remember { mutableStateOf<Int?>(null) }
    var deleteSessionTarget by remember { mutableStateOf<ClassSessionDto?>(null) }

    fun loadAll(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val bDef = async { container.api.getBatches(pageSize = 200).results }
                    val sDef = async { container.api.getSessions(pageSize = 300).results }
                    val mDef = async { container.api.getModules(pageSize = 300).results }
                    val fDef = async { runCatching { container.api.getFaculty(pageSize = 200).results }.getOrDefault(emptyList()) }
                    val eDef = async {
                        if (canManageBatches) runCatching { container.api.getEnrollments(pageSize = 300).results }.getOrDefault(emptyList())
                        else emptyList()
                    }
                    batches = bDef.await()
                    sessions = sDef.await()
                    modules = mDef.await()
                    facultyList = fDef.await()
                    enrollments = eDef.await()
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
        TabRow(selectedTabIndex = activeTab, containerColor = colors.surface, contentColor = colors.brand) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("By Batch (${batches.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("All Sessions (${sessions.size})") })
        }

        if (!feedback.isNullOrBlank()) FeedbackBanner(feedback.orEmpty()) { feedback = null }
        if (errorMsg != null) Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() }) }

        if (loading && batches.isEmpty()) {
            LoadingScreen("Loading batches and sessions...")
        } else {
            var sessionStatusFilter by remember { mutableStateOf("ALL") }
            val batchListState = rememberLazyListState()
            val sessionListState = rememberLazyListState()
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                if (activeTab == 0) {
                    val q = searchQuery.trim().lowercase()
                    val filteredBatches = batches.filter { b ->
                        (statusFilter == "ALL" || b.status == statusFilter) &&
                            (q.isEmpty() || b.name.lowercase().contains(q) || b.courseName.lowercase().contains(q) || b.moduleName.lowercase().contains(q))
                    }
                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = batchListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "Cohorts & Scheduling",
                                    title = "Batches Directory",
                                    subtitle = "${filteredBatches.size} cohorts · ${batches.count { it.status == "ACTIVE" }} active",
                                    icon = Icons.Outlined.Groups,
                                    actionLabel = if (canManageBatches) "New Batch" else null,
                                    onAction = { batchDialogTarget = null; showBatchForm = true },
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                MitSearchField(searchQuery, { searchQuery = it }, "Search batch, course, module...")
                                Spacer(modifier = Modifier.height(8.dp))
                                FilterChipRow(
                                    options = listOf("ALL" to "All", "ACTIVE" to "Active", "PLANNED" to "Planned", "COMPLETED" to "Completed", "CANCELLED" to "Cancelled"),
                                    selectedKey = statusFilter,
                                    onSelect = { statusFilter = it },
                                )
                            }

                        if (filteredBatches.isEmpty()) {
                            item { EmptyState(title = "No batches found", message = "Adjust search/status filters or create a batch.") }
                        } else {
                            items(filteredBatches, key = { it.id }) { batch ->
                                val batchSessions = sessions.filter { it.batch == batch.id }
                                val expanded = expandedBatchId == batch.id
                                MitCard(onClick = { expandedBatchId = if (expanded) null else batch.id }) {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(batch.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                            Text("${batch.courseName} · ${batch.moduleName}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                        }
                                        StatusBadge(text = batch.status)
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        "Start: ${batch.startDate} · Faculty: ${batch.facultyNames.joinToString().ifBlank { "Unassigned" }} · Students: ${batch.students.size}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.muted,
                                    )
                                    if (batch.schedule.isNotEmpty()) {
                                        Text(
                                            batch.schedule.joinToString(" | ") { "${it.day} ${it.start}–${it.end}" },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = colors.brand,
                                        )
                                    }

                                    Row(modifier = Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        TextButton(onClick = { detailBatch = batch }) { Text("Details") }
                                        if (canManageBatches) {
                                            TextButton(onClick = { batchDialogTarget = batch; showBatchForm = true }) { Text("Edit") }
                                            TextButton(onClick = { deleteBatchTarget = batch }) { Text("Delete", color = colors.danger) }
                                        }
                                    }

                                    if (expanded) {
                                        HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp))
                                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Text("Sessions (${batchSessions.size})", style = MaterialTheme.typography.labelLarge, color = colors.ink)
                                            if (canManageSessions) {
                                                TextButton(onClick = {
                                                    prefillBatchForSession = batch.id
                                                    sessionFormTarget = null
                                                    showSessionForm = true
                                                }) { Text("+ Schedule Session") }
                                            }
                                        }
                                        if (batchSessions.isEmpty()) {
                                            Text("No sessions scheduled yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                        } else {
                                            batchSessions.take(10).forEach { ses ->
                                                OutlinedCard(
                                                    onClick = { openSessionId = ses.id },
                                                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                                                ) {
                                                    Row(modifier = Modifier.fillMaxWidth().padding(10.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                                        Column(modifier = Modifier.weight(1f)) {
                                                            Text(ses.topic.ifBlank { "Class Session" }, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                                            Text("${ses.date} · ${ses.startsAt.take(5)}–${ses.endsAt.take(5)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                                        }
                                                        StatusBadge(text = ses.sessionStatus)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        }
                        ScrollToTopFab(
                            listState = batchListState,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(16.dp),
                        )
                    }
                } else {
                    val q = searchQuery.trim().lowercase()
                    val filteredSessions = sessions.filter { s ->
                        (sessionStatusFilter == "ALL" || s.sessionStatus.equals(sessionStatusFilter, ignoreCase = true)) &&
                            (dateFilter.isBlank() || s.date == dateFilter.trim()) &&
                            (q.isEmpty() || s.topic.lowercase().contains(q) || s.batchName.lowercase().contains(q) || s.courseName.lowercase().contains(q))
                    }
                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = sessionListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "Class Timetable",
                                    title = "All Class Sessions",
                                    subtitle = "${filteredSessions.size} sessions matching filters",
                                    icon = Icons.Outlined.EventNote,
                                    actionLabel = if (canManageSessions) "New Session" else null,
                                    onAction = {
                                        prefillBatchForSession = batches.firstOrNull()?.id
                                        sessionFormTarget = null
                                        showSessionForm = true
                                    },
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                FilterChipRow(
                                    options = listOf(
                                        "ALL" to "All (${sessions.size})",
                                        "ONGOING" to "Ongoing (${sessions.count { it.sessionStatus == "ONGOING" }})",
                                        "PLANNED" to "Planned (${sessions.count { it.sessionStatus == "PLANNED" }})",
                                        "COMPLETED" to "Completed (${sessions.count { it.sessionStatus == "COMPLETED" }})",
                                    ),
                                    selectedKey = sessionStatusFilter,
                                    onSelect = { sessionStatusFilter = it },
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                MitSearchField(searchQuery, { searchQuery = it }, "Search topic, batch, course...")
                                Spacer(modifier = Modifier.height(8.dp))
                                OutlinedTextField(
                                    value = dateFilter,
                                    onValueChange = { dateFilter = it },
                                    label = { Text("Filter Date (YYYY-MM-DD, optional)") },
                                    singleLine = true,
                                    trailingIcon = {
                                        if (dateFilter.isNotEmpty()) {
                                            IconButton(onClick = { dateFilter = "" }) { Icon(Icons.Outlined.Close, contentDescription = "Clear") }
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }

                        items(filteredSessions, key = { it.id }) { ses ->
                            MitCard(onClick = { openSessionId = ses.id }) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(ses.topic.ifBlank { ses.moduleName }, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                        Text("${ses.batchName} · ${ses.date} ${ses.startsAt.take(5)}–${ses.endsAt.take(5)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                    }
                                    StatusBadge(text = ses.sessionStatus)
                                }
                                if (canManageSessions) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        TextButton(onClick = { sessionFormTarget = ses; showSessionForm = true }) { Text("Edit") }
                                        TextButton(onClick = { deleteSessionTarget = ses }) { Text("Delete", color = colors.danger) }
                                    }
                                }
                            }
                        }
                    }
                        ScrollToTopFab(
                            listState = sessionListState,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(16.dp),
                        )
                    }
                }
            }
        }
    }

    openSessionId?.let { sesId ->
        SessionAttendanceModal(container, sesId, { openSessionId = null }) { msg -> feedback = msg; loadAll(true) }
    }

    detailBatch?.let { batch ->
        AlertDialog(
            onDismissRequest = { detailBatch = null },
            title = { Text(batch.name) },
            text = {
                Column(modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    DetailRow("Course", batch.courseName)
                    DetailRow("Module", batch.moduleName)
                    DetailRow("Department", batch.departmentName)
                    DetailRow("Status", batch.status)
                    DetailRow("Start / End", "${batch.startDate} to ${batch.endDate ?: "Ongoing"}")
                    DetailRow("Faculty", batch.facultyNames.joinToString().ifBlank { "Unassigned" })
                    if (batch.schedule.isNotEmpty()) {
                        HorizontalDivider()
                        Text("Weekly Schedule", style = MaterialTheme.typography.titleSmall)
                        batch.schedule.forEach { slot ->
                            Text("• ${slot.day}: ${slot.start} – ${slot.end}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    HorizontalDivider()
                    Text("Assigned Students (${batch.students.size})", style = MaterialTheme.typography.titleSmall)
                    if (batch.students.isEmpty()) Text("No students assigned yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    else batch.students.forEach { st -> Text("• $st", style = MaterialTheme.typography.bodySmall) }
                }
            },
            confirmButton = { TextButton(onClick = { detailBatch = null }) { Text("Close") } },
        )
    }

    if (showBatchForm) {
        BatchFormDialog(
            existing = batchDialogTarget,
            modules = modules,
            facultyList = facultyList,
            enrollments = enrollments,
            onDismiss = { showBatchForm = false },
            onSave = { body, onErr ->
                scope.launch {
                    try {
                        if (batchDialogTarget != null) container.api.updateBatch(batchDialogTarget!!.id, body)
                        else container.api.createBatch(body)
                        showBatchForm = false
                        feedback = if (batchDialogTarget != null) "Updated batch." else "Created batch."
                        loadAll(true)
                    } catch (t: Throwable) {
                        onErr(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }

    deleteBatchTarget?.let { batch ->
        ConfirmActionDialog(
            title = "Delete Batch",
            message = "Delete batch '${batch.name}'? Batches with existing sessions or enrollments cannot be deleted unless cleared first.",
            onDismiss = { deleteBatchTarget = null },
            onConfirm = {
                scope.launch {
                    try {
                        container.api.deleteBatch(batch.id)
                        deleteBatchTarget = null
                        feedback = "Deleted batch ${batch.name}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        deleteBatchTarget = null
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    if (showSessionForm) {
        SessionFormDialog(
            container = container,
            existing = sessionFormTarget,
            batches = batches,
            initialBatchId = prefillBatchForSession,
            onDismiss = { showSessionForm = false },
            onSaved = { msg ->
                showSessionForm = false
                feedback = msg
                loadAll(true)
            },
        )
    }

    deleteSessionTarget?.let { ses ->
        ConfirmActionDialog(
            title = "Delete Session",
            message = "Delete session '${ses.topic.ifBlank { ses.date }}' for ${ses.batchName}?",
            onDismiss = { deleteSessionTarget = null },
            onConfirm = {
                scope.launch {
                    try {
                        container.api.deleteSession(ses.id)
                        deleteSessionTarget = null
                        feedback = "Deleted session."
                        loadAll(true)
                    } catch (t: Throwable) {
                        deleteSessionTarget = null
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }
}

@Composable
private fun BatchFormDialog(
    existing: BatchDto?,
    modules: List<CourseModuleDto>,
    facultyList: List<FacultyDto>,
    enrollments: List<EnrollmentDto>,
    onDismiss: () -> Unit,
    onSave: (kotlinx.serialization.json.JsonObject, (String) -> Unit) -> Unit,
) {
    var name by remember { mutableStateOf(existing?.name ?: "") }
    var selectedModuleId by remember { mutableStateOf(existing?.module ?: modules.firstOrNull()?.id ?: 0) }
    var startDate by remember { mutableStateOf(existing?.startDate?.ifBlank { LocalDate.now().toString() } ?: LocalDate.now().toString()) }
    var endDate by remember { mutableStateOf(existing?.endDate ?: "") }
    var status by remember { mutableStateOf(existing?.status ?: "PLANNED") }
    var selectedFaculty by remember { mutableStateOf(existing?.faculty?.toSet() ?: emptySet()) }
    var selectedEnrollMods by remember { mutableStateOf(existing?.enrollmentModuleIds?.toSet() ?: emptySet()) }
    var slotDay by remember { mutableStateOf("Mon/Wed/Fri") }
    var slotStart by remember { mutableStateOf("10:00") }
    var slotEnd by remember { mutableStateOf("11:30") }
    var includeSchedule by remember { mutableStateOf(existing?.schedule?.isNotEmpty() == true) }
    var err by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(existing) {
        existing?.schedule?.firstOrNull()?.let {
            slotDay = it.day
            slotStart = it.start
            slotEnd = it.end
        }
    }

    val eligibleEnrollMods = remember(selectedModuleId, enrollments, existing) {
        enrollments.flatMap { enr ->
            enr.modules.filter { em ->
                em.module == selectedModuleId && (em.batch == null || em.batch == existing?.id)
            }.map { em -> em.id to "${enr.studentName} (${enr.courseName})" }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (existing == null) "Create Batch" else "Edit Batch") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().heightIn(max = 440.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Batch Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (modules.isNotEmpty() && existing?.enrollmentModuleIds.isNullOrEmpty()) {
                    Text("Module", style = MaterialTheme.typography.labelMedium)
                    FilterChipRow(modules.map { "${it.id}" to "${it.courseName}: ${it.name}" }, "$selectedModuleId") {
                        selectedModuleId = it.toIntOrNull() ?: selectedModuleId
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = startDate, onValueChange = { startDate = it }, label = { Text("Start Date") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = endDate, onValueChange = { endDate = it }, label = { Text("End Date") }, singleLine = true, modifier = Modifier.weight(1f))
                }
                FilterChipRow(listOf("PLANNED" to "Planned", "ACTIVE" to "Active", "COMPLETED" to "Completed", "CANCELLED" to "Cancelled"), status) { status = it }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = includeSchedule, onCheckedChange = { includeSchedule = it })
                    Text("Set schedule slot", style = MaterialTheme.typography.bodySmall)
                }
                if (includeSchedule) {
                    OutlinedTextField(value = slotDay, onValueChange = { slotDay = it }, label = { Text("Days (e.g. Mon/Wed/Fri)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = slotStart, onValueChange = { slotStart = it }, label = { Text("Start") }, singleLine = true, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = slotEnd, onValueChange = { slotEnd = it }, label = { Text("End") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                }

                if (facultyList.isNotEmpty()) {
                    Text("Assigned Faculty", style = MaterialTheme.typography.labelMedium)
                    facultyList.filter { it.isActive }.forEach { fac ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(
                                checked = fac.id in selectedFaculty,
                                onCheckedChange = { c -> selectedFaculty = if (c) selectedFaculty + fac.id else selectedFaculty - fac.id },
                            )
                            Text("${fac.name} (${fac.department.ifBlank { "General" }})", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }

                if (eligibleEnrollMods.isNotEmpty()) {
                    Text("Assign Enrolled Students (${selectedEnrollMods.size})", style = MaterialTheme.typography.labelMedium)
                    eligibleEnrollMods.forEach { (emId, label) ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(
                                checked = emId in selectedEnrollMods,
                                onCheckedChange = { c -> selectedEnrollMods = if (c) selectedEnrollMods + emId else selectedEnrollMods - emId },
                            )
                            Text(label, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(enabled = name.isNotBlank() && selectedModuleId > 0 && startDate.isNotBlank(), onClick = {
                val scheduleJson = if (includeSchedule && slotDay.isNotBlank()) {
                    JsonArray(listOf(buildJsonObject {
                        put("day", slotDay.trim())
                        put("start", slotStart.trim())
                        put("end", slotEnd.trim())
                    }))
                } else JsonArray(emptyList())

                onSave(
                    buildJsonObject {
                        put("name", name.trim())
                        put("module", selectedModuleId)
                        put("start_date", startDate.trim())
                        if (endDate.isNotBlank()) put("end_date", endDate.trim())
                        put("status", status)
                        put("faculty", JsonArray(selectedFaculty.map { JsonPrimitive(it) }))
                        put("enrollment_modules", JsonArray(selectedEnrollMods.map { JsonPrimitive(it) }))
                        put("schedule", scheduleJson)
                    },
                ) { e -> err = e }
            }) { Text(if (existing == null) "Create" else "Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun SessionFormDialog(
    container: AppContainer,
    existing: ClassSessionDto?,
    batches: List<BatchDto>,
    initialBatchId: Int?,
    onDismiss: () -> Unit,
    onSaved: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var batchId by remember { mutableStateOf(existing?.batch ?: initialBatchId ?: batches.firstOrNull()?.id ?: 0) }
    var topic by remember { mutableStateOf(existing?.topic ?: "") }
    var date by remember { mutableStateOf(existing?.date ?: LocalDate.now().toString()) }
    var startsAt by remember { mutableStateOf(existing?.startsAt?.take(5) ?: "10:00") }
    var endsAt by remember { mutableStateOf(existing?.endsAt?.take(5) ?: "11:30") }
    var notes by remember { mutableStateOf(existing?.notes ?: "") }
    var remarks by remember { mutableStateOf(existing?.remarks ?: "") }
    var conflicts by remember { mutableStateOf<List<SessionConflictItemDto>>(emptyList()) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(batchId, date, startsAt, endsAt) {
        if (batchId > 0 && date.length == 10 && startsAt.length >= 5 && endsAt.length >= 5) {
            runCatching {
                conflicts = container.api.checkSessionConflicts(batchId, date, startsAt, endsAt, existing?.id).conflicts
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (existing == null) "Schedule Session" else "Edit Session") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                if (batches.isNotEmpty() && existing == null) {
                    FilterChipRow(batches.map { "${it.id}" to it.name }, "$batchId") { batchId = it.toIntOrNull() ?: batchId }
                }
                OutlinedTextField(value = topic, onValueChange = { topic = it }, label = { Text("Session Topic") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = date, onValueChange = { date = it }, label = { Text("Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = startsAt, onValueChange = { startsAt = it }, label = { Text("Start (HH:MM)") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = endsAt, onValueChange = { endsAt = it }, label = { Text("End (HH:MM)") }, singleLine = true, modifier = Modifier.weight(1f))
                }
                OutlinedTextField(value = notes, onValueChange = { notes = it }, label = { Text("Lesson Notes") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Remarks") }, modifier = Modifier.fillMaxWidth())
                if (conflicts.isNotEmpty()) {
                    Text(
                        "Warning: Faculty schedule conflict with ${conflicts.first().batchName} (${conflicts.first().startsAt}–${conflicts.first().endsAt}).",
                        style = MaterialTheme.typography.bodySmall,
                        color = LocalMitColors.current.warn,
                    )
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy && batchId > 0 && date.isNotBlank(),
                onClick = {
                    busy = true
                    err = null
                    scope.launch {
                        try {
                            val body = buildJsonObject {
                                put("batch", batchId)
                                put("topic", topic.trim())
                                put("date", date.trim())
                                put("starts_at", startsAt.trim())
                                put("ends_at", endsAt.trim())
                                put("notes", notes.trim())
                                put("remarks", remarks.trim())
                                if (conflicts.isNotEmpty()) put("allow_conflict", true)
                            }
                            if (existing != null) {
                                container.api.updateSession(existing.id, body)
                                onSaved("Updated session.")
                            } else {
                                container.api.createSession(body)
                                onSaved("Class session created.")
                            }
                        } catch (t: Throwable) {
                            err = ApiErrorParser.parse(t)
                            busy = false
                        }
                    }
                },
            ) { Text(if (busy) "Saving..." else if (existing == null) "Create" else "Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
