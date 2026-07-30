package com.mteam.nutri.core.security

import android.content.Context
import androidx.datastore.preferences.core.*
import androidx.datastore.preferences.preferencesDataStore
import com.mteam.nutri.data.remote.model.AuthResponse
import com.mteam.nutri.data.remote.model.UserSummary
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import javax.crypto.Cipher

private val Context.sessionDataStore by preferencesDataStore(name = "secure_session")

data class StoredSession(
    val accessToken: String,
    val refreshToken: String,
    val accessExpiresAt: String,
    val refreshExpiresAt: String,
    val user: UserSummary
)

data class StoredSessionMetadata(
    val refreshExpiresAt: String,
    val user: UserSummary
)

class SecureSessionStore(
    private val context: Context,
    private val crypto: KeystoreCrypto = KeystoreCrypto()
) {
    suspend fun save(auth: AuthResponse) {
        context.sessionDataStore.edit { preferences ->
            preferences[ACCESS] = crypto.encrypt(auth.accessToken)
            preferences[REFRESH] = crypto.encrypt(auth.refreshToken)
            preferences[ACCESS_EXPIRY] = auth.accessTokenExpiresAt
            preferences[REFRESH_EXPIRY] = auth.refreshTokenExpiresAt
            preferences[USER_ID] = auth.user.id
            preferences[USER_EMAIL] = auth.user.email
            preferences[USER_NAME] = auth.user.name
        }
    }

    suspend fun load(): StoredSession? {
        val preferences = context.sessionDataStore.data.first()
        val access = preferences[ACCESS] ?: return null
        val refresh = preferences[REFRESH] ?: return null
        return runCatching {
            StoredSession(
                accessToken = crypto.decrypt(access),
                refreshToken = crypto.decrypt(refresh),
                accessExpiresAt = preferences[ACCESS_EXPIRY].orEmpty(),
                refreshExpiresAt = preferences[REFRESH_EXPIRY].orEmpty(),
                user = UserSummary(
                    id = preferences[USER_ID].orEmpty(),
                    email = preferences[USER_EMAIL].orEmpty(),
                    name = preferences[USER_NAME].orEmpty()
                )
            )
        }.getOrNull()
    }

    suspend fun metadata(): StoredSessionMetadata? {
        val preferences = context.sessionDataStore.data.first()
        if (preferences[ACCESS] == null || preferences[REFRESH] == null) return null
        val refreshExpiry = preferences[REFRESH_EXPIRY] ?: return null
        val userId = preferences[USER_ID] ?: return null
        return StoredSessionMetadata(
            refreshExpiresAt = refreshExpiry,
            user = UserSummary(
                id = userId,
                email = preferences[USER_EMAIL].orEmpty(),
                name = preferences[USER_NAME].orEmpty()
            )
        )
    }

    suspend fun clear() {
        context.sessionDataStore.edit { it.clear() }
        crypto.deleteBiometricKey()
    }

    suspend fun biometricEnabled(): Boolean =
        context.sessionDataStore.data.map { it[BIOMETRIC_ENABLED] ?: false }.first()

    suspend fun biometricGate(): String? =
        context.sessionDataStore.data.map { it[BIOMETRIC_GATE] }.first()

    fun encryptionCipher(): Cipher = crypto.createBiometricEncryptionCipher()

    suspend fun enableBiometric(cipher: Cipher) {
        val encryptedGate = crypto.encryptWithCipher(cipher, BIOMETRIC_GATE_VALUE)
        context.sessionDataStore.edit {
            it[BIOMETRIC_GATE] = encryptedGate
            it[BIOMETRIC_ENABLED] = true
        }
    }

    suspend fun disableBiometric() {
        context.sessionDataStore.edit {
            it.remove(BIOMETRIC_GATE)
            it[BIOMETRIC_ENABLED] = false
        }
        crypto.deleteBiometricKey()
    }

    suspend fun decryptionCipher(): Cipher? =
        biometricGate()?.let(crypto::createBiometricDecryptionCipher)

    suspend fun unlockBiometric(cipher: Cipher): Boolean {
        val gate = biometricGate() ?: return false
        return runCatching {
            crypto.decryptWithCipher(cipher, gate) == BIOMETRIC_GATE_VALUE
        }.getOrDefault(false)
    }

    private companion object {
        val ACCESS = stringPreferencesKey("access")
        val REFRESH = stringPreferencesKey("refresh")
        val ACCESS_EXPIRY = stringPreferencesKey("access_expiry")
        val REFRESH_EXPIRY = stringPreferencesKey("refresh_expiry")
        val USER_ID = stringPreferencesKey("user_id")
        val USER_EMAIL = stringPreferencesKey("user_email")
        val USER_NAME = stringPreferencesKey("user_name")
        val BIOMETRIC_ENABLED = booleanPreferencesKey("biometric_enabled")
        val BIOMETRIC_GATE = stringPreferencesKey("biometric_gate")
        const val BIOMETRIC_GATE_VALUE = "M_TEAM_NUTRI_UNLOCK_V1"
    }
}
