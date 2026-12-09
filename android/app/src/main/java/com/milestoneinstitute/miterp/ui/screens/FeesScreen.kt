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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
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
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private val IST_ZONE: ZoneId = ZoneId.of("Asia/Kolkata")
private val DATE_LABEL_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("EEE, dd MMM yyyy", Locale.ENGLISH)
private val TIME_LABEL_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("hh:mm a", Locale.ENGLISH)

private val DISCOUNT_OCCASIONS = listOf(
    "Merit Scholarship",
    "Festival Offer",
    "Early Bird",
    "Sibling Discount",
    "Financial Aid",
    "Loyalty Discount",
)

private data class StudentFeeGroup(
    val key: String,
    val studentId: Int?,
    val name: String,
    val admissionNumber: String,
    val departmentName: String,
    val courses: List<FeeRecordDto>,
    val totalFee: Double,
    val totalPaid: Double,
    val balance: Double,
)

private data class DeptFeeGroup(
    val name: String,
    val students: List<StudentFeeGroup>,
    val courseCount: Int,
    val totalFee: Double,
    val totalPaid: Double,
    val balance: Double,
)

private data class TxRowUi(
    val payment: PaymentDto,
    val dateKey: String,
    val dateLabel: String,
    val timeLabel: String,
)

private data class TxDateGroup(
    val dateKey: String,
    val dateLabel: String,
    val rows: List<TxRowUi>,
    val subtotal: Double,
)

private data class MethodMeta(
    val label: String,
    val icon: ImageVector,
    val tone: BadgeTone,
)

private fun methodMeta(method: String): MethodMeta = when (method.uppercase()) {
    "CASH" -> MethodMeta("Cash", Icons.Outlined.Payments, BadgeTone.SUCCESS)
    "BANK" -> MethodMeta("Bank transfer", Icons.Outlined.AccountBalance, BadgeTone.INFO)
    "CARD" -> MethodMeta("Card", Icons.Outlined.CreditCard, BadgeTone.BRAND)
    else -> MethodMeta(
        method.ifBlank { "Other" }.lowercase().replaceFirstChar { it.uppercaseChar() },
        Icons.Outlined.AccountBalanceWallet,
        BadgeTone.NEUTRAL,
    )
}

private fun parseIstDateTime(raw: String?): Pair<String, String> {
    if (raw.isNullOrBlank()) return "" to ""
    val trimmed = raw.trim()
    val zoned = runCatching { Instant.parse(trimmed).atZone(IST_ZONE) }.getOrNull()
        ?: runCatching { OffsetDateTime.parse(trimmed).atZoneSameInstant(IST_ZONE) }.getOrNull()
        ?: runCatching { LocalDateTime.parse(trimmed.take(19)).atZone(IST_ZONE) }.getOrNull()
    if (zoned != null) {
        return zoned.toLocalDate().toString() to zoned.format(TIME_LABEL_FMT)
    }
    val dateOnly = runCatching { LocalDate.parse(trimmed.take(10)).toString() }.getOrElse { "" }
    return dateOnly to ""
}

private fun formatDateHeader(isoDate: String): String {
    if (isoDate.isBlank() || isoDate == "Unknown") return "Unknown date"
    return runCatching { LocalDate.parse(isoDate.take(10)).format(DATE_LABEL_FMT) }.getOrElse { isoDate }
}

private fun matchesDateMode(dates: List<String>, mode: String, specificDate: String): Boolean {
    if (mode == "ALL") return true
    if (dates.isEmpty()) return false
    val today = LocalDate.now(IST_ZONE)
    return when (mode) {
        "TODAY" -> dates.any { it == today.toString() }
        "MONTH" -> {
            val prefix = today.toString().take(7)
            dates.any { it.startsWith(prefix) }
        }
        "LAST30" -> {
            val cutoff = today.minusDays(30)
            dates.any { d ->
                runCatching { !LocalDate.parse(d).isBefore(cutoff) }.getOrDefault(false)
            }
        }
        "DATE" -> specificDate.isNotBlank() && dates.any { it == specificDate }
        else -> true
    }
}

private fun groupPaymentsByDate(list: List<PaymentDto>): List<TxDateGroup> {
    val grouped = linkedMapOf<String, MutableList<TxRowUi>>()
    list.forEach { p ->
        val (dIso, tLabel) = parseIstDateTime(p.paidAt)
        val key = dIso.ifBlank { "Unknown" }
        val row = TxRowUi(
            payment = p,
            dateKey = key,
            dateLabel = formatDateHeader(key),
            timeLabel = tLabel,
        )
        grouped.getOrPut(key) { mutableListOf() }.add(row)
    }
    return grouped.entries
        .sortedByDescending { it.key }
        .map { (key, rows) ->
            val sortedRows = rows.sortedByDescending { it.payment.paidAt }
            val subtotal = sortedRows.filter { it.payment.reversedAt == null }
                .sumOf { it.payment.amount.toDoubleOrNull() ?: 0.0 }
            TxDateGroup(
                dateKey = key,
                dateLabel = rows.firstOrNull()?.dateLabel ?: formatDateHeader(key),
                rows = sortedRows,
                subtotal = subtotal,
            )
        }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FeesScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canManage = role in setOf("ADMIN", "STAFF")

    var activeTab by remember { mutableIntStateOf(0) } // 0=By student, 1=All transactions
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var feeRecords by remember { mutableStateOf<List<FeeRecordDto>>(emptyList()) }
    var payments by remember { mutableStateOf<List<PaymentDto>>(emptyList()) }
    var enrollments by remember { mutableStateOf<List<EnrollmentDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }

    // Shared PWA scope filters
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var methodFilter by remember { mutableStateOf("ALL") }
    var sortBy by remember { mutableStateOf("name") } // name | balance | paid | recent
    var deptFilter by remember { mutableStateOf("ALL") }
    var facultyFilter by remember { mutableStateOf("ALL") }
    var batchFilter by remember { mutableStateOf("ALL") }
    var moduleFilter by remember { mutableStateOf("ALL") }
    var dateMode by remember { mutableStateOf("ALL") } // ALL | TODAY | MONTH | LAST30 | DATE
    var specificDate by remember { mutableStateOf("") }

    // Expand / collapse UI state matching PWA FeesView
    val collapsedDepts = remember { mutableStateMapOf<String, Boolean>() }
    var selectedStudentKey by remember { mutableStateOf<String?>(null) }
    val expandedFeePayments = remember { mutableStateMapOf<Int, Boolean>() }

    // Sheet & dialog targets
    var showFilterSheet by remember { mutableStateOf(false) }
    var showDateSheet by remember { mutableStateOf(false) }
    var detailStudentTarget by remember { mutableStateOf<StudentFeeGroup?>(null) }
    var payTargetFee by remember { mutableStateOf<FeeRecordDto?>(null) }
    var showPickFeePayModal by remember { mutableStateOf(false) }
    var editTargetFee by remember { mutableStateOf<FeeRecordDto?>(null) }
    var editPaymentTarget by remember { mutableStateOf<PaymentDto?>(null) }
    var reverseTargetPayment by remember { mutableStateOf<PaymentDto?>(null) }
    var deletePaymentTarget by remember { mutableStateOf<PaymentDto?>(null) }

    fun loadAll(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val fDef = async { container.api.getFeeRecords(pageSize = 300).results }
                    val pDef = async { container.api.getPayments(pageSize = 300).results }
                    val eDef = async { runCatching { container.api.getEnrollments(pageSize = 300).results }.getOrDefault(emptyList()) }
                    val bDef = async { runCatching { container.api.getBatches(pageSize = 200).results }.getOrDefault(emptyList()) }
                    feeRecords = fDef.await()
                    payments = pDef.await()
                    enrollments = eDef.await()
                    batches = bDef.await()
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

    // Build scope lookup maps matching PWA buildFeeFilterContext
    val enrollmentById = remember(enrollments) { enrollments.associateBy { it.id } }
    val feeById = remember(feeRecords) { feeRecords.associateBy { it.id } }
    val batchById = remember(batches) { batches.associateBy { it.id } }
    val paymentById = remember(payments) { payments.associateBy { it.id } }

    fun scopeForFee(fee: FeeRecordDto): Triple<Set<String>, Set<String>, Set<String>> {
        val enr = enrollmentById[fee.enrollment]
        val batchNames = mutableSetOf<String>()
        val moduleNames = mutableSetOf<String>()
        val facultyNames = mutableSetOf<String>()
        enr?.modules?.forEach { m ->
            if (m.moduleName.isNotBlank()) moduleNames.add(m.moduleName.trim())
            if (!m.batchName.isNullOrBlank()) batchNames.add(m.batchName.trim())
            val b = m.batch?.let { batchById[it] }
            b?.facultyNames?.forEach { f -> if (f.isNotBlank()) facultyNames.add(f.trim()) }
        }
        return Triple(batchNames, moduleNames, facultyNames)
    }

    val allDepartments = remember(feeRecords) {
        feeRecords.map { it.departmentName.ifBlank { "Unassigned" } }.distinct().sorted()
    }
    val allBatches = remember(feeRecords, enrollmentById) {
        feeRecords.flatMap { scopeForFee(it).first }.distinct().sorted()
    }
    val allModules = remember(feeRecords, enrollmentById) {
        feeRecords.flatMap { scopeForFee(it).second }.distinct().sorted()
    }
    val allFaculties = remember(feeRecords, enrollmentById, batchById) {
        feeRecords.flatMap { scopeForFee(it).third }.distinct().sorted()
    }

    val scopeFilterCount = listOf(deptFilter, facultyFilter, batchFilter, moduleFilter).count { it != "ALL" }
    val hasAnyFilter = searchQuery.isNotBlank() ||
        scopeFilterCount > 0 ||
        dateMode != "ALL" ||
        (activeTab == 0 && statusFilter != "ALL") ||
        (activeTab == 1 && methodFilter != "ALL") ||
        sortBy != "name"

    fun resetFilters() {
        searchQuery = ""
        statusFilter = "ALL"
        methodFilter = "ALL"
        sortBy = "name"
        deptFilter = "ALL"
        facultyFilter = "ALL"
        batchFilter = "ALL"
        moduleFilter = "ALL"
        dateMode = "ALL"
        specificDate = ""
    }

    fun getFeeDates(fee: FeeRecordDto): List<String> {
        val out = mutableSetOf<String>()
        fee.payments.forEach { p ->
            val (d, _) = parseIstDateTime(p.paidAt)
            if (d.isNotBlank()) out.add(d)
        }
        fee.dueDate?.takeIf { it.isNotBlank() }?.let { out.add(it.take(10)) }
        enrollmentById[fee.enrollment]?.enrolledOn?.takeIf { it.isNotBlank() }?.let { out.add(it.take(10)) }
        return out.toList()
    }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = activeTab, containerColor = colors.surface, contentColor = colors.brand) {
            Tab(
                selected = activeTab == 0,
                onClick = { activeTab = 0; if (sortBy == "recent") sortBy = "name" },
                text = { Text("By student (${feeRecords.size})") },
            )
            Tab(
                selected = activeTab == 1,
                onClick = { activeTab = 1; if (sortBy !in setOf("recent", "name", "paid")) sortBy = "recent" },
                text = { Text("All transactions (${payments.size})") },
            )
        }

        if (!feedback.isNullOrBlank()) {
            Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                FeedbackBanner(feedback.orEmpty()) { feedback = null }
            }
        }
        if (errorMsg != null) {
            Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() })
            }
        }

        if (loading && feeRecords.isEmpty() && payments.isEmpty()) {
            LoadingScreen("Loading fee ledger...")
        } else {
            val feeListState = rememberLazyListState()
            val payListState = rememberLazyListState()

            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                if (activeTab == 0) {
                    val q = searchQuery.trim().lowercase()
                    val scopedFees = remember(
                        feeRecords, deptFilter, facultyFilter, batchFilter, moduleFilter, q, dateMode, specificDate,
                    ) {
                        feeRecords.filter { fee ->
                            val dept = fee.departmentName.ifBlank { "Unassigned" }
                            val (bNames, mNames, fNames) = scopeForFee(fee)
                            val matchesScope = (deptFilter == "ALL" || dept == deptFilter) &&
                                (facultyFilter == "ALL" || facultyFilter in fNames) &&
                                (batchFilter == "ALL" || batchFilter in bNames) &&
                                (moduleFilter == "ALL" || moduleFilter in mNames)
                            val matchesSearch = q.isEmpty() ||
                                fee.studentName.lowercase().contains(q) ||
                                fee.admissionNumber.lowercase().contains(q) ||
                                (fee.courseName ?: "").lowercase().contains(q) ||
                                dept.lowercase().contains(q) ||
                                fee.discountReason.lowercase().contains(q)
                            val matchesDate = matchesDateMode(getFeeDates(fee), dateMode, specificDate)
                            matchesScope && matchesSearch && matchesDate
                        }
                    }

                    val overdueCount = remember(scopedFees) { scopedFees.count { it.isOverdue } }
                    val filteredFees = remember(scopedFees, statusFilter) {
                        when (statusFilter) {
                            "ALL" -> scopedFees
                            "OVERDUE" -> scopedFees.filter { it.isOverdue }
                            else -> scopedFees.filter { it.status == statusFilter }
                        }
                    }

                    val totalPayable = remember(filteredFees) { filteredFees.sumOf { it.totalFee.toDoubleOrNull() ?: 0.0 } }
                    val totalCollected = remember(filteredFees) { filteredFees.sumOf { it.totalPaid.toDoubleOrNull() ?: 0.0 } }
                    val totalBalance = remember(filteredFees) { filteredFees.sumOf { it.balance.toDoubleOrNull() ?: 0.0 } }
                    val paidCount = remember(filteredFees) { filteredFees.count { it.status == "PAID" } }
                    val waivedCount = remember(filteredFees) { filteredFees.count { it.status == "WAIVED" } }
                    val openCount = remember(filteredFees) { filteredFees.count { it.status != "PAID" && it.status != "WAIVED" } }

                    val deptGroups = remember(filteredFees, sortBy) {
                        val byDept = linkedMapOf<String, MutableMap<String, MutableList<FeeRecordDto>>>()
                        filteredFees.forEach { fee ->
                            val deptName = fee.departmentName.ifBlank { "Unassigned" }
                            val stuKey = fee.studentId?.let { "id:$it" }
                                ?: "adm:${fee.admissionNumber.ifBlank { fee.studentName.ifBlank { fee.enrollment.toString() } }}"
                            byDept.getOrPut(deptName) { linkedMapOf() }
                                .getOrPut(stuKey) { mutableListOf() }
                                .add(fee)
                        }
                        byDept.entries.map { (deptName, stuMap) ->
                            val students = stuMap.entries.map { (stuKey, coursesRaw) ->
                                val courses = coursesRaw.sortedWith(
                                    compareBy<FeeRecordDto> { it.courseName ?: "" }.thenBy { it.id },
                                )
                                val first = courses.first()
                                StudentFeeGroup(
                                    key = stuKey,
                                    studentId = first.studentId,
                                    name = first.studentName.ifBlank { "Student" },
                                    admissionNumber = first.admissionNumber,
                                    departmentName = deptName,
                                    courses = courses,
                                    totalFee = courses.sumOf { it.totalFee.toDoubleOrNull() ?: 0.0 },
                                    totalPaid = courses.sumOf { it.totalPaid.toDoubleOrNull() ?: 0.0 },
                                    balance = courses.sumOf { it.balance.toDoubleOrNull() ?: 0.0 },
                                )
                            }.let { list ->
                                when (sortBy) {
                                    "balance" -> list.sortedWith(compareByDescending<StudentFeeGroup> { it.balance }.thenBy { it.name })
                                    "paid" -> list.sortedWith(compareByDescending<StudentFeeGroup> { it.totalPaid }.thenBy { it.name })
                                    else -> list.sortedBy { it.name }
                                }
                            }
                            DeptFeeGroup(
                                name = deptName,
                                students = students,
                                courseCount = students.sumOf { it.courses.size },
                                totalFee = students.sumOf { it.totalFee },
                                totalPaid = students.sumOf { it.totalPaid },
                                balance = students.sumOf { it.balance },
                            )
                        }.let { depts ->
                            when (sortBy) {
                                "balance" -> depts.sortedWith(compareByDescending<DeptFeeGroup> { it.balance }.thenBy { it.name })
                                "paid" -> depts.sortedWith(compareByDescending<DeptFeeGroup> { it.totalPaid }.thenBy { it.name })
                                else -> depts.sortedBy { it.name }
                            }
                        }
                    }

                    val availableFeeDates = remember(scopedFees) {
                        scopedFees.flatMap { getFeeDates(it) }.distinct().sortedDescending()
                    }

                    if (showDateSheet) {
                        DateFilterSheet(
                            selectedMode = dateMode,
                            selectedDate = specificDate,
                            availableDates = availableFeeDates,
                            onSelect = { m, d -> dateMode = m; specificDate = d; showDateSheet = false },
                            onDismiss = { showDateSheet = false },
                        )
                    }

                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = feeListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "MANAGE RECORDS",
                                    title = "Fees",
                                    subtitle = "Fees by department & student · Syncs automatically with payments",
                                    icon = Icons.Outlined.AccountBalanceWallet,
                                    actionLabel = "Export CSV",
                                    onAction = {
                                        shareCsvFile(
                                            context = context,
                                            fileName = "mit-erp-fees.csv",
                                            headers = listOf("Student", "Admission #", "Department", "Course", "Base Fee", "Discount", "Net Payable", "Paid", "Balance", "Status", "Due Date", "Overdue"),
                                            rows = filteredFees.map { f ->
                                                listOf(
                                                    f.studentName,
                                                    f.admissionNumber,
                                                    f.departmentName,
                                                    f.courseName ?: "",
                                                    f.baseFee,
                                                    f.discountAmount,
                                                    f.totalFee,
                                                    f.totalPaid,
                                                    f.balance,
                                                    f.status,
                                                    f.dueDate ?: "",
                                                    if (f.isOverdue) "YES" else "NO",
                                                )
                                            },
                                        )
                                    },
                                )

                                Spacer(modifier = Modifier.height(10.dp))
                                MitSearchField(searchQuery, { searchQuery = it }, "Search student, admission #, or course...")
                                Spacer(modifier = Modifier.height(8.dp))
                                FilterChipRow(
                                    options = listOf(
                                        "ALL" to "All (${scopedFees.size})",
                                        "OPEN" to "Pending",
                                        "OVERDUE" to "Overdue ($overdueCount)",
                                        "PAID" to "Paid",
                                        "WAIVED" to "Waived",
                                    ),
                                    selectedKey = statusFilter,
                                    onSelect = { statusFilter = it },
                                )

                                Spacer(modifier = Modifier.height(8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    var sortExpanded by remember { mutableStateOf(false) }
                                    Box {
                                        OutlinedButton(
                                            onClick = { sortExpanded = true },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                            modifier = Modifier.height(34.dp),
                                            shape = MaterialTheme.shapes.small,
                                        ) {
                                            Icon(Icons.Outlined.Sort, contentDescription = null, modifier = Modifier.size(15.dp))
                                            Spacer(modifier = Modifier.width(4.dp))
                                            Text(
                                                when (sortBy) {
                                                    "balance" -> "Highest balance"
                                                    "paid" -> "Highest paid"
                                                    else -> "Name (A–Z)"
                                                },
                                                style = MaterialTheme.typography.labelSmall,
                                            )
                                        }
                                        DropdownMenu(expanded = sortExpanded, onDismissRequest = { sortExpanded = false }) {
                                            DropdownMenuItem(text = { Text("Sort: Name (A–Z)") }, onClick = { sortBy = "name"; sortExpanded = false })
                                            DropdownMenuItem(text = { Text("Sort: Highest balance") }, onClick = { sortBy = "balance"; sortExpanded = false })
                                            DropdownMenuItem(text = { Text("Sort: Highest paid") }, onClick = { sortBy = "paid"; sortExpanded = false })
                                        }
                                    }

                                    OutlinedButton(
                                        onClick = { showDateSheet = true },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        modifier = Modifier.height(34.dp),
                                        shape = MaterialTheme.shapes.small,
                                        colors = if (dateMode != "ALL") {
                                            ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand)
                                        } else {
                                            ButtonDefaults.outlinedButtonColors()
                                        },
                                    ) {
                                        Icon(Icons.Outlined.CalendarToday, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(
                                            when (dateMode) {
                                                "TODAY" -> "Today"
                                                "MONTH" -> "This month"
                                                "LAST30" -> "30 days"
                                                "DATE" -> specificDate.ifBlank { "Date" }
                                                else -> "Date"
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                        )
                                    }

                                    OutlinedButton(
                                        onClick = { showFilterSheet = true },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        modifier = Modifier.height(34.dp),
                                        shape = MaterialTheme.shapes.small,
                                        colors = if (scopeFilterCount > 0) {
                                            ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand)
                                        } else {
                                            ButtonDefaults.outlinedButtonColors()
                                        },
                                    ) {
                                        Icon(Icons.Outlined.FilterAlt, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(
                                            if (scopeFilterCount > 0) "Filter ($scopeFilterCount)" else "Filter",
                                            style = MaterialTheme.typography.labelSmall,
                                        )
                                    }
                                }

                                if (hasAnyFilter) {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    ActiveFilterBar(
                                        searchQuery = searchQuery,
                                        statusLabel = if (statusFilter != "ALL") statusFilter else null,
                                        deptFilter = deptFilter,
                                        facultyFilter = facultyFilter,
                                        batchFilter = batchFilter,
                                        moduleFilter = moduleFilter,
                                        dateLabel = if (dateMode != "ALL") (if (dateMode == "DATE") specificDate else dateMode) else null,
                                        onClearSearch = { searchQuery = "" },
                                        onClearStatus = { statusFilter = "ALL" },
                                        onClearDept = { deptFilter = "ALL" },
                                        onClearFaculty = { facultyFilter = "ALL" },
                                        onClearBatch = { batchFilter = "ALL" },
                                        onClearModule = { moduleFilter = "ALL" },
                                        onClearDate = { dateMode = "ALL"; specificDate = "" },
                                        onClearAll = ::resetFilters,
                                    )
                                }

                                Spacer(modifier = Modifier.height(10.dp))
                                // PWA 4-pill fees summary strip
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        SummaryStripCard(
                                            label = "Total payable",
                                            value = formatInr(totalPayable),
                                            modifier = Modifier.weight(1f),
                                        )
                                        SummaryStripCard(
                                            label = "Collected",
                                            value = formatInr(totalCollected),
                                            valueColor = colors.success,
                                            accentBg = colors.successSoftBg,
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        SummaryStripCard(
                                            label = "Pending balance",
                                            value = formatInr(totalBalance),
                                            valueColor = if (totalBalance > 0.0) colors.danger else colors.success,
                                            accentBg = if (totalBalance > 0.0) colors.dangerSoftBg else colors.successSoftBg,
                                            modifier = Modifier.weight(1f),
                                        )
                                        SummaryStripCard(
                                            label = "Records",
                                            value = buildString {
                                                append("$paidCount paid · $openCount pending")
                                                if (waivedCount > 0) append(" · $waivedCount waived")
                                            },
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                }
                            }

                            if (deptGroups.isEmpty()) {
                                item {
                                    EmptyState(
                                        icon = Icons.Outlined.AccountBalanceWallet,
                                        title = "No fee records match this filter",
                                        message = "Adjust the search, department, or status filter above.",
                                    )
                                }
                            } else {
                                items(deptGroups, key = { "dept:${it.name}" }) { dept ->
                                    val deptCollapsed = collapsedDepts[dept.name] == true
                                    MitCard {
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable { collapsedDepts[dept.name] = !deptCollapsed },
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Row(
                                                    modifier = Modifier.weight(1f),
                                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(34.dp)
                                                            .clip(CircleShape)
                                                            .background(colors.successSoftBg)
                                                            .border(1.dp, colors.success.copy(alpha = 0.4f), CircleShape),
                                                        contentAlignment = Alignment.Center,
                                                    ) {
                                                        Icon(
                                                            Icons.Outlined.AccountTree,
                                                            contentDescription = null,
                                                            tint = colors.success,
                                                            modifier = Modifier.size(16.dp),
                                                        )
                                                    }
                                                    Column {
                                                        Text(
                                                            dept.name,
                                                            style = MaterialTheme.typography.titleMedium,
                                                            fontWeight = FontWeight.Bold,
                                                            color = colors.ink,
                                                        )
                                                        Text(
                                                            "${dept.students.size} student${if (dept.students.size == 1) "" else "s"} · ${dept.courseCount} course${if (dept.courseCount == 1) "" else "s"}",
                                                            style = MaterialTheme.typography.bodySmall,
                                                            color = colors.muted,
                                                        )
                                                    }
                                                }
                                                Icon(
                                                    if (deptCollapsed) Icons.Outlined.ExpandMore else Icons.Outlined.ExpandLess,
                                                    contentDescription = null,
                                                    tint = colors.muted,
                                                )
                                            }
                                            Spacer(modifier = Modifier.height(8.dp))
                                            FlowRow(
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                verticalArrangement = Arrangement.spacedBy(4.dp),
                                            ) {
                                                StatusBadge(text = "Payable ${formatInr(dept.totalFee)}", tone = BadgeTone.NEUTRAL)
                                                StatusBadge(text = "Paid ${formatInr(dept.totalPaid)}", tone = BadgeTone.SUCCESS)
                                                StatusBadge(
                                                    text = "Due ${formatInr(dept.balance)}",
                                                    tone = if (dept.balance > 0.0) BadgeTone.DANGER else BadgeTone.SUCCESS,
                                                )
                                            }
                                        }

                                        if (!deptCollapsed) {
                                            HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = colors.line)
                                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                dept.students.forEach { stu ->
                                                    val isStuSelected = selectedStudentKey == stu.key
                                                    Surface(
                                                        color = if (isStuSelected) colors.surface else colors.surfaceAlt,
                                                        shape = RoundedCornerShape(12.dp),
                                                        border = BorderStroke(1.dp, if (isStuSelected) colors.brand else colors.line),
                                                        modifier = Modifier.fillMaxWidth(),
                                                    ) {
                                                        Column(modifier = Modifier.padding(12.dp)) {
                                                            Row(
                                                                modifier = Modifier
                                                                    .fillMaxWidth()
                                                                    .clickable {
                                                                        selectedStudentKey = if (isStuSelected) null else stu.key
                                                                    },
                                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                                verticalAlignment = Alignment.CenterVertically,
                                                            ) {
                                                                Row(
                                                                    modifier = Modifier.weight(1f),
                                                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                                    verticalAlignment = Alignment.CenterVertically,
                                                                ) {
                                                                    Box(
                                                                        modifier = Modifier
                                                                            .size(34.dp)
                                                                            .clip(CircleShape)
                                                                            .background(Color(0xFFF3E8FF))
                                                                            .border(1.2.dp, Color(0xFF9333EA), CircleShape),
                                                                        contentAlignment = Alignment.Center,
                                                                    ) {
                                                                        Text(
                                                                            text = stu.name.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "S",
                                                                            style = MaterialTheme.typography.labelLarge,
                                                                            fontWeight = FontWeight.Bold,
                                                                            color = Color(0xFF6B21A8),
                                                                        )
                                                                    }
                                                                    Column(modifier = Modifier.weight(1f)) {
                                                                        Text(
                                                                            stu.name,
                                                                            style = MaterialTheme.typography.titleSmall,
                                                                            fontWeight = FontWeight.Bold,
                                                                            color = colors.ink,
                                                                            maxLines = 1,
                                                                            overflow = TextOverflow.Ellipsis,
                                                                        )
                                                                        Text(
                                                                            buildString {
                                                                                if (stu.admissionNumber.isNotBlank()) append("${stu.admissionNumber} · ")
                                                                                append("${stu.courses.size} course${if (stu.courses.size == 1) "" else "s"}")
                                                                            },
                                                                            style = MaterialTheme.typography.bodySmall,
                                                                            color = colors.muted,
                                                                        )
                                                                    }
                                                                }
                                                                Column(horizontalAlignment = Alignment.End) {
                                                                    Text(
                                                                        "Paid: ${formatInr(stu.totalPaid)}",
                                                                        style = MaterialTheme.typography.labelSmall,
                                                                        color = colors.muted,
                                                                    )
                                                                    Text(
                                                                        if (stu.balance > 0.0) "Balance: ${formatInr(stu.balance)}" else "Settled",
                                                                        style = MaterialTheme.typography.labelMedium,
                                                                        fontWeight = FontWeight.Bold,
                                                                        color = if (stu.balance > 0.0) colors.danger else colors.success,
                                                                    )
                                                                }
                                                                Spacer(modifier = Modifier.width(4.dp))
                                                                Icon(
                                                                    if (isStuSelected) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                                                                    contentDescription = null,
                                                                    tint = colors.muted,
                                                                )
                                                            }

                                                            if (isStuSelected) {
                                                                Spacer(modifier = Modifier.height(10.dp))
                                                                Row(
                                                                    modifier = Modifier.fillMaxWidth(),
                                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                                    verticalAlignment = Alignment.CenterVertically,
                                                                ) {
                                                                    Text(
                                                                        "${stu.courses.size} enrolled course ledger${if (stu.courses.size == 1) "" else "s"}",
                                                                        style = MaterialTheme.typography.labelSmall,
                                                                        color = colors.muted,
                                                                    )
                                                                    TextButton(
                                                                        onClick = { detailStudentTarget = stu },
                                                                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                        modifier = Modifier.height(28.dp),
                                                                    ) {
                                                                        Icon(Icons.Outlined.School, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                        Spacer(modifier = Modifier.width(4.dp))
                                                                        Text("Student summary", style = MaterialTheme.typography.labelSmall)
                                                                    }
                                                                }
                                                                Spacer(modifier = Modifier.height(6.dp))
                                                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                                    stu.courses.forEach { fee ->
                                                                        val bal = fee.balance.toDoubleOrNull() ?: 0.0
                                                                        val disc = fee.discountAmount.toDoubleOrNull() ?: 0.0
                                                                        val feePaymentsFull = fee.payments.map { inline ->
                                                                            paymentById[inline.id] ?: PaymentDto(
                                                                                id = inline.id,
                                                                                feeRecord = fee.id,
                                                                                studentId = fee.studentId,
                                                                                studentName = fee.studentName,
                                                                                admissionNumber = fee.admissionNumber,
                                                                                courseName = fee.courseName,
                                                                                feeTotal = fee.totalFee,
                                                                                feeBalance = fee.balance,
                                                                                amount = inline.amount,
                                                                                paidAt = inline.paidAt ?: "",
                                                                                method = inline.method,
                                                                                reference = inline.reference,
                                                                                remarks = inline.remarks,
                                                                            )
                                                                        }
                                                                        val payCount = maxOf(fee.paymentCount, feePaymentsFull.size)
                                                                        val isPayOpen = expandedFeePayments[fee.id] == true
                                                                        val feePayDateGroups = if (isPayOpen) groupPaymentsByDate(feePaymentsFull) else emptyList()

                                                                        Surface(
                                                                            color = colors.surfaceAlt,
                                                                            shape = RoundedCornerShape(10.dp),
                                                                            border = BorderStroke(1.dp, colors.line),
                                                                            modifier = Modifier.fillMaxWidth(),
                                                                        ) {
                                                                            Column(modifier = Modifier.padding(10.dp)) {
                                                                                FlowRow(
                                                                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                                                                ) {
                                                                                    Text(
                                                                                        fee.courseName ?: "Course enrollment",
                                                                                        style = MaterialTheme.typography.titleSmall,
                                                                                        fontWeight = FontWeight.Bold,
                                                                                        color = colors.ink,
                                                                                    )
                                                                                    StatusBadge(
                                                                                        text = when (fee.status) {
                                                                                            "PAID" -> "Paid"
                                                                                            "WAIVED" -> "Waived"
                                                                                            else -> "Pending"
                                                                                        },
                                                                                        tone = when (fee.status) {
                                                                                            "PAID" -> BadgeTone.SUCCESS
                                                                                            "WAIVED" -> BadgeTone.INFO
                                                                                            else -> BadgeTone.WARN
                                                                                        },
                                                                                    )
                                                                                    if (fee.isOverdue) {
                                                                                        StatusBadge(text = "Overdue", tone = BadgeTone.DANGER)
                                                                                    }
                                                                                    if (!fee.dueDate.isNullOrBlank()) {
                                                                                        Text(
                                                                                            "Due ${formatDateHeader(fee.dueDate)}",
                                                                                            style = MaterialTheme.typography.labelSmall,
                                                                                            color = colors.muted,
                                                                                        )
                                                                                    }
                                                                                }

                                                                                Spacer(modifier = Modifier.height(6.dp))
                                                                                FlowRow(
                                                                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                                                                ) {
                                                                                    Text("Base ${formatInr(fee.baseFee)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                                                                    if (disc > 0.0) {
                                                                                        Text(
                                                                                            "Discount -${formatInr(disc)}${if (fee.discountReason.isNotBlank()) " (${fee.discountReason})" else ""}",
                                                                                            style = MaterialTheme.typography.bodySmall,
                                                                                            fontWeight = FontWeight.SemiBold,
                                                                                            color = colors.success,
                                                                                        )
                                                                                    }
                                                                                    Text("Payable ${formatInr(fee.totalFee)}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium, color = colors.ink)
                                                                                    Text("Paid ${formatInr(fee.totalPaid)}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = colors.success)
                                                                                    Text(
                                                                                        "Balance ${formatInr(bal)}",
                                                                                        style = MaterialTheme.typography.bodySmall,
                                                                                        fontWeight = FontWeight.Bold,
                                                                                        color = if (bal > 0.0) colors.danger else colors.success,
                                                                                    )
                                                                                }

                                                                                Spacer(modifier = Modifier.height(8.dp))
                                                                                FlowRow(
                                                                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                                                                ) {
                                                                                    OutlinedButton(
                                                                                        onClick = { expandedFeePayments[fee.id] = !isPayOpen },
                                                                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                                                        modifier = Modifier.height(32.dp),
                                                                                        shape = MaterialTheme.shapes.small,
                                                                                        colors = if (isPayOpen) {
                                                                                            ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand)
                                                                                        } else {
                                                                                            ButtonDefaults.outlinedButtonColors()
                                                                                        },
                                                                                    ) {
                                                                                        Icon(Icons.Outlined.AccountBalanceWallet, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                                        Spacer(modifier = Modifier.width(4.dp))
                                                                                        Text("Payment record ($payCount)", style = MaterialTheme.typography.labelSmall)
                                                                                        Spacer(modifier = Modifier.width(2.dp))
                                                                                        Icon(
                                                                                            if (isPayOpen) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                                                                                            contentDescription = null,
                                                                                            modifier = Modifier.size(14.dp),
                                                                                        )
                                                                                    }
                                                                                    if (canManage && fee.status != "WAIVED" && bal > 0.0) {
                                                                                        Button(
                                                                                            onClick = { payTargetFee = fee },
                                                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                                                            modifier = Modifier.height(32.dp),
                                                                                            shape = MaterialTheme.shapes.small,
                                                                                        ) {
                                                                                            Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                                            Spacer(modifier = Modifier.width(4.dp))
                                                                                            Text("Record payment", style = MaterialTheme.typography.labelSmall)
                                                                                        }
                                                                                    }
                                                                                    if (canManage) {
                                                                                        OutlinedButton(
                                                                                            onClick = { editTargetFee = fee },
                                                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                                                                            modifier = Modifier.height(32.dp),
                                                                                            shape = MaterialTheme.shapes.small,
                                                                                        ) {
                                                                                            Icon(Icons.Outlined.Edit, contentDescription = null, modifier = Modifier.size(14.dp))
                                                                                            Spacer(modifier = Modifier.width(4.dp))
                                                                                            Text("Edit / Discount", style = MaterialTheme.typography.labelSmall)
                                                                                        }
                                                                                    }
                                                                                }

                                                                                if (isPayOpen) {
                                                                                    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = colors.line)
                                                                                    Row(
                                                                                        modifier = Modifier.fillMaxWidth(),
                                                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                                                        verticalAlignment = Alignment.CenterVertically,
                                                                                    ) {
                                                                                        Text(
                                                                                            "Payment records by date",
                                                                                            style = MaterialTheme.typography.labelMedium,
                                                                                            fontWeight = FontWeight.Bold,
                                                                                            color = colors.ink,
                                                                                        )
                                                                                        Text(
                                                                                            "$payCount payment${if (payCount == 1) "" else "s"} · Paid ${formatInr(fee.totalPaid)}",
                                                                                            style = MaterialTheme.typography.labelSmall,
                                                                                            color = colors.muted,
                                                                                        )
                                                                                    }
                                                                                    Spacer(modifier = Modifier.height(6.dp))
                                                                                    if (feePayDateGroups.isEmpty()) {
                                                                                        Text(
                                                                                            "No payments have been recorded for this course fee yet.",
                                                                                            style = MaterialTheme.typography.bodySmall,
                                                                                            color = colors.muted,
                                                                                        )
                                                                                    } else {
                                                                                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                                                            feePayDateGroups.forEach { dayGroup ->
                                                                                                Surface(
                                                                                                    color = colors.surface,
                                                                                                    shape = RoundedCornerShape(8.dp),
                                                                                                    border = BorderStroke(1.dp, colors.line),
                                                                                                    modifier = Modifier.fillMaxWidth(),
                                                                                                ) {
                                                                                                    Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                                                                        Row(
                                                                                                            modifier = Modifier.fillMaxWidth(),
                                                                                                            horizontalArrangement = Arrangement.SpaceBetween,
                                                                                                            verticalAlignment = Alignment.CenterVertically,
                                                                                                        ) {
                                                                                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                                                                                Icon(Icons.Outlined.CalendarToday, contentDescription = null, modifier = Modifier.size(13.dp), tint = colors.muted)
                                                                                                                Text(dayGroup.dateLabel, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                                                                                            }
                                                                                                            Text(formatInr(dayGroup.subtotal), style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = colors.success)
                                                                                                        }
                                                                                                        dayGroup.rows.forEach { txRow ->
                                                                                                            val tx = txRow.payment
                                                                                                            val meta = methodMeta(tx.method)
                                                                                                            val isReversed = tx.reversedAt != null
                                                                                                            HorizontalDivider(color = colors.line)
                                                                                                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                                                                                Row(
                                                                                                                    modifier = Modifier.fillMaxWidth(),
                                                                                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                                                                                    verticalAlignment = Alignment.CenterVertically,
                                                                                                                ) {
                                                                                                                    FlowRow(
                                                                                                                        modifier = Modifier.weight(1f),
                                                                                                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                                                                        verticalArrangement = Arrangement.spacedBy(4.dp),
                                                                                                                    ) {
                                                                                                                        StatusBadge(text = meta.label, tone = meta.tone)
                                                                                                                        if (txRow.timeLabel.isNotBlank()) {
                                                                                                                            Text(txRow.timeLabel, style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                                                                                                        }
                                                                                                                        if (isReversed) {
                                                                                                                            StatusBadge(text = "Reversed", tone = BadgeTone.DANGER)
                                                                                                                        }
                                                                                                                    }
                                                                                                                    Text(
                                                                                                                        "+${formatInr(tx.amount)}",
                                                                                                                        style = MaterialTheme.typography.bodyMedium.copy(
                                                                                                                            textDecoration = if (isReversed) TextDecoration.LineThrough else TextDecoration.None,
                                                                                                                        ),
                                                                                                                        fontWeight = FontWeight.Bold,
                                                                                                                        color = if (isReversed) colors.muted else colors.success,
                                                                                                                    )
                                                                                                                }
                                                                                                                if (tx.reference.isNotBlank() || tx.remarks.isNotBlank()) {
                                                                                                                    Text(
                                                                                                                        listOfNotNull(
                                                                                                                            tx.reference.takeIf { it.isNotBlank() }?.let { "Ref: $it" },
                                                                                                                            tx.remarks.takeIf { it.isNotBlank() },
                                                                                                                        ).joinToString(" · "),
                                                                                                                        style = MaterialTheme.typography.labelSmall,
                                                                                                                        color = colors.muted,
                                                                                                                    )
                                                                                                                }
                                                                                                                FlowRow(
                                                                                                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                                                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                                                                                                ) {
                                                                                                                    OutlinedButton(
                                                                                                                        onClick = { printPaymentReceipt(context, tx) },
                                                                                                                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                                                                        modifier = Modifier.height(28.dp),
                                                                                                                        shape = MaterialTheme.shapes.small,
                                                                                                                    ) {
                                                                                                                        Icon(Icons.Outlined.ReceiptLong, contentDescription = null, modifier = Modifier.size(13.dp))
                                                                                                                        Spacer(modifier = Modifier.width(4.dp))
                                                                                                                        Text("Receipt", style = MaterialTheme.typography.labelSmall)
                                                                                                                    }
                                                                                                                    OutlinedButton(
                                                                                                                        onClick = { sharePaymentReceipt(context, tx) },
                                                                                                                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                                                                        modifier = Modifier.height(28.dp),
                                                                                                                        shape = MaterialTheme.shapes.small,
                                                                                                                    ) {
                                                                                                                        Icon(Icons.Outlined.Share, contentDescription = null, modifier = Modifier.size(13.dp))
                                                                                                                        Spacer(modifier = Modifier.width(4.dp))
                                                                                                                        Text("Share", style = MaterialTheme.typography.labelSmall)
                                                                                                                    }
                                                                                                                    if (canManage && !isReversed) {
                                                                                                                        OutlinedButton(
                                                                                                                            onClick = { editPaymentTarget = tx },
                                                                                                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                                                                            modifier = Modifier.height(28.dp),
                                                                                                                            shape = MaterialTheme.shapes.small,
                                                                                                                        ) { Text("Edit", style = MaterialTheme.typography.labelSmall) }
                                                                                                                        TextButton(
                                                                                                                            onClick = { reverseTargetPayment = tx },
                                                                                                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                                                                            modifier = Modifier.height(28.dp),
                                                                                                                        ) { Text("Reverse", style = MaterialTheme.typography.labelSmall) }
                                                                                                                    }
                                                                                                                    if (canManage) {
                                                                                                                        TextButton(
                                                                                                                            onClick = { deletePaymentTarget = tx },
                                                                                                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                                                                            modifier = Modifier.height(28.dp),
                                                                                                                        ) { Text("Delete", style = MaterialTheme.typography.labelSmall, color = colors.danger) }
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
                            }
                        }

                        ScrollToTopFab(
                            listState = feeListState,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(16.dp),
                        )
                    }
                } else {
                    // Tab 1: All transactions (PWA TransactionsViewImpl parity)
                    val q = searchQuery.trim().lowercase()
                    val scopedPayments = remember(
                        payments, feeById, deptFilter, facultyFilter, batchFilter, moduleFilter, q, dateMode, specificDate,
                    ) {
                        payments.filter { tx ->
                            val linkedFee = feeById[tx.feeRecord]
                            val dept = linkedFee?.departmentName?.ifBlank { "Unassigned" } ?: "Unassigned"
                            val (bNames, mNames, fNames) = linkedFee?.let(::scopeForFee) ?: Triple(emptySet(), emptySet(), emptySet())
                            val matchesScope = (deptFilter == "ALL" || dept == deptFilter) &&
                                (facultyFilter == "ALL" || facultyFilter in fNames) &&
                                (batchFilter == "ALL" || batchFilter in bNames) &&
                                (moduleFilter == "ALL" || moduleFilter in mNames)
                            val matchesSearch = q.isEmpty() ||
                                tx.studentName.lowercase().contains(q) ||
                                (tx.courseName ?: "").lowercase().contains(q) ||
                                tx.reference.lowercase().contains(q) ||
                                tx.remarks.lowercase().contains(q) ||
                                tx.method.lowercase().contains(q) ||
                                tx.admissionNumber.lowercase().contains(q)
                            val (txDateIso, _) = parseIstDateTime(tx.paidAt)
                            val matchesDate = matchesDateMode(listOfNotNull(txDateIso.takeIf { it.isNotBlank() }), dateMode, specificDate)
                            matchesScope && matchesSearch && matchesDate
                        }
                    }

                    val filteredPayments = remember(scopedPayments, methodFilter) {
                        if (methodFilter == "ALL") scopedPayments else scopedPayments.filter { it.method == methodFilter }
                    }

                    val txTotal = remember(filteredPayments) {
                        filteredPayments.filter { it.reversedAt == null }.sumOf { it.amount.toDoubleOrNull() ?: 0.0 }
                    }
                    val txCash = remember(filteredPayments) {
                        filteredPayments.filter { it.reversedAt == null && it.method == "CASH" }
                            .sumOf { it.amount.toDoubleOrNull() ?: 0.0 }
                    }
                    val txDigital = remember(txTotal, txCash) { maxOf(0.0, txTotal - txCash) }

                    val dateGroups = remember(filteredPayments) { groupPaymentsByDate(filteredPayments) }
                    val availableTxDates = remember(scopedPayments) {
                        scopedPayments.mapNotNull { parseIstDateTime(it.paidAt).first.takeIf { d -> d.isNotBlank() } }.distinct().sortedDescending()
                    }

                    if (showDateSheet) {
                        DateFilterSheet(
                            selectedMode = dateMode,
                            selectedDate = specificDate,
                            availableDates = availableTxDates,
                            onSelect = { m, d -> dateMode = m; specificDate = d; showDateSheet = false },
                            onDismiss = { showDateSheet = false },
                        )
                    }

                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = payListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "MANAGE RECORDS",
                                    title = "Payment transactions",
                                    subtitle = "${filteredPayments.size} record${if (filteredPayments.size == 1) "" else "s"} · Receipt ledger grouped by date",
                                    icon = Icons.Outlined.ReceiptLong,
                                    actionLabel = if (canManage) "Add payment" else "Export CSV",
                                    onAction = {
                                        if (canManage) {
                                            showPickFeePayModal = true
                                        } else {
                                            shareCsvFile(
                                                context = context,
                                                fileName = "mit-erp-transactions.csv",
                                                headers = listOf("Receipt #", "Date", "Student", "Admission #", "Course", "Amount", "Method", "Reference", "Remarks", "Status"),
                                                rows = filteredPayments.map { p ->
                                                    listOf("#PAY-${p.id}", p.paidAt.take(19), p.studentName, p.admissionNumber, p.courseName ?: "", p.amount, p.method, p.reference, p.remarks, if (p.reversedAt != null) "REVERSED" else "ACTIVE")
                                                },
                                            )
                                        }
                                    },
                                )

                                Spacer(modifier = Modifier.height(10.dp))
                                MitSearchField(searchQuery, { searchQuery = it }, "Search student, course, receipt...")
                                Spacer(modifier = Modifier.height(8.dp))
                                FilterChipRow(
                                    options = listOf(
                                        "ALL" to "All (${scopedPayments.size})",
                                        "CASH" to "Cash",
                                        "BANK" to "Bank",
                                        "CARD" to "Card",
                                        "OTHER" to "Other",
                                    ),
                                    selectedKey = methodFilter,
                                    onSelect = { methodFilter = it },
                                )

                                Spacer(modifier = Modifier.height(8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    if (canManage) {
                                        OutlinedButton(
                                            onClick = {
                                                shareCsvFile(
                                                    context = context,
                                                    fileName = "mit-erp-transactions.csv",
                                                    headers = listOf("Receipt #", "Date", "Student", "Admission #", "Course", "Amount", "Method", "Reference", "Remarks", "Status"),
                                                    rows = filteredPayments.map { p ->
                                                        listOf("#PAY-${p.id}", p.paidAt.take(19), p.studentName, p.admissionNumber, p.courseName ?: "", p.amount, p.method, p.reference, p.remarks, if (p.reversedAt != null) "REVERSED" else "ACTIVE")
                                                    },
                                                )
                                            },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                            modifier = Modifier.height(34.dp),
                                            shape = MaterialTheme.shapes.small,
                                        ) {
                                            Icon(Icons.Outlined.Download, contentDescription = null, modifier = Modifier.size(15.dp))
                                            Spacer(modifier = Modifier.width(4.dp))
                                            Text("Export CSV", style = MaterialTheme.typography.labelSmall)
                                        }
                                    }

                                    OutlinedButton(
                                        onClick = { showDateSheet = true },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        modifier = Modifier.height(34.dp),
                                        shape = MaterialTheme.shapes.small,
                                        colors = if (dateMode != "ALL") {
                                            ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand)
                                        } else {
                                            ButtonDefaults.outlinedButtonColors()
                                        },
                                    ) {
                                        Icon(Icons.Outlined.CalendarToday, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(
                                            when (dateMode) {
                                                "TODAY" -> "Today"
                                                "MONTH" -> "This month"
                                                "LAST30" -> "30 days"
                                                "DATE" -> specificDate.ifBlank { "Date" }
                                                else -> "Date"
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                        )
                                    }

                                    OutlinedButton(
                                        onClick = { showFilterSheet = true },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        modifier = Modifier.height(34.dp),
                                        shape = MaterialTheme.shapes.small,
                                        colors = if (scopeFilterCount > 0) {
                                            ButtonDefaults.outlinedButtonColors(containerColor = colors.brandSoftBg, contentColor = colors.brand)
                                        } else {
                                            ButtonDefaults.outlinedButtonColors()
                                        },
                                    ) {
                                        Icon(Icons.Outlined.FilterAlt, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(
                                            if (scopeFilterCount > 0) "Filter ($scopeFilterCount)" else "Filter",
                                            style = MaterialTheme.typography.labelSmall,
                                        )
                                    }
                                }

                                if (hasAnyFilter) {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    ActiveFilterBar(
                                        searchQuery = searchQuery,
                                        statusLabel = if (methodFilter != "ALL") methodFilter else null,
                                        deptFilter = deptFilter,
                                        facultyFilter = facultyFilter,
                                        batchFilter = batchFilter,
                                        moduleFilter = moduleFilter,
                                        dateLabel = if (dateMode != "ALL") (if (dateMode == "DATE") specificDate else dateMode) else null,
                                        onClearSearch = { searchQuery = "" },
                                        onClearStatus = { methodFilter = "ALL" },
                                        onClearDept = { deptFilter = "ALL" },
                                        onClearFaculty = { facultyFilter = "ALL" },
                                        onClearBatch = { batchFilter = "ALL" },
                                        onClearModule = { moduleFilter = "ALL" },
                                        onClearDate = { dateMode = "ALL"; specificDate = "" },
                                        onClearAll = ::resetFilters,
                                    )
                                }

                                Spacer(modifier = Modifier.height(10.dp))
                                // PWA tx-summary-strip
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        SummaryStripCard(
                                            label = "Total collected",
                                            value = formatInr(txTotal),
                                            valueColor = colors.success,
                                            accentBg = colors.successSoftBg,
                                            modifier = Modifier.weight(1f),
                                        )
                                        SummaryStripCard(
                                            label = "Transactions",
                                            value = "${filteredPayments.size} receipt${if (filteredPayments.size == 1) "" else "s"}",
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                    SummaryStripCard(
                                        label = "Cash vs Bank / Card",
                                        value = "${formatInr(txCash)} · ${formatInr(txDigital)}",
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            }

                            if (dateGroups.isEmpty()) {
                                item {
                                    EmptyState(
                                        icon = Icons.Outlined.ReceiptLong,
                                        title = "No payment transactions found",
                                        message = "Payments logged during student enrollment or fee updates appear here automatically.",
                                    )
                                }
                            } else {
                                items(dateGroups, key = { "txday:${it.dateKey}" }) { dayGroup ->
                                    MitCard {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                    Icon(Icons.Outlined.CalendarToday, contentDescription = null, modifier = Modifier.size(15.dp), tint = colors.brand)
                                                    Text(dayGroup.dateLabel, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = colors.ink)
                                                }
                                                Text(
                                                    "${dayGroup.rows.size} payment${if (dayGroup.rows.size == 1) "" else "s"}",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = colors.muted,
                                                )
                                            }
                                            StatusBadge(text = "Total ${formatInr(dayGroup.subtotal)}", tone = BadgeTone.SUCCESS)
                                        }

                                        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(top = 10.dp)) {
                                            dayGroup.rows.forEach { row ->
                                                val tx = row.payment
                                                val meta = methodMeta(tx.method)
                                                val isReversed = tx.reversedAt != null
                                                HorizontalDivider(color = colors.line)
                                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.Top,
                                                    ) {
                                                        Row(
                                                            modifier = Modifier.weight(1f),
                                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                            verticalAlignment = Alignment.CenterVertically,
                                                        ) {
                                                            Box(
                                                                modifier = Modifier
                                                                    .size(32.dp)
                                                                    .clip(CircleShape)
                                                                    .background(Color(0xFFF3E8FF))
                                                                    .border(1.dp, Color(0xFF9333EA), CircleShape),
                                                                contentAlignment = Alignment.Center,
                                                            ) {
                                                                Text(
                                                                    text = tx.studentName.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "S",
                                                                    style = MaterialTheme.typography.labelMedium,
                                                                    fontWeight = FontWeight.Bold,
                                                                    color = Color(0xFF6B21A8),
                                                                )
                                                            }
                                                            Column(modifier = Modifier.weight(1f)) {
                                                                Row(
                                                                    verticalAlignment = Alignment.CenterVertically,
                                                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                ) {
                                                                    Text(
                                                                        tx.studentName.ifBlank { "Fee #${tx.feeRecord}" },
                                                                        style = MaterialTheme.typography.titleSmall,
                                                                        fontWeight = FontWeight.Bold,
                                                                        color = colors.ink,
                                                                        maxLines = 1,
                                                                        overflow = TextOverflow.Ellipsis,
                                                                        modifier = Modifier.weight(1f, fill = false),
                                                                    )
                                                                    if (isReversed) StatusBadge(text = "Reversed", tone = BadgeTone.DANGER)
                                                                }
                                                                if (!tx.courseName.isNullOrBlank()) {
                                                                    Text(tx.courseName, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                                                }
                                                            }
                                                        }
                                                        Text(
                                                            "+${formatInr(tx.amount)}",
                                                            style = MaterialTheme.typography.titleSmall.copy(
                                                                textDecoration = if (isReversed) TextDecoration.LineThrough else TextDecoration.None,
                                                            ),
                                                            fontWeight = FontWeight.Bold,
                                                            color = if (isReversed) colors.muted else colors.success,
                                                        )
                                                    }

                                                    FlowRow(
                                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                        verticalArrangement = Arrangement.spacedBy(4.dp),
                                                    ) {
                                                        StatusBadge(text = meta.label, tone = meta.tone)
                                                        if (row.timeLabel.isNotBlank()) {
                                                            Text(row.timeLabel, style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                                        }
                                                        if (tx.reference.isNotBlank()) {
                                                            Text("Ref: ${tx.reference}", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                                        }
                                                        if (tx.remarks.isNotBlank()) {
                                                            Text(tx.remarks, style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                                        }
                                                    }

                                                    FlowRow(
                                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                        verticalArrangement = Arrangement.spacedBy(4.dp),
                                                    ) {
                                                        OutlinedButton(
                                                            onClick = { printPaymentReceipt(context, tx) },
                                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                            modifier = Modifier.height(30.dp),
                                                            shape = MaterialTheme.shapes.small,
                                                        ) {
                                                            Icon(Icons.Outlined.ReceiptLong, contentDescription = null, modifier = Modifier.size(13.dp))
                                                            Spacer(modifier = Modifier.width(4.dp))
                                                            Text("Receipt", style = MaterialTheme.typography.labelSmall)
                                                        }
                                                        OutlinedButton(
                                                            onClick = { sharePaymentReceipt(context, tx) },
                                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                            modifier = Modifier.height(30.dp),
                                                            shape = MaterialTheme.shapes.small,
                                                        ) {
                                                            Icon(Icons.Outlined.Share, contentDescription = null, modifier = Modifier.size(13.dp))
                                                            Spacer(modifier = Modifier.width(4.dp))
                                                            Text("Share", style = MaterialTheme.typography.labelSmall)
                                                        }
                                                        if (canManage && !isReversed) {
                                                            OutlinedButton(
                                                                onClick = { editPaymentTarget = tx },
                                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                modifier = Modifier.height(30.dp),
                                                                shape = MaterialTheme.shapes.small,
                                                            ) { Text("Edit", style = MaterialTheme.typography.labelSmall) }
                                                            TextButton(
                                                                onClick = { reverseTargetPayment = tx },
                                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                modifier = Modifier.height(30.dp),
                                                            ) { Text("Reverse", style = MaterialTheme.typography.labelSmall) }
                                                        }
                                                        if (canManage) {
                                                            TextButton(
                                                                onClick = { deletePaymentTarget = tx },
                                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                                modifier = Modifier.height(30.dp),
                                                            ) { Text("Delete", style = MaterialTheme.typography.labelSmall, color = colors.danger) }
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
                            listState = payListState,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(16.dp),
                        )
                    }
                }
            }
        }
    }

    if (showFilterSheet) {
        MitModalSheet(
            onDismissRequest = { showFilterSheet = false },
            title = {
                Column {
                    EyebrowText("FEES & LEDGERS")
                    Text("Filter records")
                }
            },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (allDepartments.isNotEmpty()) {
                        Text("Department", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                        FilterChipRow(
                            options = listOf("ALL" to "All departments") + allDepartments.map { it to it },
                            selectedKey = deptFilter,
                            onSelect = { deptFilter = it },
                        )
                    }
                    if (allBatches.isNotEmpty()) {
                        Text("Batch", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                        FilterChipRow(
                            options = listOf("ALL" to "All batches") + allBatches.map { it to it },
                            selectedKey = batchFilter,
                            onSelect = { batchFilter = it },
                        )
                    }
                    if (allFaculties.isNotEmpty()) {
                        Text("Faculty", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                        FilterChipRow(
                            options = listOf("ALL" to "All faculty") + allFaculties.map { it to it },
                            selectedKey = facultyFilter,
                            onSelect = { facultyFilter = it },
                        )
                    }
                    if (allModules.isNotEmpty()) {
                        Text("Module", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                        FilterChipRow(
                            options = listOf("ALL" to "All modules") + allModules.map { it to it },
                            selectedKey = moduleFilter,
                            onSelect = { moduleFilter = it },
                        )
                    }
                }
            },
            confirmButton = { Button(onClick = { showFilterSheet = false }) { Text("Apply") } },
            dismissButton = {
                TextButton(onClick = {
                    deptFilter = "ALL"
                    facultyFilter = "ALL"
                    batchFilter = "ALL"
                    moduleFilter = "ALL"
                    showFilterSheet = false
                }) { Text("Reset") }
            },
        )
    }

    detailStudentTarget?.let { stu ->
        MitModalSheet(
            onDismissRequest = { detailStudentTarget = null },
            title = {
                Column {
                    EyebrowText("STUDENT FEE SUMMARY")
                    Text(stu.name)
                }
            },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    DetailRow("Department", stu.departmentName)
                    if (stu.admissionNumber.isNotBlank()) DetailRow("Admission #", stu.admissionNumber)
                    DetailRow("Total Payable", formatInr(stu.totalFee))
                    DetailRow("Total Paid", formatInr(stu.totalPaid))
                    DetailRow("Pending Balance", formatInr(stu.balance))
                    HorizontalDivider(color = colors.line)
                    Text("Enrolled Courses (${stu.courses.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    stu.courses.forEach { c ->
                        Surface(
                            color = colors.surfaceAlt,
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, colors.line),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(c.courseName ?: "Course", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                    StatusBadge(text = if (c.isOverdue) "Overdue" else c.status, tone = if (c.isOverdue) BadgeTone.DANGER else toneForStatus(c.status))
                                }
                                Text("Payable ${formatInr(c.totalFee)} · Paid ${formatInr(c.totalPaid)} · Balance ${formatInr(c.balance)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { detailStudentTarget = null }) { Text("Close") } },
        )
    }

    if (showPickFeePayModal) {
        val sortedCandidates = remember(feeRecords) {
            feeRecords.sortedWith(
                compareByDescending<FeeRecordDto> { (it.balance.toDoubleOrNull() ?: 0.0) > 0.0 }
                    .thenBy { it.studentName },
            )
        }
        var chosenFeeId by remember { mutableStateOf(sortedCandidates.firstOrNull()?.id) }
        val chosenFee = sortedCandidates.firstOrNull { it.id == chosenFeeId }

        RecordPaymentDialog(
            fee = chosenFee,
            feeCandidates = sortedCandidates,
            onSelectFee = { chosenFeeId = it.id },
            onDismiss = { showPickFeePayModal = false },
            onSave = { feeId, amount, method, ref, remarks, onErr ->
                scope.launch {
                    try {
                        container.api.createPayment(PaymentCreateRequest(feeId, amount, method, ref, remarks))
                        showPickFeePayModal = false
                        val stName = feeById[feeId]?.studentName ?: "student"
                        feedback = "Recorded payment of ${formatInr(amount)} for $stName."
                        loadAll(true)
                    } catch (t: Throwable) {
                        onErr(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }

    payTargetFee?.let { fee ->
        RecordPaymentDialog(
            fee = fee,
            feeCandidates = emptyList(),
            onSelectFee = {},
            onDismiss = { payTargetFee = null },
            onSave = { feeId, amount, method, ref, remarks, onErr ->
                scope.launch {
                    try {
                        container.api.createPayment(PaymentCreateRequest(feeId, amount, method, ref, remarks))
                        payTargetFee = null
                        feedback = "Recorded payment of ${formatInr(amount)} for ${fee.studentName}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        onErr(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }

    editTargetFee?.let { fee ->
        EditFeeDialog(
            fee = fee,
            onDismiss = { editTargetFee = null },
            onSave = { baseFee, discAmt, discReason, dueDate, statusValue, onErr ->
                scope.launch {
                    try {
                        container.api.updateFeeRecord(
                            fee.id,
                            buildJsonObject {
                                put("base_fee", baseFee)
                                put("discount_amount", discAmt)
                                put("discount_reason", discReason)
                                if (dueDate.isNotBlank()) put("due_date", dueDate)
                                put("status", statusValue)
                            },
                        )
                        editTargetFee = null
                        feedback = "Updated fee & discount for ${fee.studentName}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        onErr(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }

    editPaymentTarget?.let { pay ->
        EditPaymentDialog(
            payment = pay,
            onDismiss = { editPaymentTarget = null },
            onSave = { amount, method, ref, remarks, onErr ->
                scope.launch {
                    try {
                        container.api.updatePayment(
                            pay.id,
                            buildJsonObject {
                                put("amount", amount)
                                put("method", method)
                                put("reference", ref)
                                put("remarks", remarks)
                            },
                        )
                        editPaymentTarget = null
                        feedback = "Updated payment #PAY-${pay.id}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        onErr(ApiErrorParser.parse(t))
                    }
                }
            },
        )
    }

    reverseTargetPayment?.let { pay ->
        var reason by remember { mutableStateOf("") }
        var err by remember { mutableStateOf<String?>(null) }
        MitModalSheet(
            onDismissRequest = { reverseTargetPayment = null },
            title = {
                Column {
                    EyebrowText("PAYMENT REVERSAL")
                    Text("Reverse Payment #PAY-${pay.id}?")
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (err != null) ErrorBanner(err.orEmpty())
                    Text("Void ${formatInr(pay.amount)} recorded for ${pay.studentName} and restore the student's fee balance?")
                    OutlinedTextField(value = reason, onValueChange = { reason = it }, label = { Text("Reversal Reason") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        try {
                            container.api.reversePayment(pay.id, ReversePaymentRequest(reason.trim()))
                            reverseTargetPayment = null
                            feedback = "Reversed payment #PAY-${pay.id}."
                            loadAll(true)
                        } catch (t: Throwable) {
                            err = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Confirm Reverse") }
            },
            dismissButton = { TextButton(onClick = { reverseTargetPayment = null }) { Text("Cancel") } },
        )
    }

    deletePaymentTarget?.let { pay ->
        ConfirmActionDialog(
            title = "Delete Payment #PAY-${pay.id}",
            message = "Permanently delete payment of ${formatInr(pay.amount)} for ${pay.studentName}?",
            onDismiss = { deletePaymentTarget = null },
            onConfirm = {
                scope.launch {
                    try {
                        container.api.deletePayment(pay.id)
                        deletePaymentTarget = null
                        feedback = "Deleted payment #PAY-${pay.id}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        deletePaymentTarget = null
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }
}

@Composable
private fun SummaryStripCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    valueColor: Color = LocalMitColors.current.ink,
    accentBg: Color = LocalMitColors.current.surface,
) {
    val colors = LocalMitColors.current
    Surface(
        color = accentBg,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, colors.line),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = colors.muted)
            Text(
                value,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = valueColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ActiveFilterBar(
    searchQuery: String,
    statusLabel: String?,
    deptFilter: String,
    facultyFilter: String,
    batchFilter: String,
    moduleFilter: String,
    dateLabel: String?,
    onClearSearch: () -> Unit,
    onClearStatus: () -> Unit,
    onClearDept: () -> Unit,
    onClearFaculty: () -> Unit,
    onClearBatch: () -> Unit,
    onClearModule: () -> Unit,
    onClearDate: () -> Unit,
    onClearAll: () -> Unit,
) {
    val colors = LocalMitColors.current
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (searchQuery.isNotBlank()) ActiveChip("Search: $searchQuery", onClearSearch)
        if (!statusLabel.isNullOrBlank()) ActiveChip("Filter: $statusLabel", onClearStatus)
        if (deptFilter != "ALL") ActiveChip("Dept: $deptFilter", onClearDept)
        if (facultyFilter != "ALL") ActiveChip("Faculty: $facultyFilter", onClearFaculty)
        if (batchFilter != "ALL") ActiveChip("Batch: $batchFilter", onClearBatch)
        if (moduleFilter != "ALL") ActiveChip("Module: $moduleFilter", onClearModule)
        if (!dateLabel.isNullOrBlank()) ActiveChip("Date: $dateLabel", onClearDate)
        TextButton(
            onClick = onClearAll,
            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
            modifier = Modifier.height(28.dp),
        ) { Text("Clear all", style = MaterialTheme.typography.labelSmall, color = colors.brand) }
    }
}

@Composable
private fun ActiveChip(label: String, onRemove: () -> Unit) {
    InputChip(
        selected = true,
        onClick = onRemove,
        label = { Text(label, style = MaterialTheme.typography.labelSmall) },
        trailingIcon = { Icon(Icons.Outlined.Close, contentDescription = "Remove", modifier = Modifier.size(14.dp)) },
        modifier = Modifier.height(28.dp),
    )
}

@Composable
private fun DateFilterSheet(
    selectedMode: String,
    selectedDate: String,
    availableDates: List<String>,
    onSelect: (mode: String, specificDate: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMitColors.current
    var mode by remember { mutableStateOf(selectedMode) }
    var dateText by remember { mutableStateOf(selectedDate) }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Column {
                EyebrowText("DATE SCOPE")
                Text("Filter by date")
            }
        },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                FilterChipRow(
                    options = listOf(
                        "ALL" to "All dates",
                        "TODAY" to "Today",
                        "MONTH" to "This month",
                        "LAST30" to "Last 30 days",
                        "DATE" to "Specific date",
                    ),
                    selectedKey = mode,
                    onSelect = { mode = it },
                )
                if (mode == "DATE") {
                    OutlinedTextField(
                        value = dateText,
                        onValueChange = { dateText = it },
                        label = { Text("Date (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (availableDates.isNotEmpty()) {
                        Text("Recent active dates", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                        FilterChipRow(
                            options = availableDates.take(12).map { it to formatDateHeader(it) },
                            selectedKey = dateText,
                            onSelect = { dateText = it },
                        )
                    }
                }
            }
        },
        confirmButton = { Button(onClick = { onSelect(mode, dateText.trim()) }) { Text("Apply") } },
        dismissButton = { TextButton(onClick = { onSelect("ALL", "") }) { Text("Clear") } },
    )
}

@Composable
private fun RecordPaymentDialog(
    fee: FeeRecordDto?,
    feeCandidates: List<FeeRecordDto>,
    onSelectFee: (FeeRecordDto) -> Unit,
    onDismiss: () -> Unit,
    onSave: (feeId: Int, amount: String, method: String, reference: String, remarks: String, onErr: (String) -> Unit) -> Unit,
) {
    val colors = LocalMitColors.current
    var amount by remember(fee?.id) { mutableStateOf(fee?.balance ?: "") }
    var method by remember { mutableStateOf("CASH") }
    var reference by remember { mutableStateOf("") }
    var remarks by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var feePickerExpanded by remember { mutableStateOf(false) }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Column {
                EyebrowText("ACADEMIC RECORDS")
                Text(if (feeCandidates.isEmpty() && fee != null) "Record payment · ${fee.studentName}" else "Add payment")
            }
        },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                if (feeCandidates.isNotEmpty()) {
                    Text("Fee record *", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    Box {
                        OutlinedButton(
                            onClick = { feePickerExpanded = true },
                            modifier = Modifier.fillMaxWidth(),
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Text(
                                fee?.let { "${it.studentName} · ${it.courseName ?: "Course"} · Bal ${formatInr(it.balance)}" } ?: "Select a fee record",
                                modifier = Modifier.weight(1f),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Icon(Icons.Outlined.ExpandMore, contentDescription = null)
                        }
                        DropdownMenu(
                            expanded = feePickerExpanded,
                            onDismissRequest = { feePickerExpanded = false },
                            modifier = Modifier.heightIn(max = 280.dp),
                        ) {
                            feeCandidates.forEach { candidate ->
                                DropdownMenuItem(
                                    text = {
                                        Text("${candidate.studentName} · ${candidate.courseName ?: "Course"} · Bal ${formatInr(candidate.balance)}")
                                    },
                                    onClick = {
                                        onSelectFee(candidate)
                                        feePickerExpanded = false
                                    },
                                )
                            }
                        }
                    }
                } else if (fee != null) {
                    Surface(
                        color = colors.surfaceAlt,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(10.dp)) {
                            Text(fee.studentName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            Text(
                                "${fee.courseName ?: "Course"} · Remaining Balance ${formatInr(fee.balance)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted,
                            )
                        }
                    }
                }
                OutlinedTextField(value = amount, onValueChange = { amount = it }, label = { Text("Amount (₹) *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Text("Payment method", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                FilterChipRow(listOf("CASH" to "Cash", "BANK" to "Bank transfer", "CARD" to "Card", "OTHER" to "Other"), method) { method = it }
                OutlinedTextField(value = reference, onValueChange = { reference = it }, label = { Text("Reference / UTR / Receipt #") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Remarks (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = !busy && fee != null && (amount.toDoubleOrNull() ?: 0.0) > 0, onClick = {
                busy = true; err = null
                onSave(fee!!.id, amount.trim(), method, reference.trim(), remarks.trim()) { e -> busy = false; err = e }
            }) { Text(if (busy) "Saving..." else "Create payment") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun EditPaymentDialog(
    payment: PaymentDto,
    onDismiss: () -> Unit,
    onSave: (amount: String, method: String, reference: String, remarks: String, onErr: (String) -> Unit) -> Unit,
) {
    val colors = LocalMitColors.current
    var amount by remember { mutableStateOf(payment.amount) }
    var method by remember { mutableStateOf(payment.method) }
    var reference by remember { mutableStateOf(payment.reference) }
    var remarks by remember { mutableStateOf(payment.remarks) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Column {
                EyebrowText("ACADEMIC RECORDS")
                Text("Edit payment #PAY-${payment.id}")
            }
        },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                Surface(
                    color = colors.surfaceAlt,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, colors.line),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(10.dp)) {
                        Text(payment.studentName.ifBlank { "Fee #${payment.feeRecord}" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text(payment.courseName ?: "Course payment", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }
                OutlinedTextField(value = amount, onValueChange = { amount = it }, label = { Text("Amount (₹) *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Text("Payment method", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                FilterChipRow(listOf("CASH" to "Cash", "BANK" to "Bank transfer", "CARD" to "Card", "OTHER" to "Other"), method) { method = it }
                OutlinedTextField(value = reference, onValueChange = { reference = it }, label = { Text("Reference") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Remarks (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = !busy && (amount.toDoubleOrNull() ?: 0.0) > 0, onClick = {
                busy = true; err = null
                onSave(amount.trim(), method, reference.trim(), remarks.trim()) { e -> busy = false; err = e }
            }) { Text(if (busy) "Saving..." else "Save payment") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun EditFeeDialog(
    fee: FeeRecordDto,
    onDismiss: () -> Unit,
    onSave: (baseFee: String, discAmt: String, discReason: String, dueDate: String, statusValue: String, onErr: (String) -> Unit) -> Unit,
) {
    val colors = LocalMitColors.current
    var baseFee by remember { mutableStateOf(fee.baseFee) }
    var discAmt by remember { mutableStateOf(fee.discountAmount) }
    var discReason by remember { mutableStateOf(fee.discountReason) }
    var dueDate by remember { mutableStateOf(fee.dueDate ?: "") }
    var statusValue by remember { mutableStateOf(fee.status.ifBlank { "OPEN" }) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    val netPayable = maxOf(0.0, (baseFee.toDoubleOrNull() ?: 0.0) - (discAmt.toDoubleOrNull() ?: 0.0))

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Column {
                EyebrowText("ACADEMIC RECORDS")
                Text("Edit fee & discount")
            }
        },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                Surface(
                    color = colors.surfaceAlt,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, colors.line),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(10.dp)) {
                        Text(fee.studentName.ifBlank { "Enrollment #${fee.enrollment}" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text("${fee.courseName ?: "Course"} · Net Payable ${formatInr(netPayable)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = baseFee, onValueChange = { baseFee = it }, label = { Text("Base fee (₹)") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = dueDate, onValueChange = { dueDate = it }, label = { Text("Due date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = discAmt, onValueChange = { discAmt = it }, label = { Text("Discount (₹)") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = discReason, onValueChange = { discReason = it }, label = { Text("Occasion / reason") }, singleLine = true, modifier = Modifier.weight(1f))
                }
                Text("Discount occasion presets", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                FilterChipRow(
                    options = DISCOUNT_OCCASIONS.map { it to it },
                    selectedKey = discReason,
                    onSelect = { discReason = it },
                )
                Text("Status", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                FilterChipRow(
                    options = listOf("OPEN" to "Pending", "PAID" to "Paid", "WAIVED" to "Waived"),
                    selectedKey = statusValue,
                    onSelect = { statusValue = it },
                )
            }
        },
        confirmButton = {
            Button(enabled = !busy, onClick = {
                busy = true; err = null
                onSave(baseFee.trim(), discAmt.trim(), discReason.trim(), dueDate.trim(), statusValue) { e -> busy = false; err = e }
            }) { Text(if (busy) "Saving..." else "Save fee") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
