package com.milestoneinstitute.miterp.ui

import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.BuildConfig
import com.milestoneinstitute.miterp.R
import com.milestoneinstitute.miterp.core.network.dto.*
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.core.theme.MitErpTheme
import com.milestoneinstitute.miterp.core.theme.ThemePreference
import com.milestoneinstitute.miterp.ui.auth.AppLockOverlay
import com.milestoneinstitute.miterp.ui.auth.AuthScreen
import com.milestoneinstitute.miterp.ui.components.*
import com.milestoneinstitute.miterp.ui.navigation.ErpSection
import com.milestoneinstitute.miterp.ui.screens.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MitErpApp(container: AppContainer) {
    val vm: AppViewModel = viewModel(factory = AppViewModel.Factory(container))
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val state by vm.uiState.collectAsState()

    var minSplashElapsed by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        delay(1050)
        minSplashElapsed = true
    }
    val showSplash = !minSplashElapsed || state.isBootstrapping

    MitErpTheme(themePreference = state.themePreference) {
        val colors = LocalMitColors.current

        Box(modifier = Modifier.fillMaxSize()) {
            when {
                state.isBootstrapping -> {
                    Surface(modifier = Modifier.fillMaxSize(), color = colors.canvas) {}
                }

                state.user == null -> {
                    AuthScreen(
                        serverUrl = state.serverUrl,
                        themePreference = state.themePreference,
                        updateInfo = state.updateInfo,
                        isSigningIn = state.isSigningIn,
                        authError = state.authError,
                        healthMessage = state.healthMessage,
                        onThemeChange = vm::setTheme,
                        onOpenUpdate = vm::openUpdateDialog,
                        onServerUrlChange = vm::updateServerUrl,
                        onTestConnection = vm::testServerConnection,
                        onSignIn = vm::signIn,
                        onRequestPasswordReset = vm::requestPasswordReset,
                        onConfirmPasswordReset = vm::confirmPasswordReset,
                    )
                }

                state.isLocked -> {
                    AppLockOverlay(
                        userName = state.user?.displayName.orEmpty().ifBlank { state.user?.username.orEmpty() },
                        biometricEnabled = state.biometricEnabled,
                        onVerifyPin = vm::verifyPin,
                        onUnlocked = vm::unlockApp,
                        onSignOutFallback = vm::signOut,
                    )
                }

                else -> {
                    val user = state.user!!
                    AuthenticatedShell(
                        container = container,
                        user = user,
                        appState = state,
                        vm = vm,
                    )
                }
            }

            MitSplashOverlay(visible = showSplash)
        }

        if (state.showUpdateDialog) {
            UpdatePromptDialog(
                context = context,
                updateInfo = state.updateInfo,
                isChecking = state.isCheckingUpdate,
                isDownloading = state.isDownloadingUpdate,
                progress = state.updateProgress,
                statusMessage = state.updateMessage,
                onCheckNow = { vm.checkForUpdates(silent = false) },
                onDownloadAndInstall = { vm.downloadAndInstallUpdate(context) },
                onDismiss = vm::dismissUpdateDialog,
            )
        }

        if (state.showCredentialsDialog) {
            CredentialsVaultDialog(
                entries = state.issuedCredentials,
                onCopySingle = { entry ->
                    clipboard.setText(
                        AnnotatedString(
                            "${entry.roleType}: ${entry.person}\nUsername: ${entry.username}\nPassword: ${entry.password}"
                        )
                    )
                    Toast.makeText(context, "Copied credentials for ${entry.person}", Toast.LENGTH_SHORT).show()
                },
                onRemove = vm::removeIssuedCredential,
                onClearAll = vm::clearIssuedCredentials,
                onDismiss = vm::dismissCredentialsDialog,
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AuthenticatedShell(
    container: AppContainer,
    user: UserProfileDto,
    appState: AppUiState,
    vm: AppViewModel,
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)

    val allowedSections = remember(user.role) { ErpSection.forRole(user.role) }
    val bottomTabs = remember(user.role) { ErpSection.bottomTabsForRole(user.role) }

    var currentSection by remember { mutableStateOf(ErpSection.OVERVIEW) }
    var showCommandPalette by remember { mutableStateOf(false) }

    var avatarUrl by remember(user.profilePicture, appState.serverUrl) { mutableStateOf("") }
    LaunchedEffect(user.profilePicture, appState.serverUrl) {
        avatarUrl = container.apiClient.resolveMediaUrl(user.profilePicture)
    }

    LaunchedEffect(allowedSections) {
        if (currentSection !in allowedSections) {
            currentSection = ErpSection.OVERVIEW
        }
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet(
                drawerContainerColor = colors.sidebarBg,
                modifier = Modifier.width(304.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(vertical = 14.dp),
                ) {
                    // Official MIT Brand Sidebar Header matching PWA .side-brand
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 18.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.mit_mark_logo),
                            contentDescription = "MIT",
                            modifier = Modifier.size(36.dp),
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text("MIT-ERP", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = colors.sidebarInk)
                            Text("Institute workspace", style = MaterialTheme.typography.labelSmall, color = colors.sidebarMuted)
                        }
                    }

                    Spacer(modifier = Modifier.height(6.dp))

                    Surface(
                        onClick = {
                            currentSection = ErpSection.PROFILE
                            scope.launch { drawerState.close() }
                        },
                        color = colors.surfaceAlt,
                        border = BorderStroke(1.dp, colors.line),
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 4.dp),
                    ) {
                        Row(
                            modifier = Modifier.padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            AvatarCircle(
                                name = user.displayName.ifBlank { user.username },
                                imageUrl = avatarUrl,
                                size = 34.dp,
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(user.displayName.ifBlank { user.username }, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text("@${user.username}", style = MaterialTheme.typography.labelSmall, color = colors.sidebarMuted)
                            }
                            RoleBadge(role = user.role)
                        }
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = colors.line)

                    LazyColumn(
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 2.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        val grouped = allowedSections.groupBy { it.group }
                        grouped.forEach { (groupName, sections) ->
                            item {
                                Text(
                                    text = groupName.uppercase(),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.sidebarMuted,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                )
                            }
                            items(sections, key = { it.route }) { sec ->
                                val selected = sec == currentSection
                                NavigationDrawerItem(
                                    icon = { Icon(sec.icon, contentDescription = null) },
                                    label = { Text(sec.label, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                                    selected = selected,
                                    onClick = {
                                        currentSection = sec
                                        scope.launch { drawerState.close() }
                                    },
                                    shape = MaterialTheme.shapes.small,
                                    colors = NavigationDrawerItemDefaults.colors(
                                        selectedContainerColor = colors.brandSoftBg,
                                        selectedIconColor = colors.brand,
                                        selectedTextColor = colors.brand,
                                        unselectedIconColor = colors.sidebarMuted,
                                        unselectedTextColor = colors.sidebarInk,
                                    ),
                                )
                            }
                        }
                    }

                    HorizontalDivider(modifier = Modifier.padding(top = 8.dp), color = colors.line)

                    // PWA Sidebar Footer + Live Update Link
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                scope.launch { drawerState.close() }
                                vm.openUpdateDialog()
                            }
                            .padding(horizontal = 18.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(
                                modifier = Modifier
                                    .size(8.dp)
                                    .clip(CircleShape)
                                    .background(if (appState.isOfflineBannerVisible) colors.warn else colors.success),
                            )
                            Text(
                                text = if (appState.isOfflineBannerVisible) "Offline mode" else "Online workspace",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.sidebarMuted,
                            )
                        }
                        Surface(
                            color = if (appState.updateInfo?.isUpdateAvailable == true) colors.brandSoftBg else colors.surfaceMuted,
                            shape = RoundedCornerShape(999.dp),
                        ) {
                            Text(
                                text = if (appState.updateInfo?.isUpdateAvailable == true) {
                                    "Update ${appState.updateInfo.latestTag}"
                                } else {
                                    "v${BuildConfig.VERSION_NAME.substringBefore('-')}"
                                },
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = if (appState.updateInfo?.isUpdateAvailable == true) colors.brand else colors.sidebarMuted,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }
                }
            }
        },
    ) {
        Scaffold(
            containerColor = colors.canvas,
            topBar = {
                Surface(
                    color = colors.surface,
                    border = BorderStroke(1.dp, colors.line),
                ) {
                    TopAppBar(
                        colors = TopAppBarDefaults.topAppBarColors(
                            containerColor = colors.surface,
                            titleContentColor = colors.ink,
                        ),
                        navigationIcon = {
                            IconButton(onClick = { scope.launch { drawerState.open() } }) {
                                Icon(Icons.Outlined.Menu, contentDescription = "Open navigation menu")
                            }
                        },
                        title = {
                            Column {
                                EyebrowText("MILESTONE INSTITUTE OF TECHNOLOGY")
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        text = "Workspace / ",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = colors.muted,
                                    )
                                    Text(
                                        text = currentSection.label,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        },
                        actions = {
                            if (user.role.uppercase() in setOf("ADMIN", "STAFF") && appState.issuedCredentials.isNotEmpty()) {
                                IconButton(onClick = vm::openCredentialsDialog) {
                                    BadgedBox(
                                        badge = {
                                            Badge(containerColor = colors.brand) {
                                                Text(appState.issuedCredentials.size.toString())
                                            }
                                        },
                                    ) {
                                        Icon(
                                            Icons.Outlined.Key,
                                            contentDescription = "Issued credentials vault",
                                            tint = colors.brand,
                                        )
                                    }
                                }
                            }
                            if (appState.updateInfo?.isUpdateAvailable == true) {
                                IconButton(onClick = vm::openUpdateDialog) {
                                    Icon(Icons.Outlined.SystemUpdate, contentDescription = "Update available", tint = colors.brand)
                                }
                            }
                            IconButton(onClick = { showCommandPalette = true }) {
                                Icon(Icons.Outlined.Search, contentDescription = "Quick jump")
                            }
                            IconButton(onClick = {
                                val next = if (colors.isDark) ThemePreference.LIGHT else ThemePreference.DARK
                                vm.setTheme(next)
                            }) {
                                Icon(
                                    imageVector = if (colors.isDark) Icons.Outlined.LightMode else Icons.Outlined.DarkMode,
                                    contentDescription = "Toggle theme",
                                )
                            }
                            Box(modifier = Modifier.padding(end = 8.dp)) {
                                AvatarCircle(
                                    name = user.displayName.ifBlank { user.username },
                                    imageUrl = avatarUrl,
                                    size = 32.dp,
                                    modifier = Modifier.clickable { currentSection = ErpSection.PROFILE },
                                )
                            }
                        },
                    )
                }
            },
            bottomBar = {
                Surface(
                    color = colors.surface,
                    border = BorderStroke(1.dp, colors.line),
                ) {
                    NavigationBar(
                        containerColor = colors.surface,
                        tonalElevation = 0.dp,
                    ) {
                        bottomTabs.forEach { sec ->
                            val selected = currentSection == sec
                            NavigationBarItem(
                                selected = selected,
                                onClick = { currentSection = sec },
                                icon = { Icon(sec.icon, contentDescription = sec.label) },
                                label = { Text(sec.shortLabel, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = colors.brand,
                                    selectedTextColor = colors.brand,
                                    indicatorColor = colors.brandSoftBg,
                                    unselectedIconColor = colors.muted,
                                    unselectedTextColor = colors.muted,
                                ),
                            )
                        }
                    }
                }
            },
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            ) {
                when (currentSection) {
                    ErpSection.OVERVIEW -> OverviewScreen(
                        container = container,
                        user = user,
                        updateInfo = appState.updateInfo,
                        onOpenUpdate = vm::openUpdateDialog,
                        onNavigate = { currentSection = it },
                    )
                    ErpSection.ATTENDANCE -> AttendanceScreen(container, user)
                    ErpSection.BATCHES_SESSIONS -> BatchesSessionsScreen(container, user)
                    ErpSection.STUDENTS -> StudentsScreen(container, user, onRecordCredential = vm::recordIssuedCredential)
                    ErpSection.FEES -> FeesScreen(container, user)
                    ErpSection.COURSES -> CoursesScreen(container, user)
                    ErpSection.MODULES -> ModulesPackagesScreen(container, user)
                    ErpSection.DEPARTMENTS -> DepartmentsScreen(container, user)
                    ErpSection.FACULTY -> FacultyScreen(container, user, onRecordCredential = vm::recordIssuedCredential)
                    ErpSection.MANAGING_STAFF -> ManagingStaffScreen(container, user, onRecordCredential = vm::recordIssuedCredential)
                    ErpSection.NOTICES -> NoticesScreen(container, user)
                    ErpSection.AUDIT_LOGS -> AuditLogsScreen(container, user)
                    ErpSection.PROFILE -> ProfileScreen(
                        container = container,
                        appState = appState,
                        onProfileUpdated = vm::updateProfileLocally,
                        onThemeChange = vm::setTheme,
                        onServerUrlChange = vm::updateServerUrl,
                        onTestConnection = vm::testServerConnection,
                        onSetQuickPin = vm::setQuickPin,
                        onSetBiometric = vm::setBiometricEnabled,
                        onLockNow = vm::lockNow,
                        onCheckUpdates = { vm.checkForUpdates(silent = false) },
                        onOpenUpdate = vm::openUpdateDialog,
                        onDownloadAndInstall = { vm.downloadAndInstallUpdate(context) },
                        onOpenCredentials = vm::openCredentialsDialog,
                        issuedCredentialsCount = appState.issuedCredentials.size,
                        onSignOut = vm::signOut,
                    )
                }
            }
        }
    }

    if (showCommandPalette) {
        CommandPaletteDialog(
            container = container,
            role = user.role,
            sections = allowedSections,
            onDismiss = { showCommandPalette = false },
            onSelectSection = { sec ->
                currentSection = sec
                showCommandPalette = false
            },
        )
    }
}

@Composable
private fun CommandPaletteDialog(
    container: AppContainer,
    role: String,
    sections: List<ErpSection>,
    onDismiss: () -> Unit,
    onSelectSection: (ErpSection) -> Unit,
) {
    val colors = LocalMitColors.current
    var query by remember { mutableStateOf("") }
    var studentHits by remember { mutableStateOf<List<StudentDto>>(emptyList()) }
    var batchHits by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var courseHits by remember { mutableStateOf<List<CourseDto>>(emptyList()) }

    LaunchedEffect(query) {
        val trimmed = query.trim()
        if (trimmed.length < 2) {
            studentHits = emptyList()
            batchHits = emptyList()
            courseHits = emptyList()
            return@LaunchedEffect
        }
        delay(220)
        if (role.uppercase() != "STUDENT") {
            runCatching { studentHits = container.api.getStudents(pageSize = 6, search = trimmed).results }
        }
        runCatching { batchHits = container.api.getBatches(pageSize = 6, search = trimmed).results }
        runCatching { courseHits = container.api.getCourses(pageSize = 6, search = trimmed).results }
    }

    val matchingSections = remember(query, sections) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) sections else sections.filter {
            it.label.lowercase().contains(q) || it.group.lowercase().contains(q)
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Quick Jump") },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                MitSearchField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = "Search sections, students, batches, courses...",
                )
                LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (matchingSections.isNotEmpty()) {
                        item { Text("SECTIONS", style = MaterialTheme.typography.labelSmall, color = colors.muted) }
                        items(matchingSections, key = { "sec-${it.route}" }) { sec ->
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(MaterialTheme.shapes.small)
                                    .clickable { onSelectSection(sec) },
                                color = colors.surfaceAlt,
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Icon(sec.icon, contentDescription = null, tint = colors.brand, modifier = Modifier.size(20.dp))
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column {
                                        Text(sec.label, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                        Text(sec.group, style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                    }
                                }
                            }
                        }
                    }

                    if (studentHits.isNotEmpty() && ErpSection.STUDENTS in sections) {
                        item { Text("STUDENTS", style = MaterialTheme.typography.labelSmall, color = colors.muted) }
                        items(studentHits, key = { "stu-${it.id}" }) { s ->
                            Surface(
                                modifier = Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).clickable { onSelectSection(ErpSection.STUDENTS) },
                                color = colors.surfaceAlt,
                            ) {
                                Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                                    Text(s.name, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                    Text("${s.admissionNumber} · ${s.departmentName}", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                }
                            }
                        }
                    }

                    if (batchHits.isNotEmpty()) {
                        item { Text("BATCHES", style = MaterialTheme.typography.labelSmall, color = colors.muted) }
                        items(batchHits, key = { "bat-${it.id}" }) { b ->
                            Surface(
                                modifier = Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).clickable { onSelectSection(ErpSection.BATCHES_SESSIONS) },
                                color = colors.surfaceAlt,
                            ) {
                                Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                                    Text(b.name, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                    Text("${b.courseName} · ${b.moduleName}", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                }
                            }
                        }
                    }

                    if (courseHits.isNotEmpty()) {
                        item { Text("COURSES", style = MaterialTheme.typography.labelSmall, color = colors.muted) }
                        items(courseHits, key = { "crs-${it.id}" }) { c ->
                            Surface(
                                modifier = Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).clickable { onSelectSection(ErpSection.COURSES) },
                                color = colors.surfaceAlt,
                            ) {
                                Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                                    Text(c.name, style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                    Text(c.departmentName, style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}
