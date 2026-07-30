package com.mteam.nutri

import android.content.Context
import com.mteam.nutri.core.security.SecureSessionStore
import com.mteam.nutri.core.security.SessionManager
import com.mteam.nutri.data.remote.ApiClient
import com.mteam.nutri.data.repository.AuthRepository
import com.mteam.nutri.data.repository.NutriRepository

class AppContainer(context: Context) {
    val sessionManager = SessionManager(SecureSessionStore(context))
    private val apiClient = ApiClient(sessionManager)
    val authRepository = AuthRepository(apiClient.publicApi, apiClient.api, sessionManager)
    val nutriRepository = NutriRepository(apiClient.api)
}

