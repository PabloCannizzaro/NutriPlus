package com.mteam.nutri

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import com.mteam.nutri.core.security.SessionState
import com.mteam.nutri.diagnostics.CrashDiagnostics
import com.mteam.nutri.feature.auth.AuthScreen
import com.mteam.nutri.feature.auth.BiometricUnlockScreen
import com.mteam.nutri.navigation.NutriNavigation
import com.mteam.nutri.ui.theme.MTeamNutriTheme
import kotlinx.coroutines.launch
import javax.crypto.Cipher

class MainActivity : FragmentActivity() {
    private val container get() = (application as NutriApplication).container
    private var biometricMessage by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        lifecycleScope.launch { container.sessionManager.initialize() }
        setContent {
            MTeamNutriTheme {
                val session by container.sessionManager.state.collectAsStateWithLifecycle()
                val diagnosticFlow = when (session) {
                    SessionState.Initializing -> "sesión:inicializando"
                    SessionState.LoggedOut -> "sesión:sin-autenticar"
                    is SessionState.Locked -> "sesión:bloqueada"
                    is SessionState.Authenticated -> "sesión:autenticada"
                }
                LaunchedEffect(diagnosticFlow) {
                    CrashDiagnostics.updateFlow(diagnosticFlow)
                }
                when (val current = session) {
                    SessionState.Initializing -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                    SessionState.LoggedOut -> AuthScreen(container)
                    is SessionState.Locked -> BiometricUnlockScreen(
                        user = current.user,
                        message = biometricMessage,
                        onUnlock = ::unlockSession,
                        onUsePassword = {
                            lifecycleScope.launch { container.sessionManager.logout() }
                        }
                    )
                    is SessionState.Authenticated -> {
                        val biometricEnabled by produceState(initialValue = false, current.user.id) {
                            value = container.sessionManager.biometricEnabled()
                        }
                        NutriNavigation(
                            container = container,
                            biometricEnabled = biometricEnabled,
                            onEnableBiometric = ::enableBiometric,
                            onDisableBiometric = { onResult ->
                                lifecycleScope.launch {
                                    container.sessionManager.disableBiometric()
                                    onResult()
                                }
                            }
                        )
                    }
                }
                CrashDiagnostics.CrashReportPrompt()
            }
        }
    }

    private fun unlockSession() {
        biometricMessage = null
        lifecycleScope.launch {
            val cipher = runCatching { container.sessionManager.biometricDecryptionCipher() }.getOrNull()
            if (cipher == null) {
                biometricMessage = "La clave biométrica cambió. Ingresá nuevamente con tu contraseña."
                return@launch
            }
            showPrompt(
                title = "Desbloquear sesión",
                subtitle = "Confirmá tu identidad para continuar",
                cipher = cipher
            ) { authenticatedCipher ->
                lifecycleScope.launch {
                    if (!container.sessionManager.unlock(authenticatedCipher)) {
                        biometricMessage = "No se pudo desbloquear la sesión. Ingresá con tu contraseña."
                    }
                }
            }
        }
    }

    private fun enableBiometric(onResult: (Boolean) -> Unit) {
        val availability = BiometricManager.from(this)
            .canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
        if (availability != BiometricManager.BIOMETRIC_SUCCESS) {
            biometricMessage = "No hay biometría fuerte disponible o configurada en este dispositivo."
            onResult(false)
            return
        }
        val cipher = runCatching { container.sessionManager.biometricEncryptionCipher() }.getOrNull()
        if (cipher == null) {
            onResult(false)
            return
        }
        showPrompt(
            title = "Activar ingreso biométrico",
            subtitle = "La biometría protegerá el acceso a tu sesión guardada",
            cipher = cipher
        ) { authenticatedCipher ->
            lifecycleScope.launch {
                runCatching { container.sessionManager.enableBiometric(authenticatedCipher) }
                    .onSuccess { onResult(true) }
                    .onFailure { onResult(false) }
            }
        }
    }

    private fun showPrompt(
        title: String,
        subtitle: String,
        cipher: Cipher,
        onSuccess: (Cipher) -> Unit
    ) {
        val prompt = BiometricPrompt(
            this,
            ContextCompat.getMainExecutor(this),
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    result.cryptoObject?.cipher?.let(onSuccess)
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    biometricMessage = errString.toString()
                }

                override fun onAuthenticationFailed() {
                    biometricMessage = "La biometría no coincidió. Intentá nuevamente."
                }
            }
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .setNegativeButtonText("Cancelar")
            .build()
        prompt.authenticate(info, BiometricPrompt.CryptoObject(cipher))
    }
}
