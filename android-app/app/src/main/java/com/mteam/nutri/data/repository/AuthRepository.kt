package com.mteam.nutri.data.repository

import android.os.Build
import com.mteam.nutri.core.security.SessionManager
import com.mteam.nutri.data.remote.NutriApi
import com.mteam.nutri.data.remote.apiCall
import com.mteam.nutri.data.remote.model.LoginRequest
import com.mteam.nutri.data.remote.model.RegisterRequest
import java.util.TimeZone

class AuthRepository(
    private val api: NutriApi,
    private val authenticatedApi: NutriApi,
    private val sessions: SessionManager
) {
    suspend fun register(name: String, email: String, password: String) =
        apiCall {
            api.register(
                RegisterRequest(
                    name = name,
                    email = email,
                    password = password,
                    timezone = TimeZone.getDefault().id,
                    deviceName = "${Build.MANUFACTURER} ${Build.MODEL}"
                )
            ).also { sessions.save(it) }
        }

    suspend fun login(email: String, password: String) =
        apiCall {
            api.login(
                LoginRequest(
                    email = email,
                    password = password,
                    deviceName = "${Build.MANUFACTURER} ${Build.MODEL}"
                )
            ).also { sessions.save(it) }
        }

    suspend fun logout() {
        runCatching { apiCall { authenticatedApi.logout() } }
        sessions.logout()
    }
}

