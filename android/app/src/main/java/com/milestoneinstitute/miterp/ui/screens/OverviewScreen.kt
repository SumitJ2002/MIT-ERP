package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.core.network.ApiErrorParser
import com.milestoneinstitute.miterp.core.network.dto.*
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.core.update.AppUpdateInfo
import com.milestoneinstitute.miterp.ui.components.*
import com.milestoneinstitute.miterp.ui.navigation.ErpSection
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate

@Composable
fun OverviewScreen(
    container: AppContainer,
    user: UserProfileDto,
    updateInfo: AppUpdateInfo? = null,
    onOpenUpdate: () -> Unit = {},
    onNavigate: (ErpSection) -> Unit,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val isManager = role == "ADMIN" || role == "STAFF"
    val isStudent = role == "STUDENT"

    var isLoading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var fromCache by remember { mutableStateOf(false) }

    var students by remember { mutableStateOf<List<StudentDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var departments by remember { mutableStateOf<List<DepartmentDto>>(emptyList()) }
    var sessions by remember { mutableStateOf<List<ClassSessionDto>>(emptyList()) }
    var courses by remember { mutableStateOf<List<CourseDto>>(emptyList()) }
    var fees by remember { mutableStateOf<List<FeeRecordDto>>(emptyList()) }
    var payments by remember { mutableStateOf<List<PaymentDto>>(emptyList()) }
    var leaves by remember { mutableStateOf<List<LeaveRequestDto>>(emptyList()) }
    var tasks by remember { mutableStateOf<List<FacultyTaskDto>>(emptyList()) }
    var announcements by remember { mutableStateOf<List<AnnouncementDto>>(emptyList()) }
    var reportRows by remember { mutableStateOf<List<AttendanceReportRowDto>>(emptyList()) }

    var selectedNotice by remember { mutableStateOf<AnnouncementDto?>(null) }
    var openSessionId by remember { mutableStateOf<Int?>(null) }
    var resolvedBanners by remember { mutableStateOf<Map<Int, String>>(emptyMap()) }

    fun loadDashboard(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else isLoading = true
            errorMsg = null
            try {
                coroutineScope {
                    val batchesDef = async { container.apiClient.fetchWithCache("overview_batches") { container.api.getBatches(pageSize = 100).results } }
                    val deptsDef = async { runCatching { container.apiClient.fetchWithCache("overview_depts") { container.api.getDepartments(pageSize = 100).results } }.getOrNull() }
                    val sesDef = async { runCatching { container.api.getSessions(pageSize = 200).results }.getOrDefault(emptyList()) }
                    val coursesDef = async { container.apiClient.fetchWithCache("overview_courses") { container.api.getCourses(pageSize = 100).results } }
                    val noticesDef = async { container.apiClient.fetchWithCache("overview_notices") { container.api.getAnnouncements(pageSize = 20, isActive = true).results } }
                    val reportDef = async { container.apiClient.fetchWithCache("overview_att_report") { container.api.getAttendanceReport() } }
                    val leavesDef = async { runCatching { container.api.getLeaveRequests(pageSize = 50, status = "PENDING").results }.getOrDefault(emptyList()) }
                    val tasksDef = async {
                        if (role == "FACULTY" || isManager) runCatching { container.api.getFacultyTasks(pageSize = 30).results }.getOrDefault(emptyList())
                        else emptyList()
                    }
                    val studentsDef = async {
                        if (role != "STUDENT") runCatching { container.apiClient.fetchWithCache("overview_students") { container.api.getStudents(pageSize = 200).results } }.getOrNull()
                        else null
                    }
                    val feesDef = async {
                        if (isManager || isStudent) runCatching { container.apiClient.fetchWithCache("overview_fees") { container.api.getFeeRecords(pageSize = 200).results } }.getOrNull()
                        else null
                    }
                    val payDef = async {
                        if (isManager || isStudent) runCatching { container.api.getPayments(pageSize = 10).results }.getOrDefault(emptyList())
                        else emptyList()
                    }

                    val b = batchesDef.await()
                    val d = deptsDef.await()
                    val c = coursesDef.await()
                    val n = noticesDef.await()
                    val r = reportDef.await()
                    val s = studentsDef.await()
                    val f = feesDef.await()

                    batches = b.data
                    if (d != null) departments = d.data
                    sessions = sesDef.await()
                    courses = c.data
                    announcements = n.data
                    reportRows = r.data
                    leaves = leavesDef.await()
                    tasks = tasksDef.await()
                    payments = payDef.await()
                    if (s != null) students = s.data
                    if (f != null) fees = f.data
                    fromCache = b.fromCache || c.fromCache || n.fromCache || r.fromCache

                    val bannerMap = mutableMapOf<Int, String>()
                    n.data.forEach { ann ->
                        if (ann.banner.isNotBlank()) bannerMap[ann.id] = container.apiClient.resolveMediaUrl(ann.banner)
                    }
                    resolvedBanners = bannerMap
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                isLoading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id) { loadDashboard() }

    val todayStr = remember { LocalDate.now().toString() }
    val todaysOrUpcomingSessions = remember(sessions, todayStr) {
        val today = sessions.filter { it.date == todayStr }
        if (today.isNotEmpty()) today else sessions.filter { it.date >= todayStr }.take(5)
    }

    val listState = rememberLazyListState()
    val runningBatches = remember(batches) { batches.filter { it.status == "ACTIVE" } }
    var slideIndex by remember { mutableIntStateOf(0) }
    var slidePaused by remember { mutableStateOf(false) }

    LaunchedEffect(announcements.size, slideIndex, slidePaused) {
        if (!slidePaused && announcements.size > 1) {
            delay(5000)
            slideIndex = (slideIndex + 1) % announcements.size
        }
    }

    MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadDashboard(true) }) {
        Box(modifier = Modifier.fillMaxSize()) {
            LazyColumn(
                state = listState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
            if (fromCache) item { OfflineBanner() }
            if (updateInfo?.isUpdateAvailable == true) {
                item { UpdateAvailableBanner(updateInfo = updateInfo, onClick = onOpenUpdate) }
            }
            if (errorMsg != null) item { ErrorBanner(message = errorMsg.orEmpty(), onRetry = { loadDashboard() }) }

            // PWA Page Title Header
            item {
                PageTitleCard(
                    eyebrow = "YOUR INSTITUTE AT A GLANCE",
                    title = "Overview",
                    subtitle = "Welcome back, ${user.displayName.ifBlank { user.username }} · ${user.role.lowercase().replaceFirstChar { it.uppercase() }}",
                    icon = Icons.Outlined.Dashboard,
                    actionLabel = if (isManager) "Admit" else null,
                    onAction = if (isManager) { { onNavigate(ErpSection.STUDENTS) } } else null,
                )
            }

            if (isLoading && batches.isEmpty() && courses.isEmpty()) {
                item { LoadingScreen("Loading campus overview...") }
            } else {
                // KPI Grid
                item {
                    val activeBatches = batches.count { it.status == "ACTIVE" }
                    val avgAttendance = if (reportRows.isNotEmpty()) reportRows.map { it.attendancePercentage }.average() else 0.0
                    val outstandingBalance = fees.sumOf { it.balance.toDoubleOrNull() ?: 0.0 }
                    val overdueCount = fees.count { it.isOverdue }

                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (role != "STUDENT") {
                                KpiCard(
                                    label = "Active Students",
                                    value = "${students.size}",
                                    subtext = "${courses.count { it.isActive }} active courses",
                                    icon = Icons.Outlined.School,
                                    modifier = Modifier.weight(1f),
                                    onClick = { onNavigate(ErpSection.STUDENTS) },
                                )
                            } else {
                                KpiCard(
                                    label = "Active Batches",
                                    value = "$activeBatches",
                                    subtext = "${batches.size} enrolled cohorts",
                                    icon = Icons.Outlined.DateRange,
                                    modifier = Modifier.weight(1f),
                                    onClick = { onNavigate(ErpSection.BATCHES_SESSIONS) },
                                )
                            }
                            KpiCard(
                                label = "Attendance Avg",
                                value = "${String.format("%.1f", avgAttendance)}%",
                                subtext = "${reportRows.size} tracked records",
                                icon = Icons.Outlined.FactCheck,
                                accentColor = colors.success,
                                modifier = Modifier.weight(1f),
                                onClick = { onNavigate(ErpSection.ATTENDANCE) },
                            )
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            KpiCard(
                                label = "Pending Leaves",
                                value = "${leaves.size}",
                                subtext = "$activeBatches live batches",
                                icon = Icons.Outlined.EventAvailable,
                                accentColor = colors.info,
                                modifier = Modifier.weight(1f),
                                onClick = { onNavigate(ErpSection.ATTENDANCE) },
                            )
                            if (isManager || isStudent) {
                                KpiCard(
                                    label = if (isStudent) "Fee Balance" else "Pending Dues",
                                    value = formatInr(outstandingBalance),
                                    subtext = if (overdueCount > 0) "$overdueCount overdue" else "Up to date",
                                    icon = Icons.Outlined.AccountBalanceWallet,
                                    accentColor = if (overdueCount > 0) colors.danger else colors.warn,
                                    modifier = Modifier.weight(1f),
                                    onClick = { onNavigate(ErpSection.FEES) },
                                )
                            } else {
                                KpiCard(
                                    label = "Open Tasks",
                                    value = "${tasks.count { it.status != "DONE" }}",
                                    subtext = "${courses.size} courses",
                                    icon = Icons.Outlined.Checklist,
                                    modifier = Modifier.weight(1f),
                                    onClick = { onNavigate(ErpSection.FACULTY) },
                                )
                            }
                        }
                    }
                }

                // Today's / Upcoming Sessions Timeline
                item {
                    MitCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column {
                                Text("Today & Upcoming Classes", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                Text("Tap a session to view or mark attendance", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            TextButton(onClick = { onNavigate(ErpSection.ATTENDANCE) }) { Text("Calendar") }
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        if (todaysOrUpcomingSessions.isEmpty()) {
                            Text("No sessions scheduled today or upcoming.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        } else {
                            todaysOrUpcomingSessions.take(5).forEach { ses ->
                                Surface(
                                    onClick = { openSessionId = ses.id },
                                    color = colors.surfaceAlt,
                                    shape = MaterialTheme.shapes.small,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 4.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(10.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(ses.topic.ifBlank { ses.moduleName }, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                            Text("${ses.batchName} · ${ses.date} ${ses.startsAt.take(5)}–${ses.endsAt.take(5)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                        }
                                        StatusBadge(text = ses.sessionStatus)
                                    }
                                }
                            }
                        }
                    }
                }

                // PWA Events & Notices Auto-Advancing Slideshow
                if (announcements.isNotEmpty()) {
                    val safeIdx = slideIndex.coerceIn(0, announcements.lastIndex)
                    val activeNotice = announcements[safeIdx]
                    val bannerUrl = resolvedBanners[activeNotice.id]
                    item {
                        SectionHeader(
                            title = "Events & Notices Slideshow",
                            subtitle = "${announcements.size} active updates · ${if (slidePaused) "Paused" else "Auto 5s"}",
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        MitCard(onClick = { selectedNotice = activeNotice }) {
                            if (!bannerUrl.isNullOrBlank()) {
                                AsyncImage(
                                    model = bannerUrl,
                                    contentDescription = activeNotice.title,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(148.dp)
                                        .clip(RoundedCornerShape(10.dp)),
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    StatusBadge(text = activeNotice.kind)
                                    if (activeNotice.isPinned) {
                                        Icon(Icons.Outlined.PushPin, contentDescription = "Pinned", tint = colors.brand, modifier = Modifier.size(16.dp))
                                    }
                                    if (!activeNotice.eventDate.isNullOrBlank()) {
                                        Text("· ${activeNotice.eventDate}", style = MaterialTheme.typography.labelSmall, color = colors.brand)
                                    }
                                }
                                Text("${safeIdx + 1} / ${announcements.size}", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(activeNotice.title, style = MaterialTheme.typography.titleMedium, color = colors.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(activeNotice.message, style = MaterialTheme.typography.bodySmall, color = colors.muted, maxLines = 3, overflow = TextOverflow.Ellipsis)
                            if (announcements.size > 1) {
                                Spacer(modifier = Modifier.height(10.dp))
                                HorizontalDivider(color = colors.line)
                                Spacer(modifier = Modifier.height(6.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                                        announcements.take(8).forEachIndexed { idx, _ ->
                                            Box(
                                                modifier = Modifier
                                                    .size(if (idx == safeIdx) 18.dp else 7.dp, 7.dp)
                                                    .clip(CircleShape)
                                                    .background(if (idx == safeIdx) colors.brand else colors.line)
                                                    .clickable { slideIndex = idx },
                                            )
                                        }
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                                        IconButton(onClick = {
                                            slideIndex = if (safeIdx == 0) announcements.lastIndex else safeIdx - 1
                                        }, modifier = Modifier.size(32.dp)) {
                                            Icon(Icons.Outlined.ChevronLeft, contentDescription = "Previous slide", tint = colors.ink)
                                        }
                                        IconButton(onClick = { slidePaused = !slidePaused }, modifier = Modifier.size(32.dp)) {
                                            Icon(
                                                if (slidePaused) Icons.Outlined.PlayArrow else Icons.Outlined.Pause,
                                                contentDescription = if (slidePaused) "Resume slideshow" else "Pause slideshow",
                                                tint = colors.brand,
                                            )
                                        }
                                        IconButton(onClick = {
                                            slideIndex = (safeIdx + 1) % announcements.size
                                        }, modifier = Modifier.size(32.dp)) {
                                            Icon(Icons.Outlined.ChevronRight, contentDescription = "Next slide", tint = colors.ink)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Attendance Distribution Ring
                item {
                    val above75 = reportRows.count { it.attendancePercentage >= 75.0 }
                    val mid50 = reportRows.count { it.attendancePercentage in 50.0..74.99 }
                    val below50 = reportRows.count { it.attendancePercentage < 50.0 }
                    val totalRows = reportRows.size.coerceAtLeast(1)

                    MitCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column {
                                Text("Attendance Distribution", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                Text("Module-wise percentage tiers", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            TextButton(onClick = { onNavigate(ErpSection.ATTENDANCE) }) { Text("Full Report") }
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                        if (reportRows.isEmpty()) {
                            Text("No attendance report entries yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        } else {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(18.dp),
                            ) {
                                val successCol = colors.success
                                val warnCol = colors.warn
                                val dangerCol = colors.danger
                                val trackCol = colors.surfaceMuted
                                Box(modifier = Modifier.size(92.dp), contentAlignment = Alignment.Center) {
                                    Canvas(modifier = Modifier.size(92.dp)) {
                                        val strokeWidth = 14.dp.toPx()
                                        val diameter = size.minDimension - strokeWidth
                                        val topLeft = Offset(strokeWidth / 2f, strokeWidth / 2f)
                                        val arcSize = Size(diameter, diameter)
                                        drawArc(color = trackCol, startAngle = 0f, sweepAngle = 360f, useCenter = false, topLeft = topLeft, size = arcSize, style = Stroke(width = strokeWidth))
                                        val segments = listOf(
                                            above75.toFloat() / totalRows * 360f to successCol,
                                            mid50.toFloat() / totalRows * 360f to warnCol,
                                            below50.toFloat() / totalRows * 360f to dangerCol,
                                        )
                                        var angle = -90f
                                        segments.forEach { (sweep, col) ->
                                            if (sweep > 0f) {
                                                drawArc(color = col, startAngle = angle, sweepAngle = sweep, useCenter = false, topLeft = topLeft, size = arcSize, style = Stroke(width = strokeWidth, cap = StrokeCap.Butt))
                                                angle += sweep
                                            }
                                        }
                                    }
                                    Text("${reportRows.size}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                }
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    TierLegendRow("≥ 75% Regular", above75, colors.success)
                                    TierLegendRow("50–74% Watch", mid50, colors.warn)
                                    TierLegendRow("< 50% At Risk", below50, colors.danger)
                                }
                            }
                        }
                    }
                }

                // Fee Collection % + Overdue Fees & Recent Payments Widget (Admin/Staff/Student)
                if ((isManager || isStudent) && (fees.isNotEmpty() || payments.isNotEmpty())) {
                    val overdueFees = fees.filter { it.isOverdue }
                    val totalBilled = fees.sumOf { it.totalFee.toDoubleOrNull() ?: 0.0 }
                    val totalCollected = fees.sumOf { it.totalPaid.toDoubleOrNull() ?: 0.0 }
                    val totalPending = fees.sumOf { it.balance.toDoubleOrNull() ?: 0.0 }
                    val collectedPct = if (totalBilled > 0.0) (totalCollected / totalBilled * 100.0).coerceIn(0.0, 100.0) else 0.0
                    item {
                        MitCard {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Fee Collection & Receipts", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                TextButton(onClick = { onNavigate(ErpSection.FEES) }) { Text("Open Fees") }
                            }
                            if (totalBilled > 0.0) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        "${formatInr(totalCollected)} / ${formatInr(totalBilled)}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.muted,
                                    )
                                    Text(
                                        "${String.format("%.1f", collectedPct)}% collected",
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        color = colors.success,
                                    )
                                }
                                Spacer(modifier = Modifier.height(6.dp))
                                LinearProgressIndicator(
                                    progress = { (collectedPct / 100.0).toFloat() },
                                    color = colors.success,
                                    trackColor = colors.surfaceMuted,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(8.dp)
                                        .clip(RoundedCornerShape(4.dp)),
                                )
                                Text(
                                    "Outstanding balance: ${formatInr(totalPending)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.muted,
                                    modifier = Modifier.padding(top = 4.dp),
                                )
                            }
                            if (overdueFees.isNotEmpty()) {
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Overdue Dues (${overdueFees.size})", style = MaterialTheme.typography.labelMedium, color = colors.danger)
                                overdueFees.take(4).forEach { f ->
                                    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("${f.studentName} · ${f.courseName ?: "Course"}", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                                        Text(formatInr(f.balance), style = MaterialTheme.typography.labelMedium, color = colors.danger)
                                    }
                                }
                            }
                            if (payments.isNotEmpty()) {
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Latest Payments", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                                payments.take(3).forEach { p ->
                                    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("${p.studentName} (${p.method})", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                                        Text(formatInr(p.amount), style = MaterialTheme.typography.labelMedium, color = colors.success)
                                    }
                                }
                            }
                        }
                    }
                }

                // Department Summaries (Admin / Staff / Faculty)
                if (role != "STUDENT" && departments.isNotEmpty()) {
                    item {
                        MitCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column {
                                    Text("Department Summaries", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                    Text("${departments.count { it.isActive }} active departments", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                                if (isManager) {
                                    TextButton(onClick = { onNavigate(ErpSection.DEPARTMENTS) }) { Text("Manage") }
                                }
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            departments.filter { it.isActive }.take(6).forEach { dept ->
                                val deptCourses = courses.count { it.department == dept.id || it.departmentName == dept.name }
                                val deptBatches = batches.filter { (it.departmentName ?: "").equals(dept.name, ignoreCase = true) && it.status == "ACTIVE" }
                                val deptStudents = deptBatches.sumOf { it.students.size }
                                Surface(
                                    color = colors.surfaceAlt,
                                    shape = MaterialTheme.shapes.small,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 3.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(10.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(dept.name, style = MaterialTheme.typography.titleSmall, color = colors.ink, modifier = Modifier.weight(1f))
                                        Text(
                                            "$deptCourses courses · ${deptBatches.size} active batches · $deptStudents seats",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = colors.muted,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Running Batches
                if (runningBatches.isNotEmpty()) {
                    item {
                        MitCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column {
                                    Text("Running Batches", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                    Text("${runningBatches.size} active cohorts in progress", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                                TextButton(onClick = { onNavigate(ErpSection.BATCHES_SESSIONS) }) { Text("All Batches") }
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            runningBatches.take(5).forEach { b ->
                                Surface(
                                    onClick = { onNavigate(ErpSection.BATCHES_SESSIONS) },
                                    color = colors.surfaceAlt,
                                    shape = MaterialTheme.shapes.small,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 3.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(10.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(b.name, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                            Text(
                                                "${b.courseName.ifBlank { b.moduleName }} · ${b.schedule.joinToString(" | ") { "${it.day} ${it.start}" }.ifBlank { b.startDate }}",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = colors.muted,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                        }
                                        StatusBadge(text = "${b.students.size} students")
                                    }
                                }
                            }
                        }
                    }
                }

                // Quick Navigation Grid
                item {
                    Text("Quick Navigation", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                    Spacer(modifier = Modifier.height(8.dp))
                    val quickSections = ErpSection.forRole(role).filter { it != ErpSection.OVERVIEW && it != ErpSection.PROFILE }.take(6)
                    quickSections.chunked(2).forEach { pair ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            pair.forEach { sec ->
                                MitCard(
                                    modifier = Modifier.weight(1f),
                                    onClick = { onNavigate(sec) },
                                    contentPadding = PaddingValues(12.dp),
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Box(
                                            modifier = Modifier.size(34.dp).clip(RoundedCornerShape(10.dp)).background(colors.brandSoftBg),
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Icon(sec.icon, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                        }
                                        Spacer(modifier = Modifier.width(10.dp))
                                        Text(sec.label, style = MaterialTheme.typography.titleSmall, color = colors.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                            }
                            if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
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

    openSessionId?.let { sesId ->
        SessionAttendanceModal(
            container = container,
            sessionId = sesId,
            onDismiss = { openSessionId = null },
            onSaved = { loadDashboard(true) },
        )
    }

    selectedNotice?.let { notice ->
        val bannerUrl = resolvedBanners[notice.id]
        AlertDialog(
            onDismissRequest = { selectedNotice = null },
            title = {
                Column {
                    StatusBadge(text = notice.kind)
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(notice.title)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!bannerUrl.isNullOrBlank()) {
                        AsyncImage(
                            model = bannerUrl,
                            contentDescription = notice.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxWidth().height(150.dp).clip(RoundedCornerShape(10.dp)),
                        )
                    }
                    Text(notice.message, style = MaterialTheme.typography.bodyMedium)
                    HorizontalDivider()
                    DetailRow("Audience", notice.audience)
                    if (!notice.batchName.isNullOrBlank()) DetailRow("Batch", notice.batchName)
                    if (!notice.eventDate.isNullOrBlank()) DetailRow("Event Date", notice.eventDate)
                    DetailRow("Posted By", notice.createdByName.ifBlank { "Admin" })
                }
            },
            confirmButton = { TextButton(onClick = { selectedNotice = null }) { Text("Close") } },
        )
    }
}

@Composable
private fun TierLegendRow(label: String, count: Int, dotColor: Color) {
    val colors = LocalMitColors.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(modifier = Modifier.size(10.dp).clip(CircleShape).background(dotColor))
            Spacer(modifier = Modifier.width(8.dp))
            Text(label, style = MaterialTheme.typography.bodySmall, color = colors.ink)
        }
        Text("$count", style = MaterialTheme.typography.labelLarge, color = colors.ink)
    }
}
