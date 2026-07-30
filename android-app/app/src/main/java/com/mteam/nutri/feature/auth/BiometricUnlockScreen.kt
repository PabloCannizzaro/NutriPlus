package com.mteam.nutri.feature.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.mteam.nutri.data.remote.model.UserSummary

@Composable
fun BiometricUnlockScreen(
    user: UserSummary?,
    message: String?,
    onUnlock: () -> Unit,
    onUsePassword: () -> Unit
) {
    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        Card(Modifier.widthIn(max = 420.dp)) {
            Column(
                Modifier.padding(28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Icon(
                    Icons.Default.Fingerprint,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(72.dp)
                )
                Text("Desbloquear M-Team Nutri", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text(user?.name ?: user?.email ?: "Sesión guardada")
                Text(
                    "Usá la biometría del dispositivo para desbloquear tu sesión guardada.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                message?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                Button(onClick = onUnlock, modifier = Modifier.fillMaxWidth()) {
                    Text("Usar biometría")
                }
                TextButton(onClick = onUsePassword) {
                    Text("Ingresar con contraseña")
                }
            }
        }
    }
}

