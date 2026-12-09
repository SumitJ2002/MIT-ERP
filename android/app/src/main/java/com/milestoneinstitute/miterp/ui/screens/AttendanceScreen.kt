package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate
import java.time.YearMonth

@Composable
fun AttendanceScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canMarkAll = role in setOf("ADMIN", "STAFF", "FACULTY")

    var activeTab by remember { mutableIntStateOf(0) } // 0=Calendar, 1=Table, 2=Report, 3=Leaves
    var isLoading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var actionFeedback by remember { mutableStateOf<String?>(null) }

    var sessions by remember { mutableStateOf<List<ClassSessionDto>>(emptyList()) }
    var attendanceRows by remember { mutableStateOf<List<AttendanceDto>>(emptyList()) }
    var reportRows by remember { mutableStateOf<List<AttendanceReportRowDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var leaves by remember { mutableStateOf<List<LeaveRequestDto>>(emptyList()) }

    // Calendar state
    var currentMonth by remember { mutableStateOf(YearMonth.now()) }
    var selectedDate by remember { mutableStateOf(LocalDate.now()) }

    // Filters
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var batchFilter by remember { mutableStateOf<Int?>(null) }
    var reportSearch by remember { mutableStateOf("") }
    var reportTierFilter by remember { mutableStateOf("ALL") }
    var leaveStatusFilter by remember { mutableStateOf("ALL") }

    // Dialog states
    var openSessionId by remember { mutableStateOf<Int?>(null) }
    var showApplyLeaveDialog by remember { mutableStateOf(false) }
    var reviewingLeave by remember { mutableStateOf<LeaveRequestDto?>(null) }

    fun loadAll(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else isLoading = true
            errorMsg = null
            try {
                coroutineScope {
                    val sesDef = async { container.api.getSessions(pageSize = 300).results }
                    val attDef = async { container.api.getAttendance(pageSize = 300).results }
                    val repDef = async { runCatching { container.api.getAttendanceReport() }.getOrDefault(emptyList()) }
                    val batDef = async { container.api.getBatches(pageSize = 200).results }
                    val leaDef = async { container.api.getLeaveRequests(pageSize = 200).results }
                    sessions = sesDef.await()
                    attendanceRows = attDef.await()
                    reportRows = repDef.await()
                    batches = batDef.await()
                    leaves = leaDef.await()
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                isLoading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id) { loadAll() }

    Column(modifier = Modifier.fillMaxSize()) {
        ScrollableTabRow(
            selectedTabIndex = activeTab,
            containerColor = colors.surface,
            contentColor = colors.brand,
            edgePadding = 12.dp,
        ) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Calendar") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Table") })
            Tab(selected = activeTab == 2, onClick = { activeTab = 2 }, text = { Text("Report (${reportRows.size})") })
            Tab(
                selected = activeTab == 3,
                onClick = { activeTab = 3 },
                text = {
                    val pending = leaves.count { it.status == "PENDING" }
                    Text(if (pending > 0) "Leaves ($pending)" else "Leaves")
                },
            )
        }

        if (!actionFeedback.isNullOrBlank()) {
            FeedbackBanner(actionFeedback.orEmpty()) { actionFeedback = null }
        }

        if (errorMsg != null) {
            Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(message = errorMsg.orEmpty(), onRetry = { loadAll() }) }
        }

        if (isLoading && sessions.isEmpty() && attendanceRows.isEmpty()) {
            LoadingScreen("Loading attendance records...")
        } else {
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                when (activeTab) {
                    0 -> CalendarAttendanceTab(
                        month = currentMonth,
                        selectedDate = selectedDate,
                        sessions = sessions,
                        onPrevMonth = { currentMonth = currentMonth.minusMonths(1) },
                        onNextMonth = { currentMonth = currentMonth.plusMonths(1) },
                        onSelectDate = { selectedDate = it },
                        onOpenSession = { openSessionId = it.id },
                        onRefresh = { loadAll(true) },
                    )
                    1 -> TableAttendanceTab(
                        rows = attendanceRows,
                        batches = batches,
                        canEditAny = canMarkAll,
                        searchQuery = searchQuery,
                        onSearchChange = { searchQuery = it },
                        statusFilter = statusFilter,
                        onStatusChange = { statusFilter = it },
                        batchFilter = batchFilter,
                        onBatchChange = { batchFilter = it },
                        onQuickUpdateStatus = { row, newStatus ->
                            scope.launch {
                                try {
                                    container.api.updateAttendance(row.id, buildJsonObject { put("status", newStatus) })
                                    actionFeedback = "Marked ${row.studentName} as $newStatus"
                                    loadAll(true)
                                } catch (t: Throwable) {
                                    errorMsg = ApiErrorParser.parse(t)
                                }
                            }
                        },
                        onOpenSession = { sessionId -> openSessionId = sessionId },
                    )
                    2 -> AttendanceReportTab(
                        rows = reportRows,
                        search = reportSearch,
                        onSearchChange = { reportSearch = it },
                        tierFilter = reportTierFilter,
                        onTierChange = { reportTierFilter = it },
                    )
                    3 -> LeaveRequestsTab(
                        leaves = leaves,
                        role = role,
                        statusFilter = leaveStatusFilter,
                        onStatusFilterChange = { leaveStatusFilter = it },
                        onApplyClick = { showApplyLeaveDialog = true },
                        onReviewClick = { reviewingLeave = it },
                    )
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
                actionFeedback = msg
                loadAll(true)
            },
        )
    }

    if (showApplyLeaveDialog) {
        ApplyLeaveDialog(
            batches = batches,
            onDismiss = { showApplyLeaveDialog = false },
            onSubmit = { batchId, startDate, endDate, reason, onResult ->
                scope.launch {
                    try {
                        container.api.createLeaveRequest(
                            buildJsonObject {
                                if (batchId != null) put("batch", batchId)
                                put("start_date", startDate)
                                put("end_date", endDate)
                                put("reason", reason)
                            },
                        )
                        showApplyLeaveDialog = false
                        actionFeedback = "Leave request submitted."
                        loadAll(true)
                        onResult(null)
                    } catch (t: Throwable) {
                        onResult(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }

    reviewingLeave?.let { leave ->
        ReviewLeaveDialog(
            leave = leave,
            onDismiss = { reviewingLeave = null },
            onDecision = { decision, notes, onError ->
                scope.launch {
                    try {
                        container.api.reviewLeaveRequest(
                            leave.id,
                            LeaveReviewRequest(status = decision, reviewNotes = notes),
                        )
                        reviewingLeave = null
                        actionFeedback = "Leave request $decision."
                        loadAll(true)
                    } catch (t: Throwable) {
                        onError(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }
}

@Composable
private fun CalendarAttendanceTab(
    month: YearMonth,
    selectedDate: LocalDate,
    sessions: List<ClassSessionDto>,
    onPrevMonth: () -> Unit,
    onNextMonth: () -> Unit,
    onSelectDate: (LocalDate) -> Unit,
    onOpenSession: (ClassSessionDto) -> Unit,
    onRefresh: () -> Unit,
) {
    val colors = LocalMitColors.current
    val sessionsByDate = remember(sessions) { sessions.groupBy { it.date } }
    val selectedDateStr = selectedDate.toString()
    val daySessions = sessionsByDate[selectedDateStr].orEmpty()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            MitCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(onClick = onPrevMonth) { Icon(Icons.Outlined.ChevronLeft, contentDescription = "Previous month") }
                    Text(
                        text = "${month.month.name.lowercase().replaceFirstChar { it.uppercase() }} ${month.year}",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.ink,
                    )
                    Row {
                        IconButton(onClick = onNextMonth) { Icon(Icons.Outlined.ChevronRight, contentDescription = "Next month") }
                        IconButton(onClick = onRefresh) { Icon(Icons.Outlined.Refresh, contentDescription = "Refresh") }
                    }
                }

                Spacer(modifier = Modifier.height(6.dp))
                Row(modifier = Modifier.fillMaxWidth()) {
                    listOf("M", "T", "W", "T", "F", "S", "S").forEach { d ->
                        Text(d, style = MaterialTheme.typography.labelSmall, color = colors.muted, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
                    }
                }
                Spacer(modifier = Modifier.height(6.dp))

                val firstDayOffset = month.atDay(1).dayOfWeek.value - 1
                val daysInMonth = month.lengthOfMonth()
                val totalCells = ((firstDayOffset + daysInMonth + 6) / 7) * 7

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    for (week in 0 until (totalCells / 7)) {
                        Row(modifier = Modifier.fillMaxWidth()) {
                            for (dow in 0 until 7) {
                                val dayNum = (week * 7 + dow) - firstDayOffset + 1
                                if (dayNum !in 1..daysInMonth) {
                                    Spacer(modifier = Modifier.weight(1f).height(40.dp))
                                } else {
                                    val cellDate = month.atDay(dayNum)
                                    val hasSessions = sessionsByDate.containsKey(cellDate.toString())
                                    val isSelected = cellDate == selectedDate
                                    val isToday = cellDate == LocalDate.now()
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(40.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(when { isSelected -> colors.brand; isToday -> colors.brandSoftBg; else -> colors.surface })
                                            .clickable { onSelectDate(cellDate) },
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            Text(
                                                text = "$dayNum",
                                                style = MaterialTheme.typography.bodySmall,
                                                fontWeight = if (isSelected || isToday) FontWeight.Bold else FontWeight.Normal,
                                                color = if (isSelected) colors.onBrand else colors.ink,
                                            )
                                            if (hasSessions) {
                                                Box(modifier = Modifier.size(5.dp).clip(CircleShape).background(if (isSelected) colors.onBrand else colors.brand))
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

        item { Text("Sessions on $selectedDateStr (${daySessions.size})", style = MaterialTheme.typography.titleMedium, color = colors.ink) }

        if (daySessions.isEmpty()) {
            item { EmptyState(icon = Icons.Outlined.EventBusy, title = "No class sessions", message = "Pick another date with an orange dot or schedule one in Batches.") }
        } else {
            items(daySessions, key = { it.id }) { ses ->
                MitCard(onClick = { onOpenSession(ses) }) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(ses.topic.ifBlank { ses.moduleName }, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                            Text("${ses.batchName} · ${ses.startsAt.take(5)}–${ses.endsAt.take(5)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        }
                        StatusBadge(text = ses.sessionStatus)
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        StatusBadge(text = "Faculty: ${ses.facultyStatus}", tone = if (ses.facultyStatus == "PRESENT") BadgeTone.SUCCESS else BadgeTone.DANGER)
                        if (!ses.alternateFacultyName.isNullOrBlank()) {
                            Text("Alt: ${ses.alternateFacultyName}", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TableAttendanceTab(
    rows: List<AttendanceDto>,
    batches: List<BatchDto>,
    canEditAny: Boolean,
    searchQuery: String,
    onSearchChange: (String) -> Unit,
    statusFilter: String,
    onStatusChange: (String) -> Unit,
    batchFilter: Int?,
    onBatchChange: (Int?) -> Unit,
    onQuickUpdateStatus: (AttendanceDto, String) -> Unit,
    onOpenSession: (Int) -> Unit,
) {
    val colors = LocalMitColors.current
    val filtered = remember(rows, searchQuery, statusFilter, batchFilter) {
        val q = searchQuery.trim().lowercase()
        rows.filter { r ->
            (statusFilter == "ALL" || r.status.equals(statusFilter, ignoreCase = true)) &&
                (batchFilter == null || r.batchId == batchFilter) &&
                (q.isEmpty() || r.studentName.lowercase().contains(q) || r.batchName.lowercase().contains(q) || r.moduleName.lowercase().contains(q) || r.sessionTopic.lowercase().contains(q))
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            MitSearchField(searchQuery, onSearchChange, "Search student, batch, module, topic...")
            Spacer(modifier = Modifier.height(8.dp))
            FilterChipRow(
                options = listOf("ALL" to "All (${rows.size})", "PRESENT" to "Present", "LATE" to "Late", "LEAVE" to "Leave", "ABSENT" to "Absent"),
                selectedKey = statusFilter,
                onSelect = onStatusChange,
            )
            if (batches.isNotEmpty()) {
                Spacer(modifier = Modifier.height(6.dp))
                FilterChipRow(
                    options = listOf("ALL" to "All Batches") + batches.map { "${it.id}" to it.name },
                    selectedKey = batchFilter?.toString() ?: "ALL",
                    onSelect = { onBatchChange(if (it == "ALL") null else it.toIntOrNull()) },
                )
            }
        }

        if (filtered.isEmpty()) {
            item { EmptyState(title = "No matching attendance rows", message = "Try clearing the search or status filter.") }
        } else {
            items(filtered, key = { it.id }) { row ->
                MitCard(onClick = { onOpenSession(row.session) }) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(row.studentName, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                            Text("${row.batchName} · ${row.sessionDate} ${row.sessionStartsAt.take(5)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            if (row.sessionTopic.isNotBlank()) Text(row.sessionTopic, style = MaterialTheme.typography.labelSmall, color = colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        StatusBadge(text = row.status)
                    }

                    if (canEditAny && row.studentEditWindowStatus != "UPCOMING") {
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("PRESENT", "LATE", "LEAVE", "ABSENT").forEach { st ->
                                val active = row.status == st
                                OutlinedButton(
                                    onClick = { if (!active) onQuickUpdateStatus(row, st) },
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                    shape = MaterialTheme.shapes.small,
                                    colors = if (active) ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand) else ButtonDefaults.outlinedButtonColors(),
                                    modifier = Modifier.height(32.dp),
                                ) { Text(st.take(1) + st.drop(1).lowercase(), style = MaterialTheme.typography.labelSmall) }
                            }
                        }
                    } else if (row.canStudentEdit) {
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("PRESENT", "ABSENT").forEach { st ->
                                val active = row.status == st
                                Button(onClick = { if (!active) onQuickUpdateStatus(row, st) }, enabled = !active, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp), modifier = Modifier.height(32.dp)) {
                                    Text("Mark $st", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AttendanceReportTab(
    rows: List<AttendanceReportRowDto>,
    search: String,
    onSearchChange: (String) -> Unit,
    tierFilter: String,
    onTierChange: (String) -> Unit,
) {
    val colors = LocalMitColors.current
    val filtered = remember(rows, search, tierFilter) {
        val q = search.trim().lowercase()
        rows.filter { r ->
            val tierOk = when (tierFilter) {
                "HIGH" -> r.attendancePercentage >= 75.0
                "MID" -> r.attendancePercentage in 50.0..74.99
                "LOW" -> r.attendancePercentage < 50.0
                else -> true
            }
            tierOk && (q.isEmpty() || r.student.lowercase().contains(q) || r.module.lowercase().contains(q) || r.batch.lowercase().contains(q))
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            SectionHeader(title = "Attendance Report", subtitle = "${filtered.size} student-module totals")
            Spacer(modifier = Modifier.height(8.dp))
            MitSearchField(search, onSearchChange, "Search student, module, batch...")
            Spacer(modifier = Modifier.height(8.dp))
            FilterChipRow(
                options = listOf("ALL" to "All", "HIGH" to "≥75% Regular", "MID" to "50–74% Watch", "LOW" to "<50% At Risk"),
                selectedKey = tierFilter,
                onSelect = onTierChange,
            )
        }

        if (filtered.isEmpty()) {
            item { EmptyState(title = "No attendance statistics yet", message = "Completed sessions update this summary automatically.") }
        } else {
            items(filtered, key = { it.moduleEnrollment }) { r ->
                val pct = r.attendancePercentage.coerceIn(0.0, 100.0)
                val barColor = when {
                    pct >= 75.0 -> colors.success
                    pct >= 50.0 -> colors.warn
                    else -> colors.danger
                }
                MitCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(r.student, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                            Text("${r.module} · ${r.batch} · ${r.sessionsCounted} sessions", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        }
                        Text("${String.format("%.1f", pct)}%", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = barColor)
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    LinearProgressIndicator(
                        progress = { (pct / 100.0).toFloat() },
                        color = barColor,
                        trackColor = colors.surfaceMuted,
                        modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)),
                    )
                }
            }
        }
    }
}

@Composable
private fun LeaveRequestsTab(
    leaves: List<LeaveRequestDto>,
    role: String,
    statusFilter: String,
    onStatusFilterChange: (String) -> Unit,
    onApplyClick: () -> Unit,
    onReviewClick: (LeaveRequestDto) -> Unit,
) {
    val colors = LocalMitColors.current
    val canApply = role in setOf("STUDENT", "FACULTY")
    val canReview = role in setOf("ADMIN", "STAFF", "FACULTY")
    val filtered = leaves.filter { statusFilter == "ALL" || it.status == statusFilter }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            SectionHeader(
                title = "Leave Requests",
                subtitle = "${filtered.size} requests",
                actionLabel = if (canApply) "Apply" else null,
                onAction = if (canApply) onApplyClick else null,
            )
            Spacer(modifier = Modifier.height(8.dp))
            FilterChipRow(
                options = listOf("ALL" to "All (${leaves.size})", "PENDING" to "Pending", "APPROVED" to "Approved", "REJECTED" to "Rejected"),
                selectedKey = statusFilter,
                onSelect = onStatusFilterChange,
            )
        }

        if (filtered.isEmpty()) {
            item {
                EmptyState(
                    icon = Icons.Outlined.EventAvailable,
                    title = "No leave requests",
                    message = if (canApply) "Tap Apply to submit a planned leave request." else "Leave submissions matching this filter appear here.",
                )
            }
        } else {
            items(filtered, key = { it.id }) { item ->
                MitCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(item.requesterName, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                            Text("${item.startDate} to ${item.endDate}", style = MaterialTheme.typography.bodySmall, color = colors.brand)
                        }
                        StatusBadge(text = item.status)
                    }
                    if (!item.batchName.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(4.dp))
                        Text("Batch: ${item.batchName}", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(item.reason, style = MaterialTheme.typography.bodyMedium, color = colors.ink)
                    if (item.reviewNotes.isNotBlank()) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text("Review: ${item.reviewNotes}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                    if (canReview && item.status == "PENDING") {
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedButton(onClick = { onReviewClick(item) }) { Text("Review Request") }
                    }
                }
            }
        }
    }
}

@Composable
fun SessionAttendanceModal(
    container: AppContainer,
    sessionId: Int,
    onDismiss: () -> Unit,
    onSaved: (String) -> Unit,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    var details by remember { mutableStateOf<SessionDetailsResponse?>(null) }
    var loading by remember { mutableStateOf(true) }
    var saving by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var statusMap by remember { mutableStateOf<Map<Int, String>>(emptyMap()) }
    var facultyStatus by remember { mutableStateOf("PRESENT") }
    var selectedAltFaculty by remember { mutableStateOf<Int?>(null) }
    var rosterSearch by remember { mutableStateOf("") }

    LaunchedEffect(sessionId) {
        loading = true
        errorMsg = null
        try {
            val resp = container.api.getSessionDetails(sessionId)
            details = resp
            statusMap = resp.attendance.mapNotNull { row -> row.enrollmentModule?.let { it to row.status } }.toMap()
            facultyStatus = resp.session.facultyStatus
            selectedAltFaculty = resp.session.alternateFaculty
        } catch (t: Throwable) {
            errorMsg = ApiErrorParser.parse(t)
        } finally {
            loading = false
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(details?.session?.topic?.ifBlank { details?.session?.moduleName ?: "Session Details" } ?: "Session Details")
        },
        text = {
            Column(modifier = Modifier.fillMaxWidth().heightIn(max = 480.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (loading) {
                    LoadingScreen("Loading session roster...")
                } else if (errorMsg != null) {
                    ErrorBanner(message = errorMsg.orEmpty())
                } else if (details != null) {
                    val d = details!!
                    Text("${d.session.batchName} · ${d.session.date} (${d.session.startsAt.take(5)}–${d.session.endsAt.take(5)})", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    if (d.session.notes.isNotBlank() || d.session.remarks.isNotBlank()) {
                        Text(listOfNotNull(d.session.notes.ifBlank { null }, d.session.remarks.ifBlank { null }).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = colors.ink)
                    }

                    if (d.permissions.canMarkFaculty) {
                        Surface(
                            color = colors.surfaceAlt,
                            border = BorderStroke(1.dp, colors.line),
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Faculty Attendance", style = MaterialTheme.typography.labelLarge, color = colors.ink)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    listOf("PRESENT", "ABSENT").forEach { st ->
                                        FilterChip(selected = facultyStatus == st, onClick = { facultyStatus = st }, label = { Text(st) })
                                    }
                                    Spacer(modifier = Modifier.weight(1f))
                                    TextButton(
                                        enabled = !saving,
                                        onClick = {
                                            scope.launch {
                                                saving = true
                                                try {
                                                    val updated = container.api.markSessionFacultyAttendance(
                                                        sessionId,
                                                        FacultyAttendanceRequest(facultyStatus, if (facultyStatus == "ABSENT") selectedAltFaculty else null),
                                                    )
                                                    details = updated
                                                    onSaved("Faculty attendance updated.")
                                                } catch (t: Throwable) {
                                                    errorMsg = ApiErrorParser.parse(t)
                                                } finally {
                                                    saving = false
                                                }
                                            }
                                        },
                                    ) { Text("Save") }
                                }
                                if (facultyStatus == "ABSENT" && d.availableAlternateFaculty.isNotEmpty()) {
                                    FilterChipRow(
                                        options = listOf("NONE" to "No Alternate") + d.availableAlternateFaculty.map { "${it.id}" to it.name },
                                        selectedKey = selectedAltFaculty?.toString() ?: "NONE",
                                        onSelect = { key -> selectedAltFaculty = if (key == "NONE") null else key.toIntOrNull() },
                                    )
                                }
                            }
                        }
                    }

                    if (d.permissions.canMarkAllAttendance && statusMap.isNotEmpty()) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("Roster (${d.attendance.size})", style = MaterialTheme.typography.labelLarge, color = colors.ink, modifier = Modifier.weight(1f))
                            TextButton(onClick = { statusMap = statusMap.mapValues { "PRESENT" } }) { Text("All P") }
                            TextButton(onClick = { statusMap = statusMap.mapValues { "ABSENT" } }) { Text("All A") }
                        }
                        MitSearchField(rosterSearch, { rosterSearch = it }, "Filter roster...")
                    } else {
                        Text("Student Roster (${d.attendance.size})", style = MaterialTheme.typography.labelLarge, color = colors.ink)
                    }

                    val q = rosterSearch.trim().lowercase()
                    val visibleRows = d.attendance.filter { q.isEmpty() || it.studentName.lowercase().contains(q) }

                    LazyColumn(modifier = Modifier.weight(1f, fill = false), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(visibleRows, key = { it.id }) { row ->
                            val emId = row.enrollmentModule
                            val curStatus = if (emId != null) statusMap[emId] ?: row.status else row.status
                            Surface(color = colors.surface, border = BorderStroke(1.dp, colors.line), shape = MaterialTheme.shapes.small) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(row.studentName, style = MaterialTheme.typography.bodyMedium, color = colors.ink, modifier = Modifier.weight(1f))
                                    if (d.permissions.canMarkAllAttendance && emId != null) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                            listOf("PRESENT" to "P", "LATE" to "L", "LEAVE" to "LV", "ABSENT" to "A").forEach { (st, code) ->
                                                val sel = curStatus == st
                                                Surface(
                                                    modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable {
                                                        statusMap = statusMap.toMutableMap().apply { put(emId, st) }
                                                    },
                                                    color = if (sel) colors.brand else colors.surfaceMuted,
                                                ) {
                                                    Text(code, color = if (sel) colors.onBrand else colors.muted, style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp))
                                                }
                                            }
                                        }
                                    } else if (row.canStudentEdit) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            listOf("PRESENT" to "Present", "ABSENT" to "Absent").forEach { (st, lbl) ->
                                                val active = curStatus == st
                                                OutlinedButton(
                                                    enabled = !saving && !active,
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                    modifier = Modifier.height(28.dp),
                                                    onClick = {
                                                        scope.launch {
                                                            saving = true
                                                            try {
                                                                container.api.updateAttendance(row.id, buildJsonObject { put("status", st) })
                                                                val updated = container.api.getSessionDetails(sessionId)
                                                                details = updated
                                                                onSaved("Marked your attendance as $st.")
                                                            } catch (t: Throwable) {
                                                                errorMsg = ApiErrorParser.parse(t)
                                                            } finally {
                                                                saving = false
                                                            }
                                                        }
                                                    },
                                                ) { Text(lbl, style = MaterialTheme.typography.labelSmall) }
                                            }
                                        }
                                    } else {
                                        StatusBadge(text = curStatus)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            val canBulkSave = details?.permissions?.canMarkAllAttendance == true && statusMap.isNotEmpty()
            if (canBulkSave) {
                Button(
                    enabled = !saving,
                    onClick = {
                        scope.launch {
                            saving = true
                            try {
                                val req = MarkSessionRequest(
                                    session = sessionId,
                                    present = statusMap.filterValues { it == "PRESENT" }.keys.toList(),
                                    late = statusMap.filterValues { it == "LATE" }.keys.toList(),
                                    leave = statusMap.filterValues { it == "LEAVE" }.keys.toList(),
                                    absent = statusMap.filterValues { it == "ABSENT" }.keys.toList(),
                                )
                                container.api.markSessionAttendance(req)
                                onSaved("Saved session attendance.")
                                onDismiss()
                            } catch (t: Throwable) {
                                errorMsg = ApiErrorParser.parse(t)
                            } finally {
                                saving = false
                            }
                        }
                    },
                ) { Text(if (saving) "Saving..." else "Save All") }
            } else {
                TextButton(onClick = onDismiss) { Text("Close") }
            }
        },
        dismissButton = {
            if (details?.permissions?.canMarkAllAttendance == true) {
                TextButton(onClick = onDismiss) { Text("Cancel") }
            }
        },
    )
}

@Composable
private fun ApplyLeaveDialog(
    batches: List<BatchDto>,
    onDismiss: () -> Unit,
    onSubmit: (batchId: Int?, startDate: String, endDate: String, reason: String, onResult: (String?) -> Unit) -> Unit,
) {
    var selectedBatch by remember { mutableStateOf<Int?>(null) }
    var startDate by remember { mutableStateOf(LocalDate.now().toString()) }
    var endDate by remember { mutableStateOf(LocalDate.now().toString()) }
    var reason by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Apply for Leave") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (err != null) ErrorBanner(message = err.orEmpty())
                if (batches.isNotEmpty()) {
                    FilterChipRow(
                        options = listOf("NONE" to "All Batches") + batches.map { "${it.id}" to it.name },
                        selectedKey = selectedBatch?.toString() ?: "NONE",
                        onSelect = { selectedBatch = if (it == "NONE") null else it.toIntOrNull() },
                    )
                }
                OutlinedTextField(value = startDate, onValueChange = { startDate = it }, label = { Text("Start Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = endDate, onValueChange = { endDate = it }, label = { Text("End Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = reason, onValueChange = { reason = it }, label = { Text("Reason") }, minLines = 3, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                enabled = !busy && reason.isNotBlank() && startDate.isNotBlank() && endDate.isNotBlank(),
                onClick = {
                    busy = true
                    err = null
                    onSubmit(selectedBatch, startDate.trim(), endDate.trim(), reason.trim()) { e -> busy = false; if (e != null) err = e }
                },
            ) { Text(if (busy) "Submitting..." else "Submit") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun ReviewLeaveDialog(
    leave: LeaveRequestDto,
    onDismiss: () -> Unit,
    onDecision: (String, String, (String) -> Unit) -> Unit,
) {
    var notes by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Review Leave Request") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(message = err.orEmpty())
                Text("${leave.requesterName} (${leave.startDate} to ${leave.endDate})", style = MaterialTheme.typography.titleSmall)
                Text(leave.reason, style = MaterialTheme.typography.bodySmall)
                OutlinedTextField(value = notes, onValueChange = { notes = it }, label = { Text("Review Notes (optional)") }, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(enabled = !busy, onClick = { busy = true; onDecision("REJECTED", notes.trim()) { e -> busy = false; err = e } }) { Text("Reject") }
                Button(enabled = !busy, onClick = { busy = true; onDecision("APPROVED", notes.trim()) { e -> busy = false; err = e } }) { Text("Approve") }
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
