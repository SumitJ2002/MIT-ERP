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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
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

    var activeTab by remember { mutableIntStateOf(0) } // 0=By Student, 1=Transactions
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var feeRecords by remember { mutableStateOf<List<FeeRecordDto>>(emptyList()) }
    var payments by remember { mutableStateOf<List<PaymentDto>>(emptyList()) }

    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var deptFilter by remember { mutableStateOf("ALL") }
    var methodFilter by remember { mutableStateOf("ALL") }

    var detailFeeTarget by remember { mutableStateOf<FeeRecordDto?>(null) }
    var payTargetFee by remember { mutableStateOf<FeeRecordDto?>(null) }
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
                    val fDef = async { container.api.getFeeRecords(pageSize = 200).results }
                    val pDef = async { container.api.getPayments(pageSize = 200).results }
                    feeRecords = fDef.await()
                    payments = pDef.await()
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
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("By Student (${feeRecords.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Transactions (${payments.size})") })
        }

        if (!feedback.isNullOrBlank()) FeedbackBanner(feedback.orEmpty()) { feedback = null }
        if (errorMsg != null) Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() }) }

        if (loading && feeRecords.isEmpty()) {
            LoadingScreen("Loading fee ledger...")
        } else {
            val feeListState = rememberLazyListState()
            val payListState = rememberLazyListState()
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                if (activeTab == 0) {
                    val totalBilled = feeRecords.sumOf { it.totalFee.toDoubleOrNull() ?: 0.0 }
                    val totalCollected = feeRecords.sumOf { it.totalPaid.toDoubleOrNull() ?: 0.0 }
                    val totalDue = feeRecords.sumOf { it.balance.toDoubleOrNull() ?: 0.0 }
                    val overdueCount = feeRecords.count { it.isOverdue }
                    val depts = remember(feeRecords) { feeRecords.map { it.departmentName }.distinct().sorted() }

                    val q = searchQuery.trim().lowercase()
                    val filtered = feeRecords.filter { f ->
                        (statusFilter == "ALL" || (statusFilter == "OVERDUE" && f.isOverdue) || f.status == statusFilter) &&
                            (deptFilter == "ALL" || f.departmentName == deptFilter) &&
                            (q.isEmpty() || f.studentName.lowercase().contains(q) || f.admissionNumber.lowercase().contains(q) || (f.courseName ?: "").lowercase().contains(q))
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
                                    eyebrow = "Fees & Ledger",
                                    title = "Student Fee Ledgers",
                                    subtitle = "${filtered.size} ledgers · ${formatInr(totalDue)} pending",
                                    icon = Icons.Outlined.AccountBalanceWallet,
                                    actionLabel = "Export CSV",
                                    onAction = {
                                        shareCsvFile(
                                            context = context,
                                            fileName = "mit-fee-ledgers.csv",
                                            headers = listOf("Student", "Admission #", "Department", "Course", "Base Fee", "Discount", "Net Total", "Paid", "Balance", "Status", "Due Date"),
                                            rows = filtered.map { f ->
                                                listOf(f.studentName, f.admissionNumber, f.departmentName, f.courseName ?: "", f.baseFee, f.discountAmount, f.totalFee, f.totalPaid, f.balance, if (f.isOverdue) "OVERDUE" else f.status, f.dueDate ?: "")
                                            },
                                        )
                                    },
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                KpiCard("Collected", formatInr(totalCollected), accentColor = colors.success, modifier = Modifier.weight(1f))
                                KpiCard("Pending Due", formatInr(totalDue), subtext = if (overdueCount > 0) "$overdueCount overdue" else "", accentColor = if (overdueCount > 0) colors.danger else colors.warn, modifier = Modifier.weight(1f))
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Text("Total Billed: ${formatInr(totalBilled)} · Paid Ledgers: ${feeRecords.count { it.status == "PAID" }}", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                            Spacer(modifier = Modifier.height(8.dp))
                            MitSearchField(searchQuery, { searchQuery = it }, "Search student, admission #, course...")
                            Spacer(modifier = Modifier.height(8.dp))
                            FilterChipRow(
                                options = listOf("ALL" to "All", "OPEN" to "Open", "OVERDUE" to "Overdue", "PAID" to "Paid", "WAIVED" to "Waived"),
                                selectedKey = statusFilter,
                                onSelect = { statusFilter = it },
                            )
                            if (depts.size > 1) {
                                Spacer(modifier = Modifier.height(6.dp))
                                FilterChipRow(
                                    options = listOf("ALL" to "All Depts") + depts.map { it to it },
                                    selectedKey = deptFilter,
                                    onSelect = { deptFilter = it },
                                )
                            }
                        }

                        if (filtered.isEmpty()) {
                            item { EmptyState(title = "No fee records", message = "No student ledgers match the selected filter.") }
                        } else {
                            items(filtered, key = { it.id }) { fee ->
                                MitCard(onClick = { detailFeeTarget = fee }) {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(fee.studentName, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                            Text("${fee.admissionNumber} · ${fee.departmentName} · ${fee.courseName ?: "Course"}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                        }
                                        StatusBadge(text = if (fee.isOverdue) "OVERDUE" else fee.status)
                                    }
                                    Spacer(modifier = Modifier.height(10.dp))
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Column {
                                            Text("Total Fee", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                            Text(formatInr(fee.totalFee), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                        }
                                        Column {
                                            Text("Paid (${fee.paymentCount})", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                            Text(formatInr(fee.totalPaid), style = MaterialTheme.typography.bodyMedium, color = colors.success, fontWeight = FontWeight.SemiBold)
                                        }
                                        Column(horizontalAlignment = Alignment.End) {
                                            Text("Balance", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                            Text(
                                                formatInr(fee.balance),
                                                style = MaterialTheme.typography.bodyMedium,
                                                color = if ((fee.balance.toDoubleOrNull() ?: 0.0) > 0) colors.danger else colors.success,
                                                fontWeight = FontWeight.Bold,
                                            )
                                        }
                                    }
                                    if (canManage) {
                                        Spacer(modifier = Modifier.height(10.dp))
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            if (fee.status != "WAIVED" && (fee.balance.toDoubleOrNull() ?: 0.0) > 0) {
                                                Button(onClick = { payTargetFee = fee }, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) { Text("Record Payment") }
                                            }
                                            OutlinedButton(onClick = { editTargetFee = fee }, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) { Text("Adjust Fee") }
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
                    val q = searchQuery.trim().lowercase()
                    val filteredPay = payments.filter { p ->
                        (methodFilter == "ALL" || p.method == methodFilter) &&
                            (q.isEmpty() || p.studentName.lowercase().contains(q) || p.reference.lowercase().contains(q) || p.admissionNumber.lowercase().contains(q))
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
                                    eyebrow = "Payment Receipts",
                                    title = "Fee Transactions",
                                    subtitle = "${filteredPay.size} recorded receipts",
                                    icon = Icons.Outlined.ReceiptLong,
                                    actionLabel = "Export CSV",
                                    onAction = {
                                        shareCsvFile(
                                            context = context,
                                            fileName = "mit-payment-transactions.csv",
                                            headers = listOf("Receipt ID", "Student", "Admission #", "Amount", "Method", "Paid At", "Reference", "Status", "Remarks"),
                                            rows = filteredPay.map { p ->
                                                listOf("#PAY-${p.id}", p.studentName, p.admissionNumber, p.amount, p.method, p.paidAt.take(19), p.reference, if (p.reversedAt != null) "REVERSED" else "ACTIVE", p.remarks)
                                            },
                                        )
                                    },
                                )
                                Spacer(modifier = Modifier.height(10.dp))
                                MitSearchField(searchQuery, { searchQuery = it }, "Search receipt, student, reference...")
                                Spacer(modifier = Modifier.height(8.dp))
                                FilterChipRow(
                                    options = listOf("ALL" to "All Methods", "CASH" to "Cash", "BANK" to "Bank", "CARD" to "Card", "OTHER" to "Other"),
                                    selectedKey = methodFilter,
                                    onSelect = { methodFilter = it },
                                )
                            }

                        items(filteredPay, key = { it.id }) { pay ->
                            MitCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(pay.studentName, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                        Text("#PAY-${pay.id} · ${pay.method} · ${pay.paidAt.take(10)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(formatInr(pay.amount), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = if (pay.reversedAt != null) colors.muted else colors.success)
                                        if (pay.reversedAt != null) StatusBadge(text = "REVERSED", tone = BadgeTone.DANGER)
                                    }
                                }
                                if (pay.reference.isNotBlank() || pay.remarks.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(listOfNotNull(pay.reference.ifBlank { null }, pay.remarks.ifBlank { null }).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    OutlinedButton(onClick = { printPaymentReceipt(context, pay) }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)) {
                                        Icon(Icons.Outlined.Print, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text("Print")
                                    }
                                    OutlinedButton(onClick = { sharePaymentReceipt(context, pay) }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)) {
                                        Icon(Icons.Outlined.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text("Share")
                                    }
                                    if (canManage && pay.reversedAt == null) {
                                        TextButton(onClick = { editPaymentTarget = pay }) { Text("Edit") }
                                        TextButton(onClick = { reverseTargetPayment = pay }) { Text("Reverse", color = colors.danger) }
                                    }
                                    if (canManage) {
                                        TextButton(onClick = { deletePaymentTarget = pay }) { Text("Delete", color = colors.danger) }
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

    detailFeeTarget?.let { fee ->
        val relatedPayments = payments.filter { it.feeRecord == fee.id }
        AlertDialog(
            onDismissRequest = { detailFeeTarget = null },
            title = { Text("${fee.studentName} · Fee Ledger") },
            text = {
                Column(modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    DetailRow("Admission #", fee.admissionNumber)
                    DetailRow("Course", fee.courseName ?: "Course")
                    DetailRow("Base Fee", formatInr(fee.baseFee))
                    DetailRow("Discount", "${formatInr(fee.discountAmount)} ${fee.discountReason.let { if (it.isNotBlank()) "($it)" else "" }}")
                    DetailRow("Net Total", formatInr(fee.totalFee))
                    DetailRow("Paid", formatInr(fee.totalPaid))
                    DetailRow("Balance", formatInr(fee.balance))
                    DetailRow("Due Date", fee.dueDate ?: "Not set")
                    DetailRow("Status", if (fee.isOverdue) "OVERDUE" else fee.status)
                    HorizontalDivider()
                    Text("Payments (${relatedPayments.size})", style = MaterialTheme.typography.titleSmall)
                    if (relatedPayments.isEmpty()) Text("No payments recorded yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    else relatedPayments.forEach { p ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("#PAY-${p.id} · ${formatInr(p.amount)} (${p.method})", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                                Text(p.paidAt.take(10) + if (p.reversedAt != null) " · REVERSED" else "", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                            }
                            IconButton(onClick = { printPaymentReceipt(context, p) }) { Icon(Icons.Outlined.Print, contentDescription = "Print", modifier = Modifier.size(18.dp)) }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { detailFeeTarget = null }) { Text("Close") } },
        )
    }

    payTargetFee?.let { fee ->
        RecordPaymentDialog(
            fee = fee,
            onDismiss = { payTargetFee = null },
            onSave = { amount, method, ref, remarks, onErr ->
                scope.launch {
                    try {
                        container.api.createPayment(PaymentCreateRequest(fee.id, amount, method, ref, remarks))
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
            onSave = { baseFee, discAmt, discReason, dueDate, statusOverride, onErr ->
                scope.launch {
                    try {
                        container.api.updateFeeRecord(
                            fee.id,
                            buildJsonObject {
                                put("base_fee", baseFee)
                                put("discount_amount", discAmt)
                                put("discount_reason", discReason)
                                if (dueDate.isNotBlank()) put("due_date", dueDate)
                                if (statusOverride == "WAIVED") put("status", "WAIVED")
                            },
                        )
                        editTargetFee = null
                        feedback = "Updated fee record for ${fee.studentName}."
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
        AlertDialog(
            onDismissRequest = { reverseTargetPayment = null },
            title = { Text("Reverse Payment #PAY-${pay.id}?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (err != null) ErrorBanner(err.orEmpty())
                    Text("Reverse ${formatInr(pay.amount)} recorded for ${pay.studentName}?")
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
private fun RecordPaymentDialog(
    fee: FeeRecordDto,
    onDismiss: () -> Unit,
    onSave: (amount: String, method: String, reference: String, remarks: String, onErr: (String) -> Unit) -> Unit,
) {
    var amount by remember { mutableStateOf(fee.balance) }
    var method by remember { mutableStateOf("CASH") }
    var reference by remember { mutableStateOf("") }
    var remarks by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Record Payment · ${fee.studentName}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                Text("Remaining Balance: ${formatInr(fee.balance)}", style = MaterialTheme.typography.titleSmall)
                OutlinedTextField(value = amount, onValueChange = { amount = it }, label = { Text("Amount (INR)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                FilterChipRow(listOf("CASH" to "Cash", "BANK" to "Bank", "CARD" to "Card", "OTHER" to "Other"), method) { method = it }
                OutlinedTextField(value = reference, onValueChange = { reference = it }, label = { Text("Reference / UTR / Receipt #") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Remarks") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = !busy && (amount.toDoubleOrNull() ?: 0.0) > 0, onClick = {
                busy = true; err = null
                onSave(amount.trim(), method, reference.trim(), remarks.trim()) { e -> busy = false; err = e }
            }) { Text(if (busy) "Saving..." else "Save Payment") }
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
    var amount by remember { mutableStateOf(payment.amount) }
    var method by remember { mutableStateOf(payment.method) }
    var reference by remember { mutableStateOf(payment.reference) }
    var remarks by remember { mutableStateOf(payment.remarks) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Edit Payment #PAY-${payment.id}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                OutlinedTextField(value = amount, onValueChange = { amount = it }, label = { Text("Amount (INR)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                FilterChipRow(listOf("CASH" to "Cash", "BANK" to "Bank", "CARD" to "Card", "OTHER" to "Other"), method) { method = it }
                OutlinedTextField(value = reference, onValueChange = { reference = it }, label = { Text("Reference") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Remarks") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = !busy && (amount.toDoubleOrNull() ?: 0.0) > 0, onClick = {
                busy = true; err = null
                onSave(amount.trim(), method, reference.trim(), remarks.trim()) { e -> busy = false; err = e }
            }) { Text(if (busy) "Saving..." else "Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun EditFeeDialog(
    fee: FeeRecordDto,
    onDismiss: () -> Unit,
    onSave: (baseFee: String, discAmt: String, discReason: String, dueDate: String, statusOverride: String?, onErr: (String) -> Unit) -> Unit,
) {
    var baseFee by remember { mutableStateOf(fee.baseFee) }
    var discAmt by remember { mutableStateOf(fee.discountAmount) }
    var discReason by remember { mutableStateOf(fee.discountReason) }
    var dueDate by remember { mutableStateOf(fee.dueDate ?: "") }
    var waive by remember { mutableStateOf(fee.status == "WAIVED") }
    var err by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Adjust Fee · ${fee.studentName}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                OutlinedTextField(value = baseFee, onValueChange = { baseFee = it }, label = { Text("Base Fee") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = discAmt, onValueChange = { discAmt = it }, label = { Text("Discount Amount") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = discReason, onValueChange = { discReason = it }, label = { Text("Discount Reason") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = dueDate, onValueChange = { dueDate = it }, label = { Text("Due Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = waive, onCheckedChange = { waive = it })
                    Text("Mark fee record as WAIVED")
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                onSave(baseFee.trim(), discAmt.trim(), discReason.trim(), dueDate.trim(), if (waive) "WAIVED" else null) { e -> err = e }
            }) { Text("Save Changes") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
