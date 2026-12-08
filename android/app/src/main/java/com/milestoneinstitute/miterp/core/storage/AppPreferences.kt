package com.milestoneinstitute.miterp.core.storage

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.milestoneinstitute.miterp.core.theme.ThemePreference
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.security.MessageDigest

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "miterp_prefs")

class AppPreferences(private val context: Context) {

    companion object {
        const val DEFAULT_EMULATOR_URL = "http://10.0.2.2:8000"
        const val DEFAULT_USB_ADB_URL = "http://127.0.0.1:8000"

        private val KEY_SERVER_URL = stringPreferencesKey("server_url")
        private val KEY_ACCESS_TOKEN = stringPreferencesKey("access_token")
        private val KEY_REFRESH_TOKEN = stringPreferencesKey("refresh_token")
        private val KEY_THEME = stringPreferencesKey("theme_preference")
        private val KEY_PIN_HASH = stringPreferencesKey("quick_pin_hash")
        private val KEY_BIOMETRIC_ENABLED = booleanPreferencesKey("biometric_enabled")
        private val KEY_LOCKED_ON_LAUNCH = booleanPreferencesKey("locked_on_launch")
        private const val CACHE_PREFIX = "offline_cache_"
    }

    val serverUrlFlow: Flow<String> = context.dataStore.data.map { prefs ->
        normalizeServerUrl(prefs[KEY_SERVER_URL] ?: DEFAULT_EMULATOR_URL)
    }

    val themeFlow: Flow<ThemePreference> = context.dataStore.data.map { prefs ->
        when (prefs[KEY_THEME]) {
            ThemePreference.LIGHT.name -> ThemePreference.LIGHT
            ThemePreference.DARK.name -> ThemePreference.DARK
            else -> ThemePreference.SYSTEM
        }
    }

    val hasPinFlow: Flow<Boolean> = context.dataStore.data.map { prefs ->
        !prefs[KEY_PIN_HASH].isNullOrBlank()
    }

    val biometricEnabledFlow: Flow<Boolean> = context.dataStore.data.map { prefs ->
        prefs[KEY_BIOMETRIC_ENABLED] ?: false
    }

    val accessTokenFlow: Flow<String?> = context.dataStore.data.map { it[KEY_ACCESS_TOKEN] }

    suspend fun getServerUrl(): String = serverUrlFlow.first()

    suspend fun setServerUrl(url: String) {
        context.dataStore.edit { it[KEY_SERVER_URL] = normalizeServerUrl(url) }
    }

    suspend fun getTokens(): Pair<String?, String?> {
        val prefs = context.dataStore.data.first()
        return prefs[KEY_ACCESS_TOKEN] to prefs[KEY_REFRESH_TOKEN]
    }

    suspend fun saveTokens(access: String, refresh: String) {
        context.dataStore.edit {
            it[KEY_ACCESS_TOKEN] = access
            it[KEY_REFRESH_TOKEN] = refresh
        }
    }

    suspend fun clearSession() {
        context.dataStore.edit { prefs ->
            prefs.remove(KEY_ACCESS_TOKEN)
            prefs.remove(KEY_REFRESH_TOKEN)
            val cacheKeys = prefs.asMap().keys.filter { it.name.startsWith(CACHE_PREFIX) }
            cacheKeys.forEach { prefs.remove(it) }
        }
    }

    suspend fun setTheme(theme: ThemePreference) {
        context.dataStore.edit { it[KEY_THEME] = theme.name }
    }

    suspend fun setQuickPin(pin: String?) {
        context.dataStore.edit { prefs ->
            if (pin.isNullOrBlank()) {
                prefs.remove(KEY_PIN_HASH)
                prefs[KEY_LOCKED_ON_LAUNCH] = false
            } else {
                prefs[KEY_PIN_HASH] = hashPin(pin)
                prefs[KEY_LOCKED_ON_LAUNCH] = true
            }
        }
    }

    suspend fun verifyQuickPin(pin: String): Boolean {
        val stored = context.dataStore.data.first()[KEY_PIN_HASH] ?: return false
        return stored == hashPin(pin)
    }

    suspend fun setBiometricEnabled(enabled: Boolean) {
        context.dataStore.edit { it[KEY_BIOMETRIC_ENABLED] = enabled }
    }

    suspend fun saveOfflineCache(key: String, payloadJson: String) {
        val prefKey = stringPreferencesKey("$CACHE_PREFIX$key")
        context.dataStore.edit { it[prefKey] = payloadJson }
    }

    suspend fun readOfflineCache(key: String): String? {
        val prefKey = stringPreferencesKey("$CACHE_PREFIX$key")
        return context.dataStore.data.first()[prefKey]
    }

    private fun hashPin(pin: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest("mit-erp-pin:$pin".toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    fun normalizeServerUrl(raw: String): String {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isBlank()) return DEFAULT_EMULATOR_URL
        return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            trimmed
        } else {
            "http://$trimmed"
        }
    }
}
