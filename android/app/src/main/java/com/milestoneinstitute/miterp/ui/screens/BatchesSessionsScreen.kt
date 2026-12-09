package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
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
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

private fun normalizeSessionBucket(rawStatus: String): String = when (rawStatus.uppercase()) {
    "LIVE", "ONGOING" -> "ONGOING"
    "PLANNED" -> "PLANNED"
    else -> "COMPLETED"
}

private fun formatShortDay(iso: String): String = runCatching {
    LocalDate.parse(iso.take(10)).format(DateTimeFormatter.ofPattern("dd MMM", Locale.ENGLISH))
}.getOrDefault(iso)

@OptIn(ExperimentalLayoutApi::class)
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

    var activeTab by remember { mutableIntStateOf(0) } // 0=Batches, 1=Sessions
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

    // Batches filters
    var batchStatusFilter by remember { mutableStateOf("ALL") }
    var batchDeptFilter by remember { mutableStateOf("ALL") }
    var batchCourseFilter by remember { mutableStateOf("ALL") }
    var batchModuleFilter by remember { mutableStateOf("ALL") }
    var batchFacultyFilter by remember { mutableStateOf("ALL") }
    var batchSortDesc by remember { mutableStateOf(true) }
    var showBatchFilterSheet by remember { mutableStateOf(false) }

    // Sessions filters
    var sessionStatusFilter by remember { mutableStateOf("ALL") }
    var sessionDeptFilter by remember { mutableStateOf("ALL") }
    var sessionBatchFilter by remember { mutableStateOf("ALL") }
    var sessionFacultyFilter by remember { mutableStateOf("ALL") }
    var sessionDateMode by remember { mutableStateOf("ALL") } // ALL, MONTH, DAY
    var sessionSelectedDate by remember { mutableStateOf("") }
    var sessionCalendarMonth by remember { mutableStateOf(YearMonth.now()) }
    var sessionSortDesc by remember { mutableStateOf(true) }
    var showSessionFilterSheet by remember { mutableStateOf(false) }
    var showSessionCalSheet by remember { mutableStateOf(false) }

    // Expansion states
    val collapsedBatchDepts = remember { mutableStateMapOf<String, Boolean>() }
    var selectedBatchId by remember { mutableStateOf<Int?>(null) }
    val expandedBatchSessionsMap = remember { mutableStateMapOf<Int, Boolean>() }

    val collapsedSesDepts = remember { mutableStateMapOf<String, Boolean>() }
    val expandedSesBatchMap = remember { mutableStateMapOf<String, Boolean>() }

    // Modal states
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
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Batches (${batches.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Sessions (${sessions.size})") })
        }

        if (!feedback.isNullOrBlank()) FeedbackBanner(feedback.orEmpty()) { feedback = null }
        if (errorMsg != null) Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() }) }

        if (loading && batches.isEmpty() && sessions.isEmpty()) {
            LoadingScreen("Loading batches and sessions...")
        } else {
            val batchListState = rememberLazyListState()
            val sessionListState = rememberLazyListState()
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                if (activeTab == 0) {
                    val q = searchQuery.trim().lowercase()
                    val allDepts = batches.map { it.departmentName.ifBlank { "Unassigned" } }.distinct().sorted()
                    val allCourses = batches.map { it.courseName.trim() }.filter { it.isNotBlank() }.distinct().sorted()
                    val allModules = batches.map { it.moduleName.trim() }.filter { it.isNotBlank() }.distinct().sorted()
                    val allFaculties = batches.flatMap { it.facultyNames }.map { it.trim() }.filter { it.isNotBlank() }.distinct().sorted()

                    val scopedBatches = batches.filter { b ->
                        val d = b.departmentName.ifBlank { "Unassigned" }
                        (batchDeptFilter == "ALL" || d == batchDeptFilter) &&
                            (batchCourseFilter == "ALL" || b.courseName == batchCourseFilter) &&
                            (batchModuleFilter == "ALL" || b.moduleName == batchModuleFilter) &&
                            (batchFacultyFilter == "ALL" || batchFacultyFilter in b.facultyNames) &&
                            (q.isEmpty() || b.name.lowercase().contains(q) || b.courseName.lowercase().contains(q) || b.moduleName.lowercase().contains(q) || d.lowercase().contains(q))
                    }
                    val statusFilteredBatches = scopedBatches.filter { batchStatusFilter == "ALL" || it.status == batchStatusFilter }
                    val deptGroups = statusFilteredBatches
                        .groupBy { it.departmentName.ifBlank { "Unassigned" } }
                        .entries.sortedBy { it.key }
                    val batchFilterCount = listOf(batchDeptFilter, batchCourseFilter, batchModuleFilter, batchFacultyFilter).count { it != "ALL" } +
                        (if (!batchSortDesc) 1 else 0)

                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = batchListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "ACADEMIC",
                                    title = "Batches by department",
                                    subtitle = "${statusFilteredBatches.size} cohorts · ${scopedBatches.count { it.status == "ACTIVE" }} active",
                                    icon = Icons.Outlined.Groups,
                                    actionLabel = if (canManageBatches) "New Batch" else null,
                                    onAction = { batchDialogTarget = null; showBatchForm = true },
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                MitSearchField(searchQuery, { searchQuery = it }, "Search batch, course, module, dept...")
                                Spacer(modifier = Modifier.height(8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text("${deptGroups.size} department${if (deptGroups.size == 1) "" else "s"}", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                                    OutlinedButton(
                                        onClick = { showBatchFilterSheet = true },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                        modifier = Modifier.height(30.dp),
                                        shape = MaterialTheme.shapes.small,
                                        colors = if (batchFilterCount > 0) ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand) else ButtonDefaults.outlinedButtonColors(),
                                    ) {
                                        Icon(Icons.Outlined.FilterAlt, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(if (batchFilterCount > 0) "Filter ($batchFilterCount)" else "Filter", style = MaterialTheme.typography.labelSmall)
                                    }
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                val cAll = scopedBatches.size
                                val cAct = scopedBatches.count { it.status == "ACTIVE" }
                                val cPlan = scopedBatches.count { it.status == "PLANNED" }
                                val cComp = scopedBatches.count { it.status == "COMPLETED" }
                                val cCanc = scopedBatches.count { it.status == "CANCELLED" }
                                FilterChipRow(
                                    options = buildList {
                                        add("ALL" to "All ($cAll)")
                                        add("ACTIVE" to "Active ($cAct)")
                                        add("PLANNED" to "Planned ($cPlan)")
                                        if (cComp > 0) add("COMPLETED" to "Completed ($cComp)")
                                        if (cCanc > 0) add("CANCELLED" to "Cancelled ($cCanc)")
                                    },
                                    selectedKey = batchStatusFilter,
                                    onSelect = { batchStatusFilter = it },
                                )
                            }

                            if (deptGroups.isEmpty()) {
                                item {
                                    EmptyState(
                                        icon = Icons.Outlined.Groups,
                                        title = "No matching batches",
                                        message = "Try a different status, department, course, or faculty filter.",
                                    )
                                }
                            } else {
                                deptGroups.forEach { (deptName, deptRawBatches) ->
                                    val deptBatches = deptRawBatches.sortedWith(
                                        if (batchSortDesc) compareByDescending<BatchDto> { it.startDate }.thenBy { it.name }
                                        else compareBy<BatchDto> { it.startDate }.thenBy { it.name },
                                    )
                                    val isDeptCollapsed = collapsedBatchDepts[deptName] == true

                                    item(key = "batchdept:$deptName") {
                                        MitCard {
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clickable { collapsedBatchDepts[deptName] = !isDeptCollapsed },
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Row(
                                                    modifier = Modifier.weight(1f),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(32.dp)
                                                            .clip(CircleShape)
                                                            .background(colors.successSoftBg),
                                                        contentAlignment = Alignment.Center,
                                                    ) {
                                                        Icon(Icons.Outlined.AccountTree, contentDescription = null, tint = colors.success, modifier = Modifier.size(16.dp))
                                                    }
                                                    Column {
                                                        Text(deptName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                                        Text("${deptBatches.size} batch${if (deptBatches.size == 1) "" else "es"}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                                    }
                                                }
                                                Icon(
                                                    if (isDeptCollapsed) Icons.Outlined.KeyboardArrowRight else Icons.Outlined.KeyboardArrowDown,
                                                    contentDescription = null,
                                                    tint = colors.muted,
                                                )
                                            }

                                            if (!isDeptCollapsed) {
                                                Spacer(modifier = Modifier.height(10.dp))
                                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                    deptBatches.forEach { batch ->
                                                        val batchSessions = sessions.filter { it.batch == batch.id }
                                                            .sortedWith(compareByDescending<ClassSessionDto> { it.date }.thenByDescending { it.startsAt })
                                                        val isSelected = selectedBatchId == batch.id
                                                        val sessionsOpen = expandedBatchSessionsMap[batch.id] == true

                                                        Surface(
                                                            color = colors.surfaceAlt,
                                                            shape = RoundedCornerShape(12.dp),
                                                            border = BorderStroke(1.dp, if (isSelected) colors.brand else colors.line),
                                                            modifier = Modifier.fillMaxWidth(),
                                                        ) {
                                                            Column(modifier = Modifier.padding(12.dp)) {
                                                                Row(
                                                                    modifier = Modifier
                                                                        .fillMaxWidth()
                                                                        .clickable { selectedBatchId = if (isSelected) null else batch.id },
                                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                                    verticalAlignment = Alignment.CenterVertically,
                                                                ) {
                                                                    Column(modifier = Modifier.weight(1f)) {
                                                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                                            Text(batch.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = colors.brand)
                                                                            StatusBadge(text = batch.status)
                                                                        }
                                                                        Spacer(modifier = Modifier.height(4.dp))
                                                                        FlowRow(
                                                                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                                                                            verticalArrangement = Arrangement.spacedBy(5.dp),
                                                                        ) {
                                                                            if (batch.courseName.isNotBlank()) StatusBadge(batch.courseName, tone = BadgeTone.INFO)
                                                                            if (batch.moduleName.isNotBlank()) StatusBadge(batch.moduleName, tone = BadgeTone.NEUTRAL)
                                                                            batch.facultyNames.forEach { fac ->
                                                                                StatusBadge(fac, tone = BadgeTone.SUCCESS)
                                                                            }
                                                                            StatusBadge("${batch.students.size} stu", tone = BadgeTone.WARN)
                                                                        }
                                                                        Spacer(modifier = Modifier.height(4.dp))
                                                                        Text(
                                                                            "${batch.startDate} – ${batch.endDate ?: "Ongoing"}",
                                                                            style = MaterialTheme.typography.labelSmall,
                                                                            color = colors.muted,
                                                                        )
                                                                        if (batch.schedule.isNotEmpty()) {
                                                                            Text(
                                                                                batch.schedule.joinToString(" | ") { "${it.day} ${it.start}–${it.end}" },
                                                                                style = MaterialTheme.typography.labelSmall,
                                                                                color = colors.brand,
                                                                            )
                                                                        }
                                                                    }
                                                                    Icon(
                                                                        if (isSelected) Icons.Outlined.KeyboardArrowDown else Icons.Outlined.KeyboardArrowRight,
                                                                        contentDescription = null,
                                                                        tint = colors.muted,
                                                                    )
                                                                }

                                                                if (isSelected) {
                                                                    Spacer(modifier = Modifier.height(8.dp))
                                                                    FlowRow(
                                                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                                                    ) {
                                                                        OutlinedButton(
                                                                            onClick = { detailBatch = batch },
                                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                                            modifier = Modifier.height(30.dp),
                                                                            shape = MaterialTheme.shapes.small,
                                                                        ) {
                                                                            Icon(Icons.Outlined.Visibility, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                            Spacer(modifier = Modifier.width(4.dp))
                                                                            Text("Details", style = MaterialTheme.typography.labelSmall)
                                                                        }
                                                                        if (sessionsOpen) {
                                                                            Button(
                                                                                onClick = { expandedBatchSessionsMap[batch.id] = false },
                                                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                                                modifier = Modifier.height(30.dp),
                                                                                shape = MaterialTheme.shapes.small,
                                                                            ) {
                                                                                Icon(Icons.Outlined.EventNote, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                                Spacer(modifier = Modifier.width(4.dp))
                                                                                Text("Sessions (${batchSessions.size})", style = MaterialTheme.typography.labelSmall)
                                                                            }
                                                                        } else {
                                                                            OutlinedButton(
                                                                                onClick = { expandedBatchSessionsMap[batch.id] = true },
                                                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                                                modifier = Modifier.height(30.dp),
                                                                                shape = MaterialTheme.shapes.small,
                                                                            ) {
                                                                                Icon(Icons.Outlined.EventNote, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                                Spacer(modifier = Modifier.width(4.dp))
                                                                                Text("Sessions (${batchSessions.size})", style = MaterialTheme.typography.labelSmall)
                                                                            }
                                                                        }
                                                                        if (canManageBatches) {
                                                                            OutlinedButton(
                                                                                onClick = { batchDialogTarget = batch; showBatchForm = true },
                                                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                                                modifier = Modifier.height(30.dp),
                                                                                shape = MaterialTheme.shapes.small,
                                                                            ) {
                                                                                Icon(Icons.Outlined.Edit, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                                Spacer(modifier = Modifier.width(4.dp))
                                                                                Text("Edit", style = MaterialTheme.typography.labelSmall)
                                                                            }
                                                                            OutlinedButton(
                                                                                onClick = { deleteBatchTarget = batch },
                                                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                                                modifier = Modifier.height(30.dp),
                                                                                shape = MaterialTheme.shapes.small,
                                                                                colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.danger),
                                                                                border = BorderStroke(1.dp, colors.danger.copy(alpha = 0.5f)),
                                                                            ) {
                                                                                Icon(Icons.Outlined.Delete, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                                Spacer(modifier = Modifier.width(4.dp))
                                                                                Text("Delete", style = MaterialTheme.typography.labelSmall)
                                                                            }
                                                                        }
                                                                    }
                                                                }

                                                                if (sessionsOpen) {
                                                                    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = colors.line)
                                                                    Row(
                                                                        modifier = Modifier.fillMaxWidth(),
                                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                                        verticalAlignment = Alignment.CenterVertically,
                                                                    ) {
                                                                        Text("Sessions for ${batch.name}", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                                        if (canManageSessions) {
                                                                            OutlinedButton(
                                                                                onClick = {
                                                                                    prefillBatchForSession = batch.id
                                                                                    sessionFormTarget = null
                                                                                    showSessionForm = true
                                                                                },
                                                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                                modifier = Modifier.height(28.dp),
                                                                                shape = MaterialTheme.shapes.small,
                                                                            ) { Text("+ Add session", style = MaterialTheme.typography.labelSmall) }
                                                                        }
                                                                    }
                                                                    Spacer(modifier = Modifier.height(6.dp))
                                                                    if (batchSessions.isEmpty()) {
                                                                        Text("No class sessions scheduled for this batch yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                                                    } else {
                                                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                                            batchSessions.take(12).forEach { ses ->
                                                                                SessionInlineRowCard(
                                                                                    ses = ses,
                                                                                    canManage = canManageSessions,
                                                                                    onOpen = { openSessionId = ses.id },
                                                                                    onEdit = { sessionFormTarget = ses; showSessionForm = true },
                                                                                    onDelete = { deleteSessionTarget = ses },
                                                                                )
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

                    if (showBatchFilterSheet) {
                        BatchesFilterSheet(
                            depts = allDepts,
                            selectedDept = batchDeptFilter,
                            onDept = { batchDeptFilter = it },
                            courses = allCourses,
                            selectedCourse = batchCourseFilter,
                            onCourse = { batchCourseFilter = it },
                            modules = allModules,
                            selectedModule = batchModuleFilter,
                            onModule = { batchModuleFilter = it },
                            faculties = allFaculties,
                            selectedFaculty = batchFacultyFilter,
                            onFaculty = { batchFacultyFilter = it },
                            sortDesc = batchSortDesc,
                            onSortDesc = { batchSortDesc = it },
                            onReset = {
                                batchDeptFilter = "ALL"; batchCourseFilter = "ALL"; batchModuleFilter = "ALL"
                                batchFacultyFilter = "ALL"; batchSortDesc = true
                            },
                            onDismiss = { showBatchFilterSheet = false },
                        )
                    }
                } else {
                    // Sessions View matching PWA SessionsView (Department -> Batch -> Sessions hierarchy)
                    val q = searchQuery.trim().lowercase()
                    val allDepts = sessions.map { it.departmentName.ifBlank { "Unassigned" } }.distinct().sorted()
                    val batchOptions = batches.map { it.id to it.name }.sortedBy { it.second }
                    val allFaculties = sessions.flatMap { it.facultyNames }.map { it.trim() }.filter { it.isNotBlank() }.distinct().sorted()

                    val monthPrefix = "%04d-%02d".format(sessionCalendarMonth.year, sessionCalendarMonth.monthValue)
                    val dateScopedSessions = sessions.filter { ses ->
                        val d = ses.departmentName.ifBlank { "Unassigned" }
                        val scopeOk = (sessionDeptFilter == "ALL" || d == sessionDeptFilter) &&
                            (sessionBatchFilter == "ALL" || ses.batch.toString() == sessionBatchFilter) &&
                            (sessionFacultyFilter == "ALL" || sessionFacultyFilter in ses.facultyNames) &&
                            (q.isEmpty() || ses.topic.lowercase().contains(q) || ses.batchName.lowercase().contains(q) || ses.courseName.lowercase().contains(q) || d.lowercase().contains(q))
                        val dateOk = when (sessionDateMode) {
                            "DAY" -> sessionSelectedDate.isBlank() || ses.date == sessionSelectedDate
                            "MONTH" -> ses.date.startsWith(monthPrefix)
                            else -> true
                        }
                        scopeOk && dateOk
                    }

                    val statusScopedSessions = dateScopedSessions.filter { ses ->
                        sessionStatusFilter == "ALL" || normalizeSessionBucket(ses.sessionStatus) == sessionStatusFilter
                    }

                    val deptGroups = statusScopedSessions
                        .groupBy { it.departmentName.ifBlank { "Unassigned" } }
                        .entries.sortedBy { it.key }

                    val sesFilterCount = listOf(sessionDeptFilter, sessionBatchFilter, sessionFacultyFilter).count { it != "ALL" } +
                        (if (!sessionSortDesc) 1 else 0)

                    val calBtnLabel = when {
                        sessionDateMode == "DAY" && sessionSelectedDate.isNotBlank() -> formatShortDay(sessionSelectedDate)
                        sessionDateMode == "MONTH" -> "${sessionCalendarMonth.month.name.take(3).lowercase().replaceFirstChar { it.uppercase() }} ${sessionCalendarMonth.year}"
                        else -> "All dates"
                    }

                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = sessionListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "ACADEMIC",
                                    title = "Sessions by department & batch",
                                    subtitle = "${statusScopedSessions.size} sessions matching filters",
                                    icon = Icons.Outlined.EventNote,
                                    actionLabel = if (canManageSessions) "New Session" else null,
                                    onAction = {
                                        prefillBatchForSession = batches.firstOrNull()?.id
                                        sessionFormTarget = null
                                        showSessionForm = true
                                    },
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                MitSearchField(searchQuery, { searchQuery = it }, "Search topic, batch, course, dept...")
                                Spacer(modifier = Modifier.height(8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    OutlinedButton(
                                        onClick = { showSessionCalSheet = true },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                        modifier = Modifier.height(32.dp),
                                        shape = MaterialTheme.shapes.small,
                                        colors = if (sessionDateMode != "ALL") ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand) else ButtonDefaults.outlinedButtonColors(),
                                    ) {
                                        Icon(Icons.Outlined.DateRange, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(modifier = Modifier.width(5.dp))
                                        Text(calBtnLabel, style = MaterialTheme.typography.labelSmall)
                                    }
                                    OutlinedButton(
                                        onClick = { showSessionFilterSheet = true },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                        modifier = Modifier.height(32.dp),
                                        shape = MaterialTheme.shapes.small,
                                        colors = if (sesFilterCount > 0) ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand) else ButtonDefaults.outlinedButtonColors(),
                                    ) {
                                        Icon(Icons.Outlined.FilterAlt, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(if (sesFilterCount > 0) "Filter ($sesFilterCount)" else "Filter", style = MaterialTheme.typography.labelSmall)
                                    }
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                val cAll = dateScopedSessions.size
                                val cComp = dateScopedSessions.count { normalizeSessionBucket(it.sessionStatus) == "COMPLETED" }
                                val cOng = dateScopedSessions.count { normalizeSessionBucket(it.sessionStatus) == "ONGOING" }
                                val cPlan = dateScopedSessions.count { normalizeSessionBucket(it.sessionStatus) == "PLANNED" }
                                FilterChipRow(
                                    options = listOf(
                                        "ALL" to "All ($cAll)",
                                        "COMPLETED" to "Completed ($cComp)",
                                        "ONGOING" to "Ongoing ($cOng)",
                                        "PLANNED" to "Planned ($cPlan)",
                                    ),
                                    selectedKey = sessionStatusFilter,
                                    onSelect = { sessionStatusFilter = it },
                                )
                            }

                            if (deptGroups.isEmpty()) {
                                item {
                                    EmptyState(
                                        icon = Icons.Outlined.EventNote,
                                        title = "No matching sessions",
                                        message = "Try adjusting status, calendar date, or batch filters.",
                                    )
                                }
                            } else {
                                deptGroups.forEach { (deptName, deptSessions) ->
                                    val batchGroups = deptSessions
                                        .groupBy { it.batchName.ifBlank { "Batch #${it.batch}" } }
                                        .entries.sortedBy { it.key }
                                    val isDeptCollapsed = collapsedSesDepts[deptName] == true

                                    item(key = "sesdept:$deptName") {
                                        MitCard {
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clickable { collapsedSesDepts[deptName] = !isDeptCollapsed },
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Row(
                                                    modifier = Modifier.weight(1f),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(32.dp)
                                                            .clip(CircleShape)
                                                            .background(colors.successSoftBg),
                                                        contentAlignment = Alignment.Center,
                                                    ) {
                                                        Icon(Icons.Outlined.AccountTree, contentDescription = null, tint = colors.success, modifier = Modifier.size(16.dp))
                                                    }
                                                    Column {
                                                        Text(deptName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                                        Text("${batchGroups.size} batch${if (batchGroups.size == 1) "" else "es"} · ${deptSessions.size} sessions", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                                    }
                                                }
                                                Icon(
                                                    if (isDeptCollapsed) Icons.Outlined.KeyboardArrowRight else Icons.Outlined.KeyboardArrowDown,
                                                    contentDescription = null,
                                                    tint = colors.muted,
                                                )
                                            }

                                            if (!isDeptCollapsed) {
                                                Spacer(modifier = Modifier.height(10.dp))
                                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                    batchGroups.forEach { (batchName, batchSesList) ->
                                                        val bKey = "$deptName::$batchName"
                                                        val isBatchCollapsed = expandedSesBatchMap[bKey] == false
                                                        val sortedSes = batchSesList.sortedWith(
                                                            if (sessionSortDesc) compareByDescending<ClassSessionDto> { it.date }.thenByDescending { it.startsAt }
                                                            else compareBy<ClassSessionDto> { it.date }.thenBy { it.startsAt },
                                                        )
                                                        val firstSes = sortedSes.first()
                                                        val dates = sortedSes.map { it.date }.filter { it.isNotBlank() }.sorted()
                                                        val rangeLabel = when {
                                                            dates.isEmpty() -> "Scheduled sessions"
                                                            dates.first() == dates.last() -> formatShortDay(dates.first())
                                                            else -> "${formatShortDay(dates.first())} – ${formatShortDay(dates.last())}"
                                                        }

                                                        Surface(
                                                            color = colors.surfaceAlt,
                                                            shape = RoundedCornerShape(12.dp),
                                                            border = BorderStroke(1.dp, colors.line),
                                                            modifier = Modifier.fillMaxWidth(),
                                                        ) {
                                                            Column(modifier = Modifier.padding(12.dp)) {
                                                                Row(
                                                                    modifier = Modifier
                                                                        .fillMaxWidth()
                                                                        .clickable { expandedSesBatchMap[bKey] = isBatchCollapsed },
                                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                                    verticalAlignment = Alignment.CenterVertically,
                                                                ) {
                                                                    Column(modifier = Modifier.weight(1f)) {
                                                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                                            Icon(
                                                                                if (isBatchCollapsed) Icons.Outlined.KeyboardArrowRight else Icons.Outlined.KeyboardArrowDown,
                                                                                contentDescription = null,
                                                                                tint = colors.muted,
                                                                                modifier = Modifier.size(18.dp),
                                                                            )
                                                                            Text(batchName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = colors.brand)
                                                                        }
                                                                        Spacer(modifier = Modifier.height(4.dp))
                                                                        FlowRow(
                                                                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                                                                            verticalArrangement = Arrangement.spacedBy(5.dp),
                                                                        ) {
                                                                            if (firstSes.courseName.isNotBlank()) StatusBadge(firstSes.courseName, tone = BadgeTone.INFO)
                                                                            if (firstSes.moduleName.isNotBlank()) StatusBadge(firstSes.moduleName, tone = BadgeTone.NEUTRAL)
                                                                            StatusBadge("${sortedSes.size} session${if (sortedSes.size == 1) "" else "s"}", tone = BadgeTone.INFO)
                                                                        }
                                                                        Text(rangeLabel, style = MaterialTheme.typography.labelSmall, color = colors.muted, modifier = Modifier.padding(top = 4.dp))
                                                                    }
                                                                }

                                                                if (!isBatchCollapsed) {
                                                                    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = colors.line)
                                                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                                        sortedSes.forEach { ses ->
                                                                            SessionInlineRowCard(
                                                                                ses = ses,
                                                                                canManage = canManageSessions,
                                                                                onOpen = { openSessionId = ses.id },
                                                                                onEdit = { sessionFormTarget = ses; showSessionForm = true },
                                                                                onDelete = { deleteSessionTarget = ses },
                                                                            )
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

                    if (showSessionFilterSheet) {
                        SessionsFilterSheet(
                            depts = allDepts,
                            selectedDept = sessionDeptFilter,
                            onDept = { sessionDeptFilter = it },
                            batches = batchOptions,
                            selectedBatch = sessionBatchFilter,
                            onBatch = { sessionBatchFilter = it },
                            faculties = allFaculties,
                            selectedFaculty = sessionFacultyFilter,
                            onFaculty = { sessionFacultyFilter = it },
                            sortDesc = sessionSortDesc,
                            onSortDesc = { sessionSortDesc = it },
                            onReset = {
                                sessionDeptFilter = "ALL"; sessionBatchFilter = "ALL"
                                sessionFacultyFilter = "ALL"; sessionSortDesc = true
                            },
                            onDismiss = { showSessionFilterSheet = false },
                        )
                    }

                    if (showSessionCalSheet) {
                        SessionCalendarFilterSheet(
                            month = sessionCalendarMonth,
                            onPrevMonth = { sessionCalendarMonth = sessionCalendarMonth.minusMonths(1) },
                            onNextMonth = { sessionCalendarMonth = sessionCalendarMonth.plusMonths(1) },
                            dateMode = sessionDateMode,
                            selectedDate = sessionSelectedDate,
                            sessionCountByDate = sessions.groupingBy { it.date }.eachCount(),
                            onSelectAllDates = {
                                sessionDateMode = "ALL"
                                sessionSelectedDate = ""
                                showSessionCalSheet = false
                            },
                            onSelectMonth = {
                                sessionDateMode = "MONTH"
                                sessionSelectedDate = ""
                            },
                            onSelectToday = {
                                val today = LocalDate.now()
                                sessionCalendarMonth = YearMonth.from(today)
                                sessionSelectedDate = today.toString()
                                sessionDateMode = "DAY"
                                showSessionCalSheet = false
                            },
                            onSelectDay = { iso ->
                                if (sessionDateMode == "DAY" && sessionSelectedDate == iso) {
                                    sessionDateMode = "ALL"
                                    sessionSelectedDate = ""
                                } else {
                                    sessionSelectedDate = iso
                                    sessionDateMode = "DAY"
                                    showSessionCalSheet = false
                                }
                            },
                            onDismiss = { showSessionCalSheet = false },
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
        MitModalSheet(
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
private fun SessionInlineRowCard(
    ses: ClassSessionDto,
    canManage: Boolean,
    onOpen: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
) {
    val colors = LocalMitColors.current
    Surface(
        onClick = onOpen,
        color = colors.surface,
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(1.dp, colors.line),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(ses.topic.ifBlank { ses.moduleName.ifBlank { "Class Session" } }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                    Text(
                        "${formatShortDay(ses.date)} · ${ses.startsAt.take(5)}–${ses.endsAt.take(5)}" +
                            if (ses.facultyNames.isNotEmpty()) " · ${ses.facultyNames.joinToString(", ")}" else "",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.muted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                StatusBadge(text = ses.sessionStatus)
            }
            if (canManage) {
                Spacer(modifier = Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    StatusBadge(
                        text = if (ses.facultyStatus == "ABSENT") "Faculty Absent" else "Faculty Present",
                        tone = if (ses.facultyStatus == "ABSENT") BadgeTone.DANGER else BadgeTone.SUCCESS,
                    )
                    Spacer(modifier = Modifier.weight(1f))
                    TextButton(onClick = onEdit, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp), modifier = Modifier.height(26.dp)) {
                        Text("Edit", style = MaterialTheme.typography.labelSmall)
                    }
                    TextButton(onClick = onDelete, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp), modifier = Modifier.height(26.dp)) {
                        Text("Delete", style = MaterialTheme.typography.labelSmall, color = colors.danger)
                    }
                }
            }
        }
    }
}

@Composable
private fun BatchesFilterSheet(
    depts: List<String>,
    selectedDept: String,
    onDept: (String) -> Unit,
    courses: List<String>,
    selectedCourse: String,
    onCourse: (String) -> Unit,
    modules: List<String>,
    selectedModule: String,
    onModule: (String) -> Unit,
    faculties: List<String>,
    selectedFaculty: String,
    onFaculty: (String) -> Unit,
    sortDesc: Boolean,
    onSortDesc: (Boolean) -> Unit,
    onReset: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMitColors.current
    MitModalSheet(
        onDismissRequest = onDismiss,
        title = { Text("Filter & sort batches") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (depts.isNotEmpty()) {
                    Text("Department", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(listOf("ALL" to "All (${depts.size})") + depts.map { it to it }, selectedDept, onSelect = onDept)
                }
                if (courses.isNotEmpty()) {
                    Text("Course", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(listOf("ALL" to "All (${courses.size})") + courses.map { it to it }, selectedCourse, onSelect = onCourse)
                }
                if (modules.isNotEmpty()) {
                    Text("Module", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(listOf("ALL" to "All (${modules.size})") + modules.map { it to it }, selectedModule, onSelect = onModule)
                }
                if (faculties.isNotEmpty()) {
                    Text("Faculty", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(listOf("ALL" to "All (${faculties.size})") + faculties.map { it to it }, selectedFaculty, onSelect = onFaculty)
                }
                Text("Start date order", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = sortDesc, onClick = { onSortDesc(true) }, label = { Text("Newest first ↓") })
                    FilterChip(selected = !sortDesc, onClick = { onSortDesc(false) }, label = { Text("Oldest first ↑") })
                }
            }
        },
        confirmButton = { Button(onClick = onDismiss) { Text("Done") } },
        dismissButton = { TextButton(onClick = onReset) { Text("Reset") } },
    )
}

@Composable
private fun SessionsFilterSheet(
    depts: List<String>,
    selectedDept: String,
    onDept: (String) -> Unit,
    batches: List<Pair<Int, String>>,
    selectedBatch: String,
    onBatch: (String) -> Unit,
    faculties: List<String>,
    selectedFaculty: String,
    onFaculty: (String) -> Unit,
    sortDesc: Boolean,
    onSortDesc: (Boolean) -> Unit,
    onReset: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMitColors.current
    MitModalSheet(
        onDismissRequest = onDismiss,
        title = { Text("Filter & sort sessions") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (depts.isNotEmpty()) {
                    Text("Department", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(listOf("ALL" to "All (${depts.size})") + depts.map { it to it }, selectedDept, onSelect = onDept)
                }
                if (batches.isNotEmpty()) {
                    Text("Batch", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(listOf("ALL" to "All (${batches.size})") + batches.map { "${it.first}" to it.second }, selectedBatch, onSelect = onBatch)
                }
                if (faculties.isNotEmpty()) {
                    Text("Faculty", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(listOf("ALL" to "All (${faculties.size})") + faculties.map { it to it }, selectedFaculty, onSelect = onFaculty)
                }
                Text("Date order", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = sortDesc, onClick = { onSortDesc(true) }, label = { Text("Newest first ↓") })
                    FilterChip(selected = !sortDesc, onClick = { onSortDesc(false) }, label = { Text("Oldest first ↑") })
                }
            }
        },
        confirmButton = { Button(onClick = onDismiss) { Text("Done") } },
        dismissButton = { TextButton(onClick = onReset) { Text("Reset") } },
    )
}

@Composable
private fun SessionCalendarFilterSheet(
    month: YearMonth,
    onPrevMonth: () -> Unit,
    onNextMonth: () -> Unit,
    dateMode: String,
    selectedDate: String,
    sessionCountByDate: Map<String, Int>,
    onSelectAllDates: () -> Unit,
    onSelectMonth: () -> Unit,
    onSelectToday: () -> Unit,
    onSelectDay: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMitColors.current
    val todayIso = remember { LocalDate.now().toString() }
    val monthPrefix = "%04d-%02d".format(month.year, month.monthValue)
    val firstOffset = month.atDay(1).dayOfWeek.value % 7
    val daysInMonth = month.lengthOfMonth()
    val totalCells = ((firstOffset + daysInMonth + 6) / 7) * 7

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = { Text("Calendar filter") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(selected = dateMode == "ALL", onClick = onSelectAllDates, label = { Text("All dates") }, modifier = Modifier.weight(1f))
                    FilterChip(selected = dateMode == "MONTH", onClick = onSelectMonth, label = { Text("This month") }, modifier = Modifier.weight(1f))
                    FilterChip(selected = dateMode == "DAY" && selectedDate == todayIso, onClick = onSelectToday, label = { Text("Today") }, modifier = Modifier.weight(1f))
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onPrevMonth) { Icon(Icons.Outlined.ChevronLeft, contentDescription = "Previous month") }
                    Text("${month.month.name.lowercase().replaceFirstChar { it.uppercase() }} ${month.year}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    IconButton(onClick = onNextMonth) { Icon(Icons.Outlined.ChevronRight, contentDescription = "Next month") }
                }
                Row(modifier = Modifier.fillMaxWidth()) {
                    listOf("Su", "Mo", "Tu", "We", "Th", "Fr", "Sa").forEach { d ->
                        Text(d, style = MaterialTheme.typography.labelSmall, color = colors.muted, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
                    }
                }
                for (week in 0 until (totalCells / 7)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        for (dow in 0 until 7) {
                            val dayNum = (week * 7 + dow) - firstOffset + 1
                            if (dayNum !in 1..daysInMonth) {
                                Spacer(modifier = Modifier.weight(1f).height(36.dp))
                            } else {
                                val iso = "$monthPrefix-%02d".format(dayNum)
                                val hasSes = (sessionCountByDate[iso] ?: 0) > 0
                                val isSel = dateMode == "DAY" && selectedDate == iso
                                val isTod = iso == todayIso
                                Surface(
                                    onClick = { onSelectDay(iso) },
                                    color = when {
                                        isSel -> colors.brand
                                        isTod -> colors.brandSoftBg
                                        else -> colors.surfaceAlt
                                    },
                                    shape = RoundedCornerShape(8.dp),
                                    modifier = Modifier.weight(1f).height(36.dp),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text("$dayNum", style = MaterialTheme.typography.labelMedium, color = if (isSel) Color.White else colors.ink)
                                        if (hasSes) {
                                            Box(
                                                modifier = Modifier
                                                    .align(Alignment.BottomCenter)
                                                    .padding(bottom = 3.dp)
                                                    .size(4.dp)
                                                    .clip(CircleShape)
                                                    .background(if (isSel) Color.White else colors.brand),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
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

    MitModalSheet(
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

    MitModalSheet(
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
