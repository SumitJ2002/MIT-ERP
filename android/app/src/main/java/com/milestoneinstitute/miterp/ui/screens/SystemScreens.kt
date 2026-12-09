package com.milestoneinstitute.miterp.ui.screens

import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.BuildConfig
import com.milestoneinstitute.miterp.core.network.ApiErrorParser
import com.milestoneinstitute.miterp.core.network.dto.*
import com.milestoneinstitute.miterp.core.storage.AppPreferences
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.core.theme.ThemePreference
import com.milestoneinstitute.miterp.ui.AppUiState
import com.milestoneinstitute.miterp.ui.components.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody

@Composable
fun AuditLogsScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var logs by remember { mutableStateOf<List<AuditLogDto>>(emptyList()) }

    var scopeFilter by remember { mutableStateOf("ALL") } // ALL, mine, others
    var categoryFilter by remember { mutableStateOf("ALL") } // ALL, DATA, ACCESS
    var roleFilter by remember { mutableStateOf("ALL") }
    var actionFilter by remember { mutableStateOf("ALL") }
    var dateFilter by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }
    var selectedLog by remember { mutableStateOf<AuditLogDto?>(null) }

    fun load(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                logs = container.api.getAuditLogs(
                    pageSize = 100,
                    scope = if (scopeFilter == "ALL") null else scopeFilter,
                    category = if (categoryFilter == "ALL") null else categoryFilter,
                    actorRole = if (roleFilter == "ALL") null else roleFilter,
                    date = dateFilter.trim().ifBlank { null },
                    search = search.trim().ifBlank { null },
                ).results
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id, scopeFilter, categoryFilter, roleFilter) { load() }

    val availableActions = remember(logs) {
        logs.map { it.action.trim() }.filter { it.isNotBlank() }.distinct().sorted()
    }
    val filteredLogs = remember(logs, actionFilter) {
        logs.filter { actionFilter == "ALL" || it.action.equals(actionFilter, ignoreCase = true) }
    }
    val logListState = rememberLazyListState()

    MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { load(true) }) {
        Box(modifier = Modifier.fillMaxSize()) {
            LazyColumn(
                state = logListState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (errorMsg != null) {
                    item { ErrorBanner(errorMsg.orEmpty(), onRetry = { load() }) }
                }

                item {
                    PageTitleCard(
                        eyebrow = "Security & Governance",
                        title = "Audit Logs",
                        subtitle = "${filteredLogs.size} events matching filters",
                        icon = Icons.Outlined.HistoryEdu,
                        actionLabel = "Export CSV",
                        onAction = {
                            shareCsvFile(
                                context = context,
                                fileName = "mit-audit-logs.csv",
                                headers = listOf("Timestamp", "Action", "Category", "Object Type", "Object ID", "Actor", "Role", "Summary", "IP"),
                                rows = filteredLogs.map { l ->
                                    listOf(l.createdAt.take(19).replace('T', ' '), l.action, l.category, l.objectType, l.objectId, l.actorName.ifBlank { l.actorUsername }, l.actorRole, l.summary, l.ip)
                                },
                            )
                        },
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    MitSearchField(search, { search = it }, "Search user, action, object...", modifier = Modifier.weight(1f))
                    FilledTonalIconButton(onClick = { load() }) {
                        Icon(Icons.Outlined.Search, contentDescription = "Search")
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = dateFilter,
                    onValueChange = { dateFilter = it },
                    label = { Text("Exact Date filter (YYYY-MM-DD)") },
                    singleLine = true,
                    trailingIcon = {
                        Row {
                            if (dateFilter.isNotBlank()) {
                                IconButton(onClick = { dateFilter = ""; load() }) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear date")
                                }
                            }
                            IconButton(onClick = { load() }) {
                                Icon(Icons.Outlined.Check, contentDescription = "Apply date")
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(modifier = Modifier.height(8.dp))
                FilterChipRow(
                    options = listOf("ALL" to "All Users", "mine" to "My Activity", "others" to "Other Users"),
                    selectedKey = scopeFilter,
                    onSelect = { scopeFilter = it },
                )
                Spacer(modifier = Modifier.height(6.dp))
                FilterChipRow(
                    options = listOf("ALL" to "All Categories", "DATA" to "Data", "ACCESS" to "Access"),
                    selectedKey = categoryFilter,
                    onSelect = { categoryFilter = it },
                )
                Spacer(modifier = Modifier.height(6.dp))
                FilterChipRow(
                    options = listOf("ALL" to "Any Role", "ADMIN" to "Admin", "STAFF" to "Staff", "FACULTY" to "Faculty", "STUDENT" to "Student"),
                    selectedKey = roleFilter,
                    onSelect = { roleFilter = it },
                )
                if (availableActions.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(6.dp))
                    FilterChipRow(
                        options = listOf("ALL" to "All Actions") + availableActions.map { it to it },
                        selectedKey = actionFilter,
                        onSelect = { actionFilter = it },
                    )
                }
            }

            if (loading && logs.isEmpty()) {
                item { LoadingScreen("Loading audit trail...") }
            } else if (filteredLogs.isEmpty()) {
                item { EmptyState(icon = Icons.Outlined.HistoryEdu, title = "No audit events match", message = "Try loosening filters or clearing the date.") }
            } else {
                items(filteredLogs, key = { it.id }) { log ->
                    MitCard(onClick = { selectedLog = log }) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                StatusBadge(text = log.action)
                                StatusBadge(text = log.category, tone = if (log.category == "ACCESS") BadgeTone.INFO else BadgeTone.NEUTRAL)
                            }
                            RoleBadge(role = log.actorRole)
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(log.summary, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                        Text(
                            "${log.actorName.ifBlank { log.actorUsername }} · ${log.createdAt.take(19).replace('T', ' ')}",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                        )
                    }
                }
            }
        }
            ScrollToTopFab(
                listState = logListState,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(16.dp),
            )
        }
    }

    selectedLog?.let { log ->
        MitModalSheet(
            onDismissRequest = { selectedLog = null },
            title = { Text("${log.action} · ${log.objectType} #${log.objectId}") },
            text = {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 420.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    DetailRow("Actor", "${log.actorName} (${log.actorRole})")
                    DetailRow("Timestamp", log.createdAt.take(19).replace('T', ' '))
                    DetailRow("Category", log.category)
                    if (log.ip.isNotBlank()) DetailRow("IP Address", log.ip)
                    DetailRow("Summary", log.summary)
                    log.details?.let { detailsEl ->
                        HorizontalDivider()
                        val changes = (detailsEl as? JsonObject)?.get("changes") as? JsonObject
                        if (changes != null && changes.isNotEmpty()) {
                            Text("Changed Fields", style = MaterialTheme.typography.titleSmall)
                            changes.entries.forEach { (field, delta) ->
                                val obj = delta as? JsonObject
                                if (obj != null && (obj.containsKey("from") || obj.containsKey("to"))) {
                                    Text(
                                        "• $field: ${formatJsonScalar(obj["from"])} → ${formatJsonScalar(obj["to"])}",
                                        style = MaterialTheme.typography.bodySmall,
                                    )
                                } else {
                                    Text("• $field: ${formatJsonScalar(delta)}", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        } else {
                            Text(
                                detailsEl.toString(),
                                style = MaterialTheme.typography.bodySmall,
                                fontFamily = FontFamily.Monospace,
                            )
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { selectedLog = null }) { Text("Close") } },
        )
    }
}

private fun formatJsonScalar(el: JsonElement?): String = when (el) {
    null -> "—"
    is JsonPrimitive -> el.content
    is JsonArray -> el.joinToString(", ") { formatJsonScalar(it) }
    is JsonObject -> el.toString()
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileScreen(
    container: AppContainer,
    appState: AppUiState,
    onProfileUpdated: (UserProfileDto) -> Unit,
    onThemeChange: (ThemePreference) -> Unit,
    onServerUrlChange: (String) -> Unit,
    onTestConnection: () -> Unit,
    onSetQuickPin: (String?) -> Unit,
    onSetBiometric: (Boolean) -> Unit,
    onLockNow: () -> Unit,
    onCheckUpdates: () -> Unit,
    onOpenUpdate: () -> Unit,
    onDownloadAndInstall: () -> Unit,
    onOpenCredentials: () -> Unit = {},
    issuedCredentialsCount: Int = 0,
    onSignOut: () -> Unit,
) {
    val user = appState.user ?: return
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var editing by remember { mutableStateOf(false) }
    var showFullPhoto by remember { mutableStateOf(false) }
    var name by remember(user.id, user.displayName) { mutableStateOf(user.displayName.ifBlank { user.username }) }
    var email by remember(user.id, user.email) { mutableStateOf(user.email) }
    var mobile by remember(user.id, user.mobile) { mutableStateOf(user.mobile) }
    var pendingCropUri by remember { mutableStateOf<Uri?>(null) }
    var pendingSourceUri by remember { mutableStateOf<Uri?>(null) }
    var pendingPhotoBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var clearPicture by remember { mutableStateOf(false) }
    var cameraTempUri by remember { mutableStateOf<Uri?>(null) }
    var profileValidationError by remember { mutableStateOf<String?>(null) }

    var serverUrlInput by remember { mutableStateOf(appState.serverUrl) }
    LaunchedEffect(appState.serverUrl) {
        if (serverUrlInput.isBlank()) serverUrlInput = appState.serverUrl
    }
    var feedback by remember { mutableStateOf<String?>(null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    var resolvedAvatarUrl by remember(user.profilePicture, appState.serverUrl) { mutableStateOf("") }
    LaunchedEffect(user.profilePicture, appState.serverUrl) {
        resolvedAvatarUrl = container.apiClient.resolveMediaUrl(user.profilePicture)
    }

    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) {
            pendingSourceUri = uri
            pendingCropUri = uri
        }
    }
    val photoCamera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        if (success && cameraTempUri != null) {
            pendingSourceUri = cameraTempUri
            pendingCropUri = cameraTempUri
        }
    }

    if (pendingCropUri != null) {
        ImageCropPreviewDialog(
            context = context,
            imageUri = pendingCropUri!!,
            defaultSquare = true,
            onDismiss = { pendingCropUri = null },
            onConfirmBitmap = { croppedBitmap ->
                pendingCropUri = null
                pendingPhotoBitmap = croppedBitmap
                clearPicture = false
            },
        )
    }

    val activeHasPhoto = if (editing) {
        pendingPhotoBitmap != null || (!clearPicture && resolvedAvatarUrl.isNotBlank())
    } else {
        resolvedAvatarUrl.isNotBlank()
    }

    if (showFullPhoto && activeHasPhoto) {
        MitModalSheet(
            onDismissRequest = { showFullPhoto = false },
            title = {
                Column {
                    EyebrowText("PROFILE PICTURE")
                    Text(user.displayName.ifBlank { user.username }, style = MaterialTheme.typography.titleMedium)
                }
            },
            text = {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 180.dp, max = 380.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color(0xFF171717))
                        .border(1.dp, colors.line, RoundedCornerShape(14.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    if (editing && pendingPhotoBitmap != null) {
                        Image(
                            bitmap = pendingPhotoBitmap!!.asImageBitmap(),
                            contentDescription = user.displayName.ifBlank { "Profile photo" },
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    } else {
                        AsyncImage(
                            model = resolvedAvatarUrl,
                            contentDescription = user.displayName.ifBlank { "Profile photo" },
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showFullPhoto = false }) { Text("Close") }
            },
        )
    }

    var editingSecurity by remember { mutableStateOf(false) }
    var showPinSetup by remember { mutableStateOf(false) }

    val roleUpper = user.role.uppercase()
    val roleSubtitle = when (roleUpper) {
        "ADMIN" -> "Administrator account"
        "STAFF" -> "Managing Staff account"
        "FACULTY" -> "Faculty Member account"
        else -> "Student account"
    }
    val supportsMobile = roleUpper in setOf("STUDENT", "FACULTY", "STAFF")

    fun resetEditDraft() {
        name = user.displayName.ifBlank { user.username }
        email = user.email
        mobile = user.mobile
        pendingPhotoBitmap = null
        pendingSourceUri = null
        pendingCropUri = null
        clearPicture = false
        profileValidationError = null
        editing = false
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (!feedback.isNullOrBlank()) {
            item { FeedbackBanner(feedback.orEmpty()) { feedback = null } }
        }
        if (errorMsg != null) {
            item { ErrorBanner(errorMsg.orEmpty()) }
        }

        // PWA Page Title Header
        item {
            PageTitleCard(
                eyebrow = "YOUR ACCOUNT",
                title = "My Profile",
                subtitle = "View your account and profile information.",
                icon = Icons.Outlined.Person,
            )
        }

        // PWA Profile Panel (.panel.profile-panel): View mode & Edit mode
        item {
            MitCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RoleProfileAvatar(
                        name = user.displayName.ifBlank { user.username },
                        role = roleUpper,
                        imageUrl = if (editing && clearPicture) "" else resolvedAvatarUrl,
                        localBitmap = if (editing) pendingPhotoBitmap else null,
                        size = 68.dp,
                        onClick = if (activeHasPhoto) { { showFullPhoto = true } } else null,
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = if (editing) "Edit profile" else user.displayName.ifBlank { "Profile information" },
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = colors.ink,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false),
                            )
                            RoleBadge(role = user.role)
                        }
                        Spacer(modifier = Modifier.height(3.dp))
                        Text(roleSubtitle, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }

                if (!editing) {
                    Spacer(modifier = Modifier.height(14.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Button(
                            onClick = {
                                profileValidationError = null
                                editing = true
                            },
                            modifier = Modifier.weight(1f),
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Icon(Icons.Outlined.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Edit profile", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        OutlinedButton(
                            onClick = onSignOut,
                            modifier = Modifier.weight(1f),
                            shape = MaterialTheme.shapes.small,
                            border = BorderStroke(1.dp, colors.line),
                        ) {
                            Icon(Icons.Outlined.Logout, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Sign out", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }

                    HorizontalDivider(modifier = Modifier.padding(top = 16.dp), color = colors.line)

                    val details = buildList {
                        add("Full name" to user.displayName)
                        add("Email" to user.email)
                        add("Username" to user.username)
                        if (roleUpper != "STUDENT") {
                            add("Role" to if (roleUpper == "STAFF") "Managing Staff" else user.role)
                        }
                        if (roleUpper != "ADMIN") {
                            add("Mobile" to user.mobile)
                            add((if (roleUpper == "STAFF") "Responsibility" else "Department") to user.department)
                        }
                        if (roleUpper == "STUDENT") {
                            add("Admission number" to user.admissionNumber)
                            add("Admission date" to (user.admissionDate ?: ""))
                            add("Admission recorded at" to formatRecordedTimestamp(user.admissionRecordedAt))
                        }
                        add("Account status" to user.profileStatus)
                    }

                    Column(modifier = Modifier.fillMaxWidth()) {
                        details.forEachIndexed { idx, (label, value) ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 12.dp),
                            ) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = colors.muted,
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = value.ifBlank { "Not provided" },
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (value.isBlank()) colors.muted else colors.ink,
                                )
                            }
                            if (idx < details.lastIndex) {
                                HorizontalDivider(color = colors.line)
                            }
                        }
                    }
                } else {
                    HorizontalDivider(modifier = Modifier.padding(vertical = 16.dp), color = colors.line)

                    Text(
                        text = "Profile picture",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.ink,
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        OutlinedButton(
                            enabled = !saving,
                            onClick = {
                                val temp = createCameraTempUri(context)
                                cameraTempUri = temp
                                photoCamera.launch(temp)
                            },
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Icon(Icons.Outlined.PhotoCamera, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Use camera")
                        }
                        OutlinedButton(
                            enabled = !saving,
                            onClick = { photoPicker.launch("image/*") },
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Icon(Icons.Outlined.Image, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Choose from gallery")
                        }
                        if (pendingSourceUri != null) {
                            OutlinedButton(
                                enabled = !saving,
                                onClick = { pendingCropUri = pendingSourceUri },
                                shape = MaterialTheme.shapes.small,
                            ) {
                                Icon(Icons.Outlined.Crop, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.width(5.dp))
                                Text("Crop")
                            }
                        }
                        if (activeHasPhoto) {
                            OutlinedButton(
                                enabled = !saving,
                                onClick = { showFullPhoto = true },
                                shape = MaterialTheme.shapes.small,
                            ) {
                                Icon(Icons.Outlined.ZoomIn, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.width(5.dp))
                                Text("View full")
                            }
                            OutlinedButton(
                                enabled = !saving,
                                onClick = {
                                    pendingPhotoBitmap = null
                                    pendingSourceUri = null
                                    clearPicture = true
                                },
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.danger),
                                border = BorderStroke(1.dp, colors.danger.copy(alpha = 0.5f)),
                                shape = MaterialTheme.shapes.small,
                            ) {
                                Icon(Icons.Outlined.Delete, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.width(5.dp))
                                Text("Remove picture")
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "PNG, JPG, GIF, or WebP. Up to 5 MB.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.muted,
                    )

                    HorizontalDivider(modifier = Modifier.padding(vertical = 14.dp), color = colors.line)

                    if (!profileValidationError.isNullOrBlank()) {
                        ErrorBanner(profileValidationError.orEmpty())
                        Spacer(modifier = Modifier.height(10.dp))
                    }

                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it; profileValidationError = null },
                        label = { Text("Full name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it; profileValidationError = null },
                        label = { Text("Email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (supportsMobile) {
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = mobile,
                            onValueChange = { mobile = it; profileValidationError = null },
                            label = { Text("Mobile") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = user.username,
                        onValueChange = {},
                        label = { Text("Username") },
                        readOnly = true,
                        enabled = false,
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    Spacer(modifier = Modifier.height(14.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        OutlinedButton(
                            enabled = !saving,
                            onClick = { resetEditDraft() },
                            modifier = Modifier.weight(1f),
                            shape = MaterialTheme.shapes.small,
                        ) { Text("Cancel") }
                        Button(
                            enabled = !saving && name.isNotBlank() && email.isNotBlank(),
                            onClick = {
                                val trimmedMobile = mobile.trim()
                                if (supportsMobile && trimmedMobile.isNotEmpty()) {
                                    val digits = trimmedMobile.filter(Char::isDigit)
                                    val validChars = Regex("^\\+?[\\d\\s().-]+$").matches(trimmedMobile)
                                    if (!validChars || digits.length !in 7..15) {
                                        profileValidationError = "Enter a valid phone number with 7 to 15 digits."
                                        return@Button
                                    }
                                }
                                saving = true
                                errorMsg = null
                                profileValidationError = null
                                feedback = null
                                scope.launch {
                                    try {
                                        val cleanName = name.trim().ifBlank { user.username }
                                        val cleanEmail = email.trim()
                                        val updated = if (pendingPhotoBitmap != null) {
                                            val part = bitmapToMultipartPart(pendingPhotoBitmap!!, "profile_picture", "avatar.jpg")
                                            val textType = "text/plain".toMediaType()
                                            container.api.updateMeMultipart(
                                                name = cleanName.toRequestBody(textType),
                                                email = cleanEmail.toRequestBody(textType),
                                                mobile = trimmedMobile.toRequestBody(textType),
                                                profilePicture = part,
                                            )
                                        } else {
                                            container.api.updateMe(buildJsonObject {
                                                put("name", cleanName)
                                                put("email", cleanEmail)
                                                if (supportsMobile) put("mobile", trimmedMobile)
                                                if (clearPicture) put("clear_profile_picture", true)
                                            })
                                        }
                                        onProfileUpdated(updated)
                                        pendingPhotoBitmap = null
                                        pendingSourceUri = null
                                        clearPicture = false
                                        editing = false
                                        feedback = "Profile updated."
                                    } catch (t: Throwable) {
                                        errorMsg = ApiErrorParser.parse(t)
                                    } finally {
                                        saving = false
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f),
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(if (saving) "Saving..." else "Save profile")
                        }
                    }
                }
            }
        }

        // PWA Appearance & theme card
        item {
            MitCard {
                val themeIcon = when (appState.themePreference) {
                    ThemePreference.DARK -> Icons.Outlined.DarkMode
                    ThemePreference.LIGHT -> Icons.Outlined.LightMode
                    ThemePreference.SYSTEM -> Icons.Outlined.BrightnessAuto
                }
                val statusLabel = when (appState.themePreference) {
                    ThemePreference.SYSTEM -> "Following system (${if (colors.isDark) "Dark" else "Light"})"
                    ThemePreference.DARK -> "Dark theme active"
                    ThemePreference.LIGHT -> "Light theme active"
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(themeIcon, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                    Text("Appearance & theme", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                }
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    "Switch between Light, Dark, or follow your device's System appearance.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.muted,
                )
                Spacer(modifier = Modifier.height(12.dp))
                ThemeSegmentedControlRow(
                    selected = appState.themePreference,
                    onSelect = onThemeChange,
                )
                Spacer(modifier = Modifier.height(10.dp))
                StatusBadge(text = statusLabel, tone = BadgeTone.SUCCESS)
            }
        }

        // PWA Push / System Alerts card
        item {
            val pushCopy = when (roleUpper) {
                "STUDENT" -> "Notices & events for students/batches and leave request status updates."
                "FACULTY" -> "Faculty announcements, assigned tasks, and leave updates."
                else -> "Institute notices, incoming leave requests, and operational updates."
            }
            MitCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Outlined.Notifications, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                            Text("Notifications & alerts", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(pushCopy, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    OutlinedButton(
                        onClick = {
                            runCatching {
                                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                                }
                                context.startActivity(intent)
                            }
                        },
                        shape = MaterialTheme.shapes.small,
                    ) {
                        Icon(Icons.Outlined.Notifications, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Alerts")
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                StatusBadge(text = "Managed via Android system settings", tone = BadgeTone.INFO)
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    "Configure channel sounds and lock-screen previews in system settings.",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.muted,
                )
            }
        }

        // PWA Quick unlock (PIN & Biometric) card
        item {
            MitCard {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Outlined.Lock, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                    Text("Quick unlock (PIN & Biometric)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                }
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    "Lock returning sessions on this device with a 4-digit PIN and optional Fingerprint / Face ID.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.muted,
                )
                Spacer(modifier = Modifier.height(10.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    if (appState.hasQuickPin) {
                        OutlinedButton(onClick = onLockNow, shape = MaterialTheme.shapes.small) {
                            Icon(Icons.Outlined.Lock, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(5.dp))
                            Text("Lock now")
                        }
                        OutlinedButton(onClick = { showPinSetup = true }, shape = MaterialTheme.shapes.small) {
                            Text("Change PIN")
                        }
                        OutlinedButton(
                            onClick = {
                                onSetQuickPin(null)
                                feedback = "App lock disabled."
                            },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.danger),
                            border = BorderStroke(1.dp, colors.danger.copy(alpha = 0.5f)),
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Icon(Icons.Outlined.Delete, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(5.dp))
                            Text("Turn off")
                        }
                    } else {
                        OutlinedButton(onClick = { showPinSetup = true }, shape = MaterialTheme.shapes.small) {
                            Icon(Icons.Outlined.Lock, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(5.dp))
                            Text("Enable Quick PIN")
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                StatusBadge(
                    text = if (appState.hasQuickPin) "Quick PIN active on this device" else "Not configured on this device",
                    tone = if (appState.hasQuickPin) BadgeTone.SUCCESS else BadgeTone.NEUTRAL,
                )
                if (appState.hasQuickPin) {
                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = colors.line)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Fingerprint / Face Unlock", style = MaterialTheme.typography.titleSmall, color = colors.ink)
                            Text("Allow biometric prompt when resuming MIT-ERP", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        }
                        Switch(checked = appState.biometricEnabled, onCheckedChange = onSetBiometric)
                    }
                }
            }
        }

        // PWA Account security card (for STUDENT / FACULTY / STAFF) + Vault for ADMIN / STAFF
        if (roleUpper in setOf("STUDENT", "FACULTY", "STAFF") || roleUpper == "ADMIN") {
            item {
                val canEditUsername = roleUpper in setOf("FACULTY", "STAFF")
                var cur by remember { mutableStateOf("") }
                var nextPass by remember { mutableStateOf("") }
                var confirm by remember { mutableStateOf("") }
                var nextUser by remember(user.username) { mutableStateOf(user.username) }
                var secError by remember { mutableStateOf<String?>(null) }
                var secBusy by remember { mutableStateOf(false) }

                MitCard {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Outlined.Shield, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                        Text("Account security", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                    }
                    Spacer(modifier = Modifier.height(4.dp))
                    if (roleUpper in setOf("STUDENT", "FACULTY", "STAFF")) {
                        Text(
                            if (canEditUsername) "Change your temporary username and password." else "Change your temporary password.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                        )
                        if (!editingSecurity) {
                            Spacer(modifier = Modifier.height(10.dp))
                            OutlinedButton(
                                onClick = {
                                    secError = null
                                    editingSecurity = true
                                },
                                shape = MaterialTheme.shapes.small,
                            ) {
                                Icon(
                                    if (canEditUsername) Icons.Outlined.Key else Icons.Outlined.Shield,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp),
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(if (canEditUsername) "Change credentials" else "Change password")
                            }
                        } else {
                            Spacer(modifier = Modifier.height(12.dp))
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (canEditUsername) {
                                    OutlinedTextField(
                                        value = nextUser,
                                        onValueChange = { nextUser = it; secError = null },
                                        label = { Text("New username") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                                OutlinedTextField(
                                    value = cur,
                                    onValueChange = { cur = it; secError = null },
                                    label = { Text("Current password") },
                                    singleLine = true,
                                    visualTransformation = PasswordVisualTransformation(),
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                OutlinedTextField(
                                    value = nextPass,
                                    onValueChange = { nextPass = it; secError = null },
                                    label = { Text("New password") },
                                    singleLine = true,
                                    visualTransformation = PasswordVisualTransformation(),
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                PasswordStrengthChecklist(password = nextPass, confirmPassword = confirm)
                                OutlinedTextField(
                                    value = confirm,
                                    onValueChange = { confirm = it; secError = null },
                                    label = { Text("Confirm new password") },
                                    singleLine = true,
                                    visualTransformation = PasswordVisualTransformation(),
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                if (!secError.isNullOrBlank()) {
                                    ErrorBanner(secError.orEmpty())
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    OutlinedButton(
                                        enabled = !secBusy,
                                        onClick = {
                                            cur = ""
                                            nextPass = ""
                                            confirm = ""
                                            nextUser = user.username
                                            secError = null
                                            editingSecurity = false
                                        },
                                        modifier = Modifier.weight(1f),
                                        shape = MaterialTheme.shapes.small,
                                    ) { Text("Cancel") }
                                    Button(
                                        enabled = !secBusy && cur.isNotBlank() && nextPass.isNotBlank(),
                                        onClick = {
                                            when {
                                                nextPass.length < 8 -> secError = "Use a password with at least 8 characters."
                                                nextPass.all(Char::isDigit) -> secError = "The password cannot contain only numbers."
                                                nextPass != confirm -> secError = "The new password and confirmation do not match."
                                                else -> {
                                                    secBusy = true
                                                    secError = null
                                                    scope.launch {
                                                        try {
                                                            container.api.changeMyCredentials(
                                                                ChangeCredentialsRequest(
                                                                    currentPassword = cur,
                                                                    newPassword = nextPass,
                                                                    confirmPassword = confirm,
                                                                    newUsername = if (canEditUsername) nextUser.trim() else null,
                                                                ),
                                                            )
                                                            runCatching { onProfileUpdated(container.api.getMe()) }
                                                            cur = ""
                                                            nextPass = ""
                                                            confirm = ""
                                                            editingSecurity = false
                                                            feedback = "Security changes saved."
                                                        } catch (t: Throwable) {
                                                            secError = ApiErrorParser.parse(t)
                                                        } finally {
                                                            secBusy = false
                                                        }
                                                    }
                                                }
                                            }
                                        },
                                        modifier = Modifier.weight(1f),
                                        shape = MaterialTheme.shapes.small,
                                    ) {
                                        Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(if (secBusy) "Saving..." else "Save changes")
                                    }
                                }
                            }
                        }
                    }

                    if (roleUpper in setOf("ADMIN", "STAFF")) {
                        if (roleUpper == "STAFF") {
                            HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp), color = colors.line)
                        } else {
                            Text(
                                "Review temporary student, faculty & staff credentials created in this session.",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted,
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                        }
                        OutlinedButton(
                            onClick = onOpenCredentials,
                            modifier = Modifier.fillMaxWidth(),
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Icon(Icons.Outlined.VpnKey, contentDescription = null, modifier = Modifier.size(17.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Issued Credentials Vault ($issuedCredentialsCount)")
                        }
                    }
                }
            }
        }

        // Android-only Server Configuration Card
        item {
            MitCard {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Outlined.Dns, contentDescription = null, tint = colors.brand, modifier = Modifier.size(18.dp))
                    Text("Server connection", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                }
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = serverUrlInput,
                    onValueChange = { serverUrlInput = it },
                    label = { Text("Django API Base URL") },
                    singleLine = true,
                    trailingIcon = {
                        TextButton(onClick = { onServerUrlChange(serverUrlInput) }) {
                            Text("Apply")
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(modifier = Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    AssistChip(onClick = { serverUrlInput = AppPreferences.DEFAULT_EMULATOR_URL; onServerUrlChange(AppPreferences.DEFAULT_EMULATOR_URL) }, label = { Text("10.0.2.2") })
                    AssistChip(onClick = { serverUrlInput = AppPreferences.DEFAULT_USB_ADB_URL; onServerUrlChange(AppPreferences.DEFAULT_USB_ADB_URL) }, label = { Text("127.0.0.1") })
                    Spacer(modifier = Modifier.weight(1f))
                    TextButton(onClick = {
                        onServerUrlChange(serverUrlInput)
                        onTestConnection()
                    }) { Text("Test") }
                }
                if (!appState.healthMessage.isNullOrBlank()) {
                    Text(appState.healthMessage, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                }
            }
        }

        // GitHub App Updates Card
        item {
            MitCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        EyebrowText("GITHUB RELEASES")
                        Text("App updates", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.ink)
                        Text(
                            text = "Installed: v${BuildConfig.VERSION_NAME.substringBefore('-')}" +
                                (appState.updateInfo?.let { " · Latest: ${it.latestTag}" } ?: ""),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                        )
                    }
                    if (appState.updateInfo?.isUpdateAvailable == true) {
                        StatusBadge(text = "UPDATE ${appState.updateInfo.latestTag}", tone = BadgeTone.BRAND)
                    }
                }
                if (appState.isDownloadingUpdate) {
                    Spacer(modifier = Modifier.height(10.dp))
                    LinearProgressIndicator(progress = { appState.updateProgress }, color = colors.brand, modifier = Modifier.fillMaxWidth())
                    Text("${(appState.updateProgress * 100).toInt()}% downloaded", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                }
                if (!appState.updateMessage.isNullOrBlank()) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(appState.updateMessage, style = MaterialTheme.typography.bodySmall, color = colors.brand)
                }
                Spacer(modifier = Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        enabled = !appState.isCheckingUpdate && !appState.isDownloadingUpdate,
                        onClick = onCheckUpdates,
                        shape = MaterialTheme.shapes.small,
                    ) {
                        Icon(Icons.Outlined.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(if (appState.isCheckingUpdate) "Checking..." else "Check GitHub")
                    }
                    if (appState.updateInfo?.isUpdateAvailable == true) {
                        Button(
                            enabled = !appState.isDownloadingUpdate,
                            onClick = onDownloadAndInstall,
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Icon(Icons.Outlined.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(if (appState.isDownloadingUpdate) "Downloading..." else "Download & Install")
                        }
                    } else if (appState.updateInfo != null) {
                        TextButton(onClick = onOpenUpdate) { Text("Details") }
                    }
                }
            }
        }
    }

    if (showPinSetup) {
        var pin by remember { mutableStateOf("") }
        var confirmPin by remember { mutableStateOf("") }
        var pinError by remember { mutableStateOf<String?>(null) }

        MitModalSheet(
            onDismissRequest = { showPinSetup = false },
            title = { Text("Set 4-Digit Quick PIN") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (!pinError.isNullOrBlank()) {
                        ErrorBanner(pinError.orEmpty())
                    }
                    OutlinedTextField(
                        value = pin,
                        onValueChange = {
                            if (it.length <= 4 && it.all(Char::isDigit)) {
                                pin = it
                                pinError = null
                            }
                        },
                        label = { Text("4-digit PIN") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = confirmPin,
                        onValueChange = {
                            if (it.length <= 4 && it.all(Char::isDigit)) {
                                confirmPin = it
                                pinError = null
                            }
                        },
                        label = { Text("Confirm 4-digit PIN") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = pin.length == 4 && confirmPin.length == 4,
                    onClick = {
                        if (pin != confirmPin) {
                            pinError = "Both PIN entries must match."
                        } else {
                            onSetQuickPin(pin)
                            showPinSetup = false
                            feedback = "Quick PIN saved."
                        }
                    },
                ) { Text("Save Quick PIN") }
            },
            dismissButton = { TextButton(onClick = { showPinSetup = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun RoleProfileAvatar(
    name: String,
    role: String,
    imageUrl: String,
    localBitmap: Bitmap?,
    size: Dp,
    onClick: (() -> Unit)? = null,
) {
    val colors = LocalMitColors.current
    val (ringColor, cornerIcon) = when (role.uppercase()) {
        "ADMIN" -> Color(0xFF7C3AED) to Icons.Outlined.Shield
        "STAFF" -> Color(0xFF4F46E5) to Icons.Outlined.Badge
        "FACULTY" -> Color(0xFF059669) to Icons.Outlined.CoPresent
        else -> Color(0xFFEA580C) to Icons.Outlined.School
    }

    Box(
        modifier = Modifier
            .size(size)
            .let { if (onClick != null) it.clickable(onClick = onClick) else it },
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .clip(CircleShape)
                .border(3.5.dp, ringColor, CircleShape)
                .padding(3.5.dp)
                .clip(CircleShape)
                .background(colors.brandSoftBg),
            contentAlignment = Alignment.Center,
        ) {
            when {
                localBitmap != null -> {
                    Image(
                        bitmap = localBitmap.asImageBitmap(),
                        contentDescription = name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                }
                imageUrl.isNotBlank() -> {
                    AsyncImage(
                        model = imageUrl,
                        contentDescription = name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                }
                else -> {
                    val initials = name.trim()
                        .split(" ")
                        .filter { it.isNotBlank() }
                        .take(2)
                        .mapNotNull { it.firstOrNull()?.uppercaseChar() }
                        .joinToString("")
                        .ifBlank { "U" }
                    Text(
                        text = initials,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                        color = colors.brand,
                    )
                }
            }
        }

        Box(
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .size(22.dp)
                .clip(CircleShape)
                .background(ringColor)
                .border(2.dp, colors.surface, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = cornerIcon,
                contentDescription = role,
                tint = Color.White,
                modifier = Modifier.size(12.dp),
            )
        }
    }
}

@Composable
private fun ThemeSegmentedControlRow(
    selected: ThemePreference,
    onSelect: (ThemePreference) -> Unit,
) {
    val colors = LocalMitColors.current
    val options = listOf(
        Triple(ThemePreference.SYSTEM, "System", Icons.Outlined.BrightnessAuto),
        Triple(ThemePreference.LIGHT, "Light", Icons.Outlined.LightMode),
        Triple(ThemePreference.DARK, "Dark", Icons.Outlined.DarkMode),
    )

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(10.dp),
        color = colors.surfaceAlt,
        border = BorderStroke(1.dp, colors.line),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            options.forEach { (pref, label, icon) ->
                val isSelected = pref == selected
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { onSelect(pref) },
                    shape = RoundedCornerShape(8.dp),
                    color = if (isSelected) colors.surface else Color.Transparent,
                    border = if (isSelected) BorderStroke(1.dp, colors.line) else null,
                ) {
                    Row(
                        modifier = Modifier.padding(vertical = 8.dp, horizontal = 6.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = icon,
                            contentDescription = null,
                            tint = if (isSelected) colors.brand else colors.muted,
                            modifier = Modifier.size(15.dp),
                        )
                        Spacer(modifier = Modifier.width(5.dp))
                        Text(
                            text = label,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium,
                            color = if (isSelected) colors.ink else colors.muted,
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}

private fun formatRecordedTimestamp(raw: String?): String {
    val text = raw?.trim().orEmpty()
    if (text.isBlank()) return ""
    return text.take(19).replace('T', ' ')
}
