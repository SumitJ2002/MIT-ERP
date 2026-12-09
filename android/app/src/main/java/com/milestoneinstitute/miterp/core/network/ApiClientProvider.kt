package com.milestoneinstitute.miterp.core.network

import com.jakewharton.retrofit2.converter.kotlinx.serialization.asConverterFactory
import com.milestoneinstitute.miterp.core.network.dto.RefreshRequest
import com.milestoneinstitute.miterp.core.storage.AppPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.serializer
import okhttp3.Authenticator
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.HttpException
import retrofit2.Retrofit
import java.io.IOException
import java.util.UUID
import java.util.concurrent.TimeUnit

class ApiClientProvider(
    val preferences: AppPreferences,
    private val onAuthExpired: () -> Unit,
) {
    val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        isLenient = true
        coerceInputValues = true
    }

    private val authRefreshLock = Any()

    private val _isOffline = MutableStateFlow(false)
    val isOfflineFlow: StateFlow<Boolean> = _isOffline.asStateFlow()

    fun setOffline(offline: Boolean) {
        _isOffline.value = offline
    }

    private val connectivityInterceptor = Interceptor { chain ->
        try {
            val response = chain.proceed(chain.request())
            if (response.code < 502) {
                _isOffline.value = false
            } else {
                _isOffline.value = true
            }
            response
        } catch (ioe: IOException) {
            if (!chain.call().isCanceled()) {
                _isOffline.value = true
            }
            throw ioe
        }
    }

    private val dynamicBaseUrlInterceptor = Interceptor { chain ->
        val original = chain.request()
        val configuredBase = runBlocking { preferences.getServerUrl() }
        val baseHttpUrl = configuredBase.toHttpUrlOrNull()
        val rebuiltRequest = if (baseHttpUrl != null) {
            val newUrl = original.url.newBuilder()
                .scheme(baseHttpUrl.scheme)
                .host(baseHttpUrl.host)
                .port(baseHttpUrl.port)
                .build()
            original.newBuilder().url(newUrl).build()
        } else {
            original
        }
        chain.proceed(rebuiltRequest)
    }

    private val headerInterceptor = Interceptor { chain ->
        val original = chain.request()
        val builder = original.newBuilder()
            .header("Accept", "application/json")

        val isAuthRoute = original.url.encodedPath.endsWith("/auth/token/") ||
            original.url.encodedPath.endsWith("/auth/token/refresh/") ||
            original.url.encodedPath.contains("/auth/password-reset")

        if (!isAuthRoute) {
            val (access, _) = runBlocking { preferences.getTokens() }
            if (!access.isNullOrBlank()) {
                builder.header("Authorization", "Bearer $access")
            }
        }

        if (original.method.equals("POST", ignoreCase = true) && !isAuthRoute) {
            if (original.header("X-Idempotency-Key").isNullOrBlank()) {
                builder.header("X-Idempotency-Key", UUID.randomUUID().toString())
            }
        }

        chain.proceed(builder.build())
    }

    private val refreshClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .addInterceptor(dynamicBaseUrlInterceptor)
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .build()
    }

    private val refreshApi: MitErpApi by lazy {
        Retrofit.Builder()
            .baseUrl("http://10.0.2.2:8000/")
            .client(refreshClient)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(MitErpApi::class.java)
    }

    private fun refreshAndRebuildRequest(request: Request): Request? {
        val path = request.url.encodedPath
        if (path.endsWith("/auth/token/") || path.endsWith("/auth/token/refresh/")) {
            return null
        }
        synchronized(authRefreshLock) {
            val (latestAccess, refresh) = runBlocking { preferences.getTokens() }
            val sentAuth = request.header("Authorization")
            if (!latestAccess.isNullOrBlank() && sentAuth != "Bearer $latestAccess") {
                return request.newBuilder()
                    .header("Authorization", "Bearer $latestAccess")
                    .build()
            }
            if (refresh.isNullOrBlank()) {
                runBlocking { preferences.clearSession() }
                onAuthExpired()
                return null
            }
            val refreshed = runCatching {
                runBlocking { refreshApi.refreshToken(RefreshRequest(refresh)) }
            }.getOrNull()

            if (refreshed == null || refreshed.access.isBlank()) {
                runBlocking { preferences.clearSession() }
                onAuthExpired()
                return null
            }
            runBlocking {
                preferences.saveTokens(refreshed.access, refreshed.refresh ?: refresh)
            }
            return request.newBuilder()
                .header("Authorization", "Bearer ${refreshed.access}")
                .build()
        }
    }

    private val tokenAuthenticator = Authenticator { _: Route?, response: Response ->
        if (responseCount(response) >= 2) {
            return@Authenticator null
        }
        refreshAndRebuildRequest(response.request)
    }

    private val forbiddenAuthRecoveryInterceptor = Interceptor { chain ->
        val request = chain.request()
        val response = chain.proceed(request)
        if (response.code == 403 && !request.url.encodedPath.contains("/auth/")) {
            val preview = runCatching { response.peekBody(512).string() }.getOrDefault("")
            val isTokenFailure = preview.contains("token_not_valid", ignoreCase = true) ||
                preview.contains("Given token not valid", ignoreCase = true) ||
                preview.contains("Authentication credentials were not provided", ignoreCase = true)
            if (isTokenFailure) {
                val retried = refreshAndRebuildRequest(request)
                if (retried != null) {
                    response.close()
                    return@Interceptor chain.proceed(retried)
                }
            }
        }
        response
    }

    private val okHttpClient: OkHttpClient by lazy {
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }
        OkHttpClient.Builder()
            .addInterceptor(dynamicBaseUrlInterceptor)
            .addInterceptor(headerInterceptor)
            .addInterceptor(forbiddenAuthRecoveryInterceptor)
            .addInterceptor(connectivityInterceptor)
            .addInterceptor(logging)
            .authenticator(tokenAuthenticator)
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .writeTimeout(25, TimeUnit.SECONDS)
            .build()
    }

    val api: MitErpApi by lazy {
        Retrofit.Builder()
            .baseUrl("http://10.0.2.2:8000/")
            .client(okHttpClient)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(MitErpApi::class.java)
    }

    suspend fun resolveMediaUrl(relativeOrAbsolute: String): String {
        val raw = relativeOrAbsolute.trim()
        if (raw.isBlank()) return ""
        if (raw.startsWith("http://") || raw.startsWith("https://")) return raw
        val base = preferences.getServerUrl().trimEnd('/')
        val path = if (raw.startsWith("/")) raw else "/$raw"
        return "$base$path"
    }

    suspend inline fun <reified T> fetchWithCache(
        cacheKey: String,
        crossinline fetcher: suspend () -> T,
    ): ResultWithCache<T> {
        return try {
            val fresh = fetcher()
            setOffline(false)
            val encoded = json.encodeToString(serializer<T>(), fresh)
            preferences.saveOfflineCache(cacheKey, encoded)
            ResultWithCache(data = fresh, fromCache = false, error = null)
        } catch (t: Throwable) {
            val isConnectivityOrServerDown = t is IOException || (t is HttpException && t.code() >= 502)
            if (isConnectivityOrServerDown) {
                setOffline(true)
                val cached = preferences.readOfflineCache(cacheKey)
                if (!cached.isNullOrBlank()) {
                    val decoded = runCatching { json.decodeFromString(serializer<T>(), cached) }.getOrNull()
                    if (decoded != null) {
                        return ResultWithCache(
                            data = decoded,
                            fromCache = true,
                            error = ApiErrorParser.parse(t),
                        )
                    }
                }
            }
            throw t
        }
    }

    private fun responseCount(response: Response): Int {
        var current: Response? = response
        var count = 1
        while (current?.priorResponse != null) {
            count++
            current = current.priorResponse
        }
        return count
    }
}

data class ResultWithCache<T>(
    val data: T,
    val fromCache: Boolean,
    val error: String?,
)
