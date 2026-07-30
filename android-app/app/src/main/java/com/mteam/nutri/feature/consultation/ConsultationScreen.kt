package com.mteam.nutri.feature.consultation

import android.graphics.BitmapFactory
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.mteam.nutri.AppContainer
import com.mteam.nutri.data.remote.model.ConsultationMessage
import com.mteam.nutri.feature.camera.CameraCapture
import java.io.File

@Composable
fun ConsultationScreen(container: AppContainer) {
    val viewModel: ConsultationViewModel = viewModel(
        factory = ConsultationViewModel.Factory(container.nutriRepository)
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    var photoMode by remember { mutableStateOf(false) }
    var captured by remember { mutableStateOf<File?>(null) }
    var photoQuestion by rememberSaveable { mutableStateOf("") }

    if (photoMode) {
        BackHandler {
            captured?.delete()
            captured = null
            photoMode = false
        }
        val photo = captured
        if (photo == null) {
            CameraCapture(
                onCaptured = { captured = it },
                error = null,
                onBack = { photoMode = false }
            )
        } else {
            ConsultationPhotoReview(
                file = photo,
                question = photoQuestion,
                onQuestionChange = { photoQuestion = it },
                onCancel = {
                    photo.delete()
                    captured = null
                    photoMode = false
                },
                onSend = {
                    viewModel.sendImage(photo, photoQuestion)
                    captured = null
                    photoQuestion = ""
                    photoMode = false
                }
            )
        }
        return
    }

    ConsultationChat(
        state = state,
        onSend = viewModel::send,
        onNew = viewModel::newConversation,
        onSelectThread = viewModel::selectThread,
        onTakePhoto = { photoMode = true },
        onRetry = viewModel::loadThreads
    )
}

@Composable
private fun ConsultationChat(
    state: ConsultationState,
    onSend: (String) -> Unit,
    onNew: () -> Unit,
    onSelectThread: (String) -> Unit,
    onTakePhoto: () -> Unit,
    onRetry: () -> Unit
) {
    var input by rememberSaveable { mutableStateOf("") }
    val listState = rememberLazyListState()
    LaunchedEffect(state.messages.size, state.sending) {
        if (state.messages.isNotEmpty()) listState.animateScrollToItem(state.messages.lastIndex)
    }
    Column(Modifier.fillMaxSize()) {
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
            modifier = Modifier.padding(16.dp, 12.dp, 16.dp, 6.dp)
        ) {
            Column(Modifier.padding(14.dp)) {
                Text("Modo consulta", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text("Esta información no se agregará a tu registro diario.")
            }
        }
        Row(
            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            AssistChip(
                onClick = onNew,
                label = { Text("Nueva consulta") },
                leadingIcon = { Icon(Icons.Default.Add, contentDescription = null) }
            )
            state.threads.forEach { thread ->
                FilterChip(
                    selected = state.threadId == thread.id,
                    onClick = { onSelectThread(thread.id) },
                    label = { Text(thread.title.take(24)) }
                )
            }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (state.loading) {
                CircularProgressIndicator(Modifier.align(Alignment.Center))
            } else if (state.messages.isEmpty()) {
                Text(
                    "Preguntá por porciones, alternativas o el impacto de una comida. También podés tomar una foto nueva.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.align(Alignment.Center).padding(32.dp)
                )
            } else {
                LazyColumn(
                    state = listState,
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    items(state.messages, key = { it.id }) { ChatBubble(it) }
                    if (state.sending) {
                        item {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                                Spacer(Modifier.width(8.dp))
                                Text("Preparando orientación…")
                            }
                        }
                    }
                }
            }
        }
        state.error?.let {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.weight(1f))
                TextButton(onClick = onRetry) { Text("Reintentar") }
            }
        }
        Row(
            Modifier.fillMaxWidth().imePadding().padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            IconButton(onClick = onTakePhoto, enabled = !state.sending) {
                Icon(Icons.Default.PhotoCamera, contentDescription = "Tomar foto para consultar")
            }
            OutlinedTextField(
                value = input,
                onValueChange = { if (it.length <= 4000) input = it },
                placeholder = { Text("Escribí tu consulta") },
                maxLines = 4,
                modifier = Modifier.weight(1f)
            )
            IconButton(
                onClick = {
                    onSend(input)
                    input = ""
                },
                enabled = input.isNotBlank() && !state.sending
            ) {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Enviar consulta")
            }
        }
    }
}

@Composable
private fun ChatBubble(message: ConsultationMessage) {
    val user = message.role == "user"
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = if (user) Arrangement.End else Arrangement.Start
    ) {
        Surface(
            color = if (user) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
            contentColor = if (user) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(0.84f)
        ) {
            Column(Modifier.padding(13.dp)) {
                if (message.hadImage) {
                    Text("📷 Fotografía adjunta", style = MaterialTheme.typography.labelMedium)
                    Spacer(Modifier.height(4.dp))
                }
                Text(message.content)
            }
        }
    }
}

@Composable
private fun ConsultationPhotoReview(
    file: File,
    question: String,
    onQuestionChange: (String) -> Unit,
    onCancel: () -> Unit,
    onSend: () -> Unit
) {
    val bitmap = remember(file) { BitmapFactory.decodeFile(file.absolutePath)?.asImageBitmap() }
    Column(
        Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Consultar con una foto", style = MaterialTheme.typography.headlineSmall)
        Text(
            "La respuesta será orientativa y no modificará calorías ni macronutrientes.",
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        bitmap?.let {
            Image(
                it,
                contentDescription = "Fotografía para consulta",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxWidth().weight(1f)
            )
        }
        OutlinedTextField(
            value = question,
            onValueChange = { if (it.length <= 4000) onQuestionChange(it) },
            label = { Text("¿Qué querés consultar?") },
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = onCancel, modifier = Modifier.weight(1f)) { Text("Cancelar") }
            Button(onClick = onSend, modifier = Modifier.weight(1f)) { Text("Enviar") }
        }
    }
}
