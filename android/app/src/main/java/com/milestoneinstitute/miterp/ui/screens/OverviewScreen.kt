package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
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
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.core.network.ApiErrorParser
import com.milestoneinstitute.miterp.core.network.dto.*
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.ui.components.*
import com.milestoneinstitute.miterp.ui.navigation.ErpSection
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

@Composable
fun OverviewScreen(
    container: AppContainer,
    user: UserProfileDto,
    onNavigate: (ErpSection) -> Unit,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val isManager = role == "ADMIN" || role == "STAFF"
    val isStudent = role == "STUDENT"

    var isLoading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var fromCache by remember { mutableStateOf(false) }

    var students by remember { mutableStateOf<List<StudentDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var courses by remember { mutableStateOf<List<CourseDto>>(emptyList()) }
    var fees by remember { mutableStateOf<List<FeeRecordDto>>(emptyList()) }
    var announcements by remember { mutableStateOf<List<AnnouncementDto>>(emptyList()) }
    var reportRows by remember { mutableStateOf<List<AttendanceReportRowDto>>(emptyList()) }
    var selectedNotice by remember { mutableStateOf<AnnouncementDto?>(null) }

    fun loadDashboard() {
        scope.launch {
            isLoading = true
            errorMsg = null
            try {
                coroutineScope {
                    val batchesDeferred = async {
                        container.apiClient.fetchWithCache("overview_batches") {
                            container.api.getBatches(pageSize = 100).results
                        }
                    }
                    val coursesDeferred = async {
                        container.apiClient.fetchWithCache("overview_courses") {
                            container.api.getCourses(pageSize = 100).results
                        }
                    }
                    val noticesDeferred = async {
                        container.apiClient.fetchWithCache("overview_notices") {
                            container.api.getAnnouncements(pageSize = 20, isActive = true).results
                        }
                    }
                    val reportDeferred = async {
                        container.apiClient.fetchWithCache("overview_att_report") {
                            container.api.getAttendanceReport()
                        }
                    }
                    val studentsDeferred = async {
                        if (role != "STUDENT") {
                            runCatching {
                                container.apiClient.fetchWithCache("overview_students") {
                                    container.api.getStudents(pageSize = 200).results
                                }
                            }.getOrNull()
                        } else null
                    }
                    val feesDeferred = async {
                        if (isManager || isStudent) {
                            runCatching {
                                container.apiClient.fetchWithCache("overview_fees") {
                                    container.api.getFeeRecords(pageSize = 200).results
                                }
                            }.getOrNull()
                        } else null
                    }

                    val b = batchesDeferred.await()
                    val c = coursesDeferred.await()
                    val n = noticesDeferred.await()
                    val r = reportDeferred.await()
                    val s = studentsDeferred.await()
                    val f = feesDeferred.await()

                    batches = b.data
                    courses = c.data
                    announcements = n.data
                    reportRows = r.data
                    if (s != null) students = s.data
                    if (f != null) fees = f.data
                    fromCache = b.fromCache || c.fromCache || n.fromCache || r.fromCache
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                isLoading = false
            }
        }
    }

    LaunchedEffect(user.id) { loadDashboard() }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (fromCache) {
            item { OfflineBanner() }
        }
        if (errorMsg != null) {
            item { ErrorBanner(message = errorMsg.orEmpty(), onRetry = ::loadDashboard) }
        }

        // Welcome Hero Card
        item {
            MitCard(backgroundColor = colors.brandSoftBg) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        RoleBadge(role = role)
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = "Welcome back, ${user.displayName.ifBlank { user.username }}",
                            style = MaterialTheme.typography.headlineSmall,
                            color = colors.ink,
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = if (user.department.isNotBlank()) {
                                "${user.department} · Milestone Institute ERP"
                            } else {
                                "Milestone Institute of Technology · Campus ERP"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                        )
                    }
                    IconButton(onClick = ::loadDashboard) {
                        Icon(Icons.Outlined.Refresh, contentDescription = "Refresh dashboard", tint = colors.brand)
                    }
                }
            }
        }

        if (isLoading && batches.isEmpty() && courses.isEmpty()) {
            item { LoadingScreen("Loading campus overview...") }
        } else {
            // KPI Grid (2 columns per row)
            item {
                val activeBatches = batches.count { it.status == "ACTIVE" }
                val avgAttendance = if (reportRows.isNotEmpty()) {
                    reportRows.map { it.attendancePercentage }.average()
                } else 0.0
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
                            label = "Live Batches",
                            value = "$activeBatches",
                            subtext = "${batches.count { it.status == "PLANNED" }} planned",
                            icon = Icons.Outlined.Schedule,
                            accentColor = colors.info,
                            modifier = Modifier.weight(1f),
                            onClick = { onNavigate(ErpSection.BATCHES_SESSIONS) },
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
                                label = "Courses",
                                value = "${courses.size}",
                                subtext = "${announcements.size} active notices",
                                icon = Icons.Outlined.MenuBook,
                                modifier = Modifier.weight(1f),
                                onClick = { onNavigate(ErpSection.COURSES) },
                            )
                        }
                    }
                }
            }

            // Notices Carousel
            if (announcements.isNotEmpty()) {
                item {
                    SectionHeader(
                        title = "Notices & Events",
                        subtitle = "${announcements.size} recent updates",
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        announcements.take(8).forEach { notice ->
                            MitCard(
                                modifier = Modifier.width(260.dp),
                                onClick = { selectedNotice = notice },
                                contentPadding = PaddingValues(14.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    StatusBadge(text = notice.kind)
                                    if (notice.isPinned) {
                                        Icon(
                                            Icons.Outlined.PushPin,
                                            contentDescription = "Pinned",
                                            tint = colors.brand,
                                            modifier = Modifier.size(16.dp),
                                        )
                                    }
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = notice.title,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = colors.ink,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = notice.message,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.muted,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (!notice.eventDate.isNullOrBlank()) {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(
                                        text = "Event: ${notice.eventDate}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.brand,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Attendance Summary Donut & Top/Low Performers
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
                        TextButton(onClick = { onNavigate(ErpSection.ATTENDANCE) }) {
                            Text("Open Attendance")
                        }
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
                                    drawArc(
                                        color = trackCol,
                                        startAngle = 0f,
                                        sweepAngle = 360f,
                                        useCenter = false,
                                        topLeft = topLeft,
                                        size = arcSize,
                                        style = Stroke(width = strokeWidth),
                                    )
                                    val segments = listOf(
                                        above75.toFloat() / totalRows * 360f to successCol,
                                        mid50.toFloat() / totalRows * 360f to warnCol,
                                        below50.toFloat() / totalRows * 360f to dangerCol,
                                    )
                                    var angle = -90f
                                    segments.forEach { (sweep, col) ->
                                        if (sweep > 0f) {
                                            drawArc(
                                                color = col,
                                                startAngle = angle,
                                                sweepAngle = sweep,
                                                useCenter = false,
                                                topLeft = topLeft,
                                                size = arcSize,
                                                style = Stroke(width = strokeWidth, cap = StrokeCap.Butt),
                                            )
                                            angle += sweep
                                        }
                                    }
                                }
                                Text(
                                    text = "${reportRows.size}",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = colors.ink,
                                )
                            }

                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                TierLegendRow("≥ 75% Regular", above75, colors.success)
                                TierLegendRow("50–74% Watch", mid50, colors.warn)
                                TierLegendRow("< 50% At Risk", below50, colors.danger)
                            }
                        }
                    }
                }
            }

            // Quick Actions Grid
            item {
                Text("Quick Navigation", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                Spacer(modifier = Modifier.height(8.dp))
                val quickSections = ErpSection.forRole(role).filter { it != ErpSection.OVERVIEW && it != ErpSection.PROFILE }.take(6)
                quickSections.chunked(2).forEach { pair ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 8.dp),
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
                                        modifier = Modifier
                                            .size(34.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(colors.brandSoftBg),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Icon(sec.icon, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                    }
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Text(
                                        sec.label,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = colors.ink,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                        if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
                    }
                }
            }
        }
    }

    selectedNotice?.let { notice ->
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
                    Text(notice.message, style = MaterialTheme.typography.bodyMedium)
                    HorizontalDivider()
                    DetailRow("Audience", notice.audience)
                    if (!notice.batchName.isNullOrBlank()) DetailRow("Batch", notice.batchName)
                    if (!notice.eventDate.isNullOrBlank()) DetailRow("Event Date", notice.eventDate)
                    DetailRow("Posted By", notice.createdByName.ifBlank { "Admin" })
                }
            },
            confirmButton = {
                TextButton(onClick = { selectedNotice = null }) { Text("Close") }
            },
        )
    }
}

@Composable
private fun TierLegendRow(label: String, count: Int, dotColor: androidx.compose.ui.graphics.Color) {
    val colors = LocalMitColors.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(10.dp)
                    .clip(CircleShape)
                    .background(dotColor),
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text(label, style = MaterialTheme.typography.bodySmall, color = colors.ink)
        }
        Text("$count", style = MaterialTheme.typography.labelLarge, color = colors.ink)
    }
}
