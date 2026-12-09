package com.milestoneinstitute.miterp.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.milestoneinstitute.miterp.core.network.dto.PaymentDto
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.core.theme.ThemePreference
import com.milestoneinstitute.miterp.core.update.AppUpdateInfo
import com.milestoneinstitute.miterp.core.update.GitHubUpdater
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.text.NumberFormat
import java.util.Locale

@Composable
fun MitCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    backgroundColor: Color = LocalMitColors.current.surface,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = LocalMitColors.current
    val baseModifier = modifier
        .fillMaxWidth()
        .clip(MaterialTheme.shapes.medium)
        .let { if (onClick != null) it.clickable(onClick = onClick) else it }

    Surface(
        modifier = baseModifier,
        shape = MaterialTheme.shapes.medium,
        color = backgroundColor,
        border = BorderStroke(1.dp, colors.line),
        tonalElevation = 0.dp,
    ) {
        Column(modifier = Modifier.padding(contentPadding), content = content)
    }
}

@Composable
fun KpiCard(
    label: String,
    value: String,
    subtext: String = "",
    icon: ImageVector? = null,
    accentColor: Color = LocalMitColors.current.brand,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
) {
    val colors = LocalMitColors.current
    MitCard(modifier = modifier, onClick = onClick, contentPadding = PaddingValues(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = colors.muted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            if (icon != null) {
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(accentColor.copy(alpha = 0.12f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = accentColor,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
        }
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = value,
            style = MaterialTheme.typography.headlineMedium,
            color = colors.ink,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        if (subtext.isNotBlank()) {
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = subtext,
                style = MaterialTheme.typography.bodySmall,
                color = colors.muted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

enum class BadgeTone {
    BRAND, SUCCESS, DANGER, WARN, INFO, NEUTRAL
}

fun toneForStatus(status: String): BadgeTone {
    return when (status.uppercase()) {
        "ACTIVE", "PAID", "PRESENT", "APPROVED", "DONE", "COMPLETED", "CONVERTED", "REVIEWED", "ELIGIBLE" -> BadgeTone.SUCCESS
        "ABSENT", "ARCHIVED", "CANCELLED", "REJECTED", "OVERDUE", "DELETE", "LOGIN_FAILED" -> BadgeTone.DANGER
        "LATE", "OPEN", "PENDING", "PLANNED", "IN_PROGRESS", "FOLLOW_UP", "DEMO_SCHEDULED", "SUBMITTED", "PAUSED" -> BadgeTone.WARN
        "LEAVE", "NOTICE", "EVENT", "ONGOING", "CONTACTED", "NEW", "STAFF", "FACULTY" -> BadgeTone.INFO
        "ADMIN" -> BadgeTone.BRAND
        else -> BadgeTone.NEUTRAL
    }
}

@Composable
fun StatusBadge(
    text: String,
    tone: BadgeTone = toneForStatus(text),
    modifier: Modifier = Modifier,
) {
    val colors = LocalMitColors.current
    val (fg, bg) = when (tone) {
        BadgeTone.BRAND -> colors.brand to colors.brandSoftBg
        BadgeTone.SUCCESS -> colors.success to colors.successSoftBg
        BadgeTone.DANGER -> colors.danger to colors.dangerSoftBg
        BadgeTone.WARN -> colors.warn to colors.warnSoftBg
        BadgeTone.INFO -> colors.info to colors.infoSoftBg
        BadgeTone.NEUTRAL -> colors.muted to colors.surfaceMuted
    }
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = bg,
    ) {
        Text(
            text = text.replace('_', ' ').lowercase().replaceFirstChar { it.uppercase() },
            color = fg,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
        )
    }
}

@Composable
fun RoleBadge(role: String, modifier: Modifier = Modifier) {
    val label = when (role.uppercase()) {
        "ADMIN" -> "Admin"
        "STAFF" -> "Managing Staff"
        "FACULTY" -> "Faculty"
        "STUDENT" -> "Student"
        else -> role
    }
    StatusBadge(text = label, tone = toneForStatus(role), modifier = modifier)
}

@Composable
fun MitSearchField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String = "Search...",
    modifier: Modifier = Modifier,
) {
    val colors = LocalMitColors.current
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        singleLine = true,
        placeholder = { Text(placeholder, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, tint = colors.muted) },
        trailingIcon = {
            if (value.isNotEmpty()) {
                IconButton(onClick = { onValueChange("") }) {
                    Icon(Icons.Outlined.Close, contentDescription = "Clear search", tint = colors.muted)
                }
            }
        },
        shape = MaterialTheme.shapes.small,
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = colors.brand,
            unfocusedBorderColor = colors.line,
            focusedContainerColor = colors.surface,
            unfocusedContainerColor = colors.surface,
        ),
        modifier = modifier.fillMaxWidth(),
    )
}

@Composable
fun FilterChipRow(
    options: List<Pair<String, String>>,
    selectedKey: String,
    modifier: Modifier = Modifier,
    onSelect: (String) -> Unit,
) {
    val colors = LocalMitColors.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        options.forEach { (key, label) ->
            val selected = key == selectedKey
            FilterChip(
                selected = selected,
                onClick = { onSelect(key) },
                label = { Text(label, maxLines = 1) },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = colors.brandSoftBg,
                    selectedLabelColor = colors.brand,
                    containerColor = colors.surface,
                    labelColor = colors.muted,
                ),
                border = FilterChipDefaults.filterChipBorder(
                    enabled = true,
                    selected = selected,
                    borderColor = colors.line,
                    selectedBorderColor = colors.brand,
                ),
            )
        }
    }
}

@Composable
fun SectionHeader(
    title: String,
    subtitle: String = "",
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    val colors = LocalMitColors.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.headlineSmall, color = colors.ink)
            if (subtitle.isNotBlank()) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = colors.muted)
            }
        }
        if (actionLabel != null && onAction != null) {
            Button(
                onClick = onAction,
                shape = MaterialTheme.shapes.small,
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
            ) {
                Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text(actionLabel)
            }
        }
    }
}

@Composable
fun DetailRow(label: String, value: String) {
    val colors = LocalMitColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top,
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = colors.muted, modifier = Modifier.weight(0.4f))
        Spacer(modifier = Modifier.width(12.dp))
        Text(
            value.ifBlank { "—" },
            style = MaterialTheme.typography.bodyMedium,
            color = colors.ink,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.weight(0.6f),
        )
    }
}

@Composable
fun EmptyState(
    icon: ImageVector = Icons.Outlined.Inbox,
    title: String,
    message: String = "",
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    val colors = LocalMitColors.current
    MitCard(contentPadding = PaddingValues(28.dp)) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Icon(icon, contentDescription = null, tint = colors.muted, modifier = Modifier.size(40.dp))
            Spacer(modifier = Modifier.height(10.dp))
            Text(title, style = MaterialTheme.typography.titleMedium, color = colors.ink)
            if (message.isNotBlank()) {
                Spacer(modifier = Modifier.height(4.dp))
                Text(message, style = MaterialTheme.typography.bodySmall, color = colors.muted)
            }
            if (actionLabel != null && onAction != null) {
                Spacer(modifier = Modifier.height(14.dp))
                OutlinedButton(onClick = onAction) { Text(actionLabel) }
            }
        }
    }
}

@Composable
fun ErrorBanner(message: String, onRetry: (() -> Unit)? = null) {
    val colors = LocalMitColors.current
    Surface(
        shape = MaterialTheme.shapes.small,
        color = colors.dangerSoftBg,
        border = BorderStroke(1.dp, colors.danger.copy(alpha = 0.25f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.ErrorOutline, contentDescription = null, tint = colors.danger, modifier = Modifier.size(20.dp))
            Spacer(modifier = Modifier.width(10.dp))
            Text(message, style = MaterialTheme.typography.bodySmall, color = colors.danger, modifier = Modifier.weight(1f))
            if (onRetry != null) {
                TextButton(onClick = onRetry) { Text("Retry", color = colors.danger) }
            }
        }
    }
}

@Composable
fun OfflineBanner(message: String? = null) {
    val colors = LocalMitColors.current
    Surface(
        color = colors.warnSoftBg,
        border = BorderStroke(1.dp, colors.warn.copy(alpha = 0.25f)),
        shape = MaterialTheme.shapes.small,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.CloudOff, contentDescription = null, tint = colors.warn, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = message ?: "Showing offline cached data. Pull or tap refresh once connected.",
                style = MaterialTheme.typography.bodySmall,
                color = colors.warn,
            )
        }
    }
}

@Composable
fun LoadingScreen(message: String = "Loading...") {
    val colors = LocalMitColors.current
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 48.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            CircularProgressIndicator(color = colors.brand)
            Spacer(modifier = Modifier.height(12.dp))
            Text(message, style = MaterialTheme.typography.bodySmall, color = colors.muted)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MitPullToRefreshBox(
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = onRefresh,
        modifier = modifier.fillMaxSize(),
        content = content,
    )
}

@Composable
fun FeedbackBanner(message: String, onDismiss: () -> Unit) {
    val colors = LocalMitColors.current
    Surface(
        color = colors.successSoftBg,
        border = BorderStroke(1.dp, colors.success.copy(alpha = 0.25f)),
        shape = MaterialTheme.shapes.small,
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = colors.success, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(8.dp))
            Text(message, color = colors.success, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
            TextButton(onClick = onDismiss) { Text("Dismiss", color = colors.success) }
        }
    }
}

@Composable
fun AvatarCircle(
    name: String,
    imageUrl: String? = null,
    size: Dp = 42.dp,
    modifier: Modifier = Modifier,
) {
    val colors = LocalMitColors.current
    val initials = name.trim()
        .split(" ")
        .filter { it.isNotBlank() }
        .take(2)
        .mapNotNull { it.firstOrNull()?.uppercaseChar() }
        .joinToString("")
        .ifBlank { "M" }

    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(colors.brandSoftBg),
        contentAlignment = Alignment.Center,
    ) {
        if (!imageUrl.isNullOrBlank()) {
            AsyncImage(
                model = imageUrl,
                contentDescription = name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            Text(
                text = initials,
                color = colors.brand,
                style = if (size >= 52.dp) MaterialTheme.typography.titleMedium else MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}

@Composable
fun ConfirmActionDialog(
    title: String,
    message: String,
    confirmLabel: String = "Delete",
    isDestructive: Boolean = true,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit,
) {
    val colors = LocalMitColors.current
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(message, style = MaterialTheme.typography.bodyMedium) },
        confirmButton = {
            Button(
                onClick = onConfirm,
                colors = if (isDestructive) {
                    ButtonDefaults.buttonColors(containerColor = colors.danger, contentColor = colors.onBrand)
                } else {
                    ButtonDefaults.buttonColors()
                },
            ) { Text(confirmLabel) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}

fun uriToMultipartPart(
    context: Context,
    uri: Uri,
    partName: String,
    fallbackFileName: String = "upload.jpg",
): MultipartBody.Part? {
    val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
    val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
    val ext = when {
        mime.contains("png") -> "png"
        mime.contains("webp") -> "webp"
        mime.contains("gif") -> "gif"
        else -> "jpg"
    }
    val reqBody = bytes.toRequestBody(mime.toMediaTypeOrNull())
    val fileName = "${fallbackFileName.substringBeforeLast('.')}.$ext"
    return MultipartBody.Part.createFormData(partName, fileName, reqBody)
}

@Composable
fun EyebrowText(
    text: String,
    color: Color = LocalMitColors.current.brand,
    modifier: Modifier = Modifier,
) {
    Text(
        text = text.uppercase(),
        color = color,
        style = MaterialTheme.typography.labelSmall.copy(
            fontWeight = FontWeight.Bold,
            letterSpacing = 1.2.sp,
        ),
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = modifier,
    )
}

@Composable
fun PageTitleCard(
    eyebrow: String,
    title: String,
    subtitle: String,
    icon: ImageVector,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    val colors = LocalMitColors.current
    MitCard(contentPadding = PaddingValues(16.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = colors.brandSoftBg,
                border = BorderStroke(1.dp, colors.brand.copy(alpha = 0.25f)),
                modifier = Modifier.size(44.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(icon, contentDescription = null, tint = colors.brand, modifier = Modifier.size(22.dp))
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                EyebrowText(eyebrow)
                Text(title, style = MaterialTheme.typography.headlineSmall, color = colors.ink)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = colors.muted)
            }
            if (actionLabel != null && onAction != null) {
                Button(
                    onClick = onAction,
                    shape = MaterialTheme.shapes.small,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Text(actionLabel, maxLines = 1)
                }
            }
        }
    }
}

@Composable
fun ThemeSegmentedControl(
    selected: ThemePreference,
    onSelect: (ThemePreference) -> Unit,
) {
    val colors = LocalMitColors.current
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = colors.surfaceAlt,
        border = BorderStroke(1.dp, colors.line),
    ) {
        Row(modifier = Modifier.padding(3.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            ThemePreference.entries.forEach { pref ->
                val active = pref == selected
                val label = when (pref) {
                    ThemePreference.SYSTEM -> "Auto"
                    ThemePreference.LIGHT -> "Light"
                    ThemePreference.DARK -> "Dark"
                }
                Surface(
                    onClick = { onSelect(pref) },
                    shape = RoundedCornerShape(999.dp),
                    color = if (active) colors.brand else Color.Transparent,
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = if (active) colors.onBrand else colors.muted,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    )
                }
            }
        }
    }
}

@Composable
fun UpdateAvailableBanner(
    updateInfo: AppUpdateInfo,
    onClick: () -> Unit,
) {
    val colors = LocalMitColors.current
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.medium,
        color = colors.brandSoftBg,
        border = BorderStroke(1.dp, colors.brand.copy(alpha = 0.4f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.SystemUpdate, contentDescription = null, tint = colors.brand, modifier = Modifier.size(20.dp))
            Spacer(modifier = Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text("Update Available · ${updateInfo.latestTag}", style = MaterialTheme.typography.titleSmall, color = colors.ink)
                Text("Tap to download & install from GitHub", style = MaterialTheme.typography.labelSmall, color = colors.muted)
            }
            Text("Update", style = MaterialTheme.typography.labelLarge, color = colors.brand)
        }
    }
}

@Composable
fun UpdatePromptDialog(
    context: Context,
    updateInfo: AppUpdateInfo?,
    isChecking: Boolean,
    isDownloading: Boolean,
    progress: Float,
    statusMessage: String?,
    onCheckNow: () -> Unit,
    onDownloadAndInstall: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMitColors.current
    AlertDialog(
        onDismissRequest = { if (!isDownloading) onDismiss() },
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Outlined.SystemUpdate, contentDescription = null, tint = colors.brand)
                Text(if (updateInfo?.isUpdateAvailable == true) "Update Available (${updateInfo.latestTag})" else "MIT-ERP App Updates")
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (updateInfo != null) {
                    DetailRow("Installed", "v${updateInfo.currentVersion}")
                    DetailRow("Latest GitHub", updateInfo.latestTag)
                    if (updateInfo.apkSizeBytes > 0L) {
                        val sizeMb = String.format(Locale.US, "%.2f MB", updateInfo.apkSizeBytes / (1024.0 * 1024.0))
                        DetailRow("APK Size", sizeMb)
                    }
                    if (updateInfo.releaseNotes.isNotBlank()) {
                        HorizontalDivider()
                        Text(
                            text = updateInfo.releaseNotes,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.ink,
                        )
                    }
                } else {
                    Text("Check GitHub Releases (SumitJ2002/MIT-ERP) for newer APK versions.", style = MaterialTheme.typography.bodySmall)
                }

                if (isDownloading) {
                    LinearProgressIndicator(
                        progress = { progress },
                        color = colors.brand,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Text("${(progress * 100).toInt()}% downloaded", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                }

                if (!statusMessage.isNullOrBlank()) {
                    Text(statusMessage, style = MaterialTheme.typography.bodySmall, color = colors.brand)
                }
            }
        },
        confirmButton = {
            if (updateInfo?.isUpdateAvailable == true) {
                Button(enabled = !isDownloading, onClick = onDownloadAndInstall) {
                    Text(if (isDownloading) "Downloading..." else "Download & Install")
                }
            } else {
                Button(enabled = !isChecking && !isDownloading, onClick = onCheckNow) {
                    Text(if (isChecking) "Checking..." else "Check Now")
                }
            }
        },
        dismissButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (updateInfo != null) {
                    TextButton(enabled = !isDownloading, onClick = { GitHubUpdater.openReleasePage(context, updateInfo.releasePageUrl) }) {
                        Text("GitHub")
                    }
                }
                TextButton(enabled = !isDownloading, onClick = onDismiss) { Text("Close") }
            }
        },
    )
}

fun formatInr(amountRaw: String?): String {
    val num = amountRaw?.toDoubleOrNull() ?: 0.0
    val format = NumberFormat.getCurrencyInstance(Locale("en", "IN"))
    return format.format(num)
}

fun formatInr(amount: Double): String {
    val format = NumberFormat.getCurrencyInstance(Locale("en", "IN"))
    return format.format(amount)
}

fun sharePaymentReceipt(context: Context, payment: PaymentDto) {
    val summary = buildString {
        appendLine("MILESTONE INSTITUTE OF TECHNOLOGY — FEE RECEIPT")
        appendLine("Receipt #PAY-${payment.id}")
        appendLine("Student: ${payment.studentName} (${payment.admissionNumber})")
        appendLine("Course: ${payment.courseName ?: "Course"}")
        appendLine("Amount Paid: ${formatInr(payment.amount)}")
        appendLine("Method: ${payment.method}")
        if (payment.reference.isNotBlank()) appendLine("Reference: ${payment.reference}")
        appendLine("Date: ${payment.paidAt.take(19).replace('T', ' ')}")
        appendLine("Remaining Balance: ${formatInr(payment.feeBalance)}")
        if (payment.reversedAt != null) appendLine("Status: REVERSED")
    }
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_SUBJECT, "MIT-ERP Receipt #PAY-${payment.id}")
        putExtra(Intent.EXTRA_TEXT, summary)
    }
    context.startActivity(Intent.createChooser(intent, "Share Payment Receipt"))
}

fun printPaymentReceipt(context: Context, payment: PaymentDto) {
    val html = """
        <html><body style="font-family:sans-serif;padding:24px;color:#171717;">
        <h2 style="color:#C25000;margin-bottom:4px;">Milestone Institute of Technology</h2>
        <p style="color:#6F6D69;margin-top:0;">Official Fee Payment Receipt — #PAY-${payment.id}</p>
        <hr/>
        <p><strong>Student:</strong> ${payment.studentName} (${payment.admissionNumber})</p>
        <p><strong>Course:</strong> ${payment.courseName ?: "Course"}</p>
        <p><strong>Amount Paid:</strong> ${formatInr(payment.amount)}</p>
        <p><strong>Payment Method:</strong> ${payment.method}</p>
        <p><strong>Reference:</strong> ${payment.reference.ifBlank { "—" }}</p>
        <p><strong>Paid On:</strong> ${payment.paidAt.take(19).replace('T', ' ')}</p>
        <p><strong>Total Fee:</strong> ${formatInr(payment.feeTotal)} &nbsp;|&nbsp; <strong>Balance:</strong> ${formatInr(payment.feeBalance)}</p>
        </body></html>
    """.trimIndent()
    val webView = WebView(context)
    webView.webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?) = false
        override fun onPageFinished(view: WebView, url: String) {
            val printManager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
            val adapter = view.createPrintDocumentAdapter("MIT-Receipt-${payment.id}")
            printManager.print("MIT-Receipt-${payment.id}", adapter, PrintAttributes.Builder().build())
        }
    }
    webView.loadDataWithBaseURL(null, html, "text/HTML", "UTF-8", null)
}
