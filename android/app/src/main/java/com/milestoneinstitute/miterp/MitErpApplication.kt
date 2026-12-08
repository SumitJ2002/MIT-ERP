package com.milestoneinstitute.miterp

import android.app.Application
import com.milestoneinstitute.miterp.core.network.ApiClientProvider
import com.milestoneinstitute.miterp.core.storage.AppPreferences
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow

class AppContainer(application: Application) {
    val preferences = AppPreferences(application)
    private val _authExpiredEvents = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val authExpiredEvents = _authExpiredEvents.asSharedFlow()

    val apiClient = ApiClientProvider(
        preferences = preferences,
        onAuthExpired = { _authExpiredEvents.tryEmit(Unit) },
    )
    val api get() = apiClient.api
}

class MitErpApplication : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
