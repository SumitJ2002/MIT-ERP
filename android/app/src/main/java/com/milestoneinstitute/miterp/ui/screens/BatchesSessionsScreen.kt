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
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var sessions by remember { mutableStateOf<List<ClassSessionDto>>(emptyList()) }
    var modules by remember { mutableStateOf<List<CourseModuleDto>>(emptyList()) }
    var facultyList by remember { mutableStateOf<List<FacultyDto>>(emptyList()) }

    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var expandedBatchId by remember { mutableStateOf<Int?>(null) }

    var openSessionId by remember { mutableStateOf<Int?>(null) }
    var showCreateBatchDialog by remember { mutableStateOf(false) }
    var showCreateSessionDialog by remember { mutableStateOf(false) }
    var prefillBatchForSession by remember { mutableStateOf<Int?>(null) }

    fun loadAll() {
        scope.launch {
            loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val bDef = async { container.api.getBatches(pageSize = 200).results }
                    val sDef = async { container.api.getSessions(pageSize = 300).results }
                    val mDef = async { container.api.getModules(pageSize = 300).results }
                    val fDef = async { runCatching { container.api.getFaculty(pageSize = 200).results }.getOrDefault(emptyList()) }
                    batches = bDef.await()
                    sessions = sDef.await()
                    modules = mDef.await()
                    facultyList = fDef.await()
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
        TabRow(
            selectedTabIndex = activeTab,
            containerColor = colors.surface,
            contentColor = colors.brand,
        ) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("By Batch (${batches.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("All Sessions (${sessions.size})") })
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

        if (loading && batches.isEmpty()) {
            LoadingScreen("Loading batches and sessions...")
        } else if (activeTab == 0) {
            val q = searchQuery.trim().lowercase()
            val filteredBatches = batches.filter { b ->
                (statusFilter == "ALL" || b.status == statusFilter) &&
                    (q.isEmpty() || b.name.lowercase().contains(q) || b.courseName.lowercase().contains(q) || b.moduleName.lowercase().contains(q))
            }
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    SectionHeader(
                        title = "Batches",
                        subtitle = "${filteredBatches.size} cohorts",
                        actionLabel = if (canManageBatches) "New Batch" else null,
                        onAction = { showCreateBatchDialog = true },
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    MitSearchField(searchQuery, { searchQuery = it }, "Search batch, course, module...")
                    Spacer(modifier = Modifier.height(8.dp))
                    FilterChipRow(
                        options = listOf("ALL" to "All", "ACTIVE" to "Active", "PLANNED" to "Planned", "COMPLETED" to "Completed"),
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
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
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

                            if (expanded) {
                                HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text("Sessions (${batchSessions.size})", style = MaterialTheme.typography.labelLarge, color = colors.ink)
                                    if (canManageSessions) {
                                        TextButton(onClick = {
                                            prefillBatchForSession = batch.id
                                            showCreateSessionDialog = true
                                        }) { Text("+ Schedule Session") }
                                    }
                                }
                                if (batchSessions.isEmpty()) {
                                    Text("No sessions scheduled for this batch yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                } else {
                                    batchSessions.take(8).forEach { ses ->
                                        OutlinedCard(
                                            onClick = { openSessionId = ses.id },
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(vertical = 4.dp),
                                        ) {
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(10.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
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
        } else {
            val q = searchQuery.trim().lowercase()
            val filteredSessions = sessions.filter { s ->
                q.isEmpty() || s.topic.lowercase().contains(q) || s.batchName.lowercase().contains(q) || s.courseName.lowercase().contains(q)
            }
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    SectionHeader(
                        title = "All Sessions",
                        subtitle = "${filteredSessions.size} class sessions",
                        actionLabel = if (canManageSessions) "New Session" else null,
                        onAction = {
                            prefillBatchForSession = batches.firstOrNull()?.id
                            showCreateSessionDialog = true
                        },
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    MitSearchField(searchQuery, { searchQuery = it }, "Search topic, batch, course...")
                }

                items(filteredSessions, key = { it.id }) { ses ->
                    MitCard(onClick = { openSessionId = ses.id }) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(ses.topic.ifBlank { ses.moduleName }, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                Text("${ses.batchName} · ${ses.date} ${ses.startsAt.take(5)}–${ses.endsAt.take(5)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            StatusBadge(text = ses.sessionStatus)
                        }
                    }
                }
            }
        }
    }

    openSessionId?.let { sesId ->
        SessionAttendanceModal(
            container = container,
            sessionId = sesId,
            onDismiss = { openSessionId = null },
            onSaved = { msg ->
                feedback = msg
                loadAll()
            },
        )
    }

    if (showCreateBatchDialog) {
        CreateBatchDialog(
            modules = modules,
            onDismiss = { showCreateBatchDialog = false },
            onSave = { name, moduleId, startDate, endDate, status ->
                scope.launch {
                    try {
                        container.api.createBatch(
                            buildJsonObject {
                                put("name", name)
                                put("module", moduleId)
                                put("start_date", startDate)
                                if (endDate.isNotBlank()) put("end_date", endDate)
                                put("status", status)
                            },
                        )
                        showCreateBatchDialog = false
                        feedback = "Created batch $name."
                        loadAll()
                    } catch (t: Throwable) {
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    if (showCreateSessionDialog) {
        CreateSessionDialog(
            container = container,
            batches = batches,
            initialBatchId = prefillBatchForSession,
            onDismiss = { showCreateSessionDialog = false },
            onCreated = {
                showCreateSessionDialog = false
                feedback = "Class session created."
                loadAll()
            },
        )
    }
}

@Composable
private fun CreateBatchDialog(
    modules: List<CourseModuleDto>,
    onDismiss: () -> Unit,
    onSave: (name: String, moduleId: Int, startDate: String, endDate: String, status: String) -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var selectedModuleId by remember { mutableStateOf(modules.firstOrNull()?.id ?: 0) }
    var startDate by remember { mutableStateOf(LocalDate.now().toString()) }
    var endDate by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("PLANNED") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create Batch") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Batch Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (modules.isNotEmpty()) {
                    FilterChipRow(
                        options = modules.map { "${it.id}" to "${it.courseName}: ${it.name}" },
                        selectedKey = "$selectedModuleId",
                        onSelect = { selectedModuleId = it.toIntOrNull() ?: selectedModuleId },
                    )
                }
                OutlinedTextField(value = startDate, onValueChange = { startDate = it }, label = { Text("Start Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = endDate, onValueChange = { endDate = it }, label = { Text("End Date (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                FilterChipRow(
                    options = listOf("PLANNED" to "Planned", "ACTIVE" to "Active"),
                    selectedKey = status,
                    onSelect = { status = it },
                )
            }
        },
        confirmButton = {
            Button(
                enabled = name.isNotBlank() && selectedModuleId > 0 && startDate.isNotBlank(),
                onClick = { onSave(name.trim(), selectedModuleId, startDate.trim(), endDate.trim(), status) },
            ) { Text("Create") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun CreateSessionDialog(
    container: AppContainer,
    batches: List<BatchDto>,
    initialBatchId: Int?,
    onDismiss: () -> Unit,
    onCreated: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var batchId by remember { mutableStateOf(initialBatchId ?: batches.firstOrNull()?.id ?: 0) }
    var topic by remember { mutableStateOf("") }
    var date by remember { mutableStateOf(LocalDate.now().toString()) }
    var startsAt by remember { mutableStateOf("10:00") }
    var endsAt by remember { mutableStateOf("11:30") }
    var conflicts by remember { mutableStateOf<List<SessionConflictItemDto>>(emptyList()) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(batchId, date, startsAt, endsAt) {
        if (batchId > 0 && date.length == 10 && startsAt.length >= 5 && endsAt.length >= 5) {
            runCatching {
                conflicts = container.api.checkSessionConflicts(batchId, date, startsAt, endsAt).conflicts
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Schedule Session") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(message = err.orEmpty())
                if (batches.isNotEmpty()) {
                    FilterChipRow(
                        options = batches.map { "${it.id}" to it.name },
                        selectedKey = "$batchId",
                        onSelect = { batchId = it.toIntOrNull() ?: batchId },
                    )
                }
                OutlinedTextField(value = topic, onValueChange = { topic = it }, label = { Text("Session Topic") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = date, onValueChange = { date = it }, label = { Text("Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = startsAt, onValueChange = { startsAt = it }, label = { Text("Start (HH:MM)") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = endsAt, onValueChange = { endsAt = it }, label = { Text("End (HH:MM)") }, singleLine = true, modifier = Modifier.weight(1f))
                }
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
                            container.api.createSession(
                                buildJsonObject {
                                    put("batch", batchId)
                                    put("topic", topic.trim())
                                    put("date", date.trim())
                                    put("starts_at", startsAt.trim())
                                    put("ends_at", endsAt.trim())
                                    if (conflicts.isNotEmpty()) put("allow_conflict", true)
                                },
                            )
                            onCreated()
                        } catch (t: Throwable) {
                            err = ApiErrorParser.parse(t)
                            busy = false
                        }
                    }
                },
            ) { Text(if (busy) "Saving..." else "Create") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
