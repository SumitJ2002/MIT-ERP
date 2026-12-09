package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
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
import java.time.format.DateTimeFormatter
import java.util.Locale

private data class AttendanceCounts(
    val total: Int = 0,
    val present: Int = 0,
    val absent: Int = 0,
    val late: Int = 0,
    val leave: Int = 0,
    val pct: Int = 0,
)

private data class RoleOverviewMeta(
    val title: String,
    val summary: String,
    val capabilities: List<String>,
)

private data class DeptSummary(
    val name: String,
    val courses: Int = 0,
    val activeBatches: Int = 0,
    val students: Int = 0,
)

private fun summarizeAttendance(records: List<AttendanceDto>): AttendanceCounts {
    var present = 0
    var absent = 0
    var late = 0
    var leave = 0
    for (rec in records) {
        when (rec.status.uppercase()) {
            "PRESENT" -> present++
            "LATE" -> late++
            "LEAVE" -> leave++
            else -> absent++
        }
    }
    val total = records.size
    val pct = if (total > 0) ((present + late) * 100.0 / total).toInt() else 0
    return AttendanceCounts(total = total, present = present, absent = absent, late = late, leave = leave, pct = pct)
}

private fun isAnnouncementVisibleToRole(ann: AnnouncementDto, role: String): Boolean {
    if (!ann.isActive) return false
    return when (ann.audience.uppercase()) {
        "ALL" -> true
        "STUDENTS" -> role in setOf("ADMIN", "STAFF", "STUDENT")
        "FACULTY" -> role in setOf("ADMIN", "STAFF", "FACULTY")
        else -> true
    }
}

private fun roleMetaFor(role: String): RoleOverviewMeta = when (role.uppercase()) {
    "ADMIN" -> RoleOverviewMeta(
        title = "Administrator",
        summary = "Full catalog, admissions, batches, attendance, fee & audit controls",
        capabilities = listOf(
            "Create & organize departments, courses, modules, and fee packages",
            "Admit students, enroll across departments, and manage staff/faculty logins",
            "Review separated Audit Logs across admin, managing staff, faculty & students",
        ),
    )
    "STAFF" -> RoleOverviewMeta(
        title = "Managing Staff",
        summary = "Admissions, discounts, events/operations, batches, attendance & fees",
        capabilities = listOf(
            "Admit students, enroll across courses & departments, and manage fee discounts",
            "Organize catalog, schedule batch sessions & manage attendance registers",
            "Issue student/faculty login credentials and handle daily institute operations",
        ),
    )
    "FACULTY" -> RoleOverviewMeta(
        title = "Faculty Instructor",
        summary = "Assigned batches, class sessions & student attendance registers",
        capabilities = listOf(
            "Manage teaching batches and schedule daily or upcoming sessions",
            "Mark Present, Absent, Late, or Leave across batch rosters",
            "Track batch attendance trends and student regularity on Overview",
        ),
    )
    "STUDENT" -> RoleOverviewMeta(
        title = "Student Learner",
        summary = "Personal course modules, class schedule, attendance & fees",
        capabilities = listOf(
            "Track upcoming class sessions and view batch attendance calendar",
            "Update self-attendance during live scheduled session windows",
            "Review course fees, scholarships, payment history, and due balances",
        ),
    )
    else -> RoleOverviewMeta(
        title = "Member",
        summary = "Role-scoped workspace access",
        capabilities = listOf("View records assigned to your account role"),
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OverviewScreen(
    container: AppContainer,
    user: UserProfileDto,
    isOffline: Boolean = false,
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
    var faculty by remember { mutableStateOf<List<FacultyDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var departments by remember { mutableStateOf<List<DepartmentDto>>(emptyList()) }
    var sessions by remember { mutableStateOf<List<ClassSessionDto>>(emptyList()) }
    var courses by remember { mutableStateOf<List<CourseDto>>(emptyList()) }
    var attendance by remember { mutableStateOf<List<AttendanceDto>>(emptyList()) }
    var fees by remember { mutableStateOf<List<FeeRecordDto>>(emptyList()) }
    var announcements by remember { mutableStateOf<List<AnnouncementDto>>(emptyList()) }
    var reportRows by remember { mutableStateOf<List<AttendanceReportRowDto>>(emptyList()) }

    var selectedNotice by remember { mutableStateOf<AnnouncementDto?>(null) }
    var openSessionId by remember { mutableStateOf<Int?>(null) }
    var resolvedBanners by remember { mutableStateOf<Map<Int, String>>(emptyMap()) }
    var reportPeriod by remember { mutableStateOf("ALL") }

    fun loadDashboard(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else isLoading = true
            errorMsg = null
            try {
                coroutineScope {
                    val batchesDef = async { container.apiClient.fetchWithCache("overview_batches") { container.api.getBatches(pageSize = 200).results } }
                    val deptsDef = async { runCatching { container.apiClient.fetchWithCache("overview_depts") { container.api.getDepartments(pageSize = 100).results } }.getOrNull() }
                    val sesDef = async { runCatching { container.api.getSessions(pageSize = 250).results }.getOrDefault(emptyList()) }
                    val coursesDef = async { container.apiClient.fetchWithCache("overview_courses") { container.api.getCourses(pageSize = 150).results } }
                    val noticesDef = async { container.apiClient.fetchWithCache("overview_notices") { container.api.getAnnouncements(pageSize = 30, isActive = true).results } }
                    val attDef = async { runCatching { container.apiClient.fetchWithCache("overview_attendance") { container.api.getAttendance(pageSize = 300).results } }.getOrNull() }
                    val reportDef = async { container.apiClient.fetchWithCache("overview_att_report") { container.api.getAttendanceReport() } }
                    val facultyDef = async {
                        if (role != "STUDENT") runCatching { container.apiClient.fetchWithCache("overview_faculty") { container.api.getFaculty(pageSize = 150).results } }.getOrNull()
                        else null
                    }
                    val studentsDef = async {
                        if (role != "STUDENT") runCatching { container.apiClient.fetchWithCache("overview_students") { container.api.getStudents(pageSize = 250).results } }.getOrNull()
                        else null
                    }
                    val feesDef = async {
                        if (role != "FACULTY") runCatching { container.apiClient.fetchWithCache("overview_fees") { container.api.getFeeRecords(pageSize = 250).results } }.getOrNull()
                        else null
                    }

                    val b = batchesDef.await()
                    val d = deptsDef.await()
                    val c = coursesDef.await()
                    val n = noticesDef.await()
                    val a = attDef.await()
                    val r = reportDef.await()
                    val fac = facultyDef.await()
                    val s = studentsDef.await()
                    val f = feesDef.await()

                    batches = b.data
                    if (d != null) departments = d.data
                    sessions = sesDef.await()
                    courses = c.data
                    announcements = n.data
                    if (a != null) attendance = a.data
                    reportRows = r.data
                    if (fac != null) faculty = fac.data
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

    val todayDate = remember { LocalDate.now() }
    val todayIso = remember { todayDate.toString() }
    val todayLabel = remember(todayDate) {
        todayDate.format(DateTimeFormatter.ofPattern("EEE, dd MMM yyyy", Locale.ENGLISH)).uppercase()
    }

    val activeDepts = remember(departments) { departments.filter { it.isActive } }
    val activeCourses = remember(courses) { courses.filter { it.isActive } }
    val activeFaculty = remember(faculty) { faculty.filter { it.isActive } }
    val activeBatches = remember(batches) { batches.filter { it.status == "ACTIVE" } }
    val plannedBatches = remember(batches) { batches.filter { it.status == "PLANNED" } }
    val completedBatches = remember(batches) { batches.filter { it.status == "COMPLETED" } }
    val runningAndPlannedBatches = remember(activeBatches, plannedBatches) { (activeBatches + plannedBatches).take(6) }

    val attSummary = remember(attendance) { summarizeAttendance(attendance) }

    val liveSessionsCount = remember(sessions) { sessions.count { it.sessionStatus.equals("LIVE", ignoreCase = true) } }
    val plannedSessionsCount = remember(sessions) { sessions.count { it.sessionStatus.equals("PLANNED", ignoreCase = true) } }

    val prioritizedSessions = remember(sessions) {
        sessions.sortedWith(
            compareBy<ClassSessionDto>(
                {
                    when (it.sessionStatus.uppercase()) {
                        "LIVE" -> 0
                        "PLANNED" -> 1
                        else -> 2
                    }
                },
                { it.date },
                { it.startsAt },
            ),
        ).take(5)
    }

    val slides = remember(announcements, role) {
        announcements
            .filter { isAnnouncementVisibleToRole(it, role) }
            .sortedByDescending { (if (it.kind.equals("EVENT", ignoreCase = true)) 2 else 0) + (if (it.isPinned) 1 else 0) }
    }

    var slideIndex by remember { mutableIntStateOf(0) }
    var slidePaused by remember { mutableStateOf(false) }

    LaunchedEffect(slides.size, slideIndex, slidePaused, selectedNotice) {
        if (!slidePaused && selectedNotice == null && slides.size > 1) {
            delay(5000)
            slideIndex = (slideIndex + 1) % slides.size
        }
    }

    val totalBilled = remember(fees) { fees.sumOf { it.totalFee.toDoubleOrNull() ?: 0.0 } }
    val totalPaid = remember(fees) { fees.sumOf { it.totalPaid.toDoubleOrNull() ?: 0.0 } }
    val totalBalance = remember(fees) { fees.sumOf { it.balance.toDoubleOrNull() ?: 0.0 } }
    val totalDiscount = remember(fees) { fees.sumOf { it.discountAmount.toDoubleOrNull() ?: 0.0 } }
    val collectedPct = if (totalBilled > 0.0) ((totalPaid / totalBilled) * 100.0).toInt().coerceIn(0, 100) else 0
    val paidCount = remember(fees) { fees.count { it.status == "PAID" } }
    val waivedCount = remember(fees) { fees.count { it.status == "WAIVED" } }
    val openCount = remember(fees) { fees.count { it.status != "PAID" && it.status != "WAIVED" } }
    val overdueCount = remember(fees) { fees.count { it.isOverdue } }
    val overdueBalance = remember(fees) { fees.filter { it.isOverdue }.sumOf { it.balance.toDoubleOrNull() ?: 0.0 } }
    val pendingFees = remember(fees) {
        fees.filter { (it.balance.toDoubleOrNull() ?: 0.0) > 0.0 && it.status != "WAIVED" }
            .sortedWith(compareByDescending<FeeRecordDto> { it.balance.toDoubleOrNull() ?: 0.0 }.thenBy { it.dueDate ?: "9999" })
            .take(4)
    }

    val deptSummaries = remember(activeDepts, activeCourses, activeBatches, students) {
        val map = linkedMapOf<String, DeptSummary>()
        activeDepts.forEach { map[it.name] = DeptSummary(name = it.name) }
        fun ensure(raw: String): DeptSummary {
            val k = raw.ifBlank { "Unassigned" }
            return map.getOrPut(k) { DeptSummary(name = k) }
        }
        activeCourses.forEach { c ->
            val cur = ensure(c.departmentName)
            map[cur.name] = cur.copy(courses = cur.courses + 1)
        }
        activeBatches.forEach { b ->
            val cur = ensure(b.departmentName)
            map[cur.name] = cur.copy(activeBatches = cur.activeBatches + 1)
        }
        students.forEach { s ->
            val cur = ensure(s.departmentName)
            map[cur.name] = cur.copy(students = cur.students + 1)
        }
        map.values.sortedWith(compareByDescending<DeptSummary> { it.activeBatches }.thenByDescending { it.courses }.thenBy { it.name })
    }

    val roleMeta = remember(role) { roleMetaFor(role) }
    val listState = rememberLazyListState()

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
                        subtitle = "A clear view of students, programs, and daily operations.",
                        icon = Icons.Outlined.Dashboard,
                    )
                }

                // PWA Orange Gradient Welcome Hero Card (.welcome-panel.ov-welcome)
                item {
                    WelcomeHeroCard(
                        userName = user.displayName.ifBlank { user.username }.ifBlank { "there" },
                        userRole = user.role,
                        todayLabel = todayLabel,
                        summary = roleMeta.summary,
                        canAdmit = isManager,
                        onAddStudent = { onNavigate(ErpSection.STUDENTS) },
                        onOpenBatches = { onNavigate(ErpSection.BATCHES_SESSIONS) },
                        onOpenAttendance = { onNavigate(ErpSection.ATTENDANCE) },
                    )
                }

                if (isLoading && batches.isEmpty() && courses.isEmpty() && announcements.isEmpty()) {
                    item { LoadingScreen("Loading campus overview...") }
                } else {
                    // 1. PWA Events & Announcements Auto-Advancing Slideshow
                    if (slides.isNotEmpty()) {
                        val safeIdx = slideIndex.coerceIn(0, slides.lastIndex)
                        val activeNotice = slides[safeIdx]
                        val bannerUrl = resolvedBanners[activeNotice.id]

                        item {
                            MitCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Icon(Icons.Outlined.Campaign, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                            Text("Events & announcements", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                        }
                                        Text(
                                            "Upcoming workshops, institute events, holidays & pinned updates",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.muted,
                                        )
                                    }
                                    TextButton(onClick = { onNavigate(ErpSection.NOTICES) }) {
                                        Text("View all")
                                        Icon(Icons.Outlined.ChevronRight, contentDescription = null, modifier = Modifier.size(16.dp))
                                    }
                                }

                                Spacer(modifier = Modifier.height(10.dp))

                                Surface(
                                    onClick = { selectedNotice = activeNotice },
                                    color = colors.surfaceAlt,
                                    shape = RoundedCornerShape(12.dp),
                                    border = BorderStroke(1.dp, colors.line),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(modifier = Modifier.padding(12.dp)) {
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
                                            FlowRow(
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                verticalArrangement = Arrangement.spacedBy(4.dp),
                                            ) {
                                                StatusBadge(text = activeNotice.kind)
                                                if (activeNotice.isPinned) {
                                                    StatusBadge(text = "Pinned", tone = BadgeTone.BRAND)
                                                }
                                                if (!activeNotice.batchName.isNullOrBlank()) {
                                                    StatusBadge(text = activeNotice.batchName, tone = BadgeTone.NEUTRAL)
                                                } else if (activeNotice.audience.uppercase() != "ALL") {
                                                    StatusBadge(text = activeNotice.audience, tone = BadgeTone.NEUTRAL)
                                                }
                                            }
                                            if (!activeNotice.eventDate.isNullOrBlank()) {
                                                Text(
                                                    activeNotice.eventDate,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = colors.brand,
                                                )
                                            }
                                        }
                                        Spacer(modifier = Modifier.height(8.dp))
                                        Text(
                                            activeNotice.title,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = colors.ink,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Spacer(modifier = Modifier.height(4.dp))
                                        Text(
                                            activeNotice.message,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.muted,
                                            maxLines = 3,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Spacer(modifier = Modifier.height(8.dp))
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Text(
                                                text = listOfNotNull(
                                                    activeNotice.createdByName.takeIf { it.isNotBlank() }?.let { "Posted by $it" },
                                                    activeNotice.createdAt.take(10).takeIf { it.isNotBlank() },
                                                ).joinToString(" · "),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = colors.muted,
                                            )
                                            Text("View details ->", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = colors.brand)
                                        }
                                    }
                                }

                                if (slides.size > 1) {
                                    Spacer(modifier = Modifier.height(10.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                                            slides.take(8).forEachIndexed { idx, _ ->
                                                Box(
                                                    modifier = Modifier
                                                        .size(if (idx == safeIdx) 18.dp else 7.dp, 7.dp)
                                                        .clip(CircleShape)
                                                        .background(if (idx == safeIdx) colors.brand else colors.line)
                                                        .clickable { slideIndex = idx },
                                                )
                                            }
                                        }
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Text("${safeIdx + 1} / ${slides.size}", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                            IconButton(
                                                onClick = { slideIndex = if (safeIdx == 0) slides.lastIndex else safeIdx - 1 },
                                                modifier = Modifier.size(30.dp),
                                            ) {
                                                Icon(Icons.Outlined.ChevronLeft, contentDescription = "Previous slide", tint = colors.ink)
                                            }
                                            IconButton(onClick = { slidePaused = !slidePaused }, modifier = Modifier.size(30.dp)) {
                                                Icon(
                                                    if (slidePaused) Icons.Outlined.PlayArrow else Icons.Outlined.Pause,
                                                    contentDescription = if (slidePaused) "Resume slideshow" else "Pause slideshow",
                                                    tint = colors.brand,
                                                )
                                            }
                                            IconButton(
                                                onClick = { slideIndex = (safeIdx + 1) % slides.size },
                                                modifier = Modifier.size(30.dp),
                                            ) {
                                                Icon(Icons.Outlined.ChevronRight, contentDescription = "Next slide", tint = colors.ink)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 2. PWA 4-Card KPI Grid (.stat-grid)
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                MitCard(
                                    modifier = Modifier.weight(1f),
                                    onClick = { onNavigate(ErpSection.PROFILE) },
                                    backgroundColor = colors.surfaceAlt,
                                    contentPadding = PaddingValues(14.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text("My Role", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                                        StatCircleIcon(Icons.Outlined.Shield, Color(0xFF7C3AED))
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    RoleBadge(role = user.role)
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        text = "${roleMeta.title} · @${user.username}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.muted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }

                                if (isStudent) {
                                    KpiCard(
                                        label = "My Attendance",
                                        value = "${attSummary.pct}%",
                                        subtext = "${attSummary.present} present · ${attSummary.total} sessions",
                                        icon = Icons.Outlined.FactCheck,
                                        accentColor = colors.info,
                                        modifier = Modifier.weight(1f),
                                        onClick = { onNavigate(ErpSection.ATTENDANCE) },
                                    )
                                } else {
                                    KpiCard(
                                        label = "Students",
                                        value = "${students.size}",
                                        subtext = "${activeFaculty.size} faculty · ${activeDepts.size} departments",
                                        icon = Icons.Outlined.School,
                                        accentColor = colors.info,
                                        modifier = Modifier.weight(1f),
                                        onClick = { onNavigate(ErpSection.STUDENTS) },
                                    )
                                }
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                KpiCard(
                                    label = "Active batches",
                                    value = "${activeBatches.size}",
                                    subtext = "${batches.size} total · ${plannedBatches.size} planned · ${sessions.size} sessions",
                                    icon = Icons.Outlined.DateRange,
                                    accentColor = colors.success,
                                    modifier = Modifier.weight(1f),
                                    onClick = { onNavigate(ErpSection.BATCHES_SESSIONS) },
                                )
                                if (isStudent) {
                                    KpiCard(
                                        label = "Fee balance",
                                        value = formatInr(totalBalance),
                                        subtext = "of ${formatInr(totalBilled)} billed",
                                        icon = Icons.Outlined.AccountBalanceWallet,
                                        accentColor = colors.brand,
                                        modifier = Modifier.weight(1f),
                                        onClick = { onNavigate(ErpSection.FEES) },
                                    )
                                } else {
                                    KpiCard(
                                        label = "Courses",
                                        value = "${activeCourses.size}",
                                        subtext = "Across ${activeDepts.size} departments",
                                        icon = Icons.Outlined.MenuBook,
                                        accentColor = colors.brand,
                                        modifier = Modifier.weight(1f),
                                        onClick = { onNavigate(ErpSection.COURSES) },
                                    )
                                }
                            }
                        }
                    }

                    // 3. PWA Attendance Report & Analytics Panel
                    item {
                        val monthPrefix = remember(todayIso) { todayIso.take(7) }
                        val start7D = remember(todayDate) { todayDate.minusDays(6).toString() }
                        val start30D = remember(todayDate) { todayDate.minusDays(29).toString() }
                        val scopedAttendance = remember(attendance, reportPeriod, todayIso) {
                            attendance.filter { rec ->
                                val d = rec.sessionDate
                                when (reportPeriod) {
                                    "MONTH" -> d.startsWith(monthPrefix)
                                    "7D" -> d in start7D..todayIso
                                    "30D" -> d in start30D..todayIso
                                    else -> true
                                }
                            }
                        }
                        val scopedStats = remember(scopedAttendance) { summarizeAttendance(scopedAttendance) }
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
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Icon(Icons.Outlined.BarChart, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                        Text("Attendance report & analytics", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                    }
                                    Text(
                                        "KPIs, attendance trends, batch comparisons, and student regularity",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.muted,
                                    )
                                }
                                TextButton(onClick = { onNavigate(ErpSection.ATTENDANCE) }) {
                                    Text("Open")
                                    Icon(Icons.Outlined.ChevronRight, contentDescription = null, modifier = Modifier.size(16.dp))
                                }
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            FilterChipRow(
                                options = listOf("ALL" to "All Time", "MONTH" to "This Month", "30D" to "30 Days", "7D" to "7 Days"),
                                selectedKey = reportPeriod,
                                onSelect = { reportPeriod = it },
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                MiniMetricChip("Rate", if (scopedStats.total > 0) "${scopedStats.pct}%" else "—", Modifier.weight(1f))
                                MiniMetricChip("Records", "${scopedStats.total}", Modifier.weight(1f))
                                MiniMetricChip("Present+Late", "${scopedStats.present + scopedStats.late}", Modifier.weight(1f))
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
                                    Box(modifier = Modifier.size(86.dp), contentAlignment = Alignment.Center) {
                                        Canvas(modifier = Modifier.size(86.dp)) {
                                            val strokeWidth = 13.dp.toPx()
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
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                        TierLegendRow("≥ 75% Regular", above75, colors.success)
                                        TierLegendRow("50–74% Watch", mid50, colors.warn)
                                        TierLegendRow("< 50% At Risk", below50, colors.danger)
                                    }
                                }
                            }
                        }
                    }

                    // 4. PWA Attendance & Sessions Card
                    item {
                        MitCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Icon(Icons.Outlined.FactCheck, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                        Text("Attendance & sessions", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                    }
                                    Text("Regularity overview and upcoming class schedule", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                                TextButton(onClick = { onNavigate(ErpSection.ATTENDANCE) }) {
                                    Text("Open")
                                    Icon(Icons.Outlined.ChevronRight, contentDescription = null, modifier = Modifier.size(16.dp))
                                }
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            val rateColor = when {
                                attSummary.pct >= 75 -> colors.success
                                attSummary.pct >= 50 -> colors.warn
                                else -> colors.danger
                            }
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
                                        Text("Overall attendance rate", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                        StatusBadge(
                                            text = if (attSummary.total > 0) "${attSummary.pct}%" else "—",
                                            tone = when {
                                                attSummary.pct >= 75 -> BadgeTone.SUCCESS
                                                attSummary.pct >= 50 -> BadgeTone.WARN
                                                else -> BadgeTone.DANGER
                                            },
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(8.dp))
                                    LinearProgressIndicator(
                                        progress = { if (attSummary.total > 0) (attSummary.pct / 100f).coerceIn(0f, 1f) else 0f },
                                        color = rateColor,
                                        trackColor = colors.line,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(7.dp)
                                            .clip(RoundedCornerShape(999.dp)),
                                    )
                                    Spacer(modifier = Modifier.height(8.dp))
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        StatusBadge("P: ${attSummary.present}", tone = BadgeTone.SUCCESS)
                                        StatusBadge("A: ${attSummary.absent}", tone = BadgeTone.DANGER)
                                        StatusBadge("L: ${attSummary.late}", tone = BadgeTone.WARN)
                                        StatusBadge("LV: ${attSummary.leave}", tone = BadgeTone.INFO)
                                        if (liveSessionsCount > 0) StatusBadge("Live: $liveSessionsCount", tone = BadgeTone.SUCCESS)
                                        if (plannedSessionsCount > 0) StatusBadge("Planned: $plannedSessionsCount", tone = BadgeTone.INFO)
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))
                            Text(
                                "RECENT & UPCOMING SESSIONS (${sessions.size})",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = colors.muted,
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            if (prioritizedSessions.isEmpty()) {
                                Text("No sessions scheduled yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    prioritizedSessions.forEach { ses ->
                                        Surface(
                                            onClick = { openSessionId = ses.id },
                                            color = colors.surfaceAlt,
                                            shape = MaterialTheme.shapes.small,
                                            border = BorderStroke(1.dp, colors.line),
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(10.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                                        Text(
                                                            ses.batchName.ifBlank { "Batch #${ses.batch}" },
                                                            style = MaterialTheme.typography.titleSmall,
                                                            fontWeight = FontWeight.SemiBold,
                                                            color = colors.ink,
                                                        )
                                                        if (ses.departmentName.isNotBlank()) {
                                                            StatusBadge(ses.departmentName, tone = BadgeTone.NEUTRAL)
                                                        }
                                                    }
                                                    Spacer(modifier = Modifier.height(2.dp))
                                                    Text(
                                                        "${ses.date} · ${ses.startsAt.take(5)}–${ses.endsAt.take(5)}" +
                                                            if (ses.topic.isNotBlank()) " · ${ses.topic}" else "",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = colors.muted,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis,
                                                    )
                                                }
                                                Spacer(modifier = Modifier.width(8.dp))
                                                StatusBadge(text = ses.sessionStatus)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 5. PWA Fee Collection & Balances Card (role != FACULTY)
                    if (role != "FACULTY") {
                        item {
                            MitCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Icon(Icons.Outlined.AccountBalanceWallet, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                            Text("Fee collection & balances", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                        }
                                        Text("Billed tuition, receipts, scholarships & due balances", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                    }
                                    TextButton(onClick = { onNavigate(ErpSection.FEES) }) {
                                        Text("Open")
                                        Icon(Icons.Outlined.ChevronRight, contentDescription = null, modifier = Modifier.size(16.dp))
                                    }
                                }
                                Spacer(modifier = Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    MiniMetricChip("Total billed", formatInr(totalBilled), Modifier.weight(1f))
                                    MiniMetricChip("Collected ($collectedPct%)", formatInr(totalPaid), Modifier.weight(1f), valueColor = colors.success)
                                    MiniMetricChip("Pending", formatInr(totalBalance), Modifier.weight(1f), valueColor = colors.brand)
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                LinearProgressIndicator(
                                    progress = { (collectedPct / 100f).coerceIn(0f, 1f) },
                                    color = colors.success,
                                    trackColor = colors.line,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(7.dp)
                                        .clip(RoundedCornerShape(999.dp)),
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    StatusBadge("Paid: $paidCount", tone = BadgeTone.NEUTRAL)
                                    StatusBadge("Open: $openCount", tone = BadgeTone.NEUTRAL)
                                    if (overdueCount > 0) StatusBadge("Overdue: $overdueCount (${formatInr(overdueBalance)})", tone = BadgeTone.DANGER)
                                    if (waivedCount > 0) StatusBadge("Waived: $waivedCount", tone = BadgeTone.NEUTRAL)
                                    if (totalDiscount > 0.0) StatusBadge("Discounts: ${formatInr(totalDiscount)}", tone = BadgeTone.SUCCESS)
                                }

                                Spacer(modifier = Modifier.height(12.dp))
                                Text(
                                    "TOP PENDING BALANCES (${pendingFees.size})",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = colors.muted,
                                )
                                Spacer(modifier = Modifier.height(6.dp))
                                if (pendingFees.isEmpty()) {
                                    Text("All billed fees are cleared or waived.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                } else {
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        pendingFees.forEach { f ->
                                            Surface(
                                                onClick = { onNavigate(ErpSection.FEES) },
                                                color = colors.surfaceAlt,
                                                shape = MaterialTheme.shapes.small,
                                                border = BorderStroke(1.dp, colors.line),
                                                modifier = Modifier.fillMaxWidth(),
                                            ) {
                                                Row(
                                                    modifier = Modifier.padding(10.dp),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically,
                                                ) {
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                                            Text(f.studentName.ifBlank { "Student" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                            if (!f.courseName.isNullOrBlank()) {
                                                                StatusBadge(f.courseName, tone = BadgeTone.NEUTRAL)
                                                            }
                                                        }
                                                        Text(
                                                            f.departmentName.ifBlank { "Unassigned" } + if (!f.dueDate.isNullOrBlank()) " · Due ${f.dueDate}" else "",
                                                            style = MaterialTheme.typography.bodySmall,
                                                            color = colors.muted,
                                                        )
                                                    }
                                                    Spacer(modifier = Modifier.width(8.dp))
                                                    Text(formatInr(f.balance), style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = colors.brand)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 6. PWA Departments & Catalog Card
                    item {
                        MitCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Icon(Icons.Outlined.AccountTree, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                        Text("Departments & catalog", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                    }
                                    Text("${activeDepts.size} departments · ${activeCourses.size} active courses", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                                TextButton(onClick = { onNavigate(ErpSection.DEPARTMENTS) }) {
                                    Text("View all")
                                    Icon(Icons.Outlined.ChevronRight, contentDescription = null, modifier = Modifier.size(16.dp))
                                }
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            if (deptSummaries.isEmpty()) {
                                Text("No departments loaded yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    deptSummaries.forEach { d ->
                                        Surface(
                                            onClick = { onNavigate(ErpSection.COURSES) },
                                            color = colors.surfaceAlt,
                                            shape = MaterialTheme.shapes.small,
                                            border = BorderStroke(1.dp, colors.line),
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            Column(modifier = Modifier.padding(10.dp)) {
                                                Text(d.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                Spacer(modifier = Modifier.height(4.dp))
                                                FlowRow(
                                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                                ) {
                                                    StatusBadge("${d.courses} course${if (d.courses == 1) "" else "s"}", tone = BadgeTone.NEUTRAL)
                                                    StatusBadge("${d.activeBatches} active batch${if (d.activeBatches == 1) "" else "es"}", tone = BadgeTone.NEUTRAL)
                                                    if (!isStudent) {
                                                        StatusBadge("${d.students} student${if (d.students == 1) "" else "s"}", tone = BadgeTone.INFO)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 7. PWA Running & Planned Batches Card
                    item {
                        MitCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Icon(Icons.Outlined.DateRange, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                        Text("Running & planned batches", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                    }
                                    Text(
                                        "${activeBatches.size} active · ${plannedBatches.size} planned · ${completedBatches.size} completed",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.muted,
                                    )
                                }
                                TextButton(onClick = { onNavigate(ErpSection.BATCHES_SESSIONS) }) {
                                    Text("View all")
                                    Icon(Icons.Outlined.ChevronRight, contentDescription = null, modifier = Modifier.size(16.dp))
                                }
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            if (runningAndPlannedBatches.isEmpty()) {
                                Text("No active or planned batches right now.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    runningAndPlannedBatches.forEach { b ->
                                        val bAtt = attendance.filter { it.batchId == b.id || it.batchName == b.name }
                                        val bPct = if (bAtt.isNotEmpty()) "${summarizeAttendance(bAtt).pct}%" else null
                                        Surface(
                                            onClick = { onNavigate(ErpSection.BATCHES_SESSIONS) },
                                            color = colors.surfaceAlt,
                                            shape = MaterialTheme.shapes.small,
                                            border = BorderStroke(1.dp, colors.line),
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(10.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                                        Text(b.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                        StatusBadge(text = b.status)
                                                    }
                                                    Spacer(modifier = Modifier.height(2.dp))
                                                    Text(
                                                        listOfNotNull(
                                                            b.departmentName.ifBlank { "Unassigned" },
                                                            b.moduleName.ifBlank { b.courseName }.takeIf { it.isNotBlank() },
                                                            b.facultyNames.takeIf { it.isNotEmpty() }?.joinToString(", "),
                                                        ).joinToString(" · "),
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = colors.muted,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis,
                                                    )
                                                }
                                                Spacer(modifier = Modifier.width(8.dp))
                                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                                                    StatusBadge("${b.students.size} stu", tone = BadgeTone.INFO)
                                                    if (bPct != null) StatusBadge(bPct, tone = BadgeTone.SUCCESS)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 8. PWA Quick Workspaces Card
                    item {
                        val quickSections = ErpSection.forRole(role).filter { it != ErpSection.OVERVIEW && it != ErpSection.PROFILE }
                        MitCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Icon(Icons.Outlined.Dashboard, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                        Text("Quick workspaces", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                    }
                                    Text("Jump directly to any module", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                                StatusBadge("WORKSPACES", tone = BadgeTone.NEUTRAL)
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                quickSections.forEachIndexed { idx, sec ->
                                    val subnote = when (sec) {
                                        ErpSection.DEPARTMENTS -> "${departments.size} departments · Institute structure"
                                        ErpSection.MANAGING_STAFF -> "Admissions, events & operations staff accounts (Admin only)"
                                        ErpSection.FACULTY -> "${activeFaculty.size} active instructor${if (activeFaculty.size == 1) "" else "s"}"
                                        ErpSection.COURSES -> "${activeCourses.size} courses · Durations & standard fees"
                                        ErpSection.MODULES -> "Course modules & fixed / dual-track packages"
                                        ErpSection.STUDENTS -> "${students.size} active student${if (students.size == 1) "" else "s"} & enrollments"
                                        ErpSection.BATCHES_SESSIONS -> "${activeBatches.size} active · ${sessions.size} scheduled sessions"
                                        ErpSection.ATTENDANCE -> "${attendance.size} records · ${if (attendance.isNotEmpty()) "${attSummary.pct}% rate" else "Calendar & Table"}"
                                        ErpSection.FEES -> if (fees.isNotEmpty()) "${formatInr(totalBalance)} pending · $openCount open" else "Tuition ledgers, discounts & payments"
                                        ErpSection.NOTICES -> if (announcements.isNotEmpty()) "${announcements.size} active notice${if (announcements.size == 1) "" else "s"} & events" else "Institute announcements, events & holidays"
                                        ErpSection.AUDIT_LOGS -> "Separated admin & user activity + access logs"
                                        else -> "View and manage records"
                                    }
                                    val (qFg, qBg) = when (idx % 4) {
                                        0 -> colors.brand to colors.brandSoftBg
                                        1 -> colors.ink to colors.surfaceMuted
                                        2 -> colors.success to colors.successSoftBg
                                        else -> colors.warn to colors.warnSoftBg
                                    }
                                    Surface(
                                        onClick = { onNavigate(sec) },
                                        color = colors.surfaceAlt,
                                        shape = MaterialTheme.shapes.small,
                                        border = BorderStroke(1.dp, colors.line),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(34.dp)
                                                    .clip(RoundedCornerShape(9.dp))
                                                    .background(qBg),
                                                contentAlignment = Alignment.Center,
                                            ) {
                                                Icon(sec.icon, contentDescription = null, tint = qFg, modifier = Modifier.size(18.dp))
                                            }
                                            Spacer(modifier = Modifier.width(10.dp))
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(sec.label, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                Text(subnote, style = MaterialTheme.typography.bodySmall, color = colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                            Icon(Icons.Outlined.ChevronRight, contentDescription = null, tint = colors.muted, modifier = Modifier.size(18.dp))
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 9. PWA Role Access & System Card (.note-panel)
                    item {
                        MitCard {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Box(
                                    modifier = Modifier
                                        .size(34.dp)
                                        .clip(RoundedCornerShape(9.dp))
                                        .background(colors.brandSoftBg),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(Icons.Outlined.Shield, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                                }
                                Column {
                                    EyebrowText("ROLE ACCESS & SYSTEM")
                                    Text("${roleMeta.title} permissions", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                }
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                roleMeta.capabilities.forEach { cap ->
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.Top,
                                    ) {
                                        Icon(
                                            Icons.Outlined.CheckCircle,
                                            contentDescription = null,
                                            tint = colors.brand,
                                            modifier = Modifier
                                                .padding(top = 2.dp)
                                                .size(15.dp),
                                        )
                                        Text(cap, style = MaterialTheme.typography.bodySmall, color = colors.ink)
                                    }
                                }
                            }
                            HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp), color = colors.line)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                    Box(
                                        modifier = Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(if (isOffline) colors.warn else colors.success),
                                    )
                                    Text(
                                        text = if (isOffline) "Offline mode" else "API workspace ready",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = colors.muted,
                                    )
                                }
                                OutlinedButton(
                                    onClick = { onNavigate(ErpSection.PROFILE) },
                                    shape = MaterialTheme.shapes.small,
                                ) {
                                    Icon(Icons.Outlined.Person, contentDescription = null, modifier = Modifier.size(15.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("My Profile")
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
        MitModalSheet(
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
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(150.dp)
                                .clip(RoundedCornerShape(10.dp)),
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
            confirmButton = {
                Button(onClick = {
                    selectedNotice = null
                    onNavigate(ErpSection.NOTICES)
                }) { Text("Open Notice Board") }
            },
            dismissButton = { TextButton(onClick = { selectedNotice = null }) { Text("Close") } },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WelcomeHeroCard(
    userName: String,
    userRole: String,
    todayLabel: String,
    summary: String,
    canAdmit: Boolean,
    onAddStudent: () -> Unit,
    onOpenBatches: () -> Unit,
    onOpenAttendance: () -> Unit,
) {
    val gradient = Brush.linearGradient(
        colors = listOf(Color(0xFFC25100), Color(0xFFB44900), Color(0xFF963F00)),
    )
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.18f)),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(gradient),
        ) {
            // Subtle decorative orbit rings matching PWA .welcome-orbit
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .offset(x = 34.dp, y = (-30).dp)
                    .size(130.dp)
                    .clip(CircleShape)
                    .border(1.dp, Color.White.copy(alpha = 0.14f), CircleShape),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .offset(x = 12.dp, y = (-10).dp)
                    .size(84.dp)
                    .clip(CircleShape)
                    .border(1.dp, Color.White.copy(alpha = 0.12f), CircleShape),
            )

            Column(modifier = Modifier.padding(20.dp)) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Surface(
                        color = Color.White.copy(alpha = 0.16f),
                        shape = RoundedCornerShape(999.dp),
                        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.28f)),
                    ) {
                        Text(
                            text = "WELCOME BACK · $todayLabel",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        )
                    }
                    if (userRole.isNotBlank()) {
                        RoleBadge(role = userRole)
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = "Welcome, $userName.",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White,
                )
                Spacer(modifier = Modifier.height(6.dp))
                Text(
                    text = "$summary. Track academic activity, batch schedules, attendance health, and fee status from one view.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFFFFFAF5),
                )
                Spacer(modifier = Modifier.height(14.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    if (canAdmit) {
                        Button(
                            onClick = onAddStudent,
                            colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF963F00)),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        ) {
                            Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(5.dp))
                            Text("Add student", fontWeight = FontWeight.Bold)
                        }
                    }
                    OutlinedButton(
                        onClick = onOpenBatches,
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = Color.White.copy(alpha = 0.14f),
                            contentColor = Color.White,
                        ),
                        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.34f)),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Icon(Icons.Outlined.DateRange, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(5.dp))
                        Text("Batches & Sessions", fontWeight = FontWeight.SemiBold)
                    }
                    OutlinedButton(
                        onClick = onOpenAttendance,
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = Color.White.copy(alpha = 0.14f),
                            contentColor = Color.White,
                        ),
                        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.34f)),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Icon(Icons.Outlined.FactCheck, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(5.dp))
                        Text("Attendance", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}

@Composable
private fun StatCircleIcon(icon: ImageVector, accent: Color) {
    Box(
        modifier = Modifier
            .size(28.dp)
            .clip(CircleShape)
            .background(accent.copy(alpha = 0.12f)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = null, tint = accent, modifier = Modifier.size(16.dp))
    }
}

@Composable
private fun MiniMetricChip(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    valueColor: Color = LocalMitColors.current.ink,
) {
    val colors = LocalMitColors.current
    Surface(
        modifier = modifier,
        color = colors.surfaceAlt,
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(1.dp, colors.line),
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(modifier = Modifier.height(2.dp))
            Text(value, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = valueColor, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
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
