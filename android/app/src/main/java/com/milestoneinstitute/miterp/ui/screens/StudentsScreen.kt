package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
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

private fun formatMonthTitle(monthKey: String): String {
    val parts = monthKey.split("-")
    if (parts.size != 2) return monthKey
    val y = parts[0].toIntOrNull() ?: return monthKey
    val m = parts[1].toIntOrNull() ?: return monthKey
    return runCatching {
        YearMonth.of(y, m).format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.ENGLISH))
    }.getOrDefault(monthKey)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StudentsScreen(
    container: AppContainer,
    user: UserProfileDto,
    onRecordCredential: (person: String, roleType: String, username: String, password: String) -> Unit = { _, _, _, _ -> },
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canManage = role in setOf("ADMIN", "STAFF")

    var activeTab by remember { mutableIntStateOf(0) } // 0=Directory, 1=Enrollments, 2=Enquiries
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var students by remember { mutableStateOf<List<StudentDto>>(emptyList()) }
    var departments by remember { mutableStateOf<List<DepartmentDto>>(emptyList()) }
    var courses by remember { mutableStateOf<List<CourseDto>>(emptyList()) }
    var packages by remember { mutableStateOf<List<CourseModulePackageDto>>(emptyList()) }
    var modules by remember { mutableStateOf<List<CourseModuleDto>>(emptyList()) }
    var enrollments by remember { mutableStateOf<List<EnrollmentDto>>(emptyList()) }
    var enquiries by remember { mutableStateOf<List<EnquiryDto>>(emptyList()) }

    // Directory Filters & Multi-select
    var searchQuery by remember { mutableStateOf("") }
    var showArchived by remember { mutableStateOf(false) }
    var deptFilter by remember { mutableStateOf<Int?>(null) }
    var sortKey by remember { mutableStateOf("NAME") } // NAME, NEWEST, BALANCE, ADMISSION (PWA defaults Name A-Z)
    var expandedStudentCardId by remember { mutableStateOf<Int?>(null) }
    var selectedIds by remember { mutableStateOf<Set<Int>>(emptySet()) }
    var showBulkArchiveConfirm by remember { mutableStateOf(false) }

    // Enrollments Filters & Collapse tree
    var enrDeptFilter by remember { mutableStateOf("ALL") }
    var selectedEnrollmentDetail by remember { mutableStateOf<EnrollmentDto?>(null) }

    // Enquiry Filters
    var enquirySearch by remember { mutableStateOf("") }
    var enquiryStatusFilter by remember { mutableStateOf("ALL") }

    // Dialogs
    var selectedStudent by remember { mutableStateOf<StudentDto?>(null) }
    var editingStudent by remember { mutableStateOf<StudentDto?>(null) }
    var enrollTargetStudent by remember { mutableStateOf<StudentDto?>(null) }
    var showAdmissionWizard by remember { mutableStateOf(false) }
    var prefillEnquiryForAdmission by remember { mutableStateOf<EnquiryDto?>(null) }
    var editingEnquiry by remember { mutableStateOf<EnquiryDto?>(null) }
    var showEnquiryModal by remember { mutableStateOf(false) }
    var deleteEnquiryTarget by remember { mutableStateOf<EnquiryDto?>(null) }
    var issuedCreds by remember { mutableStateOf<CredentialResetResponse?>(null) }

    fun loadAll(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val sDef = async {
                        container.api.getStudents(
                            pageSize = 250,
                            status = if (showArchived) "ARCHIVED" else null,
                        ).results
                    }
                    val dDef = async { container.api.getDepartments(pageSize = 100).results }
                    val cDef = async { container.api.getCourses(pageSize = 100).results }
                    val pDef = async { container.api.getModulePackages(pageSize = 200).results }
                    val mDef = async { container.api.getModules(pageSize = 300).results }
                    val eDef = async { container.api.getEnrollments(pageSize = 250).results }
                    val qDef = async {
                        if (canManage) runCatching { container.api.getEnquiries(pageSize = 200).results }.getOrDefault(emptyList())
                        else emptyList()
                    }
                    students = sDef.await()
                    departments = dDef.await()
                    courses = cDef.await()
                    packages = pDef.await()
                    modules = mDef.await()
                    enrollments = eDef.await()
                    enquiries = qDef.await()
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id, showArchived) { loadAll() }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = activeTab, containerColor = colors.surface, contentColor = colors.brand) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Directory (${students.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Enrollments (${enrollments.size})") })
            if (canManage) {
                Tab(selected = activeTab == 2, onClick = { activeTab = 2 }, text = { Text("Enquiries (${enquiries.size})") })
            }
        }

        if (!feedback.isNullOrBlank()) FeedbackBanner(feedback.orEmpty()) { feedback = null }
        if (errorMsg != null) Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() }) }

        if (loading && students.isEmpty() && enrollments.isEmpty()) {
            LoadingScreen("Loading student records...")
        } else {
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                when (activeTab) {
                    0 -> {
                        val q = searchQuery.trim().lowercase()
                        val visibleSource = students.filter { s ->
                            if (showArchived) s.status == "ARCHIVED" else s.status != "ARCHIVED"
                        }
                        val filtered = visibleSource.filter { s ->
                            (deptFilter == null || s.department == deptFilter) &&
                                (q.isEmpty() || s.name.lowercase().contains(q) || s.admissionNumber.lowercase().contains(q) || s.email.lowercase().contains(q) || s.mobile.contains(q) || s.departmentName.lowercase().contains(q))
                        }.let { list ->
                            when (sortKey) {
                                "NEWEST" -> list.sortedByDescending { it.admissionDate.ifBlank { it.createdAt } }
                                "ADMISSION" -> list.sortedBy { it.admissionNumber.lowercase() }
                                "BALANCE" -> list.sortedByDescending { it.feeSummary?.balance?.toDoubleOrNull() ?: 0.0 }
                                else -> list.sortedBy { it.name.lowercase() }
                            }
                        }

                        val allFilteredSelected = filtered.isNotEmpty() && filtered.all { it.id in selectedIds }
                        val dirListState = rememberLazyListState()

                        Box(modifier = Modifier.fillMaxSize()) {
                            LazyColumn(
                                state = dirListState,
                                modifier = Modifier.fillMaxSize(),
                                contentPadding = PaddingValues(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                item {
                                    PageTitleCard(
                                        eyebrow = if (showArchived) "ARCHIVE VAULT" else "DIRECTORY",
                                        title = if (showArchived) "Archived students" else "Students directory",
                                        subtitle = if (showArchived) "Archived profiles and reserved admission numbers" else "${filtered.size} student${if (filtered.size == 1) "" else "s"} matching filters",
                                        icon = Icons.Outlined.School,
                                        actionLabel = if (canManage && !showArchived) "Add student" else null,
                                        onAction = { prefillEnquiryForAdmission = null; showAdmissionWizard = true },
                                    )
                                    Spacer(modifier = Modifier.height(10.dp))

                                    MitSearchField(searchQuery, { searchQuery = it }, "Search name, admission no., email...")
                                    Spacer(modifier = Modifier.height(8.dp))

                                    FlowRow(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        if (canManage) {
                                            OutlinedButton(
                                                onClick = {
                                                    showArchived = !showArchived
                                                    selectedIds = emptySet()
                                                    expandedStudentCardId = null
                                                },
                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                modifier = Modifier.height(32.dp),
                                                shape = MaterialTheme.shapes.small,
                                                colors = if (showArchived) ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand) else ButtonDefaults.outlinedButtonColors(),
                                            ) {
                                                Icon(if (showArchived) Icons.Outlined.School else Icons.Outlined.Inventory2, contentDescription = null, modifier = Modifier.size(15.dp))
                                                Spacer(modifier = Modifier.width(5.dp))
                                                Text(if (showArchived) "View all students" else "View archived", style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                        if (filtered.isNotEmpty()) {
                                            OutlinedButton(
                                                onClick = {
                                                    selectedIds = if (allFilteredSelected) emptySet() else filtered.map { it.id }.toSet()
                                                },
                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                modifier = Modifier.height(32.dp),
                                                shape = MaterialTheme.shapes.small,
                                                colors = if (allFilteredSelected) ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand) else ButtonDefaults.outlinedButtonColors(),
                                            ) {
                                                Icon(Icons.Outlined.CheckCircle, contentDescription = null, modifier = Modifier.size(15.dp))
                                                Spacer(modifier = Modifier.width(5.dp))
                                                Text(if (allFilteredSelected) "Deselect all" else "Select all (${filtered.size})", style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                        OutlinedButton(
                                            onClick = {
                                                val exportList = if (selectedIds.isNotEmpty()) filtered.filter { it.id in selectedIds } else filtered
                                                shareCsvFile(
                                                    context = context,
                                                    fileName = "mit-erp-students.csv",
                                                    headers = listOf("Admission #", "Name", "Department", "Email", "Mobile", "Status", "Admission Date", "Latest Course", "Balance"),
                                                    rows = exportList.map { s ->
                                                        listOf(s.admissionNumber, s.name, s.departmentName, s.email, s.mobile, s.status, s.admissionDate, s.feeSummary?.courseName ?: "", s.feeSummary?.balance ?: "0.00")
                                                    },
                                                )
                                            },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                            modifier = Modifier.height(32.dp),
                                            shape = MaterialTheme.shapes.small,
                                        ) {
                                            Icon(Icons.Outlined.Download, contentDescription = null, modifier = Modifier.size(15.dp))
                                            Spacer(modifier = Modifier.width(5.dp))
                                            Text("Export CSV", style = MaterialTheme.typography.labelSmall)
                                        }
                                    }

                                    if (departments.isNotEmpty()) {
                                        Spacer(modifier = Modifier.height(8.dp))
                                        FilterChipRow(
                                            options = listOf("ALL" to "All Depts") + departments.map { "${it.id}" to it.name },
                                            selectedKey = deptFilter?.toString() ?: "ALL",
                                            onSelect = { deptFilter = if (it == "ALL") null else it.toIntOrNull() },
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    FilterChipRow(
                                        options = listOf("NAME" to "Sort: Name (A–Z)", "NEWEST" to "Newest admitted", "BALANCE" to "Highest balance", "ADMISSION" to "Admission #"),
                                        selectedKey = sortKey,
                                        onSelect = { sortKey = it },
                                    )
                                }

                                if (filtered.isEmpty()) {
                                    item {
                                        EmptyState(
                                            icon = Icons.Outlined.School,
                                            title = if (showArchived) "No archived students" else "No matching students",
                                            message = "Adjust search or department filters, or admit a new student.",
                                        )
                                    }
                                } else {
                                    items(filtered, key = { it.id }) { st ->
                                        val isExpanded = expandedStudentCardId == st.id
                                        val isChecked = st.id in selectedIds
                                        val discAmt = st.feeSummary?.discountAmount?.toDoubleOrNull() ?: 0.0

                                        MitCard(
                                            onClick = { expandedStudentCardId = if (isExpanded) null else st.id },
                                            backgroundColor = if (isExpanded || isChecked) colors.surfaceAlt else colors.surface,
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                verticalAlignment = Alignment.Top,
                                            ) {
                                                Checkbox(
                                                    checked = isChecked,
                                                    onCheckedChange = { c ->
                                                        selectedIds = if (c) selectedIds + st.id else selectedIds - st.id
                                                    },
                                                    modifier = Modifier.size(22.dp).padding(top = 6.dp),
                                                )
                                                Box(
                                                    modifier = Modifier
                                                        .size(40.dp)
                                                        .clip(CircleShape)
                                                        .background(Color(0xFFFFF7ED))
                                                        .border(1.5.dp, Color(0xFFEA580C), CircleShape),
                                                    contentAlignment = Alignment.Center,
                                                ) {
                                                    Text(
                                                        text = st.name.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "S",
                                                        style = MaterialTheme.typography.titleMedium,
                                                        fontWeight = FontWeight.Bold,
                                                        color = Color(0xFFC25000),
                                                    )
                                                }
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically,
                                                    ) {
                                                        Text(
                                                            text = st.name,
                                                            style = MaterialTheme.typography.titleMedium,
                                                            fontWeight = FontWeight.Bold,
                                                            color = colors.ink,
                                                            modifier = Modifier.weight(1f),
                                                        )
                                                        Icon(
                                                            if (isExpanded) Icons.Outlined.KeyboardArrowDown else Icons.Outlined.KeyboardArrowRight,
                                                            contentDescription = null,
                                                            tint = colors.muted,
                                                        )
                                                    }
                                                    Spacer(modifier = Modifier.height(4.dp))
                                                    FlowRow(
                                                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                                                        verticalArrangement = Arrangement.spacedBy(5.dp),
                                                    ) {
                                                        RoleBadge(role = "STUDENT")
                                                        if (st.admissionNumber.isNotBlank()) StatusBadge("#${st.admissionNumber}", tone = BadgeTone.INFO)
                                                        if (st.departmentName.isNotBlank()) StatusBadge(st.departmentName, tone = BadgeTone.NEUTRAL)
                                                        if (discAmt > 0.0) {
                                                            StatusBadge(
                                                                text = "Discount ${formatInr(discAmt)}" +
                                                                    if (!st.feeSummary?.discountReason.isNullOrBlank()) " · ${st.feeSummary?.discountReason}" else "",
                                                                tone = BadgeTone.SUCCESS,
                                                            )
                                                        }
                                                    }
                                                    Spacer(modifier = Modifier.height(6.dp))
                                                    Text(
                                                        text = "${st.email.ifBlank { "No email" }} · ${st.mobile.ifBlank { "No mobile" }}",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = colors.muted,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis,
                                                    )
                                                    st.feeSummary?.let { fee ->
                                                        Text(
                                                            text = "${fee.courseName ?: "Course"} Fee: ${formatInr(fee.totalFee)} (Bal ${formatInr(fee.balance)})",
                                                            style = MaterialTheme.typography.labelSmall,
                                                            fontWeight = FontWeight.SemiBold,
                                                            color = if ((fee.balance.toDoubleOrNull() ?: 0.0) > 0) colors.brand else colors.success,
                                                        )
                                                    }
                                                }
                                            }

                                            if (isExpanded) {
                                                HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = colors.line)
                                                FlowRow(
                                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                                ) {
                                                    OutlinedButton(
                                                        onClick = { selectedStudent = st },
                                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                        modifier = Modifier.height(32.dp),
                                                        shape = MaterialTheme.shapes.small,
                                                    ) {
                                                        Icon(Icons.Outlined.Visibility, contentDescription = null, modifier = Modifier.size(14.dp))
                                                        Spacer(modifier = Modifier.width(5.dp))
                                                        Text("Details", style = MaterialTheme.typography.labelSmall)
                                                    }
                                                    if (st.status == "ARCHIVED" && canManage) {
                                                        OutlinedButton(
                                                            onClick = {
                                                                scope.launch {
                                                                    try {
                                                                        container.api.restoreStudent(st.id)
                                                                        feedback = "Restored ${st.name}."
                                                                        loadAll(true)
                                                                    } catch (t: Throwable) {
                                                                        errorMsg = ApiErrorParser.parse(t)
                                                                    }
                                                                }
                                                            },
                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                            modifier = Modifier.height(32.dp),
                                                            shape = MaterialTheme.shapes.small,
                                                        ) { Text("Return to main list", style = MaterialTheme.typography.labelSmall) }
                                                    } else if (canManage) {
                                                        OutlinedButton(
                                                            onClick = {
                                                                scope.launch {
                                                                    try {
                                                                        val creds = container.api.resetStudentCredentials(st.id)
                                                                        issuedCreds = creds
                                                                        onRecordCredential(creds.person, "STUDENT", creds.username, creds.password)
                                                                    } catch (t: Throwable) {
                                                                        errorMsg = ApiErrorParser.parse(t)
                                                                    }
                                                                }
                                                            },
                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                            modifier = Modifier.height(32.dp),
                                                            shape = MaterialTheme.shapes.small,
                                                        ) {
                                                            Icon(Icons.Outlined.Key, contentDescription = null, modifier = Modifier.size(14.dp))
                                                            Spacer(modifier = Modifier.width(4.dp))
                                                            Text("Issue login", style = MaterialTheme.typography.labelSmall)
                                                        }
                                                        OutlinedButton(
                                                            onClick = { editingStudent = st },
                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                            modifier = Modifier.height(32.dp),
                                                            shape = MaterialTheme.shapes.small,
                                                        ) {
                                                            Icon(Icons.Outlined.Edit, contentDescription = null, modifier = Modifier.size(14.dp))
                                                            Spacer(modifier = Modifier.width(4.dp))
                                                            Text("Edit", style = MaterialTheme.typography.labelSmall)
                                                        }
                                                        OutlinedButton(
                                                            onClick = {
                                                                scope.launch {
                                                                    try {
                                                                        container.api.archiveStudent(st.id)
                                                                        feedback = "Archived ${st.name}."
                                                                        loadAll(true)
                                                                    } catch (t: Throwable) {
                                                                        errorMsg = ApiErrorParser.parse(t)
                                                                    }
                                                                }
                                                            },
                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                            modifier = Modifier.height(32.dp),
                                                            shape = MaterialTheme.shapes.small,
                                                            colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.danger),
                                                            border = BorderStroke(1.dp, colors.danger.copy(alpha = 0.5f)),
                                                        ) {
                                                            Icon(Icons.Outlined.Inventory2, contentDescription = null, modifier = Modifier.size(14.dp))
                                                            Spacer(modifier = Modifier.width(4.dp))
                                                            Text("Archive", style = MaterialTheme.typography.labelSmall)
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }

                                if (selectedIds.isNotEmpty()) {
                                    item { Spacer(modifier = Modifier.height(64.dp)) }
                                }
                            }

                            if (selectedIds.isNotEmpty()) {
                                Surface(
                                    modifier = Modifier
                                        .align(Alignment.BottomCenter)
                                        .fillMaxWidth()
                                        .padding(12.dp),
                                    color = colors.surface,
                                    shape = RoundedCornerShape(14.dp),
                                    border = BorderStroke(1.dp, colors.brand.copy(alpha = 0.5f)),
                                    shadowElevation = 6.dp,
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text("${selectedIds.size} selected", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = colors.ink)
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            OutlinedButton(
                                                onClick = {
                                                    val selRows = filtered.filter { it.id in selectedIds }
                                                    shareCsvFile(
                                                        context = context,
                                                        fileName = "mit-students-selected.csv",
                                                        headers = listOf("Admission #", "Name", "Department", "Email", "Mobile", "Status", "Balance"),
                                                        rows = selRows.map { s -> listOf(s.admissionNumber, s.name, s.departmentName, s.email, s.mobile, s.status, s.feeSummary?.balance ?: "0.00") },
                                                    )
                                                },
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                modifier = Modifier.height(30.dp),
                                            ) { Text("CSV", style = MaterialTheme.typography.labelSmall) }
                                            if (canManage && !showArchived) {
                                                Button(
                                                    onClick = { showBulkArchiveConfirm = true },
                                                    colors = ButtonDefaults.buttonColors(containerColor = colors.danger, contentColor = colors.onBrand),
                                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                    modifier = Modifier.height(30.dp),
                                                ) { Text("Archive", style = MaterialTheme.typography.labelSmall) }
                                            }
                                            TextButton(
                                                onClick = { selectedIds = emptySet() },
                                                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp),
                                                modifier = Modifier.height(30.dp),
                                            ) { Text("Clear", style = MaterialTheme.typography.labelSmall) }
                                        }
                                    }
                                }
                            } else {
                                ScrollToTopFab(
                                    listState = dirListState,
                                    modifier = Modifier
                                        .align(Alignment.BottomEnd)
                                        .padding(16.dp),
                                )
                            }
                        }
                    }

                    // 1. PWA Enrollments Tab: Department -> Year -> Month -> Student Enrollment Cards
                    1 -> {
                        val enrDepts = enrollments.map { it.departmentName.ifBlank { "Unassigned" } }.distinct().sorted()
                        val filteredEnr = enrollments.filter { enrDeptFilter == "ALL" || it.departmentName.ifBlank { "Unassigned" } == enrDeptFilter }
                        val deptTree = filteredEnr.groupBy { it.departmentName.ifBlank { "Unassigned" } }.entries.sortedBy { it.key }
                        val collapsedMap = remember { mutableStateMapOf<String, Boolean>() }
                        val enrListState = rememberLazyListState()

                        Box(modifier = Modifier.fillMaxSize()) {
                            LazyColumn(
                                state = enrListState,
                                modifier = Modifier.fillMaxSize(),
                                contentPadding = PaddingValues(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                item {
                                    PageTitleCard(
                                        eyebrow = "ACADEMIC",
                                        title = "Enrollments by department",
                                        subtitle = "Student course enrollments grouped department-wise",
                                        icon = Icons.Outlined.AccountTree,
                                    )
                                    if (enrDepts.size > 1) {
                                        Spacer(modifier = Modifier.height(8.dp))
                                        FilterChipRow(
                                            options = listOf("ALL" to "All Depts (${enrDepts.size})") + enrDepts.map { it to it },
                                            selectedKey = enrDeptFilter,
                                            onSelect = { enrDeptFilter = it },
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(8.dp))
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        StatusBadge("✓ Completed", tone = BadgeTone.SUCCESS)
                                        StatusBadge("● Ongoing", tone = BadgeTone.INFO)
                                        StatusBadge("◷ Planned", tone = BadgeTone.BRAND)
                                        StatusBadge("○ Unassigned", tone = BadgeTone.NEUTRAL)
                                    }
                                }

                                if (deptTree.isEmpty()) {
                                    item { EmptyState(title = "No enrollments found", message = "Enrolled students appear here grouped by department.") }
                                } else {
                                    deptTree.forEach { (deptName, deptEnrs) ->
                                        val yearMap = deptEnrs.groupBy { enr ->
                                            val raw = enr.enrolledOn.trim()
                                            if (raw.length >= 4) raw.take(4) else "Unknown"
                                        }.entries.sortedByDescending { it.key }
                                        val deptKey = "enrdept:$deptName"
                                        val isDeptCollapsed = collapsedMap[deptKey] == true

                                        item(key = deptKey) {
                                            MitCard {
                                                Row(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .clickable { collapsedMap[deptKey] = !isDeptCollapsed },
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically,
                                                ) {
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Text(deptName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                                        Text("${yearMap.size} year${if (yearMap.size == 1) "" else "s"} · ${deptEnrs.size} enrollments", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                                    }
                                                    Icon(if (isDeptCollapsed) Icons.Outlined.KeyboardArrowRight else Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = colors.muted)
                                                }

                                                if (!isDeptCollapsed) {
                                                    Spacer(modifier = Modifier.height(10.dp))
                                                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                                        yearMap.forEachIndexed { yIdx, (year, yearEnrs) ->
                                                            val yearKey = "enryear:$deptName:$year"
                                                            val isYearCollapsed = collapsedMap[yearKey] ?: (yIdx > 0)
                                                            val monthMap = yearEnrs.groupBy { enr ->
                                                                val raw = enr.enrolledOn.trim()
                                                                if (raw.length >= 7) raw.take(7) else "Unknown"
                                                            }.entries.sortedByDescending { it.key }

                                                            Surface(
                                                                color = colors.surfaceAlt,
                                                                shape = RoundedCornerShape(10.dp),
                                                                border = BorderStroke(1.dp, colors.line),
                                                                modifier = Modifier.fillMaxWidth(),
                                                            ) {
                                                                Column(modifier = Modifier.padding(10.dp)) {
                                                                    Row(
                                                                        modifier = Modifier
                                                                            .fillMaxWidth()
                                                                            .clickable { collapsedMap[yearKey] = !isYearCollapsed },
                                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                                        verticalAlignment = Alignment.CenterVertically,
                                                                    ) {
                                                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                                                            StatusBadge(year, tone = BadgeTone.BRAND)
                                                                            Text("${yearEnrs.size} student${if (yearEnrs.size == 1) "" else "s"}", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                                                                        }
                                                                        Icon(if (isYearCollapsed) Icons.Outlined.KeyboardArrowRight else Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = colors.muted)
                                                                    }

                                                                    if (!isYearCollapsed) {
                                                                        Spacer(modifier = Modifier.height(8.dp))
                                                                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                                            monthMap.forEachIndexed { mIdx, (monthKey, monthEnrs) ->
                                                                                val mKey = "enrmon:$deptName:$year:$monthKey"
                                                                                val isMonthCollapsed = collapsedMap[mKey] ?: (yIdx > 0 || mIdx > 0)
                                                                                Column {
                                                                                    Row(
                                                                                        modifier = Modifier
                                                                                            .fillMaxWidth()
                                                                                            .clip(RoundedCornerShape(8.dp))
                                                                                            .clickable { collapsedMap[mKey] = !isMonthCollapsed }
                                                                                            .padding(vertical = 4.dp),
                                                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                                                        verticalAlignment = Alignment.CenterVertically,
                                                                                    ) {
                                                                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                                                                            Text(formatMonthTitle(monthKey), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                                                            StatusBadge("${monthEnrs.size}", tone = BadgeTone.INFO)
                                                                                        }
                                                                                        Icon(if (isMonthCollapsed) Icons.Outlined.KeyboardArrowRight else Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = colors.muted, modifier = Modifier.size(18.dp))
                                                                                    }

                                                                                    if (!isMonthCollapsed) {
                                                                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 4.dp)) {
                                                                                            monthEnrs.sortedByDescending { it.enrolledOn }.forEach { enr ->
                                                                                                val discAmt = enr.feeSummary?.discountAmount?.toDoubleOrNull() ?: 0.0
                                                                                                Surface(
                                                                                                    onClick = { selectedEnrollmentDetail = enr },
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
                                                                                                                Text(enr.studentName.ifBlank { "Student #${enr.student}" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = colors.ink)
                                                                                                                val metaLine = buildString {
                                                                                                                    append("${enr.courseName} · ${enr.packageName.ifBlank { enr.selectionType }}")
                                                                                                                    val feeVal = enr.feeSummary?.totalFee ?: enr.agreedFee
                                                                                                                    if (!feeVal.isNullOrBlank()) append(" · Fee ${formatInr(feeVal)}")
                                                                                                                    if (discAmt > 0.0) append(" (Saved ${formatInr(discAmt)})")
                                                                                                                }
                                                                                                                Text(metaLine, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                                                                                            }
                                                                                                            StatusBadge(text = enr.status)
                                                                                                        }
                                                                                                        if (enr.modules.isNotEmpty()) {
                                                                                                            Spacer(modifier = Modifier.height(6.dp))
                                                                                                            FlowRow(
                                                                                                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                                                                                                                verticalArrangement = Arrangement.spacedBy(5.dp),
                                                                                                            ) {
                                                                                                                enr.modules.forEach { m ->
                                                                                                                    val (iconPrefix, tone) = when (m.batchStatus?.uppercase()) {
                                                                                                                        "COMPLETED" -> "✓ " to BadgeTone.SUCCESS
                                                                                                                        "ACTIVE" -> "● " to BadgeTone.INFO
                                                                                                                        "PLANNED" -> "◷ " to BadgeTone.BRAND
                                                                                                                        else -> "○ " to BadgeTone.NEUTRAL
                                                                                                                    }
                                                                                                                    StatusBadge(text = "$iconPrefix${m.moduleName}", tone = tone)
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
                                    }
                                }
                            }
                            ScrollToTopFab(
                                listState = enrListState,
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .padding(16.dp),
                            )
                        }
                    }

                    // 2. PWA Enquiries Tab: Pre-admission enquiries & leads
                    2 -> {
                        val eq = enquirySearch.trim().lowercase()
                        val filteredEnq = enquiries.filter { e ->
                            (enquiryStatusFilter == "ALL" || e.status == enquiryStatusFilter) &&
                                (eq.isEmpty() || e.name.lowercase().contains(eq) || e.phone.contains(eq) || e.email.lowercase().contains(eq) || (e.courseName ?: "").lowercase().contains(eq) || e.notes.lowercase().contains(eq))
                        }

                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "COUNSELING PIPELINE",
                                    title = "Pre-admission enquiries & leads",
                                    subtitle = "Track counselling leads, schedule follow-ups, and admit into student records",
                                    icon = Icons.Outlined.ContactPhone,
                                    actionLabel = "Add enquiry",
                                    onAction = { editingEnquiry = null; showEnquiryModal = true },
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                MitSearchField(enquirySearch, { enquirySearch = it }, "Search lead name, phone, course...")
                                Spacer(modifier = Modifier.height(8.dp))
                                FilterChipRow(
                                    options = listOf(
                                        "ALL" to "All (${enquiries.size})",
                                        "NEW" to "New (${enquiries.count { it.status == "NEW" }})",
                                        "CONTACTED" to "Contacted (${enquiries.count { it.status == "CONTACTED" }})",
                                        "DEMO_SCHEDULED" to "Demo (${enquiries.count { it.status == "DEMO_SCHEDULED" }})",
                                        "FOLLOW_UP" to "Follow Up (${enquiries.count { it.status == "FOLLOW_UP" }})",
                                        "CONVERTED" to "Converted (${enquiries.count { it.status == "CONVERTED" }})",
                                        "CLOSED" to "Closed (${enquiries.count { it.status == "CLOSED" }})",
                                    ),
                                    selectedKey = enquiryStatusFilter,
                                    onSelect = { enquiryStatusFilter = it },
                                )
                            }
                            if (filteredEnq.isEmpty()) {
                                item {
                                    EmptyState(
                                        icon = Icons.Outlined.ContactPhone,
                                        title = "No enquiries matching filter",
                                        message = "Tap Add enquiry to capture walk-in, phone, or online leads.",
                                    )
                                }
                            } else {
                                items(filteredEnq, key = { it.id }) { enq ->
                                    MitCard {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(enq.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                                                Text(
                                                    "${enq.courseName ?: enq.departmentName ?: "General enquiry"} · ${enq.source.ifBlank { "Walk-in" }}",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = colors.muted,
                                                )
                                            }
                                            StatusBadge(text = enq.status)
                                        }
                                        Spacer(modifier = Modifier.height(6.dp))
                                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            if (enq.phone.isNotBlank()) Text("Phone: ${enq.phone}", style = MaterialTheme.typography.bodySmall, color = colors.ink)
                                            if (enq.email.isNotBlank()) Text("Email: ${enq.email}", style = MaterialTheme.typography.bodySmall, color = colors.ink)
                                            if (!enq.followUpDate.isNullOrBlank()) Text("Follow up: ${enq.followUpDate}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = colors.brand)
                                        }
                                        if (enq.notes.isNotBlank()) {
                                            Spacer(modifier = Modifier.height(6.dp))
                                            Surface(
                                                color = colors.surfaceAlt,
                                                shape = RoundedCornerShape(8.dp),
                                                border = BorderStroke(1.dp, colors.line),
                                                modifier = Modifier.fillMaxWidth(),
                                            ) {
                                                Text(enq.notes, style = MaterialTheme.typography.bodySmall, color = colors.ink, modifier = Modifier.padding(8.dp))
                                            }
                                        }
                                        Spacer(modifier = Modifier.height(10.dp))
                                        FlowRow(
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            if (enq.status != "CONVERTED") {
                                                Button(
                                                    onClick = {
                                                        prefillEnquiryForAdmission = enq
                                                        showAdmissionWizard = true
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 2.dp),
                                                    modifier = Modifier.height(32.dp),
                                                    shape = MaterialTheme.shapes.small,
                                                ) {
                                                    Icon(Icons.Outlined.PersonAdd, contentDescription = null, modifier = Modifier.size(14.dp))
                                                    Spacer(modifier = Modifier.width(5.dp))
                                                    Text("Admit student", style = MaterialTheme.typography.labelSmall)
                                                }
                                            }
                                            OutlinedButton(
                                                onClick = { editingEnquiry = enq; showEnquiryModal = true },
                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                modifier = Modifier.height(32.dp),
                                                shape = MaterialTheme.shapes.small,
                                            ) {
                                                Icon(Icons.Outlined.Edit, contentDescription = null, modifier = Modifier.size(14.dp))
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text("Edit", style = MaterialTheme.typography.labelSmall)
                                            }
                                            OutlinedButton(
                                                onClick = { deleteEnquiryTarget = enq },
                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                modifier = Modifier.height(32.dp),
                                                shape = MaterialTheme.shapes.small,
                                                colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.danger),
                                                border = BorderStroke(1.dp, colors.danger.copy(alpha = 0.5f)),
                                            ) {
                                                Icon(Icons.Outlined.Delete, contentDescription = null, modifier = Modifier.size(14.dp))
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

    selectedEnrollmentDetail?.let { enr ->
        MitModalSheet(
            onDismissRequest = { selectedEnrollmentDetail = null },
            title = {
                Column {
                    EyebrowText("ENROLLMENT DETAILS")
                    Text(enr.studentName.ifBlank { "Student #${enr.student}" })
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    DetailRow("Course", enr.courseName)
                    DetailRow("Package", enr.packageName.ifBlank { enr.selectionType })
                    DetailRow("Department", enr.departmentName)
                    DetailRow("Enrolled On", enr.enrolledOn)
                    DetailRow("Status", enr.status)
                    enr.feeSummary?.let { f ->
                        HorizontalDivider()
                        DetailRow("Total Fee", formatInr(f.totalFee))
                        DetailRow("Paid", formatInr(f.totalPaid))
                        DetailRow("Balance", formatInr(f.balance))
                    }
                    if (enr.modules.isNotEmpty()) {
                        HorizontalDivider()
                        Text("Modules (${enr.modules.size})", style = MaterialTheme.typography.titleSmall)
                        enr.modules.forEach { m ->
                            Text("• ${m.moduleName}" + (m.batchName?.let { " → $it (${m.batchStatus ?: ""})" } ?: " · Unassigned"), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    if (canManage) {
                        HorizontalDivider()
                        Text("Update Status", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                        FilterChipRow(
                            options = listOf("ACTIVE" to "Active", "PAUSED" to "Paused", "COMPLETED" to "Completed", "CANCELLED" to "Cancelled"),
                            selectedKey = enr.status,
                            onSelect = { nextStatus ->
                                if (nextStatus != enr.status) {
                                    scope.launch {
                                        runCatching {
                                            container.api.updateEnrollment(enr.id, buildJsonObject { put("status", nextStatus) })
                                            selectedEnrollmentDetail = null
                                            feedback = "Enrollment marked $nextStatus."
                                            loadAll(true)
                                        }
                                    }
                                }
                            },
                        )
                    }
                }
            },
            confirmButton = { TextButton(onClick = { selectedEnrollmentDetail = null }) { Text("Close") } },
        )
    }

    if (showBulkArchiveConfirm) {
        ConfirmActionDialog(
            title = "Archive Selected Students",
            message = "Archive ${selectedIds.size} selected student profiles? They will be moved to Archived.",
            confirmLabel = "Archive All",
            onDismiss = { showBulkArchiveConfirm = false },
            onConfirm = {
                scope.launch {
                    try {
                        selectedIds.forEach { id -> container.api.archiveStudent(id) }
                        feedback = "Archived ${selectedIds.size} students."
                        selectedIds = emptySet()
                        showBulkArchiveConfirm = false
                        loadAll(true)
                    } catch (t: Throwable) {
                        showBulkArchiveConfirm = false
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    selectedStudent?.let { st ->
        StudentDetailDialog(
            container = container,
            student = st,
            studentEnrollments = enrollments.filter { it.student == st.id },
            canManage = canManage,
            onDismiss = { selectedStudent = null },
            onEditStudent = { selectedStudent = null; editingStudent = st },
            onEnrollCourse = { selectedStudent = null; enrollTargetStudent = st },
            onCredentialsIssued = { creds ->
                issuedCreds = creds
                onRecordCredential(creds.person, "STUDENT", creds.username, creds.password)
            },
            onArchiveOrRestore = { archive ->
                scope.launch {
                    try {
                        if (archive) container.api.archiveStudent(st.id)
                        else container.api.restoreStudent(st.id)
                        selectedStudent = null
                        feedback = if (archive) "Archived ${st.name}." else "Restored ${st.name}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    editingStudent?.let { st ->
        EditStudentDialog(
            student = st,
            departments = departments,
            onDismiss = { editingStudent = null },
            onSave = { body, onErr ->
                scope.launch {
                    try {
                        container.api.updateStudent(st.id, body)
                        editingStudent = null
                        feedback = "Updated ${st.name}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        onErr(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }

    enrollTargetStudent?.let { st ->
        AddEnrollmentDialog(
            container = container,
            student = st,
            courses = courses,
            packages = packages,
            modules = modules,
            onDismiss = { enrollTargetStudent = null },
            onCompleted = {
                enrollTargetStudent = null
                feedback = "Enrolled ${st.name} in new course."
                loadAll(true)
            },
        )
    }

    if (showAdmissionWizard) {
        AdmissionWizardDialog(
            container = container,
            departments = departments,
            courses = courses,
            packages = packages,
            modules = modules,
            prefillEnquiry = prefillEnquiryForAdmission,
            onDismiss = { showAdmissionWizard = false },
            onCompleted = { createdStudent, rawPassword ->
                showAdmissionWizard = false
                onRecordCredential(createdStudent.name, "STUDENT", createdStudent.admissionNumber, rawPassword)
                val srcEnq = prefillEnquiryForAdmission
                if (srcEnq != null) {
                    scope.launch {
                        runCatching { container.api.convertEnquiry(srcEnq.id, EnquiryConvertRequest(studentId = createdStudent.id)) }
                        loadAll(true)
                    }
                } else {
                    loadAll(true)
                }
                feedback = "Admitted ${createdStudent.name} (#${createdStudent.admissionNumber})."
            },
        )
    }

    if (showEnquiryModal) {
        EnquiryFormDialog(
            existing = editingEnquiry,
            departments = departments,
            courses = courses,
            onDismiss = { showEnquiryModal = false },
            onSave = { body ->
                scope.launch {
                    try {
                        if (editingEnquiry != null) container.api.updateEnquiry(editingEnquiry!!.id, body)
                        else container.api.createEnquiry(body)
                        showEnquiryModal = false
                        feedback = if (editingEnquiry != null) "Updated enquiry." else "Enquiry logged."
                        loadAll(true)
                    } catch (t: Throwable) {
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    deleteEnquiryTarget?.let { enq ->
        ConfirmActionDialog(
            title = "Delete Enquiry",
            message = "Delete admissions enquiry for '${enq.name}'?",
            onDismiss = { deleteEnquiryTarget = null },
            onConfirm = {
                scope.launch {
                    try {
                        container.api.deleteEnquiry(enq.id)
                        deleteEnquiryTarget = null
                        feedback = "Deleted enquiry."
                        loadAll(true)
                    } catch (t: Throwable) {
                        deleteEnquiryTarget = null
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    issuedCreds?.let { creds ->
        MitModalSheet(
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
private fun StudentDetailDialog(
    container: AppContainer,
    student: StudentDto,
    studentEnrollments: List<EnrollmentDto>,
    canManage: Boolean,
    onDismiss: () -> Unit,
    onEditStudent: () -> Unit,
    onEnrollCourse: () -> Unit,
    onCredentialsIssued: (CredentialResetResponse) -> Unit,
    onArchiveOrRestore: (archive: Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val colors = LocalMitColors.current
    var eligibility by remember { mutableStateOf<CertificateEligibilityResponse?>(null) }
    var history by remember { mutableStateOf<List<StatusHistoryDto>>(emptyList()) }
    var err by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(student.id) {
        runCatching { eligibility = container.api.getCertificateEligibility(student.id) }
        runCatching { history = container.api.getStatusHistory(student = student.id).results }
    }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(student.name)
                Text("${student.admissionNumber} · ${student.departmentName}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
            }
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth().heightIn(max = 440.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (err != null) ErrorBanner(message = err.orEmpty())
                DetailRow("Status", student.status)
                DetailRow("Username", student.username ?: student.admissionNumber)
                DetailRow("Mobile", student.mobile)
                DetailRow("Email", student.email)
                DetailRow("Admission Date", student.admissionDate)

                if (studentEnrollments.isNotEmpty()) {
                    HorizontalDivider()
                    Text("Courses (${studentEnrollments.size})", style = MaterialTheme.typography.titleSmall)
                    studentEnrollments.forEach { e ->
                        Text("• ${e.courseName} (${e.status}) · ${e.packageName}", style = MaterialTheme.typography.bodySmall)
                    }
                }

                student.feeSummary?.let { f ->
                    HorizontalDivider()
                    Text("Fee Summary (${f.courseName ?: "Course"})", style = MaterialTheme.typography.titleSmall)
                    DetailRow("Total Fee", formatInr(f.totalFee))
                    DetailRow("Paid", formatInr(f.totalPaid))
                    DetailRow("Balance", formatInr(f.balance))
                }

                eligibility?.enrollments?.takeIf { it.isNotEmpty() }?.let { list ->
                    HorizontalDivider()
                    Text("Certificate Eligibility", style = MaterialTheme.typography.titleSmall)
                    list.forEach { row ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(row.courseName, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                            StatusBadge(text = if (row.eligible) "ELIGIBLE" else "PENDING", tone = if (row.eligible) BadgeTone.SUCCESS else BadgeTone.WARN)
                        }
                        if (row.reasons.isNotEmpty()) Text(row.reasons.joinToString(" · "), style = MaterialTheme.typography.labelSmall, color = colors.muted)
                    }
                }

                if (history.isNotEmpty()) {
                    HorizontalDivider()
                    Text("Status History", style = MaterialTheme.typography.titleSmall)
                    history.take(5).forEach { h ->
                        Text("${h.previousStatus} → ${h.newStatus} (${h.changedAt.take(10)})", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }

                if (canManage) {
                    HorizontalDivider()
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = onEditStudent, modifier = Modifier.weight(1f)) { Text("Edit Profile") }
                        OutlinedButton(onClick = onEnrollCourse, modifier = Modifier.weight(1f)) { Text("+ Enroll") }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    try {
                                        onCredentialsIssued(container.api.resetStudentCredentials(student.id))
                                    } catch (t: Throwable) {
                                        err = ApiErrorParser.parse(t)
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f),
                        ) { Text("Reset Login") }
                        OutlinedButton(
                            onClick = { onArchiveOrRestore(student.status != "ARCHIVED") },
                            modifier = Modifier.weight(1f),
                        ) { Text(if (student.status == "ARCHIVED") "Restore" else "Archive") }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}

@Composable
private fun EditStudentDialog(
    student: StudentDto,
    departments: List<DepartmentDto>,
    onDismiss: () -> Unit,
    onSave: (kotlinx.serialization.json.JsonObject, (String) -> Unit) -> Unit,
) {
    var name by remember { mutableStateOf(student.name) }
    var mobile by remember { mutableStateOf(student.mobile) }
    var email by remember { mutableStateOf(student.email) }
    var status by remember { mutableStateOf(student.status) }
    var deptId by remember { mutableStateOf(student.department ?: departments.firstOrNull()?.id ?: 0) }
    var err by remember { mutableStateOf<String?>(null) }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = { Text("Edit ${student.name}") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (departments.isNotEmpty()) {
                    FilterChipRow(departments.map { "${it.id}" to it.name }, "$deptId") { deptId = it.toIntOrNull() ?: deptId }
                }
                FilterChipRow(listOf("ACTIVE" to "Active", "INACTIVE" to "Inactive"), status) { status = it }
            }
        },
        confirmButton = {
            Button(enabled = name.isNotBlank() && deptId > 0, onClick = {
                onSave(
                    buildJsonObject {
                        put("name", name.trim())
                        put("mobile", mobile.trim())
                        put("email", email.trim())
                        put("department", deptId)
                        put("status", status)
                    },
                ) { e -> err = e }
            }) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun AddEnrollmentDialog(
    container: AppContainer,
    student: StudentDto,
    courses: List<CourseDto>,
    packages: List<CourseModulePackageDto>,
    modules: List<CourseModuleDto>,
    onDismiss: () -> Unit,
    onCompleted: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var courseId by remember { mutableStateOf(courses.firstOrNull()?.id ?: 0) }
    var selectionType by remember { mutableStateOf("FIXED") }
    var selectedPkgId by remember { mutableStateOf<Int?>(null) }
    var selectedModuleIds by remember { mutableStateOf<Set<Int>>(emptySet()) }
    var discountAmount by remember { mutableStateOf("0") }
    var discountReason by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    val coursePackages = remember(courseId, packages) { packages.filter { it.course == courseId || courseId in it.courses } }
    val courseModules = remember(courseId, modules) { modules.filter { it.course == courseId } }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = { Text("Enroll ${student.name}") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                FilterChipRow(courses.map { "${it.id}" to "${it.name} (${formatInr(it.standardFee)})" }, "$courseId") {
                    courseId = it.toIntOrNull() ?: courseId
                    selectedPkgId = null
                    selectedModuleIds = emptySet()
                }
                FilterChipRow(listOf("FIXED" to "Fixed Package", "CUSTOM" to "Custom Modules"), selectionType) { selectionType = it }
                if (selectionType == "FIXED" && coursePackages.isNotEmpty()) {
                    FilterChipRow(
                        options = listOf("ALL" to "All Modules") + coursePackages.map { "${it.id}" to "${it.name} (${formatInr(it.effectiveFee)})" },
                        selectedKey = selectedPkgId?.toString() ?: "ALL",
                        onSelect = { selectedPkgId = if (it == "ALL") null else it.toIntOrNull() },
                    )
                } else if (selectionType == "CUSTOM") {
                    courseModules.forEach { m ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = m.id in selectedModuleIds, onCheckedChange = { c ->
                                selectedModuleIds = if (c) selectedModuleIds + m.id else selectedModuleIds - m.id
                            })
                            Text(m.name, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                OutlinedTextField(value = discountAmount, onValueChange = { discountAmount = it }, label = { Text("Discount Amount") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = discountReason, onValueChange = { discountReason = it }, label = { Text("Discount Reason") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = !busy && courseId > 0, onClick = {
                busy = true
                err = null
                scope.launch {
                    try {
                        container.api.createEnrollment(
                            buildJsonObject {
                                put("student", student.id)
                                put("course", courseId)
                                put("selection_type", selectionType)
                                put("enrolled_on", LocalDate.now().toString())
                                if (selectionType == "FIXED" && selectedPkgId != null) put("package", selectedPkgId!!)
                                if (selectionType == "CUSTOM" && selectedModuleIds.isNotEmpty()) put("module_ids", JsonArray(selectedModuleIds.map { JsonPrimitive(it) }))
                                val disc = discountAmount.toDoubleOrNull() ?: 0.0
                                if (disc > 0) {
                                    put("discount_amount", discountAmount.trim())
                                    put("discount_reason", discountReason.trim())
                                }
                            },
                        )
                        onCompleted()
                    } catch (t: Throwable) {
                        err = ApiErrorParser.parse(t)
                        busy = false
                    }
                }
            }) { Text(if (busy) "Enrolling..." else "Confirm Enrollment") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun AdmissionWizardDialog(
    container: AppContainer,
    departments: List<DepartmentDto>,
    courses: List<CourseDto>,
    packages: List<CourseModulePackageDto>,
    modules: List<CourseModuleDto>,
    prefillEnquiry: EnquiryDto?,
    onDismiss: () -> Unit,
    onCompleted: (StudentDto, String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var step by remember { mutableIntStateOf(0) }
    var admissionNumber by remember { mutableStateOf("") }
    var name by remember { mutableStateOf(prefillEnquiry?.name ?: "") }
    var mobile by remember { mutableStateOf(prefillEnquiry?.phone ?: "") }
    var email by remember { mutableStateOf(prefillEnquiry?.email ?: "") }
    var deptId by remember { mutableStateOf(prefillEnquiry?.department ?: departments.firstOrNull()?.id ?: 0) }
    var password by remember { mutableStateOf("Student@123") }

    var courseId by remember { mutableStateOf(prefillEnquiry?.course ?: courses.firstOrNull()?.id ?: 0) }
    var selectionType by remember { mutableStateOf("FIXED") }
    var selectedPkgId by remember { mutableStateOf<Int?>(null) }
    var selectedModuleIds by remember { mutableStateOf<Set<Int>>(emptySet()) }

    var discountAmount by remember { mutableStateOf("0") }
    var discountReason by remember { mutableStateOf("") }
    var initialPayment by remember { mutableStateOf("") }
    var paymentMethod by remember { mutableStateOf("CASH") }

    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }

    val coursePackages = remember(courseId, packages) { packages.filter { it.course == courseId || courseId in it.courses } }
    val courseModules = remember(courseId, modules) { modules.filter { it.course == courseId } }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text("Student Admission")
                Text("Step ${step + 1} of 3", style = MaterialTheme.typography.bodySmall)
            }
        },
        text = {
            Column(modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(message = err.orEmpty())
                when (step) {
                    0 -> {
                        OutlinedTextField(value = admissionNumber, onValueChange = { admissionNumber = it }, label = { Text("Admission Number *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Initial Login Password (min 8) *") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                        PasswordStrengthChecklist(password = password)
                        if (departments.isNotEmpty()) {
                            Text("Department", style = MaterialTheme.typography.labelMedium)
                            FilterChipRow(departments.map { "${it.id}" to it.name }, "$deptId") { deptId = it.toIntOrNull() ?: deptId }
                        }
                    }
                    1 -> {
                        Text("Select Course", style = MaterialTheme.typography.labelMedium)
                        FilterChipRow(courses.map { "${it.id}" to "${it.name} (${formatInr(it.standardFee)})" }, "$courseId") {
                            courseId = it.toIntOrNull() ?: courseId
                            selectedPkgId = null
                            selectedModuleIds = emptySet()
                        }
                        FilterChipRow(listOf("FIXED" to "Fixed Package", "CUSTOM" to "Custom Modules"), selectionType) { selectionType = it }
                        if (selectionType == "FIXED" && coursePackages.isNotEmpty()) {
                            FilterChipRow(
                                options = listOf("ALL" to "All Modules") + coursePackages.map { "${it.id}" to "${it.name} (${formatInr(it.effectiveFee)})" },
                                selectedKey = selectedPkgId?.toString() ?: "ALL",
                                onSelect = { selectedPkgId = if (it == "ALL") null else it.toIntOrNull() },
                            )
                        } else if (selectionType == "CUSTOM") {
                            courseModules.forEach { m ->
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(checked = m.id in selectedModuleIds, onCheckedChange = { c ->
                                        selectedModuleIds = if (c) selectedModuleIds + m.id else selectedModuleIds - m.id
                                    })
                                    Text(m.name, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                    2 -> {
                        val baseFee = courseCoursesFee(courseId, selectionType, selectedPkgId, courses, packages)
                        Text("Course Base Fee: ${formatInr(baseFee)}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        OutlinedTextField(value = discountAmount, onValueChange = { discountAmount = it }, label = { Text("Discount Amount") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = discountReason, onValueChange = { discountReason = it }, label = { Text("Discount Reason (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = initialPayment, onValueChange = { initialPayment = it }, label = { Text("Initial Payment (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        FilterChipRow(listOf("CASH" to "Cash", "BANK" to "Bank", "CARD" to "Card", "OTHER" to "Other"), paymentMethod) { paymentMethod = it }
                    }
                }
            }
        },
        confirmButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (step > 0) TextButton(onClick = { step-- }) { Text("Back") }
                if (step < 2) {
                    Button(enabled = (step != 0 || (admissionNumber.isNotBlank() && name.isNotBlank() && password.length >= 8 && deptId > 0)), onClick = { step++ }) { Text("Next") }
                } else {
                    Button(enabled = !busy, onClick = {
                        busy = true
                        err = null
                        scope.launch {
                            try {
                                val body = buildJsonObject {
                                    put("admission_number", admissionNumber.trim())
                                    put("name", name.trim())
                                    put("department", deptId)
                                    put("mobile", mobile.trim())
                                    put("email", email.trim())
                                    put("admission_date", LocalDate.now().toString())
                                    put("account_username", admissionNumber.trim())
                                    put("account_password", password)
                                    if (courseId > 0) {
                                        put("course", courseId)
                                        put("selection_type", selectionType)
                                        if (selectionType == "FIXED" && selectedPkgId != null) put("package", selectedPkgId!!)
                                        if (selectionType == "CUSTOM" && selectedModuleIds.isNotEmpty()) put("module_ids", JsonArray(selectedModuleIds.map { JsonPrimitive(it) }))
                                    }
                                    val disc = discountAmount.toDoubleOrNull() ?: 0.0
                                    if (disc > 0) { put("discount_amount", discountAmount.trim()); put("discount_reason", discountReason.trim()) }
                                    val pay = initialPayment.toDoubleOrNull()
                                    if (pay != null && pay > 0) { put("payment_amount", initialPayment.trim()); put("payment_method", paymentMethod) }
                                }
                                onCompleted(container.api.createStudent(body), password)
                            } catch (t: Throwable) {
                                err = ApiErrorParser.parse(t)
                                busy = false
                            }
                        }
                    }) { Text(if (busy) "Admitting..." else "Admit Student") }
                }
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

private fun courseCoursesFee(
    courseId: Int,
    selectionType: String,
    pkgId: Int?,
    courses: List<CourseDto>,
    packages: List<CourseModulePackageDto>,
): Double {
    if (selectionType == "FIXED" && pkgId != null) {
        val pkg = packages.firstOrNull { it.id == pkgId }
        if (pkg != null) return pkg.effectiveFee.toDoubleOrNull() ?: 0.0
    }
    return courses.firstOrNull { it.id == courseId }?.standardFee?.toDoubleOrNull() ?: 0.0
}

@Composable
private fun EnquiryFormDialog(
    existing: EnquiryDto?,
    departments: List<DepartmentDto>,
    courses: List<CourseDto>,
    onDismiss: () -> Unit,
    onSave: (kotlinx.serialization.json.JsonObject) -> Unit,
) {
    var name by remember { mutableStateOf(existing?.name ?: "") }
    var phone by remember { mutableStateOf(existing?.phone ?: "") }
    var email by remember { mutableStateOf(existing?.email ?: "") }
    var source by remember { mutableStateOf(existing?.source ?: "Walk-in") }
    var status by remember { mutableStateOf(existing?.status ?: "NEW") }
    var followUpDate by remember { mutableStateOf(existing?.followUpDate ?: "") }
    var notes by remember { mutableStateOf(existing?.notes ?: "") }
    var deptId by remember { mutableStateOf<Int?>(existing?.department) }
    var courseId by remember { mutableStateOf<Int?>(existing?.course) }

    val deptCourses = remember(deptId, courses) {
        if (deptId == null) courses else courses.filter { it.department == deptId }
    }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Column {
                EyebrowText("COUNSELING PIPELINE")
                Text(if (existing == null) "New student enquiry" else "Edit enquiry")
            }
        },
        text = {
            Column(modifier = Modifier.fillMaxWidth().heightIn(max = 440.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Prospect name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.weight(1f))
                }
                if (departments.isNotEmpty()) {
                    Text("Department", style = MaterialTheme.typography.labelMedium)
                    FilterChipRow(
                        options = listOf("ANY" to "Any dept") + departments.map { "${it.id}" to it.name },
                        selectedKey = deptId?.toString() ?: "ANY",
                        onSelect = { deptId = if (it == "ANY") null else it.toIntOrNull(); courseId = null },
                    )
                }
                if (deptCourses.isNotEmpty()) {
                    Text("Interested course", style = MaterialTheme.typography.labelMedium)
                    FilterChipRow(
                        options = listOf("UNDECIDED" to "Undecided") + deptCourses.map { "${it.id}" to it.name },
                        selectedKey = courseId?.toString() ?: "UNDECIDED",
                        onSelect = { courseId = if (it == "UNDECIDED") null else it.toIntOrNull() },
                    )
                }
                Text("Source", style = MaterialTheme.typography.labelMedium)
                FilterChipRow(
                    options = listOf("Walk-in", "Phone Call", "Website", "Social Media", "Referral").map { it to it },
                    selectedKey = source,
                    onSelect = { source = it },
                )
                Text("Stage", style = MaterialTheme.typography.labelMedium)
                FilterChipRow(
                    options = listOf("NEW" to "New", "CONTACTED" to "Contacted", "DEMO_SCHEDULED" to "Demo", "FOLLOW_UP" to "Follow Up", "CONVERTED" to "Converted", "CLOSED" to "Closed"),
                    selectedKey = status,
                    onSelect = { status = it },
                )
                OutlinedTextField(value = followUpDate, onValueChange = { followUpDate = it }, label = { Text("Follow-up date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = notes, onValueChange = { notes = it }, label = { Text("Counselor notes") }, minLines = 2, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = name.isNotBlank(), onClick = {
                val resolvedDept = deptId ?: courses.firstOrNull { it.id == courseId }?.department
                onSave(
                    buildJsonObject {
                        put("name", name.trim())
                        put("phone", phone.trim())
                        put("email", email.trim())
                        put("source", source.trim())
                        put("status", status)
                        if (followUpDate.isNotBlank()) put("follow_up_date", followUpDate.trim())
                        put("notes", notes.trim())
                        if (resolvedDept != null) put("department", resolvedDept)
                        if (courseId != null) put("course", courseId!!)
                    },
                )
            }) { Text("Save enquiry") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
