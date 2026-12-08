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
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var feeRecords by remember { mutableStateOf<List<FeeRecordDto>>(emptyList()) }
    var payments by remember { mutableStateOf<List<PaymentDto>>(emptyList()) }

    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("ALL") }
    var methodFilter by remember { mutableStateOf("ALL") }

    var payTargetFee by remember { mutableStateOf<FeeRecordDto?>(null) }
    var editTargetFee by remember { mutableStateOf<FeeRecordDto?>(null) }
    var reverseTargetPayment by remember { mutableStateOf<PaymentDto?>(null) }

    fun loadAll() {
        scope.launch {
            loading = true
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
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("By Student (${feeRecords.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Transactions (${payments.size})") })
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

        if (loading && feeRecords.isEmpty()) {
            LoadingScreen("Loading fee ledger...")
        } else if (activeTab == 0) {
            val totalBilled = feeRecords.sumOf { it.totalFee.toDoubleOrNull() ?: 0.0 }
            val totalCollected = feeRecords.sumOf { it.totalPaid.toDoubleOrNull() ?: 0.0 }
            val totalDue = feeRecords.sumOf { it.balance.toDoubleOrNull() ?: 0.0 }

            val q = searchQuery.trim().lowercase()
            val filtered = feeRecords.filter { f ->
                (statusFilter == "ALL" ||
                    (statusFilter == "OVERDUE" && f.isOverdue) ||
                    f.status == statusFilter) &&
                    (q.isEmpty() || f.studentName.lowercase().contains(q) || f.admissionNumber.lowercase().contains(q) || (f.courseName ?: "").lowercase().contains(q))
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        KpiCard("Collected", formatInr(totalCollected), accentColor = colors.success, modifier = Modifier.weight(1f))
                        KpiCard("Pending Due", formatInr(totalDue), accentColor = colors.warn, modifier = Modifier.weight(1f))
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Text("Total Billed: ${formatInr(totalBilled)}", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                    Spacer(modifier = Modifier.height(8.dp))
                    MitSearchField(searchQuery, { searchQuery = it }, "Search student, admission #, course...")
                    Spacer(modifier = Modifier.height(8.dp))
                    FilterChipRow(
                        options = listOf("ALL" to "All", "OPEN" to "Open", "OVERDUE" to "Overdue", "PAID" to "Paid", "WAIVED" to "Waived"),
                        selectedKey = statusFilter,
                        onSelect = { statusFilter = it },
                    )
                }

                if (filtered.isEmpty()) {
                    item { EmptyState(title = "No fee records", message = "No student ledgers match the selected filter.") }
                } else {
                    items(filtered, key = { it.id }) { fee ->
                        MitCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(fee.studentName, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                    Text("${fee.admissionNumber} · ${fee.courseName ?: "Course"}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                                StatusBadge(
                                    text = if (fee.isOverdue) "OVERDUE" else fee.status,
                                )
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Column {
                                    Text("Total Fee", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                    Text(formatInr(fee.totalFee), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                }
                                Column {
                                    Text("Paid", style = MaterialTheme.typography.labelSmall, color = colors.muted)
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
                                        Button(
                                            onClick = { payTargetFee = fee },
                                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                        ) { Text("Record Payment") }
                                    }
                                    OutlinedButton(
                                        onClick = { editTargetFee = fee },
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                    ) { Text("Adjust Fee") }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            val q = searchQuery.trim().lowercase()
            val filteredPay = payments.filter { p ->
                (methodFilter == "ALL" || p.method == methodFilter) &&
                    (q.isEmpty() || p.studentName.lowercase().contains(q) || p.reference.lowercase().contains(q) || p.admissionNumber.lowercase().contains(q))
            }
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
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
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(pay.studentName, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                Text("#PAY-${pay.id} · ${pay.method} · ${pay.paidAt.take(10)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(formatInr(pay.amount), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = if (pay.reversedAt != null) colors.muted else colors.success)
                                if (pay.reversedAt != null) {
                                    StatusBadge(text = "REVERSED", tone = BadgeTone.DANGER)
                                }
                            }
                        }
                        if (pay.reference.isNotBlank() || pay.remarks.isNotBlank()) {
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                listOfNotNull(pay.reference.ifBlank { null }, pay.remarks.ifBlank { null }).joinToString(" · "),
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted,
                            )
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { printPaymentReceipt(context, pay) }) {
                                Icon(Icons.Outlined.Print, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Print")
                            }
                            OutlinedButton(onClick = { sharePaymentReceipt(context, pay) }) {
                                Icon(Icons.Outlined.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Share")
                            }
                            if (canManage && pay.reversedAt == null) {
                                TextButton(onClick = { reverseTargetPayment = pay }) {
                                    Text("Reverse", color = colors.danger)
                                }
                            }
                        }
                    }
                }
            }
        }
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
                        loadAll()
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
            onSave = { baseFee, discAmt, discReason, statusOverride, onErr ->
                scope.launch {
                    try {
                        container.api.updateFeeRecord(
                            fee.id,
                            buildJsonObject {
                                put("base_fee", baseFee)
                                put("discount_amount", discAmt)
                                put("discount_reason", discReason)
                                if (statusOverride == "WAIVED") put("status", "WAIVED")
                            },
                        )
                        editTargetFee = null
                        feedback = "Updated fee record for ${fee.studentName}."
                        loadAll()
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
                            loadAll()
                        } catch (t: Throwable) {
                            err = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Confirm Reverse") }
            },
            dismissButton = { TextButton(onClick = { reverseTargetPayment = null }) { Text("Cancel") } },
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
                FilterChipRow(
                    options = listOf("CASH" to "Cash", "BANK" to "Bank", "CARD" to "Card", "OTHER" to "Other"),
                    selectedKey = method,
                    onSelect = { method = it },
                )
                OutlinedTextField(value = reference, onValueChange = { reference = it }, label = { Text("Reference / UTR / Receipt #") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Remarks") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                enabled = !busy && (amount.toDoubleOrNull() ?: 0.0) > 0,
                onClick = {
                    busy = true
                    err = null
                    onSave(amount.trim(), method, reference.trim(), remarks.trim()) { e -> busy = false; err = e }
                },
            ) { Text(if (busy) "Saving..." else "Save Payment") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun EditFeeDialog(
    fee: FeeRecordDto,
    onDismiss: () -> Unit,
    onSave: (baseFee: String, discAmt: String, discReason: String, statusOverride: String?, onErr: (String) -> Unit) -> Unit,
) {
    var baseFee by remember { mutableStateOf(fee.baseFee) }
    var discAmt by remember { mutableStateOf(fee.discountAmount) }
    var discReason by remember { mutableStateOf(fee.discountReason) }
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
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = waive, onCheckedChange = { waive = it })
                    Text("Mark fee record as WAIVED")
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                onSave(baseFee.trim(), discAmt.trim(), discReason.trim(), if (waive) "WAIVED" else null) { e -> err = e }
            }) { Text("Save Changes") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
