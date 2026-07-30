package com.mteam.nutri.core.security

import com.mteam.nutri.data.remote.model.AuthResponse
import com.mteam.nutri.data.remote.model.UserSummary
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.time.Instant
import javax.crypto.Cipher

sealed interface SessionState {
    data object Initializing : SessionState
    data object LoggedOut : SessionState
    data class Locked(val user: UserSummary?) : SessionState
    data class Authenticated(val user: UserSummary) : SessionState
}

class SessionManager(private val store: SecureSessionStore) {
    private val mutableState = MutableStateFlow<SessionState>(SessionState.Initializing)
    val state: StateFlow<SessionState> = mutableState.asStateFlow()

    @Volatile private var current: StoredSession? = null

    suspend fun initialize() {
        val metadata = store.metadata()
        if (metadata == null || !refreshTokenIsUsable(metadata.refreshExpiresAt)) {
            if (metadata != null) store.clear()
            mutableState.value = SessionState.LoggedOut
            return
        }
        if (store.biometricEnabled()) {
            current = null
            mutableState.value = SessionState.Locked(metadata.user)
        } else {
            current = store.load()
            val session = current
            mutableState.value = if (session == null) {
                SessionState.LoggedOut
            } else {
                SessionState.Authenticated(session.user)
            }
        }
    }

    suspend fun save(auth: AuthResponse) {
        store.save(auth)
        current = store.load()
        mutableState.value = SessionState.Authenticated(auth.user)
    }

    fun accessToken(): String? = current?.accessToken
    fun refreshToken(): String? = current?.refreshToken

    suspend fun biometricDecryptionCipher(): Cipher? = store.decryptionCipher()
    fun biometricEncryptionCipher(): Cipher = store.encryptionCipher()
    suspend fun biometricEnabled(): Boolean = store.biometricEnabled()

    suspend fun unlock(cipher: Cipher): Boolean {
        if (!store.unlockBiometric(cipher)) return false
        val metadata = store.metadata()
        if (metadata == null || !refreshTokenIsUsable(metadata.refreshExpiresAt)) {
            logout()
            return false
        }
        current = store.load()
        val session = current ?: return false
        mutableState.value = SessionState.Authenticated(session.user)
        return true
    }

    suspend fun enableBiometric(cipher: Cipher) {
        store.enableBiometric(cipher)
    }

    suspend fun disableBiometric() {
        store.disableBiometric()
    }

    suspend fun logout() {
        current = null
        store.clear()
        mutableState.value = SessionState.LoggedOut
    }

    suspend fun expire() = logout()

    private fun refreshTokenIsUsable(expiresAt: String): Boolean =
        runCatching { Instant.parse(expiresAt).isAfter(Instant.now()) }.getOrDefault(false)
}
