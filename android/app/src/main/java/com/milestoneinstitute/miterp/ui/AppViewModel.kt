package com.milestoneinstitute.miterp.ui

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.core.network.ApiErrorParser
import com.milestoneinstitute.miterp.core.network.dto.*
import com.milestoneinstitute.miterp.core.theme.ThemePreference
import com.milestoneinstitute.miterp.core.update.AppUpdateInfo
import com.milestoneinstitute.miterp.core.update.GitHubUpdater
import com.milestoneinstitute.miterp.ui.components.IssuedCredentialEntry
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

data class AppUiState(
    val isBootstrapping: Boolean = true,
    val user: UserProfileDto? = null,
    val serverUrl: String = "http://10.0.2.2:8000",
    val themePreference: ThemePreference = ThemePreference.SYSTEM,
    val hasQuickPin: Boolean = false,
    val biometricEnabled: Boolean = false,
    val isLocked: Boolean = false,
    val isSigningIn: Boolean = false,
    val authError: String? = null,
    val healthMessage: String? = null,
    val isOfflineBannerVisible: Boolean = false,
    val updateInfo: AppUpdateInfo? = null,
    val isCheckingUpdate: Boolean = false,
    val isDownloadingUpdate: Boolean = false,
    val updateProgress: Float = 0f,
    val updateMessage: String? = null,
    val showUpdateDialog: Boolean = false,
    val issuedCredentials: List<IssuedCredentialEntry> = emptyList(),
    val showCredentialsDialog: Boolean = false,
)

class AppViewModel(private val container: AppContainer) : ViewModel() {

    private val _uiState = MutableStateFlow(AppUiState())
    val uiState: StateFlow<AppUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            launch {
                container.preferences.serverUrlFlow.collect { url ->
                    _uiState.update { it.copy(serverUrl = url) }
                }
            }
            launch {
                container.preferences.themeFlow.collect { theme ->
                    _uiState.update { it.copy(themePreference = theme) }
                }
            }
            launch {
                container.preferences.hasPinFlow.collect { hasPin ->
                    _uiState.update { it.copy(hasQuickPin = hasPin) }
                }
            }
            launch {
                container.preferences.biometricEnabledFlow.collect { bio ->
                    _uiState.update { it.copy(biometricEnabled = bio) }
                }
            }
            launch {
                container.apiClient.isOfflineFlow.collect { offline ->
                    _uiState.update { it.copy(isOfflineBannerVisible = offline) }
                }
            }
            launch {
                container.authExpiredEvents.collect {
                    _uiState.update {
                        it.copy(
                            user = null,
                            isLocked = false,
                            authError = "Your session expired. Please sign in again.",
                        )
                    }
                }
            }
            bootstrapSession()
            checkForUpdates(silent = true)
        }
    }

    private suspend fun bootstrapSession() {
        val (access, _) = container.preferences.getTokens()
        val hasPin = container.preferences.hasPinFlow.first()
        if (access.isNullOrBlank()) {
            _uiState.update { it.copy(isBootstrapping = false, user = null, isLocked = false) }
            return
        }
        try {
            val result = container.apiClient.fetchWithCache("me") {
                container.api.getMe()
            }
            _uiState.update {
                it.copy(
                    isBootstrapping = false,
                    user = result.data,
                    isLocked = hasPin,
                    isOfflineBannerVisible = result.fromCache,
                )
            }
        } catch (t: Throwable) {
            container.preferences.clearSession()
            _uiState.update {
                it.copy(
                    isBootstrapping = false,
                    user = null,
                    isLocked = false,
                    authError = ApiErrorParser.parse(t),
                )
            }
        }
    }

    fun updateServerUrl(url: String) {
        viewModelScope.launch {
            container.preferences.setServerUrl(url)
            _uiState.update { it.copy(healthMessage = null) }
            if (_uiState.value.user != null) {
                refreshProfile()
            }
        }
    }

    fun testServerConnection() {
        viewModelScope.launch {
            _uiState.update { it.copy(healthMessage = "Testing connection...") }
            try {
                val health = container.api.health()
                container.apiClient.setOffline(false)
                _uiState.update {
                    it.copy(
                        healthMessage = "Connected (${health.service.ifBlank { "MIT-ERP API" }}: ${health.status})",
                        isOfflineBannerVisible = false,
                    )
                }
            } catch (t: Throwable) {
                _uiState.update { it.copy(healthMessage = ApiErrorParser.parse(t)) }
            }
        }
    }

    fun signIn(username: String, password: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSigningIn = true, authError = null) }
            try {
                val pair = container.api.login(LoginRequest(username = username, password = password))
                container.preferences.saveTokens(pair.access, pair.refresh)
                val me = container.api.getMe()
                val cached = container.apiClient.json.encodeToString(UserProfileDto.serializer(), me)
                container.preferences.saveOfflineCache("me", cached)
                _uiState.update {
                    it.copy(
                        isSigningIn = false,
                        user = me,
                        isLocked = false,
                        authError = null,
                        isOfflineBannerVisible = false,
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(
                        isSigningIn = false,
                        authError = ApiErrorParser.parse(t),
                    )
                }
            }
        }
    }

    fun refreshProfile() {
        viewModelScope.launch {
            runCatching {
                val me = container.api.getMe()
                val encoded = container.apiClient.json.encodeToString(UserProfileDto.serializer(), me)
                container.preferences.saveOfflineCache("me", encoded)
                _uiState.update { it.copy(user = me, isOfflineBannerVisible = false) }
            }
        }
    }

    fun updateProfileLocally(updated: UserProfileDto) {
        viewModelScope.launch {
            val encoded = container.apiClient.json.encodeToString(UserProfileDto.serializer(), updated)
            container.preferences.saveOfflineCache("me", encoded)
            _uiState.update { it.copy(user = updated) }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            container.preferences.clearSession()
            _uiState.update {
                it.copy(
                    user = null,
                    isLocked = false,
                    authError = null,
                    isOfflineBannerVisible = false,
                    issuedCredentials = emptyList(),
                    showCredentialsDialog = false,
                )
            }
        }
    }

    fun recordIssuedCredential(person: String, roleType: String, username: String, password: String) {
        val entry = IssuedCredentialEntry(
            id = UUID.randomUUID().toString(),
            person = person,
            roleType = roleType,
            username = username,
            password = password,
        )
        _uiState.update {
            it.copy(issuedCredentials = listOf(entry) + it.issuedCredentials)
        }
    }

    fun removeIssuedCredential(id: String) {
        _uiState.update {
            it.copy(issuedCredentials = it.issuedCredentials.filterNot { c -> c.id == id })
        }
    }

    fun clearIssuedCredentials() {
        _uiState.update { it.copy(issuedCredentials = emptyList(), showCredentialsDialog = false) }
    }

    fun openCredentialsDialog() {
        _uiState.update { it.copy(showCredentialsDialog = true) }
    }

    fun dismissCredentialsDialog() {
        _uiState.update { it.copy(showCredentialsDialog = false) }
    }

    fun setTheme(preference: ThemePreference) {
        viewModelScope.launch {
            container.preferences.setTheme(preference)
        }
    }

    fun setQuickPin(pin: String?) {
        viewModelScope.launch {
            container.preferences.setQuickPin(pin)
        }
    }

    fun setBiometricEnabled(enabled: Boolean) {
        viewModelScope.launch {
            container.preferences.setBiometricEnabled(enabled)
        }
    }

    fun verifyPin(pin: String, onResult: (Boolean) -> Unit) {
        viewModelScope.launch {
            onResult(container.preferences.verifyQuickPin(pin))
        }
    }

    fun unlockApp() {
        _uiState.update { it.copy(isLocked = false) }
    }

    fun lockNow() {
        _uiState.update { it.copy(isLocked = true) }
    }

    fun openUpdateDialog() {
        _uiState.update { it.copy(showUpdateDialog = true) }
    }

    fun dismissUpdateDialog() {
        _uiState.update { it.copy(showUpdateDialog = false) }
    }

    fun checkForUpdates(silent: Boolean = false) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isCheckingUpdate = true,
                    updateMessage = if (silent) it.updateMessage else "Checking GitHub Releases...",
                )
            }
            try {
                val info = GitHubUpdater.checkLatestRelease()
                _uiState.update {
                    it.copy(
                        isCheckingUpdate = false,
                        updateInfo = info,
                        showUpdateDialog = if (!silent && info.isUpdateAvailable) true else it.showUpdateDialog,
                        updateMessage = if (info.isUpdateAvailable) {
                            "Update available: ${info.latestTag}"
                        } else if (silent) {
                            null
                        } else {
                            "You are on the latest version (v${info.currentVersion})."
                        },
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(
                        isCheckingUpdate = false,
                        updateMessage = if (silent) null else (t.message ?: "Could not check GitHub updates."),
                    )
                }
            }
        }
    }

    fun downloadAndInstallUpdate(context: Context) {
        val info = _uiState.value.updateInfo ?: return
        if (info.apkDownloadUrl.isBlank()) {
            GitHubUpdater.openReleasePage(context, info.releasePageUrl)
            return
        }
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isDownloadingUpdate = true,
                    updateProgress = 0f,
                    updateMessage = "Downloading ${info.latestTag} APK...",
                )
            }
            try {
                val file = GitHubUpdater.downloadApk(context, info.apkDownloadUrl) { pct ->
                    _uiState.update { it.copy(updateProgress = pct) }
                }
                val started = GitHubUpdater.installApkOrRequestPermission(context, file)
                _uiState.update {
                    it.copy(
                        isDownloadingUpdate = false,
                        updateMessage = if (started) {
                            "Installer opened for ${info.latestTag}."
                        } else {
                            "Allow 'Install unknown apps' in Android Settings, then tap Download & Install again."
                        },
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(
                        isDownloadingUpdate = false,
                        updateMessage = t.message ?: "Failed to download APK update.",
                    )
                }
            }
        }
    }

    fun requestPasswordReset(identifier: String, onDone: (Result<String>) -> Unit) {
        viewModelScope.launch {
            try {
                val resp = container.api.requestPasswordReset(PasswordResetRequestBody(identifier))
                onDone(Result.success(resp.detail.ifBlank { "Reset instructions sent." }))
            } catch (t: Throwable) {
                onDone(Result.failure(Exception(ApiErrorParser.parse(t))))
            }
        }
    }

    fun confirmPasswordReset(
        uid: String,
        token: String,
        newPass: String,
        confirmPass: String,
        onDone: (Result<String>) -> Unit,
    ) {
        viewModelScope.launch {
            try {
                val resp = container.api.confirmPasswordReset(
                    PasswordResetConfirmBody(uid, token, newPass, confirmPass),
                )
                onDone(Result.success(resp.detail.ifBlank { "Password updated." }))
            } catch (t: Throwable) {
                onDone(Result.failure(Exception(ApiErrorParser.parse(t))))
            }
        }
    }

    class Factory(private val container: AppContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return AppViewModel(container) as T
        }
    }
}
