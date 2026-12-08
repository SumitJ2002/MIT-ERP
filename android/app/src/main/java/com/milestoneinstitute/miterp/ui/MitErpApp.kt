package com.milestoneinstitute.miterp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.core.network.dto.UserProfileDto
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.core.theme.MitErpTheme
import com.milestoneinstitute.miterp.ui.auth.AppLockOverlay
import com.milestoneinstitute.miterp.ui.auth.AuthScreen
import com.milestoneinstitute.miterp.ui.components.LoadingScreen
import com.milestoneinstitute.miterp.ui.components.MitSearchField
import com.milestoneinstitute.miterp.ui.components.RoleBadge
import com.milestoneinstitute.miterp.ui.navigation.ErpSection
import com.milestoneinstitute.miterp.ui.screens.*
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MitErpApp(container: AppContainer) {
    val vm: AppViewModel = viewModel(factory = AppViewModel.Factory(container))
    val state by vm.uiState.collectAsState()

    MitErpTheme(themePreference = state.themePreference) {
        val colors = LocalMitColors.current

        when {
            state.isBootstrapping -> {
                Surface(modifier = Modifier.fillMaxSize(), color = colors.canvas) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        LoadingScreen("Starting MIT-ERP...")
                    }
                }
            }

            state.user == null -> {
                AuthScreen(
                    serverUrl = state.serverUrl,
                    isSigningIn = state.isSigningIn,
                    authError = state.authError,
                    healthMessage = state.healthMessage,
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
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)

    val allowedSections = remember(user.role) { ErpSection.forRole(user.role) }
    val bottomTabs = remember(user.role) { ErpSection.bottomTabsForRole(user.role) }

    var currentSection by remember { mutableStateOf(ErpSection.OVERVIEW) }
    var showCommandPalette by remember { mutableStateOf(false) }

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
                modifier = Modifier.width(300.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(vertical = 16.dp),
                ) {
                    // Sidebar Header
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.brand),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text("MIT", color = colors.onBrand, fontWeight = FontWeight.ExtraBold)
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text("MIT-ERP", style = MaterialTheme.typography.titleMedium, color = colors.sidebarInk)
                            Text("Milestone Institute", style = MaterialTheme.typography.labelSmall, color = colors.sidebarMuted)
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(user.displayName.ifBlank { user.username }, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("@${user.username}", style = MaterialTheme.typography.labelSmall, color = colors.sidebarMuted)
                        }
                        RoleBadge(role = user.role)
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = colors.line)

                    LazyColumn(
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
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
                }
            }
        },
    ) {
        Scaffold(
            containerColor = colors.canvas,
            topBar = {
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
                            Text(currentSection.label, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (appState.isOfflineBannerVisible) {
                                Text("Offline Cache", style = MaterialTheme.typography.labelSmall, color = colors.warn)
                            }
                        }
                    },
                    actions = {
                        IconButton(onClick = { showCommandPalette = true }) {
                            Icon(Icons.Outlined.Search, contentDescription = "Quick jump")
                        }
                        IconButton(onClick = { currentSection = ErpSection.NOTICES }) {
                            Icon(Icons.Outlined.Notifications, contentDescription = "Notices & Events")
                        }
                    },
                )
            },
            bottomBar = {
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
            },
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            ) {
                when (currentSection) {
                    ErpSection.OVERVIEW -> OverviewScreen(container, user) { currentSection = it }
                    ErpSection.ATTENDANCE -> AttendanceScreen(container, user)
                    ErpSection.BATCHES_SESSIONS -> BatchesSessionsScreen(container, user)
                    ErpSection.STUDENTS -> StudentsScreen(container, user)
                    ErpSection.FEES -> FeesScreen(container, user)
                    ErpSection.COURSES -> CoursesScreen(container, user)
                    ErpSection.MODULES -> ModulesPackagesScreen(container, user)
                    ErpSection.DEPARTMENTS -> DepartmentsScreen(container, user)
                    ErpSection.FACULTY -> FacultyScreen(container, user)
                    ErpSection.MANAGING_STAFF -> ManagingStaffScreen(container, user)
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
                        onSignOut = vm::signOut,
                    )
                }
            }
        }
    }

    if (showCommandPalette) {
        CommandPaletteDialog(
            sections = allowedSections,
            onDismiss = { showCommandPalette = false },
            onSelect = { sec ->
                currentSection = sec
                showCommandPalette = false
            },
        )
    }
}

@Composable
private fun CommandPaletteDialog(
    sections: List<ErpSection>,
    onDismiss: () -> Unit,
    onSelect: (ErpSection) -> Unit,
) {
    val colors = LocalMitColors.current
    var query by remember { mutableStateOf("") }
    val matches = remember(query, sections) {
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
                    .heightIn(max = 380.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                MitSearchField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = "Jump to Attendance, Fees, Students...",
                )
                LazyColumn(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    items(matches, key = { it.route }) { sec ->
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(MaterialTheme.shapes.small)
                                .clickable { onSelect(sec) },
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
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        },
    )
}
