package com.milestoneinstitute.miterp.ui.components

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import coil.compose.AsyncImage
import com.milestoneinstitute.miterp.core.network.dto.PaymentDto
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.core.theme.ThemePreference
import com.milestoneinstitute.miterp.core.update.AppUpdateInfo
import com.milestoneinstitute.miterp.core.update.GitHubUpdater
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayOutputStream
import java.io.File
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.roundToInt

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
        border = BorderStroke(1.dp, colors.success.copy(alpha = 0.3f)),
        shape = RoundedCornerShape(12.dp),
        shadowElevation = 2.dp,
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Surface(
                shape = CircleShape,
                color = colors.success.copy(alpha = 0.14f),
                modifier = Modifier.size(28.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = colors.success, modifier = Modifier.size(16.dp))
                }
            }
            Spacer(modifier = Modifier.width(10.dp))
            Text(message, color = colors.success, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
            IconButton(onClick = onDismiss, modifier = Modifier.size(28.dp)) {
                Icon(Icons.Outlined.Close, contentDescription = "Dismiss", tint = colors.success, modifier = Modifier.size(16.dp))
            }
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

/**
 * PWA-matched mobile popup sheet (`.create-card` + `.modal-backdrop-custom`):
 * slides up with 22.dp top radius, grab handle pill, crisp header + outline close button,
 * hairline dividers, adaptive scrollable body with IME padding, and sticky footer action bar.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MitModalSheet(
    onDismissRequest: () -> Unit,
    confirmButton: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    dismissButton: (@Composable () -> Unit)? = null,
    icon: (@Composable () -> Unit)? = null,
    title: (@Composable () -> Unit)? = null,
    text: (@Composable () -> Unit)? = null,
) {
    val colors = LocalMitColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
        onDismissRequest = onDismissRequest,
        sheetState = sheetState,
        shape = RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp),
        containerColor = colors.surface,
        contentColor = colors.ink,
        tonalElevation = 0.dp,
        scrimColor = Color(0x9E171819),
        dragHandle = {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp, bottom = 6.dp),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 40.dp, height = 4.5.dp)
                        .clip(CircleShape)
                        .background(colors.line),
                )
            }
        },
        modifier = modifier,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .imePadding(),
        ) {
            if (title != null || icon != null) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 18.dp, end = 16.dp, top = 4.dp, bottom = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (icon != null) {
                        icon()
                    }
                    Box(modifier = Modifier.weight(1f)) {
                        if (title != null) {
                            ProvideTextStyle(
                                value = MaterialTheme.typography.headlineSmall.copy(
                                    color = colors.ink,
                                    fontWeight = FontWeight.Bold,
                                ),
                            ) {
                                title()
                            }
                        }
                    }
                    Surface(
                        onClick = onDismissRequest,
                        shape = MaterialTheme.shapes.small,
                        color = colors.surfaceAlt,
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.size(34.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = "Close",
                                tint = colors.muted,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
                HorizontalDivider(color = colors.line)
            }

            if (text != null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f, fill = false)
                        .padding(horizontal = 18.dp, vertical = 14.dp),
                ) {
                    text()
                }
            }

            HorizontalDivider(color = colors.line)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 12.dp)
                    .navigationBarsPadding(),
                horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                dismissButton?.invoke()
                confirmButton()
            }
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
    MitModalSheet(
        onDismissRequest = onDismiss,
        icon = {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = if (isDestructive) colors.dangerSoftBg else colors.brandSoftBg,
                border = BorderStroke(1.dp, (if (isDestructive) colors.danger else colors.brand).copy(alpha = 0.25f)),
                modifier = Modifier.size(36.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = if (isDestructive) Icons.Outlined.WarningAmber else Icons.Outlined.HelpOutline,
                        contentDescription = null,
                        tint = if (isDestructive) colors.danger else colors.brand,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }
        },
        title = { Text(title) },
        text = { Text(message, style = MaterialTheme.typography.bodyMedium, color = colors.ink) },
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
            OutlinedButton(onClick = onDismiss) { Text("Cancel") }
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
    MitModalSheet(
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

fun shareCsvFile(
    context: Context,
    fileName: String,
    headers: List<String>,
    rows: List<List<String>>,
) {
    val dir = File(context.cacheDir, "exports").apply { mkdirs() }
    val safeName = if (fileName.endsWith(".csv", ignoreCase = true)) fileName else "$fileName.csv"
    val file = File(dir, safeName)

    fun escapeCsv(cell: String): String {
        val clean = cell.replace("\"", "\"\"")
        return if (clean.contains(',') || clean.contains('"') || clean.contains('\n')) "\"$clean\"" else clean
    }

    val content = buildString {
        appendLine(headers.joinToString(",") { escapeCsv(it) })
        rows.forEach { row ->
            appendLine(row.joinToString(",") { escapeCsv(it) })
        }
    }
    file.writeText(content, Charsets.UTF_8)

    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "text/csv"
        putExtra(Intent.EXTRA_STREAM, uri)
        putExtra(Intent.EXTRA_SUBJECT, safeName)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(intent, "Export $safeName"))
}

fun createCameraTempUri(context: Context): Uri {
    val dir = File(context.cacheDir, "camera").apply { mkdirs() }
    val photoFile = File(dir, "capture_${System.currentTimeMillis()}.jpg")
    return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", photoFile)
}

fun decodeBitmapSafe(context: Context, uri: Uri, maxDim: Int = 1280): Bitmap? {
    val raw = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) } ?: return null
    val scale = minOf(1f, maxDim.toFloat() / maxOf(raw.width, raw.height).toFloat())
    if (scale >= 0.99f) return raw
    return Bitmap.createScaledBitmap(raw, (raw.width * scale).roundToInt(), (raw.height * scale).roundToInt(), true)
}

fun transformBitmapForCrop(
    source: Bitmap,
    squareCrop: Boolean,
    wideCrop: Boolean,
    zoom: Float,
    rotationDegrees: Float,
): Bitmap {
    val rotated = if (rotationDegrees % 360f != 0f) {
        val m = Matrix().apply { postRotate(rotationDegrees) }
        Bitmap.createBitmap(source, 0, 0, source.width, source.height, m, true)
    } else source

    val z = zoom.coerceIn(1f, 2.5f)
    val targetRatio = when {
        squareCrop -> 1f
        wideCrop -> 16f / 9f
        else -> rotated.width.toFloat() / rotated.height.toFloat().coerceAtLeast(1f)
    }
    val curRatio = rotated.width.toFloat() / rotated.height.toFloat().coerceAtLeast(1f)
    val baseW: Int
    val baseH: Int
    if (curRatio > targetRatio) {
        baseH = rotated.height
        baseW = (baseH * targetRatio).roundToInt().coerceAtMost(rotated.width)
    } else {
        baseW = rotated.width
        baseH = (baseW / targetRatio).roundToInt().coerceAtMost(rotated.height)
    }
    val cropW = (baseW / z).roundToInt().coerceIn(32, rotated.width)
    val cropH = (baseH / z).roundToInt().coerceIn(32, rotated.height)
    val x = ((rotated.width - cropW) / 2).coerceAtLeast(0)
    val y = ((rotated.height - cropH) / 2).coerceAtLeast(0)
    return Bitmap.createBitmap(rotated, x, y, cropW, cropH)
}

fun bitmapToMultipartPart(
    bitmap: Bitmap,
    partName: String,
    fileName: String = "cropped.jpg",
): MultipartBody.Part {
    val stream = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 90, stream)
    val reqBody = stream.toByteArray().toRequestBody("image/jpeg".toMediaTypeOrNull())
    return MultipartBody.Part.createFormData(partName, fileName, reqBody)
}

@Composable
fun ImageCropPreviewDialog(
    context: Context,
    imageUri: Uri,
    defaultSquare: Boolean = true,
    onDismiss: () -> Unit,
    onConfirmBitmap: (Bitmap) -> Unit,
) {
    val colors = LocalMitColors.current
    val sourceBitmap = remember(imageUri) { decodeBitmapSafe(context, imageUri) }
    var aspectMode by remember { mutableStateOf(if (defaultSquare) "SQUARE" else "WIDE") }
    var zoom by remember { mutableFloatStateOf(1f) }
    var rotation by remember { mutableFloatStateOf(0f) }

    val previewBitmap = remember(sourceBitmap, aspectMode, zoom, rotation) {
        sourceBitmap?.let {
            transformBitmapForCrop(
                source = it,
                squareCrop = aspectMode == "SQUARE",
                wideCrop = aspectMode == "WIDE",
                zoom = zoom,
                rotationDegrees = rotation,
            )
        }
    }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = { Text("Crop & Preview Image") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                if (previewBitmap != null) {
                    Image(
                        bitmap = previewBitmap.asImageBitmap(),
                        contentDescription = "Cropped preview",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(210.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(colors.surfaceAlt),
                    )
                } else {
                    Text("Could not decode selected image.", color = colors.danger)
                }
                FilterChipRow(
                    options = listOf("SQUARE" to "1:1 Square", "WIDE" to "16:9 Banner", "ORIG" to "Original"),
                    selectedKey = aspectMode,
                ) { aspectMode = it }
                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Zoom", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                    Slider(value = zoom, onValueChange = { zoom = it }, valueRange = 1f..2.2f, modifier = Modifier.weight(1f))
                    IconButton(onClick = { rotation = (rotation + 90f) % 360f }) {
                        Icon(Icons.Outlined.RotateRight, contentDescription = "Rotate 90 degrees")
                    }
                }
            }
        },
        confirmButton = {
            Button(enabled = previewBitmap != null, onClick = { previewBitmap?.let(onConfirmBitmap) }) {
                Text("Use Image")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun PasswordStrengthChecklist(
    password: String,
    confirmPassword: String? = null,
) {
    val colors = LocalMitColors.current
    val rules = buildList {
        add("At least 8 characters" to (password.length >= 8))
        add("Contains uppercase & lowercase" to (password.any(Char::isUpperCase) && password.any(Char::isLowerCase)))
        add("Contains a number" to password.any(Char::isDigit))
        if (confirmPassword != null) {
            add("Matches confirmation" to (password.isNotEmpty() && password == confirmPassword))
        }
    }
    Surface(
        color = colors.surfaceAlt,
        border = BorderStroke(1.dp, colors.line),
        shape = MaterialTheme.shapes.small,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            rules.forEach { (label, met) ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(
                        imageVector = if (met) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                        contentDescription = null,
                        tint = if (met) colors.success else colors.muted,
                        modifier = Modifier.size(15.dp),
                    )
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (met) colors.success else colors.muted,
                    )
                }
            }
        }
    }
}

@Composable
fun ScrollToTopFab(
    listState: LazyListState,
    modifier: Modifier = Modifier,
) {
    val scope = rememberCoroutineScope()
    val showButton by remember {
        derivedStateOf { listState.firstVisibleItemIndex > 2 }
    }
    AnimatedVisibility(
        visible = showButton,
        enter = fadeIn(),
        exit = fadeOut(),
        modifier = modifier,
    ) {
        SmallFloatingActionButton(
            onClick = { scope.launch { listState.animateScrollToItem(0) } },
            containerColor = LocalMitColors.current.brand,
            contentColor = LocalMitColors.current.onBrand,
        ) {
            Icon(Icons.Outlined.KeyboardArrowUp, contentDescription = "Scroll to top")
        }
    }
}

data class IssuedCredentialEntry(
    val id: String,
    val person: String,
    val roleType: String,
    val username: String,
    val password: String,
)

@Composable
fun CredentialsVaultDialog(
    entries: List<IssuedCredentialEntry>,
    onCopySingle: (IssuedCredentialEntry) -> Unit,
    onRemove: (String) -> Unit,
    onClearAll: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMitColors.current
    val clipboard = LocalClipboardManager.current
    MitModalSheet(
        onDismissRequest = onDismiss,
        title = {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Issued Credentials (${entries.size})")
                if (entries.isNotEmpty()) {
                    TextButton(onClick = onClearAll) { Text("Clear All", color = colors.danger) }
                }
            }
        },
        text = {
            if (entries.isEmpty()) {
                Text("Credentials created or reset during this session will appear here for easy sharing.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
            } else {
                Column(modifier = Modifier.fillMaxWidth().heightIn(max = 400.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    entries.forEach { entry ->
                        MitCard(contentPadding = PaddingValues(12.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(entry.person, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                    StatusBadge(text = entry.roleType, tone = BadgeTone.INFO)
                                }
                                Row {
                                    IconButton(onClick = {
                                        clipboard.setText(AnnotatedString("Username: ${entry.username}\nPassword: ${entry.password}"))
                                        onCopySingle(entry)
                                    }) { Icon(Icons.Outlined.ContentCopy, contentDescription = "Copy", modifier = Modifier.size(18.dp)) }
                                    IconButton(onClick = { onRemove(entry.id) }) { Icon(Icons.Outlined.Close, contentDescription = "Dismiss", modifier = Modifier.size(18.dp)) }
                                }
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            DetailRow("Username", entry.username)
                            DetailRow("Password", entry.password)
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}
