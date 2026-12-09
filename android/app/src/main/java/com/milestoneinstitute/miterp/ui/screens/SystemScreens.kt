package com.milestoneinstitute.miterp.ui.screens

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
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
        AlertDialog(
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

    var name by remember(user) { mutableStateOf(user.displayName.ifBlank { user.username }) }
    var email by remember(user) { mutableStateOf(user.email) }
    var mobile by remember(user) { mutableStateOf(user.mobile) }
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

    var pendingCropUri by remember { mutableStateOf<Uri?>(null) }
    var cameraTempUri by remember { mutableStateOf<Uri?>(null) }

    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) pendingCropUri = uri
    }
    val photoCamera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        if (success && cameraTempUri != null) {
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
                scope.launch {
                    saving = true
                    errorMsg = null
                    feedback = null
                    try {
                        val part = bitmapToMultipartPart(croppedBitmap, "profile_picture", "avatar.jpg")
                        val textType = "text/plain".toMediaType()
                        val updated = container.api.updateMeMultipart(
                            name = name.trim().ifBlank { user.username }.toRequestBody(textType),
                            email = email.trim().toRequestBody(textType),
                            mobile = mobile.trim().toRequestBody(textType),
                            profilePicture = part,
                        )
                        onProfileUpdated(updated)
                        feedback = "Profile picture updated."
                    } catch (t: Throwable) {
                        errorMsg = ApiErrorParser.parse(t)
                    } finally {
                        saving = false
                    }
                }
            },
        )
    }

    var showChangePassword by remember { mutableStateOf(false) }
    var showPinSetup by remember { mutableStateOf(false) }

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

        item {
            PageTitleCard(
                eyebrow = "YOUR ACCOUNT",
                title = "My Profile",
                subtitle = "View your account, security & app update settings.",
                icon = Icons.Outlined.Person,
            )
        }

        // Identity Summary + Photo Controls
        item {
            MitCard(backgroundColor = colors.brandSoftBg) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    AvatarCircle(
                        name = user.displayName.ifBlank { user.username },
                        imageUrl = resolvedAvatarUrl,
                        size = 58.dp,
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            RoleBadge(role = user.role)
                            StatusBadge(text = user.profileStatus)
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(user.displayName.ifBlank { user.username }, style = MaterialTheme.typography.headlineSmall, color = colors.ink)
                        Text("@${user.username}" + if (user.department.isNotBlank()) " · ${user.department}" else "", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        if (user.admissionNumber.isNotBlank()) {
                            Text("Admission #: ${user.admissionNumber}", style = MaterialTheme.typography.labelSmall, color = colors.brand)
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(enabled = !saving, onClick = { photoPicker.launch("image/*") }) {
                        Icon(Icons.Outlined.Image, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Gallery")
                    }
                    OutlinedButton(enabled = !saving, onClick = {
                        val temp = createCameraTempUri(context)
                        cameraTempUri = temp
                        photoCamera.launch(temp)
                    }) {
                        Icon(Icons.Outlined.PhotoCamera, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Camera")
                    }
                    if (user.profilePicture.isNotBlank()) {
                        TextButton(enabled = !saving, onClick = {
                            scope.launch {
                                saving = true
                                try {
                                    val updated = container.api.updateMe(buildJsonObject {
                                        put("name", name.trim().ifBlank { user.username })
                                        put("email", email.trim())
                                        put("mobile", mobile.trim())
                                        put("clear_profile_picture", true)
                                    })
                                    onProfileUpdated(updated)
                                    feedback = "Removed profile photo."
                                } catch (t: Throwable) {
                                    errorMsg = ApiErrorParser.parse(t)
                                } finally {
                                    saving = false
                                }
                            }
                        }) { Text("Remove Photo") }
                    }
                }
            }
        }

        // Personal Details Editor
        item {
            MitCard {
                Text("Personal Information", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                Spacer(modifier = Modifier.height(10.dp))
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Display Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (user.role in setOf("STUDENT", "FACULTY", "STAFF")) {
                    Spacer(modifier = Modifier.height(8.dp))
                    OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
                Spacer(modifier = Modifier.height(12.dp))
                Button(
                    enabled = !saving && name.isNotBlank() && email.isNotBlank(),
                    onClick = {
                        saving = true
                        errorMsg = null
                        feedback = null
                        scope.launch {
                            try {
                                val updated = container.api.updateMe(buildJsonObject {
                                    put("name", name.trim())
                                    put("email", email.trim())
                                    if (user.role in setOf("STUDENT", "FACULTY", "STAFF")) put("mobile", mobile.trim())
                                })
                                onProfileUpdated(updated)
                                feedback = "Profile saved."
                            } catch (t: Throwable) {
                                errorMsg = ApiErrorParser.parse(t)
                            } finally {
                                saving = false
                            }
                        }
                    },
                ) { Text(if (saving) "Saving..." else "Save Profile") }
            }
        }

        // Appearance Theme Picker
        item {
            MitCard {
                Text("Appearance", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                Spacer(modifier = Modifier.height(6.dp))
                FilterChipRow(
                    options = listOf(
                        ThemePreference.SYSTEM.name to "System",
                        ThemePreference.LIGHT.name to "Light",
                        ThemePreference.DARK.name to "Dark",
                    ),
                    selectedKey = appState.themePreference.name,
                    onSelect = { onThemeChange(ThemePreference.valueOf(it)) },
                )
            }
        }

        // Security & App Lock
        item {
            MitCard {
                Text("Security & App Lock", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                Spacer(modifier = Modifier.height(8.dp))
                if (user.role in setOf("STUDENT", "FACULTY", "STAFF")) {
                    OutlinedButton(onClick = { showChangePassword = true }, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Outlined.Key, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Change Password / Username")
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                }
                if (user.role.uppercase() in setOf("ADMIN", "STAFF")) {
                    OutlinedButton(onClick = onOpenCredentials, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Outlined.VpnKey, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Issued Credentials Vault ($issuedCredentialsCount)")
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Push & System Alerts", style = MaterialTheme.typography.titleSmall, color = colors.ink)
                        Text("Manage Android notification channels for MIT ERP", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                    OutlinedButton(onClick = {
                        runCatching {
                            val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                            }
                            context.startActivity(intent)
                        }
                    }) { Text("Alerts") }
                }
                HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = colors.line)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Quick PIN Lock", style = MaterialTheme.typography.titleSmall, color = colors.ink)
                        Text(
                            if (appState.hasQuickPin) "Enabled — required on launch" else "Disabled",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                        )
                    }
                    if (appState.hasQuickPin) {
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            OutlinedButton(onClick = onLockNow) { Text("Lock Now") }
                            TextButton(onClick = { onSetQuickPin(null); feedback = "Quick PIN removed." }) { Text("Remove") }
                        }
                    } else {
                        OutlinedButton(onClick = { showPinSetup = true }) { Text("Set 4-Digit PIN") }
                    }
                }
                if (appState.hasQuickPin) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Biometric Unlock", style = MaterialTheme.typography.bodyMedium, color = colors.ink)
                        Switch(checked = appState.biometricEnabled, onCheckedChange = onSetBiometric)
                    }
                }
            }
        }

        // Server Configuration
        item {
            MitCard {
                Text("Server Connection", style = MaterialTheme.typography.titleMedium, color = colors.ink)
                Spacer(modifier = Modifier.height(6.dp))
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
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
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
                        Text("App Updates", style = MaterialTheme.typography.titleMedium, color = colors.ink)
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
                    OutlinedButton(enabled = !appState.isCheckingUpdate && !appState.isDownloadingUpdate, onClick = onCheckUpdates) {
                        Icon(Icons.Outlined.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(if (appState.isCheckingUpdate) "Checking..." else "Check GitHub")
                    }
                    if (appState.updateInfo?.isUpdateAvailable == true) {
                        Button(enabled = !appState.isDownloadingUpdate, onClick = onDownloadAndInstall) {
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

        // Sign Out
        item {
            Button(
                onClick = onSignOut,
                colors = ButtonDefaults.buttonColors(containerColor = colors.danger, contentColor = colors.onBrand),
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = MaterialTheme.shapes.small,
            ) {
                Icon(Icons.Outlined.Logout, contentDescription = null)
                Spacer(modifier = Modifier.width(8.dp))
                Text("Sign Out")
            }
        }
    }

    if (showChangePassword) {
        var cur by remember { mutableStateOf("") }
        var nextPass by remember { mutableStateOf("") }
        var confirm by remember { mutableStateOf("") }
        var nextUser by remember { mutableStateOf(user.username) }
        var err by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { showChangePassword = false },
            title = { Text("Update Credentials") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (err != null) ErrorBanner(err.orEmpty())
                    if (user.role in setOf("FACULTY", "STAFF")) {
                        OutlinedTextField(value = nextUser, onValueChange = { nextUser = it }, label = { Text("Username") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    }
                    OutlinedTextField(value = cur, onValueChange = { cur = it }, label = { Text("Current Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = nextPass, onValueChange = { nextPass = it }, label = { Text("New Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = confirm, onValueChange = { confirm = it }, label = { Text("Confirm Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                    PasswordStrengthChecklist(password = nextPass, confirmPassword = confirm)
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        try {
                            container.api.changeMyCredentials(
                                ChangeCredentialsRequest(
                                    currentPassword = cur,
                                    newPassword = nextPass,
                                    confirmPassword = confirm,
                                    newUsername = if (user.role in setOf("FACULTY", "STAFF")) nextUser.trim() else null,
                                ),
                            )
                            showChangePassword = false
                            feedback = "Password updated."
                        } catch (t: Throwable) {
                            err = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Update") }
            },
            dismissButton = { TextButton(onClick = { showChangePassword = false }) { Text("Cancel") } },
        )
    }

    if (showPinSetup) {
        var pin by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showPinSetup = false },
            title = { Text("Set 4-Digit Quick PIN") },
            text = {
                OutlinedTextField(
                    value = pin,
                    onValueChange = { if (it.length <= 4 && it.all(Char::isDigit)) pin = it },
                    label = { Text("4-digit PIN") },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                Button(enabled = pin.length == 4, onClick = {
                    onSetQuickPin(pin)
                    showPinSetup = false
                    feedback = "Quick PIN enabled."
                }) { Text("Save PIN") }
            },
            dismissButton = { TextButton(onClick = { showPinSetup = false }) { Text("Cancel") } },
        )
    }
}
