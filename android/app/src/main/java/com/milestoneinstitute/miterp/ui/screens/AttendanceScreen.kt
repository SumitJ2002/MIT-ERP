package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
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
import java.time.format.DateTimeFormatter
import java.util.Locale

private data class AttCounts(
    val total: Int = 0,
    val present: Int = 0,
    val absent: Int = 0,
    val late: Int = 0,
    val leave: Int = 0,
    val pct: Int = 0,
)

private fun computeAttCounts(records: List<AttendanceDto>): AttCounts {
    var p = 0
    var a = 0
    var l = 0
    var lv = 0
    for (rec in records) {
        when (rec.status.uppercase()) {
            "PRESENT" -> p++
            "LATE" -> l++
            "LEAVE" -> lv++
            else -> a++
        }
    }
    val total = records.size
    val pct = if (total > 0) ((p + l) * 100.0 / total).toInt() else 0
    return AttCounts(total = total, present = p, absent = a, late = l, leave = lv, pct = pct)
}

private fun formatShortAttDate(iso: String): String {
    return runCatching {
        LocalDate.parse(iso.take(10)).format(DateTimeFormatter.ofPattern("dd MMM", Locale.ENGLISH))
    }.getOrDefault(iso)
}

private fun formatFullAttDate(iso: String): String {
    return runCatching {
        LocalDate.parse(iso.take(10)).format(DateTimeFormatter.ofPattern("EEEE, dd MMM yyyy", Locale.ENGLISH))
    }.getOrDefault(iso)
}

@Composable
fun AttendanceScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canMarkAll = role in setOf("ADMIN", "STAFF", "FACULTY")

    var activeTab by remember { mutableIntStateOf(0) } // 0=Calendar, 1=Table, 2=Leave, 3=Report (PWA order + Analytics)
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

    // Shared multi-scope filters
    var calDept by remember { mutableStateOf("ALL") }
    var calFaculty by remember { mutableStateOf("ALL") }
    var calBatch by remember { mutableStateOf("ALL") }
    var calModule by remember { mutableStateOf("ALL") }
    var calStudent by remember { mutableStateOf("ALL") }

    // Table filters
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var tableDept by remember { mutableStateOf("ALL") }
    var tableFaculty by remember { mutableStateOf("ALL") }
    var tableBatch by remember { mutableStateOf("ALL") }
    var tableModule by remember { mutableStateOf("ALL") }
    var tableStudent by remember { mutableStateOf("ALL") }
    var tableSortDesc by remember { mutableStateOf(true) }

    // Report & Leave filters
    var reportSearch by remember { mutableStateOf("") }
    var reportTierFilter by remember { mutableStateOf("ALL") }
    var leaveStatusFilter by remember { mutableStateOf("ALL") }

    // Modals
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
            Tab(
                selected = activeTab == 2,
                onClick = { activeTab = 2 },
                text = {
                    val pending = leaves.count { it.status == "PENDING" }
                    Text(if (pending > 0) "Leave ($pending)" else "Leave")
                },
            )
            Tab(selected = activeTab == 3, onClick = { activeTab = 3 }, text = { Text("Report (${reportRows.size})") })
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
                        attendanceRows = attendanceRows,
                        sessions = sessions,
                        batches = batches,
                        deptFilter = calDept,
                        onDeptChange = { calDept = it },
                        facultyFilter = calFaculty,
                        onFacultyChange = { calFaculty = it },
                        batchFilter = calBatch,
                        onBatchChange = { calBatch = it },
                        moduleFilter = calModule,
                        onModuleChange = { calModule = it },
                        studentFilter = calStudent,
                        onStudentChange = { calStudent = it },
                        onPrevMonth = {
                            currentMonth = currentMonth.minusMonths(1)
                            val nowYm = YearMonth.now()
                            selectedDate = if (currentMonth == nowYm) LocalDate.now() else currentMonth.atDay(1)
                        },
                        onNextMonth = {
                            currentMonth = currentMonth.plusMonths(1)
                            val nowYm = YearMonth.now()
                            selectedDate = if (currentMonth == nowYm) LocalDate.now() else currentMonth.atDay(1)
                        },
                        onToday = {
                            currentMonth = YearMonth.now()
                            selectedDate = LocalDate.now()
                        },
                        onSelectDate = { selectedDate = it },
                        onOpenSession = { openSessionId = it },
                        onQuickSelfMark = { rec, newStatus ->
                            scope.launch {
                                try {
                                    container.api.updateAttendance(rec.id, buildJsonObject { put("status", newStatus) })
                                    actionFeedback = "Marked your attendance as $newStatus."
                                    loadAll(true)
                                } catch (t: Throwable) {
                                    errorMsg = ApiErrorParser.parse(t)
                                }
                            }
                        },
                    )
                    1 -> TableAttendanceTab(
                        rows = attendanceRows,
                        batches = batches,
                        searchQuery = searchQuery,
                        onSearchChange = { searchQuery = it },
                        statusFilter = statusFilter,
                        onStatusChange = { statusFilter = it },
                        deptFilter = tableDept,
                        onDeptChange = { tableDept = it },
                        facultyFilter = tableFaculty,
                        onFacultyChange = { tableFaculty = it },
                        batchFilter = tableBatch,
                        onBatchChange = { tableBatch = it },
                        moduleFilter = tableModule,
                        onModuleChange = { tableModule = it },
                        studentFilter = tableStudent,
                        onStudentChange = { tableStudent = it },
                        sortDesc = tableSortDesc,
                        onSortChange = { tableSortDesc = it },
                        canMarkAll = canMarkAll,
                        onOpenSession = { sessionId -> openSessionId = sessionId },
                    )
                    2 -> LeaveRequestsTab(
                        leaves = leaves,
                        role = role,
                        statusFilter = leaveStatusFilter,
                        onStatusFilterChange = { leaveStatusFilter = it },
                        onApplyClick = { showApplyLeaveDialog = true },
                        onReviewClick = { reviewingLeave = it },
                    )
                    3 -> AttendanceReportTab(
                        rows = reportRows,
                        attendanceRows = attendanceRows,
                        batches = batches,
                        search = reportSearch,
                        onSearchChange = { reportSearch = it },
                        tierFilter = reportTierFilter,
                        onTierChange = { reportTierFilter = it },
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

@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
private fun CalendarAttendanceTab(
    month: YearMonth,
    selectedDate: LocalDate,
    attendanceRows: List<AttendanceDto>,
    sessions: List<ClassSessionDto>,
    batches: List<BatchDto>,
    deptFilter: String,
    onDeptChange: (String) -> Unit,
    facultyFilter: String,
    onFacultyChange: (String) -> Unit,
    batchFilter: String,
    onBatchChange: (String) -> Unit,
    moduleFilter: String,
    onModuleChange: (String) -> Unit,
    studentFilter: String,
    onStudentChange: (String) -> Unit,
    onPrevMonth: () -> Unit,
    onNextMonth: () -> Unit,
    onToday: () -> Unit,
    onSelectDate: (LocalDate) -> Unit,
    onOpenSession: (Int) -> Unit,
    onQuickSelfMark: (AttendanceDto, String) -> Unit,
) {
    val colors = LocalMitColors.current
    val batchByName = remember(batches) { batches.associateBy { it.name } }
    val batchById = remember(batches) { batches.associateBy { it.id } }

    fun batchMetaFor(rec: AttendanceDto): BatchDto? =
        rec.batchId?.let { batchById[it] } ?: batchByName[rec.batchName]

    val deptOptions = remember(batches, attendanceRows) {
        (batches.map { it.departmentName } + attendanceRows.map { it.departmentName })
            .map { it.trim() }
            .filter { it.isNotBlank() && it != "Unassigned" }
            .distinct()
            .sorted()
    }
    val facultyOptions = remember(batches, sessions) {
        (batches.flatMap { it.facultyNames } + sessions.flatMap { it.facultyNames })
            .map { it.trim() }
            .filter { it.isNotBlank() }
            .distinct()
            .sorted()
    }
    val batchOptions = remember(batches) {
        batches.map { it.name }.filter { it.isNotBlank() }.distinct().sorted()
    }
    val moduleOptions = remember(batches, attendanceRows, sessions) {
        (batches.map { it.moduleName } + attendanceRows.map { it.moduleName } + sessions.map { it.moduleName })
            .map { it.trim() }
            .filter { it.isNotBlank() }
            .distinct()
            .sorted()
    }
    val studentOptions = remember(attendanceRows) {
        attendanceRows.map { it.studentName.trim() }.filter { it.isNotBlank() }.distinct().sorted()
    }

    val filteredRecords = remember(attendanceRows, deptFilter, facultyFilter, batchFilter, moduleFilter, studentFilter, batches) {
        attendanceRows.filter { rec ->
            val meta = batchMetaFor(rec)
            val dName = rec.departmentName.ifBlank { meta?.departmentName.orEmpty() }
            val mName = rec.moduleName.ifBlank { meta?.moduleName.orEmpty() }
            val bName = rec.batchName.ifBlank { meta?.name.orEmpty() }
            val facs = meta?.facultyNames ?: emptyList()
            (deptFilter == "ALL" || dName == deptFilter) &&
                (facultyFilter == "ALL" || facultyFilter in facs) &&
                (batchFilter == "ALL" || bName == batchFilter) &&
                (moduleFilter == "ALL" || mName == moduleFilter) &&
                (studentFilter == "ALL" || rec.studentName == studentFilter)
        }
    }

    val filteredPlannedSessions = remember(sessions, deptFilter, facultyFilter, batchFilter, moduleFilter) {
        sessions.filter { ses ->
            ses.sessionStatus.equals("PLANNED", ignoreCase = true) &&
                (deptFilter == "ALL" || ses.departmentName == deptFilter) &&
                (facultyFilter == "ALL" || facultyFilter in ses.facultyNames) &&
                (batchFilter == "ALL" || ses.batchName == batchFilter) &&
                (moduleFilter == "ALL" || ses.moduleName == moduleFilter)
        }
    }

    val monthPrefix = "%04d-%02d".format(month.year, month.monthValue)
    val monthItems = remember(filteredRecords, monthPrefix) {
        filteredRecords.filter { it.sessionDate.startsWith(monthPrefix) }
    }
    val monthPlanned = remember(filteredPlannedSessions, monthPrefix) {
        filteredPlannedSessions.filter { it.date.startsWith(monthPrefix) }
    }
    val monthSummary = remember(monthItems) { computeAttCounts(monthItems) }

    val byDate = remember(monthItems) { monthItems.groupBy { it.sessionDate } }
    val plannedByDate = remember(monthPlanned) { monthPlanned.groupBy { it.date } }

    val activeFilterCount = listOf(deptFilter, facultyFilter, batchFilter, moduleFilter, studentFilter).count { it != "ALL" }
    var showFilterSheet by remember { mutableStateOf(false) }
    var peekDateIso by remember { mutableStateOf<String?>(null) }
    val collapsedDayBatches = remember { mutableStateMapOf<String, Boolean>() }

    val selectedDateStr = selectedDate.toString()
    val dayRecords = byDate[selectedDateStr].orEmpty()
    val dayPlanned = plannedByDate[selectedDateStr].orEmpty().sortedBy { it.startsAt }

    val dayBatchGroups = remember(dayRecords, batches) {
        dayRecords.groupBy { it.batchName.ifBlank { "Unassigned batch" } }
            .entries
            .sortedBy { it.key }
            .map { (bName, recs) -> bName to recs.sortedBy { it.studentName } }
    }

    val listState = rememberLazyListState()

    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            PageTitleCard(
                eyebrow = "ATTENDANCE",
                title = "Attendance calendar by batch",
                subtitle = "Track daily sessions, faculty status, and batch-wise attendance",
                icon = Icons.Outlined.DateRange,
            )
        }

        // PWA Controls + Summary Strip + Calendar Grid
        item {
            MitCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                        IconButton(onClick = onPrevMonth, modifier = Modifier.size(34.dp)) {
                            Icon(Icons.Outlined.ChevronLeft, contentDescription = "Previous month", tint = colors.ink)
                        }
                        Text(
                            text = "${month.month.name.lowercase().replaceFirstChar { it.uppercase() }} ${month.year}",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = colors.ink,
                        )
                        IconButton(onClick = onNextMonth, modifier = Modifier.size(34.dp)) {
                            Icon(Icons.Outlined.ChevronRight, contentDescription = "Next month", tint = colors.ink)
                        }
                        OutlinedButton(
                            onClick = onToday,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                            modifier = Modifier.height(30.dp),
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Text("Today", style = MaterialTheme.typography.labelSmall)
                        }
                    }

                    OutlinedButton(
                        onClick = { showFilterSheet = true },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                        modifier = Modifier.height(32.dp),
                        shape = MaterialTheme.shapes.small,
                        colors = if (activeFilterCount > 0) ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand) else ButtonDefaults.outlinedButtonColors(),
                    ) {
                        Icon(Icons.Outlined.FilterAlt, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(if (activeFilterCount > 0) "Filter ($activeFilterCount)" else "Filter", style = MaterialTheme.typography.labelSmall)
                    }
                }

                if (activeFilterCount > 0) {
                    Spacer(modifier = Modifier.height(8.dp))
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        if (deptFilter != "ALL") RemovableFilterChip("Dept: $deptFilter") { onDeptChange("ALL") }
                        if (facultyFilter != "ALL") RemovableFilterChip("Faculty: $facultyFilter") { onFacultyChange("ALL") }
                        if (batchFilter != "ALL") RemovableFilterChip("Batch: $batchFilter") { onBatchChange("ALL") }
                        if (moduleFilter != "ALL") RemovableFilterChip("Module: $moduleFilter") { onModuleChange("ALL") }
                        if (studentFilter != "ALL") RemovableFilterChip("Student: $studentFilter") { onStudentChange("ALL") }
                        TextButton(
                            onClick = {
                                onDeptChange("ALL"); onFacultyChange("ALL"); onBatchChange("ALL")
                                onModuleChange("ALL"); onStudentChange("ALL")
                            },
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp),
                            modifier = Modifier.height(28.dp),
                        ) { Text("Clear all", style = MaterialTheme.typography.labelSmall) }
                    }
                }

                // PWA Month Summary Strip (.att-summary-strip)
                Spacer(modifier = Modifier.height(10.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    StatusBadge("Present ${monthSummary.present}", tone = BadgeTone.SUCCESS)
                    StatusBadge("Absent ${monthSummary.absent}", tone = BadgeTone.DANGER)
                    StatusBadge("Late ${monthSummary.late}", tone = BadgeTone.WARN)
                    StatusBadge("Leave ${monthSummary.leave}", tone = BadgeTone.INFO)
                    if (monthPlanned.isNotEmpty()) {
                        StatusBadge("Planned ${monthPlanned.size}", tone = BadgeTone.NEUTRAL)
                    }
                    StatusBadge(
                        text = if (monthSummary.total > 0) "Attendance ${monthSummary.pct}%" else "Attendance —",
                        tone = if (monthSummary.pct >= 75) BadgeTone.SUCCESS else if (monthSummary.pct >= 50) BadgeTone.WARN else BadgeTone.NEUTRAL,
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Sunday-first 7-column header matching PWA (.att-weekday-row)
                Row(modifier = Modifier.fillMaxWidth()) {
                    listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat").forEachIndexed { i, dayLabel ->
                        val isWeekend = i == 0 || i == 6
                        Text(
                            text = dayLabel,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = if (isWeekend) colors.brand else colors.muted,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
                Spacer(modifier = Modifier.height(6.dp))

                val firstSundayOffset = month.atDay(1).dayOfWeek.value % 7 // Sun=0, Mon=1..Sat=6
                val daysInMonth = month.lengthOfMonth()
                val totalCells = ((firstSundayOffset + daysInMonth + 6) / 7) * 7
                val today = remember { LocalDate.now() }

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    for (week in 0 until (totalCells / 7)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                            for (dow in 0 until 7) {
                                val dayNum = (week * 7 + dow) - firstSundayOffset + 1
                                val isWeekend = dow == 0 || dow == 6
                                if (dayNum !in 1..daysInMonth) {
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(52.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(if (isWeekend) colors.surfaceMuted.copy(alpha = 0.4f) else Color.Transparent),
                                    )
                                } else {
                                    val cellDate = month.atDay(dayNum)
                                    val cellIso = cellDate.toString()
                                    val recs = byDate[cellIso].orEmpty()
                                    val planned = plannedByDate[cellIso].orEmpty()
                                    val batchCount = (recs.map { it.batchName } + planned.map { it.batchName }).filter { it.isNotBlank() }.distinct().size
                                    val dayCounts = if (recs.isNotEmpty()) computeAttCounts(recs) else null
                                    val isSelected = cellDate == selectedDate
                                    val isToday = cellDate == today
                                    val hasLive = recs.any { it.studentEditWindowStatus == "ACTIVE" }

                                    val cellBg = when {
                                        isSelected -> colors.brand
                                        isToday -> colors.brandSoftBg
                                        isWeekend -> colors.surfaceAlt
                                        else -> colors.surface
                                    }
                                    val cellBorder = when {
                                        isSelected -> BorderStroke(1.5.dp, colors.brand)
                                        isToday -> BorderStroke(1.dp, colors.brand.copy(alpha = 0.5f))
                                        batchCount > 0 -> BorderStroke(1.dp, colors.line)
                                        else -> BorderStroke(0.5.dp, colors.line.copy(alpha = 0.5f))
                                    }

                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = cellBg,
                                        border = cellBorder,
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(52.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .combinedClickable(
                                                onClick = { onSelectDate(cellDate) },
                                                onLongClick = { if (batchCount > 0) peekDateIso = cellIso },
                                            ),
                                    ) {
                                        Box(modifier = Modifier.fillMaxSize().padding(4.dp)) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Text(
                                                    text = "$dayNum",
                                                    style = MaterialTheme.typography.labelMedium,
                                                    fontWeight = if (isSelected || isToday) FontWeight.Bold else FontWeight.Medium,
                                                    color = if (isSelected) colors.onBrand else colors.ink,
                                                )
                                                if (batchCount > 0) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(15.dp)
                                                            .clip(CircleShape)
                                                            .background(if (isSelected) Color.White.copy(alpha = 0.25f) else colors.brandSoftBg),
                                                        contentAlignment = Alignment.Center,
                                                    ) {
                                                        Text(
                                                            "$batchCount",
                                                            style = MaterialTheme.typography.labelSmall,
                                                            color = if (isSelected) Color.White else colors.brand,
                                                        )
                                                    }
                                                }
                                            }

                                            // Colored dots for statuses + live/planned indicator
                                            if (batchCount > 0) {
                                                Row(
                                                    modifier = Modifier.align(Alignment.CenterStart).padding(top = 6.dp),
                                                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                                                ) {
                                                    if (hasLive) Box(Modifier.size(6.dp).clip(CircleShape).background(colors.success))
                                                    if (recs.isNotEmpty()) {
                                                        val rateDotCol = when {
                                                            (dayCounts?.pct ?: 0) >= 75 -> colors.success
                                                            (dayCounts?.pct ?: 0) >= 40 -> colors.warn
                                                            else -> colors.danger
                                                        }
                                                        Box(Modifier.size(6.dp).clip(CircleShape).background(if (isSelected) Color.White else rateDotCol))
                                                    }
                                                    if (planned.isNotEmpty()) {
                                                        Box(Modifier.size(6.dp).clip(CircleShape).background(if (isSelected) Color.White.copy(alpha = 0.7f) else colors.info))
                                                    }
                                                }
                                            }

                                            // Bottom attendance % bar (.att-day-meter)
                                            if (dayCounts != null && dayCounts.total > 0) {
                                                val barCol = when {
                                                    isSelected -> Color.White
                                                    dayCounts.pct >= 75 -> colors.success
                                                    dayCounts.pct >= 40 -> colors.warn
                                                    else -> colors.danger
                                                }
                                                Box(
                                                    modifier = Modifier
                                                        .align(Alignment.BottomStart)
                                                        .fillMaxWidth()
                                                        .height(3.dp)
                                                        .clip(RoundedCornerShape(999.dp))
                                                        .background(if (isSelected) Color.White.copy(alpha = 0.25f) else colors.line),
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .fillMaxHeight()
                                                            .fillMaxWidth((dayCounts.pct / 100f).coerceIn(0.08f, 1f))
                                                            .background(barCol),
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

        // PWA Selected Day Details (.att-day-details)
        item {
            MitCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(formatFullAttDate(selectedDateStr), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                        if (selectedDateStr == LocalDate.now().toString()) {
                            StatusBadge("Today", tone = BadgeTone.BRAND)
                        }
                    }
                }
                val summaryLine = buildList {
                    if (dayBatchGroups.isNotEmpty()) add("${dayBatchGroups.size} batch${if (dayBatchGroups.size == 1) "" else "es"} · ${dayRecords.size} record${if (dayRecords.size == 1) "" else "s"}")
                    if (dayPlanned.isNotEmpty()) add("${dayPlanned.size} planned")
                }.joinToString(" · ").ifBlank { "No attendance sessions scheduled" }
                Text(summaryLine, style = MaterialTheme.typography.bodySmall, color = colors.muted)

                if (dayBatchGroups.isEmpty() && dayPlanned.isEmpty()) {
                    Spacer(modifier = Modifier.height(10.dp))
                    Text(
                        "Pick a highlighted date above to inspect its batch rosters or planned classes.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.muted,
                    )
                }

                if (dayBatchGroups.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(10.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        dayBatchGroups.forEach { (batchName, recs) ->
                            val collapseKey = "$selectedDateStr::$batchName"
                            val isCollapsed = collapsedDayBatches[collapseKey] == true
                            val counts = computeAttCounts(recs)
                            val firstRec = recs.first()
                            val sessionIds = recs.map { it.session }.distinct()
                            val batchMeta = batchByName[batchName]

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
                                            .clickable { collapsedDayBatches[collapseKey] = !isCollapsed },
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Icon(
                                                    if (isCollapsed) Icons.Outlined.KeyboardArrowRight else Icons.Outlined.KeyboardArrowDown,
                                                    contentDescription = null,
                                                    tint = colors.muted,
                                                    modifier = Modifier.size(18.dp),
                                                )
                                                Text(batchName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = colors.ink)
                                            }
                                            val metaSub = listOfNotNull(
                                                firstRec.departmentName.takeIf { it.isNotBlank() && it != "Unassigned" },
                                                firstRec.moduleName.takeIf { it.isNotBlank() },
                                                batchMeta?.facultyNames?.takeIf { it.isNotEmpty() }?.joinToString(", ")?.let { "Faculty: $it" },
                                            ).joinToString(" · ")
                                            if (metaSub.isNotBlank()) {
                                                Text(metaSub, style = MaterialTheme.typography.bodySmall, color = colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                        }
                                        if (sessionIds.isNotEmpty()) {
                                            OutlinedButton(
                                                onClick = { onOpenSession(sessionIds.first()) },
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                modifier = Modifier.height(28.dp),
                                                shape = MaterialTheme.shapes.small,
                                            ) {
                                                Text("Session details", style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                    }

                                    Spacer(modifier = Modifier.height(8.dp))
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                                        verticalArrangement = Arrangement.spacedBy(5.dp),
                                    ) {
                                        StatusBadge("${counts.total} stu", tone = BadgeTone.INFO)
                                        if (counts.present > 0) StatusBadge("P: ${counts.present}", tone = BadgeTone.SUCCESS)
                                        if (counts.absent > 0) StatusBadge("A: ${counts.absent}", tone = BadgeTone.DANGER)
                                        if (counts.late > 0) StatusBadge("L: ${counts.late}", tone = BadgeTone.WARN)
                                        if (counts.leave > 0) StatusBadge("LV: ${counts.leave}", tone = BadgeTone.INFO)
                                        StatusBadge("${counts.pct}%", tone = BadgeTone.NEUTRAL)
                                    }

                                    if (!isCollapsed) {
                                        HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = colors.line)
                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            recs.forEach { rec ->
                                                Surface(
                                                    color = if (rec.isOwn) colors.brandSoftBg.copy(alpha = 0.45f) else colors.surface,
                                                    shape = RoundedCornerShape(8.dp),
                                                    border = BorderStroke(1.dp, if (rec.isOwn) colors.brand.copy(alpha = 0.4f) else colors.line),
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .clickable { onOpenSession(rec.session) },
                                                ) {
                                                    Row(
                                                        modifier = Modifier.padding(8.dp),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically,
                                                    ) {
                                                        Row(modifier = Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                            AvatarCircle(name = rec.studentName, size = 28.dp)
                                                            Column {
                                                                Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                                                                    Text(rec.studentName, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                                    if (rec.isOwn) StatusBadge("You", tone = BadgeTone.BRAND)
                                                                }
                                                                val sesMeta = listOfNotNull(
                                                                    rec.sessionStartsAt.take(5).takeIf { it.isNotBlank() }?.let { "$it–${rec.sessionEndsAt.take(5)}" },
                                                                    rec.sessionTopic.takeIf { it.isNotBlank() },
                                                                    rec.remarks.takeIf { it.isNotBlank() }?.let { "Note: $it" },
                                                                ).joinToString(" · ")
                                                                if (sesMeta.isNotBlank()) {
                                                                    Text(sesMeta, style = MaterialTheme.typography.labelSmall, color = colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                                }
                                                            }
                                                        }
                                                        if (rec.canStudentEdit) {
                                                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                                listOf("PRESENT" to "P", "ABSENT" to "A").forEach { (st, lbl) ->
                                                                    val active = rec.status == st
                                                                    OutlinedButton(
                                                                        onClick = { if (!active) onQuickSelfMark(rec, st) },
                                                                        enabled = !active,
                                                                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                        modifier = Modifier.height(26.dp),
                                                                    ) { Text(lbl, style = MaterialTheme.typography.labelSmall) }
                                                                }
                                                            }
                                                        } else {
                                                            StatusBadge(text = rec.status)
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

                if (dayPlanned.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(10.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        dayPlanned.forEach { ses ->
                            Surface(
                                color = colors.surfaceAlt,
                                shape = RoundedCornerShape(12.dp),
                                border = BorderStroke(1.dp, colors.line),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Row(modifier = Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                            Text(ses.batchName.ifBlank { "Batch #${ses.batch}" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = colors.ink)
                                            StatusBadge("Planned", tone = BadgeTone.INFO)
                                        }
                                        OutlinedButton(
                                            onClick = { onOpenSession(ses.id) },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                            modifier = Modifier.height(28.dp),
                                            shape = MaterialTheme.shapes.small,
                                        ) { Text("Details", style = MaterialTheme.typography.labelSmall) }
                                    }
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        listOfNotNull(
                                            ses.topic.ifBlank { "Scheduled session" },
                                            "${ses.startsAt.take(5)}–${ses.endsAt.take(5)}",
                                            ses.facultyNames.takeIf { it.isNotEmpty() }?.joinToString(", ")?.let { "Faculty: $it" },
                                        ).joinToString(" · "),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.muted,
                                    )
                                    Text(
                                        "Future session — attendance cannot be marked until it starts.",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.muted,
                                        modifier = Modifier.padding(top = 4.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showFilterSheet) {
        AttendanceScopeFilterSheet(
            title = "Filter attendance calendar",
            deptOptions = deptOptions,
            selectedDept = deptFilter,
            onDeptChange = onDeptChange,
            facultyOptions = facultyOptions,
            selectedFaculty = facultyFilter,
            onFacultyChange = onFacultyChange,
            batchOptions = batchOptions,
            selectedBatch = batchFilter,
            onBatchChange = onBatchChange,
            moduleOptions = moduleOptions,
            selectedModule = moduleFilter,
            onModuleChange = onModuleChange,
            studentOptions = studentOptions,
            selectedStudent = studentFilter,
            onStudentChange = onStudentChange,
            onReset = {
                onDeptChange("ALL"); onFacultyChange("ALL"); onBatchChange("ALL")
                onModuleChange("ALL"); onStudentChange("ALL")
            },
            onDismiss = { showFilterSheet = false },
        )
    }

    peekDateIso?.let { iso ->
        val recs = byDate[iso].orEmpty()
        val planned = plannedByDate[iso].orEmpty()
        val summary = if (recs.isNotEmpty()) computeAttCounts(recs) else null
        MitModalSheet(
            onDismissRequest = { peekDateIso = null },
            title = {
                Column {
                    EyebrowText("DAY OVERVIEW")
                    Text(formatFullAttDate(iso), style = MaterialTheme.typography.titleMedium)
                    if (summary != null) {
                        Text("${summary.pct}% attendance · ${recs.size} records", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    recs.groupBy { it.batchName }.forEach { (bName, list) ->
                        val c = computeAttCounts(list)
                        Surface(
                            onClick = {
                                onSelectDate(LocalDate.parse(iso))
                                peekDateIso = null
                                list.firstOrNull()?.session?.let(onOpenSession)
                            },
                            color = colors.surfaceAlt,
                            shape = MaterialTheme.shapes.small,
                            border = BorderStroke(1.dp, colors.line),
                        ) {
                            Row(modifier = Modifier.fillMaxWidth().padding(10.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(bName.ifBlank { "Batch" }, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                Text("P:${c.present} A:${c.absent} · ${c.pct}%", style = MaterialTheme.typography.labelMedium, color = colors.brand)
                            }
                        }
                    }
                    planned.forEach { ses ->
                        Surface(
                            onClick = {
                                onSelectDate(LocalDate.parse(iso))
                                peekDateIso = null
                                onOpenSession(ses.id)
                            },
                            color = colors.surfaceAlt,
                            shape = MaterialTheme.shapes.small,
                            border = BorderStroke(1.dp, colors.line),
                        ) {
                            Row(modifier = Modifier.fillMaxWidth().padding(10.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("${ses.batchName} (${ses.startsAt.take(5)})", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                StatusBadge("Planned", tone = BadgeTone.INFO)
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { peekDateIso = null }) { Text("Close") } },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TableAttendanceTab(
    rows: List<AttendanceDto>,
    batches: List<BatchDto>,
    searchQuery: String,
    onSearchChange: (String) -> Unit,
    statusFilter: String,
    onStatusChange: (String) -> Unit,
    deptFilter: String,
    onDeptChange: (String) -> Unit,
    facultyFilter: String,
    onFacultyChange: (String) -> Unit,
    batchFilter: String,
    onBatchChange: (String) -> Unit,
    moduleFilter: String,
    onModuleChange: (String) -> Unit,
    studentFilter: String,
    onStudentChange: (String) -> Unit,
    sortDesc: Boolean,
    onSortChange: (Boolean) -> Unit,
    canMarkAll: Boolean,
    onOpenSession: (Int) -> Unit,
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val listState = rememberLazyListState()
    val batchByName = remember(batches) { batches.associateBy { it.name } }
    val batchById = remember(batches) { batches.associateBy { it.id } }

    fun batchMetaFor(rec: AttendanceDto): BatchDto? =
        rec.batchId?.let { batchById[it] } ?: batchByName[rec.batchName]

    val deptOptions = remember(batches, rows) {
        (batches.map { it.departmentName } + rows.map { it.departmentName })
            .map { it.trim() }.filter { it.isNotBlank() && it != "Unassigned" }.distinct().sorted()
    }
    val facultyOptions = remember(batches) {
        batches.flatMap { it.facultyNames }.map { it.trim() }.filter { it.isNotBlank() }.distinct().sorted()
    }
    val batchOptions = remember(batches, rows) {
        (batches.map { it.name } + rows.map { it.batchName }).map { it.trim() }.filter { it.isNotBlank() }.distinct().sorted()
    }
    val moduleOptions = remember(batches, rows) {
        (batches.map { it.moduleName } + rows.map { it.moduleName }).map { it.trim() }.filter { it.isNotBlank() }.distinct().sorted()
    }
    val studentOptions = remember(rows) {
        rows.map { it.studentName.trim() }.filter { it.isNotBlank() }.distinct().sorted()
    }

    val preStatusRows = remember(rows, searchQuery, deptFilter, facultyFilter, batchFilter, moduleFilter, studentFilter, batches) {
        val q = searchQuery.trim().lowercase()
        rows.filter { rec ->
            val meta = batchMetaFor(rec)
            val dName = rec.departmentName.ifBlank { meta?.departmentName.orEmpty() }
            val mName = rec.moduleName.ifBlank { meta?.moduleName.orEmpty() }
            val bName = rec.batchName.ifBlank { meta?.name.orEmpty() }
            val facs = meta?.facultyNames ?: emptyList()
            val scopeOk = (deptFilter == "ALL" || dName == deptFilter) &&
                (facultyFilter == "ALL" || facultyFilter in facs) &&
                (batchFilter == "ALL" || bName == batchFilter) &&
                (moduleFilter == "ALL" || mName == moduleFilter) &&
                (studentFilter == "ALL" || rec.studentName == studentFilter)
            val searchOk = q.isEmpty() || listOf(rec.studentName, bName, mName, dName, rec.sessionTopic, rec.sessionDate).any { it.lowercase().contains(q) }
            scopeOk && searchOk
        }
    }

    val filtered = remember(preStatusRows, statusFilter) {
        if (statusFilter == "ALL") preStatusRows else preStatusRows.filter { it.status.equals(statusFilter, ignoreCase = true) }
    }

    val deptGroups = remember(filtered, batches) {
        filtered.groupBy { rec ->
            rec.departmentName.ifBlank { batchMetaFor(rec)?.departmentName ?: "Unassigned" }
        }.entries.sortedBy { it.key }
    }

    val collapsedDepts = remember { mutableStateMapOf<String, Boolean>() }
    val collapsedBatches = remember { mutableStateMapOf<String, Boolean>() }
    var showFilterSheet by remember { mutableStateOf(false) }

    val activeFilterCount = listOf(deptFilter, facultyFilter, batchFilter, moduleFilter, studentFilter).count { it != "ALL" } +
        (if (!sortDesc) 1 else 0)

    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                PageTitleCard(
                    eyebrow = "ATTENDANCE",
                    title = "Batch attendance registers",
                    subtitle = "Attendance grouped department-wise, batch-wise, and session-wise",
                    icon = Icons.Outlined.FactCheck,
                    actionLabel = "Export CSV",
                    onAction = {
                        shareCsvFile(
                            context = context,
                            fileName = "mit-attendance-records.csv",
                            headers = listOf("Date", "Batch", "Department", "Module", "Student", "Status", "Session Topic"),
                            rows = filtered.map { r ->
                                listOf(r.sessionDate, r.batchName, r.departmentName, r.moduleName, r.studentName, r.status, r.sessionTopic)
                            },
                        )
                    },
                )
                Spacer(modifier = Modifier.height(10.dp))
                MitSearchField(searchQuery, onSearchChange, "Search batch, student, module...")
                Spacer(modifier = Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("${filtered.size} matching entries", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    OutlinedButton(
                        onClick = { showFilterSheet = true },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                        modifier = Modifier.height(30.dp),
                        shape = MaterialTheme.shapes.small,
                        colors = if (activeFilterCount > 0) ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand) else ButtonDefaults.outlinedButtonColors(),
                    ) {
                        Icon(Icons.Outlined.FilterAlt, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(if (activeFilterCount > 0) "Filter ($activeFilterCount)" else "Filter & Sort", style = MaterialTheme.typography.labelSmall)
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))
                val cAll = preStatusRows.size
                val cP = preStatusRows.count { it.status == "PRESENT" }
                val cA = preStatusRows.count { it.status == "ABSENT" }
                val cL = preStatusRows.count { it.status == "LATE" }
                val cLv = preStatusRows.count { it.status == "LEAVE" }
                FilterChipRow(
                    options = listOf(
                        "ALL" to "All ($cAll)",
                        "PRESENT" to "Present ($cP)",
                        "ABSENT" to "Absent ($cA)",
                        "LATE" to "Late ($cL)",
                        "LEAVE" to "Leave ($cLv)",
                    ),
                    selectedKey = statusFilter,
                    onSelect = onStatusChange,
                )
            }

            if (deptGroups.isEmpty()) {
                item {
                    EmptyState(
                        title = "No matching batch attendance",
                        message = "Try adjusting search or status filters.",
                    )
                }
            } else {
                deptGroups.forEach { (deptName, deptRows) ->
                    val batchGroups = deptRows.groupBy { it.batchName.ifBlank { "Unassigned batch" } }
                        .entries.sortedBy { it.key }
                    val isDeptCollapsed = collapsedDepts[deptName] == true

                    item(key = "dept:$deptName") {
                        MitCard {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { collapsedDepts[deptName] = !isDeptCollapsed },
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(deptName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                    Text(
                                        "${batchGroups.size} batch${if (batchGroups.size == 1) "" else "es"} · ${deptRows.size} attendance records",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.muted,
                                    )
                                }
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    StatusBadge("${batchGroups.size} batch${if (batchGroups.size == 1) "" else "es"}", tone = BadgeTone.INFO)
                                    Icon(
                                        if (isDeptCollapsed) Icons.Outlined.KeyboardArrowRight else Icons.Outlined.KeyboardArrowDown,
                                        contentDescription = null,
                                        tint = colors.muted,
                                    )
                                }
                            }

                            if (!isDeptCollapsed) {
                                Spacer(modifier = Modifier.height(10.dp))
                                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    batchGroups.forEach { (batchName, batchRows) ->
                                        val bKey = "$deptName::$batchName"
                                        val isBatchCollapsed = collapsedBatches[bKey] == true
                                        val batchMeta = batchByName[batchName] ?: batchMetaFor(batchRows.first())
                                        val counts = computeAttCounts(batchRows)
                                        val sessionsList = batchRows
                                            .distinctBy { it.session }
                                            .sortedWith(
                                                if (sortDesc) compareByDescending<AttendanceDto> { it.sessionDate }.thenByDescending { it.sessionStartsAt }
                                                else compareBy<AttendanceDto> { it.sessionDate }.thenBy { it.sessionStartsAt },
                                            )
                                        val studentGroups = batchRows.groupBy { it.studentName }
                                            .entries.sortedBy { it.key }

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
                                                        .clickable { collapsedBatches[bKey] = !isBatchCollapsed },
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
                                                            Text(batchName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = colors.ink)
                                                            if (batchMeta != null) {
                                                                StatusBadge(batchMeta.status)
                                                            }
                                                        }
                                                        Text(
                                                            buildString {
                                                                if (batchMeta != null && batchMeta.facultyNames.isNotEmpty()) {
                                                                    append("Faculty: ${batchMeta.facultyNames.joinToString(", ")} · ")
                                                                }
                                                                append("${studentGroups.size} students · ${sessionsList.size} sessions")
                                                            },
                                                            style = MaterialTheme.typography.bodySmall,
                                                            color = colors.muted,
                                                        )
                                                    }
                                                }

                                                Spacer(modifier = Modifier.height(6.dp))
                                                FlowRow(
                                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                                    verticalArrangement = Arrangement.spacedBy(5.dp),
                                                ) {
                                                    if (counts.present > 0) StatusBadge("P: ${counts.present}", tone = BadgeTone.SUCCESS)
                                                    if (counts.absent > 0) StatusBadge("A: ${counts.absent}", tone = BadgeTone.DANGER)
                                                    if (counts.late > 0) StatusBadge("L: ${counts.late}", tone = BadgeTone.WARN)
                                                    if (counts.leave > 0) StatusBadge("LV: ${counts.leave}", tone = BadgeTone.INFO)
                                                    if (counts.total > 0) StatusBadge("${counts.pct}%", tone = BadgeTone.BRAND)
                                                }

                                                if (!isBatchCollapsed) {
                                                    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = colors.line)
                                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                        studentGroups.forEach { (studentName, stRows) ->
                                                            val stCounts = computeAttCounts(stRows)
                                                            val isOwn = stRows.any { it.isOwn }
                                                            val rowBySession = stRows.associateBy { it.session }

                                                            Surface(
                                                                color = if (isOwn) colors.brandSoftBg.copy(alpha = 0.4f) else colors.surface,
                                                                shape = RoundedCornerShape(10.dp),
                                                                border = BorderStroke(1.dp, if (isOwn) colors.brand.copy(alpha = 0.45f) else colors.line),
                                                                modifier = Modifier.fillMaxWidth(),
                                                            ) {
                                                                Column(modifier = Modifier.padding(10.dp)) {
                                                                    Row(
                                                                        modifier = Modifier.fillMaxWidth(),
                                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                                        verticalAlignment = Alignment.CenterVertically,
                                                                    ) {
                                                                        Row(modifier = Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                                            AvatarCircle(name = studentName, size = 26.dp)
                                                                            Text(studentName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                                            if (isOwn) StatusBadge("You", tone = BadgeTone.BRAND)
                                                                        }
                                                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                                            StatusBadge(
                                                                                "${stCounts.pct}%",
                                                                                tone = if (stCounts.pct >= 75) BadgeTone.SUCCESS else if (stCounts.pct >= 50) BadgeTone.WARN else BadgeTone.DANGER,
                                                                            )
                                                                            Text(
                                                                                "(${stCounts.present + stCounts.late}/${stCounts.total})",
                                                                                style = MaterialTheme.typography.labelSmall,
                                                                                color = colors.muted,
                                                                            )
                                                                        }
                                                                    }
                                                                    Spacer(modifier = Modifier.height(6.dp))
                                                                    Row(
                                                                        modifier = Modifier
                                                                            .fillMaxWidth()
                                                                            .horizontalScroll(rememberScrollState()),
                                                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                    ) {
                                                                        sessionsList.forEach { sesMeta ->
                                                                            val rec = rowBySession[sesMeta.session]
                                                                            val stCode = when (rec?.status?.uppercase()) {
                                                                                "PRESENT" -> "P"
                                                                                "LATE" -> "L"
                                                                                "LEAVE" -> "LV"
                                                                                "ABSENT" -> "A"
                                                                                else -> "—"
                                                                            }
                                                                            val stTone = if (rec != null) toneForStatus(rec.status) else BadgeTone.NEUTRAL
                                                                            val (fg, bg) = when (stTone) {
                                                                                BadgeTone.SUCCESS -> colors.success to colors.successSoftBg
                                                                                BadgeTone.DANGER -> colors.danger to colors.dangerSoftBg
                                                                                BadgeTone.WARN -> colors.warn to colors.warnSoftBg
                                                                                BadgeTone.INFO -> colors.info to colors.infoSoftBg
                                                                                else -> colors.muted to colors.surfaceMuted
                                                                            }
                                                                            Surface(
                                                                                onClick = { onOpenSession(sesMeta.session) },
                                                                                color = bg,
                                                                                shape = RoundedCornerShape(8.dp),
                                                                                border = BorderStroke(1.dp, colors.line),
                                                                            ) {
                                                                                Column(
                                                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                                                                    horizontalAlignment = Alignment.CenterHorizontally,
                                                                                ) {
                                                                                    Text(formatShortAttDate(sesMeta.sessionDate), style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                                                                    Text(stCode, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = fg)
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

    if (showFilterSheet) {
        AttendanceScopeFilterSheet(
            title = "Filter & sort attendance",
            deptOptions = deptOptions,
            selectedDept = deptFilter,
            onDeptChange = onDeptChange,
            facultyOptions = facultyOptions,
            selectedFaculty = facultyFilter,
            onFacultyChange = onFacultyChange,
            batchOptions = batchOptions,
            selectedBatch = batchFilter,
            onBatchChange = onBatchChange,
            moduleOptions = moduleOptions,
            selectedModule = moduleFilter,
            onModuleChange = onModuleChange,
            studentOptions = studentOptions,
            selectedStudent = studentFilter,
            onStudentChange = onStudentChange,
            sortDesc = sortDesc,
            onSortChange = onSortChange,
            onReset = {
                onDeptChange("ALL"); onFacultyChange("ALL"); onBatchChange("ALL")
                onModuleChange("ALL"); onStudentChange("ALL"); onSortChange(true)
            },
            onDismiss = { showFilterSheet = false },
        )
    }
}

@Composable
private fun RemovableFilterChip(label: String, onRemove: () -> Unit) {
    val colors = LocalMitColors.current
    Surface(
        onClick = onRemove,
        color = colors.brandSoftBg,
        shape = RoundedCornerShape(999.dp),
        border = BorderStroke(1.dp, colors.brand.copy(alpha = 0.4f)),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.brand, fontWeight = FontWeight.SemiBold)
            Icon(Icons.Outlined.Close, contentDescription = "Remove filter", tint = colors.brand, modifier = Modifier.size(13.dp))
        }
    }
}

@Composable
private fun AttendanceScopeFilterSheet(
    title: String,
    deptOptions: List<String>,
    selectedDept: String,
    onDeptChange: (String) -> Unit,
    facultyOptions: List<String>,
    selectedFaculty: String,
    onFacultyChange: (String) -> Unit,
    batchOptions: List<String>,
    selectedBatch: String,
    onBatchChange: (String) -> Unit,
    moduleOptions: List<String>,
    selectedModule: String,
    onModuleChange: (String) -> Unit,
    studentOptions: List<String>,
    selectedStudent: String,
    onStudentChange: (String) -> Unit,
    sortDesc: Boolean? = null,
    onSortChange: ((Boolean) -> Unit)? = null,
    onReset: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMitColors.current
    MitModalSheet(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (deptOptions.isNotEmpty()) {
                    Text("Department", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(
                        options = listOf("ALL" to "All (${deptOptions.size})") + deptOptions.map { it to it },
                        selectedKey = selectedDept,
                        onSelect = onDeptChange,
                    )
                }
                if (facultyOptions.isNotEmpty()) {
                    Text("Faculty", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(
                        options = listOf("ALL" to "All (${facultyOptions.size})") + facultyOptions.map { it to it },
                        selectedKey = selectedFaculty,
                        onSelect = onFacultyChange,
                    )
                }
                if (batchOptions.isNotEmpty()) {
                    Text("Batch", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(
                        options = listOf("ALL" to "All (${batchOptions.size})") + batchOptions.map { it to it },
                        selectedKey = selectedBatch,
                        onSelect = onBatchChange,
                    )
                }
                if (moduleOptions.isNotEmpty()) {
                    Text("Module", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(
                        options = listOf("ALL" to "All (${moduleOptions.size})") + moduleOptions.map { it to it },
                        selectedKey = selectedModule,
                        onSelect = onModuleChange,
                    )
                }
                if (studentOptions.isNotEmpty()) {
                    Text("Student", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    FilterChipRow(
                        options = listOf("ALL" to "All (${studentOptions.size})") + studentOptions.map { it to it },
                        selectedKey = selectedStudent,
                        onSelect = onStudentChange,
                    )
                }
                if (sortDesc != null && onSortChange != null) {
                    Text("Session date columns", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = sortDesc, onClick = { onSortChange(true) }, label = { Text("Newest first ↓") })
                        FilterChip(selected = !sortDesc, onClick = { onSortChange(false) }, label = { Text("Oldest first ↑") })
                    }
                }
            }
        },
        confirmButton = { Button(onClick = onDismiss) { Text("Done") } },
        dismissButton = { TextButton(onClick = onReset) { Text("Reset") } },
    )
}

private data class DailyAttendancePoint(
    val date: String,
    val total: Int,
    val attended: Int,
) {
    val ratePct: Float get() = if (total > 0) (attended * 100f / total) else 0f
}

@Composable
private fun AttendanceReportTab(
    rows: List<AttendanceReportRowDto>,
    attendanceRows: List<AttendanceDto>,
    batches: List<BatchDto>,
    search: String,
    onSearchChange: (String) -> Unit,
    tierFilter: String,
    onTierChange: (String) -> Unit,
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val listState = rememberLazyListState()

    var periodFilter by remember { mutableStateOf("30D") }
    var selectedBatchId by remember { mutableStateOf<Int?>(null) }
    var selectedModule by remember { mutableStateOf("ALL") }
    var chartMode by remember { mutableStateOf("RATE") }

    val selectedBatchObj = remember(batches, selectedBatchId) {
        batches.firstOrNull { it.id == selectedBatchId }
    }

    val moduleOptions = remember(rows, batches, selectedBatchId) {
        val fromBatches = if (selectedBatchId != null) {
            batches.filter { it.id == selectedBatchId }.map { it.moduleName }
        } else {
            batches.map { it.moduleName }
        }
        (rows.map { it.module } + fromBatches)
            .map { it.trim() }
            .filter { it.isNotBlank() }
            .distinct()
            .sorted()
    }

    val filtered = remember(rows, search, tierFilter, selectedBatchObj, selectedModule) {
        val q = search.trim().lowercase()
        rows.filter { r ->
            val tierOk = when (tierFilter) {
                "HIGH" -> r.attendancePercentage >= 75.0
                "MID" -> r.attendancePercentage in 50.0..74.99
                "LOW" -> r.attendancePercentage < 50.0
                else -> true
            }
            val batchOk = selectedBatchObj == null || r.batch.equals(selectedBatchObj.name, ignoreCase = true)
            val moduleOk = selectedModule == "ALL" || r.module.equals(selectedModule, ignoreCase = true)
            tierOk && batchOk && moduleOk && (q.isEmpty() || r.student.lowercase().contains(q) || r.module.lowercase().contains(q) || r.batch.lowercase().contains(q))
        }
    }

    val dailySeries = remember(attendanceRows, periodFilter, selectedBatchId, selectedModule, search) {
        val today = LocalDate.now()
        val cutoffStr = when (periodFilter) {
            "7D" -> today.minusDays(6).toString()
            "30D" -> today.minusDays(29).toString()
            "MONTH" -> today.withDayOfMonth(1).toString()
            else -> ""
        }
        val q = search.trim().lowercase()
        attendanceRows
            .filter { a ->
                (cutoffStr.isEmpty() || a.sessionDate >= cutoffStr) &&
                    (selectedBatchId == null || a.batchId == selectedBatchId) &&
                    (selectedModule == "ALL" || a.moduleName.equals(selectedModule, ignoreCase = true)) &&
                    (q.isEmpty() || a.studentName.lowercase().contains(q) || a.moduleName.lowercase().contains(q) || a.batchName.lowercase().contains(q))
            }
            .groupBy { it.sessionDate }
            .entries
            .sortedBy { it.key }
            .takeLast(14)
            .map { (date, list) ->
                val attended = list.count { it.status == "PRESENT" || it.status == "LATE" }
                DailyAttendancePoint(date = date, total = list.size, attended = attended)
            }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                PageTitleCard(
                    eyebrow = "ATTENDANCE ANALYTICS",
                    title = "Attendance Report & Trends",
                    subtitle = "${filtered.size} student-module totals · ${dailySeries.size} active dates",
                    icon = Icons.Outlined.Insights,
                    actionLabel = "Export CSV",
                    onAction = {
                        shareCsvFile(
                            context = context,
                            fileName = "mit-attendance-report.csv",
                            headers = listOf("Student", "Module", "Batch", "Sessions Counted", "Attendance %"),
                            rows = filtered.map { r ->
                                listOf(r.student, r.module, r.batch, r.sessionsCounted.toString(), String.format("%.1f", r.attendancePercentage))
                            },
                        )
                    },
                )
                Spacer(modifier = Modifier.height(10.dp))
                MitSearchField(search, onSearchChange, "Search student, module, batch...")
                Spacer(modifier = Modifier.height(8.dp))
                FilterChipRow(
                    options = listOf("ALL" to "All Tiers", "HIGH" to "≥75% Regular", "MID" to "50–74% Watch", "LOW" to "<50% At Risk"),
                    selectedKey = tierFilter,
                    onSelect = onTierChange,
                )
                Spacer(modifier = Modifier.height(6.dp))
                FilterChipRow(
                    options = listOf("7D" to "Last 7 Days", "30D" to "Last 30 Days", "MONTH" to "This Month", "ALL" to "All Time"),
                    selectedKey = periodFilter,
                    onSelect = { periodFilter = it },
                )
                if (batches.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(6.dp))
                    FilterChipRow(
                        options = listOf("ALL" to "All Batches") + batches.map { "${it.id}" to it.name },
                        selectedKey = selectedBatchId?.toString() ?: "ALL",
                        onSelect = {
                            selectedBatchId = if (it == "ALL") null else it.toIntOrNull()
                            selectedModule = "ALL"
                        },
                    )
                }
                if (moduleOptions.size > 1) {
                    Spacer(modifier = Modifier.height(6.dp))
                    FilterChipRow(
                        options = listOf("ALL" to "All Modules") + moduleOptions.map { it to it },
                        selectedKey = selectedModule,
                        onSelect = { selectedModule = it },
                    )
                }
            }

            if (dailySeries.isNotEmpty()) {
                item {
                    val avgPct = dailySeries.map { it.ratePct }.average()
                    val successCol = colors.success
                    val warnCol = colors.warn
                    val dangerCol = colors.danger
                    val brandCol = colors.brand
                    val gridCol = colors.line
                    MitCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Daily Attendance Trend", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                Text(
                                    "Avg ${String.format("%.1f", avgPct)}% present across ${dailySeries.size} days",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.muted,
                                )
                            }
                            StatusBadge(text = if (chartMode == "RATE") "Rate %" else "Count")
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        FilterChipRow(
                            options = listOf("RATE" to "Attendance %", "COUNT" to "Session Volume"),
                            selectedKey = chartMode,
                            onSelect = { chartMode = it },
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                        val maxTotal = (dailySeries.maxOfOrNull { it.total } ?: 1).coerceAtLeast(1)
                        Canvas(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(132.dp),
                        ) {
                            val h = size.height
                            val w = size.width
                            listOf(0.25f, 0.5f, 0.75f, 1f).forEach { frac ->
                                val y = h - (h * frac)
                                drawLine(color = gridCol, start = Offset(0f, y), end = Offset(w, y), strokeWidth = 1.dp.toPx())
                            }
                            val slotW = w / dailySeries.size.coerceAtLeast(1)
                            val barW = (slotW * 0.58f).coerceIn(6.dp.toPx(), 26.dp.toPx())
                            dailySeries.forEachIndexed { idx, pt ->
                                val frac = if (chartMode == "RATE") (pt.ratePct / 100f) else (pt.attended.toFloat() / maxTotal)
                                val barH = (h * frac.coerceIn(0.03f, 1f))
                                val left = idx * slotW + (slotW - barW) / 2f
                                val barColor = if (chartMode == "RATE") {
                                    when {
                                        pt.ratePct >= 75f -> successCol
                                        pt.ratePct >= 50f -> warnCol
                                        else -> dangerCol
                                    }
                                } else {
                                    brandCol
                                }
                                if (chartMode == "COUNT") {
                                    val totalH = (h * (pt.total.toFloat() / maxTotal).coerceIn(0.03f, 1f))
                                    drawRect(
                                        color = gridCol,
                                        topLeft = Offset(left, h - totalH),
                                        size = Size(barW, totalH),
                                    )
                                }
                                drawRect(
                                    color = barColor,
                                    topLeft = Offset(left, h - barH),
                                    size = Size(barW, barH),
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(dailySeries.first().date.takeLast(5), style = MaterialTheme.typography.labelSmall, color = colors.muted)
                            Text(
                                if (chartMode == "RATE") "Green ≥75% · Amber 50–74% · Red <50%" else "Filled = Present/Late · Track = Total",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.muted,
                            )
                            Text(dailySeries.last().date.takeLast(5), style = MaterialTheme.typography.labelSmall, color = colors.muted)
                        }
                    }
                }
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
        ScrollToTopFab(
            listState = listState,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(16.dp),
        )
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
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            PageTitleCard(
                eyebrow = "ATTENDANCE",
                title = "Student & faculty leave requests",
                subtitle = "Submit and review absence or leave requests with automatic attendance sync",
                icon = Icons.Outlined.EventAvailable,
                actionLabel = if (canApply) "Apply" else null,
                onAction = if (canApply) onApplyClick else null,
            )
            Spacer(modifier = Modifier.height(10.dp))
            val cAll = leaves.size
            val cPend = leaves.count { it.status == "PENDING" }
            val cApp = leaves.count { it.status == "APPROVED" }
            val cRej = leaves.count { it.status == "REJECTED" }
            FilterChipRow(
                options = listOf("ALL" to "All ($cAll)", "PENDING" to "Pending ($cPend)", "APPROVED" to "Approved ($cApp)", "REJECTED" to "Rejected ($cRej)"),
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
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(item.requesterName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                if (item.requesterRole.isNotBlank()) {
                                    RoleBadge(role = item.requesterRole)
                                }
                            }
                            Spacer(modifier = Modifier.height(2.dp))
                            Text("${item.startDate} to ${item.endDate}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = colors.brand)
                        }
                        StatusBadge(text = item.status)
                    }
                    if (!item.batchName.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(6.dp))
                        StatusBadge("Batch: ${item.batchName}", tone = BadgeTone.INFO)
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Surface(
                        color = colors.surfaceAlt,
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(item.reason, style = MaterialTheme.typography.bodyMedium, color = colors.ink, modifier = Modifier.padding(10.dp))
                    }
                    if (item.reviewNotes.isNotBlank() || !item.reviewedByName.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            listOfNotNull(
                                item.reviewedByName?.takeIf { it.isNotBlank() }?.let { "Reviewed by $it" },
                                item.reviewNotes.takeIf { it.isNotBlank() },
                            ).joinToString(" · "),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                        )
                    }
                    if (canReview && item.status == "PENDING") {
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedButton(onClick = { onReviewClick(item) }, shape = MaterialTheme.shapes.small) { Text("Review Request") }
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

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Column {
                EyebrowText("CLASS SESSION DETAILS")
                Text(details?.session?.topic?.ifBlank { details?.session?.moduleName ?: "Class session" } ?: "Class session")
            }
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
                                Text("Faculty availability & alternate", style = MaterialTheme.typography.labelLarge, color = colors.ink)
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
                            Text("Student attendance (${d.attendance.size})", style = MaterialTheme.typography.labelLarge, color = colors.ink, modifier = Modifier.weight(1f))
                            TextButton(onClick = { statusMap = statusMap.mapValues { "PRESENT" } }) { Text("All P") }
                            TextButton(onClick = { statusMap = statusMap.mapValues { "ABSENT" } }) { Text("All A") }
                        }
                        MitSearchField(rosterSearch, { rosterSearch = it }, "Filter roster...")
                    } else {
                        Text("Student attendance (${d.attendance.size})", style = MaterialTheme.typography.labelLarge, color = colors.ink)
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
                                    Row(modifier = Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        AvatarCircle(name = row.studentName, size = 26.dp)
                                        Text(row.studentName, style = MaterialTheme.typography.bodyMedium, color = colors.ink)
                                        if (row.isOwn) StatusBadge("You", tone = BadgeTone.BRAND)
                                    }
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

    MitModalSheet(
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

    MitModalSheet(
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
