package com.mteam.nutri.feature.consultation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.mteam.nutri.core.camera.ImageCompressor
import com.mteam.nutri.data.remote.model.ConsultationMessage
import com.mteam.nutri.data.remote.model.ConsultationThread
import com.mteam.nutri.data.repository.NutriRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

data class ConsultationState(
    val threads: List<ConsultationThread> = emptyList(),
    val threadId: String? = null,
    val messages: List<ConsultationMessage> = emptyList(),
    val loading: Boolean = true,
    val sending: Boolean = false,
    val error: String? = null
)

class ConsultationViewModel(private val repository: NutriRepository) : ViewModel() {
    private val mutableState = MutableStateFlow(ConsultationState())
    val state: StateFlow<ConsultationState> = mutableState.asStateFlow()

    init { loadThreads() }

    fun loadThreads() {
        viewModelScope.launch {
            mutableState.value = mutableState.value.copy(loading = true, error = null)
            mutableState.value = try {
                val threads = repository.consultationThreads()
                mutableState.value.copy(threads = threads, loading = false)
            } catch (error: Throwable) {
                mutableState.value.copy(
                    loading = false,
                    error = error.message ?: "No se pudieron cargar las consultas"
                )
            }
        }
    }

    fun selectThread(id: String) {
        viewModelScope.launch {
            mutableState.value = mutableState.value.copy(loading = true, error = null)
            mutableState.value = try {
                val thread = repository.consultationThread(id)
                mutableState.value.copy(
                    threadId = thread.id,
                    messages = thread.messages.orEmpty(),
                    loading = false
                )
            } catch (error: Throwable) {
                mutableState.value.copy(
                    loading = false,
                    error = error.message ?: "No se pudo abrir la conversación"
                )
            }
        }
    }

    fun newConversation() {
        if (mutableState.value.sending) return
        mutableState.value = mutableState.value.copy(threadId = null, messages = emptyList(), error = null)
    }

    fun send(message: String) {
        val clean = message.trim()
        if (clean.isBlank() || mutableState.value.sending) return
        viewModelScope.launch {
            mutableState.value = mutableState.value.copy(sending = true, error = null)
            try {
                val response = repository.consult(mutableState.value.threadId, clean)
                acceptResponse(
                    response.threadId,
                    response.userMessage,
                    response.assistantMessage
                )
            } catch (error: Throwable) {
                mutableState.value = mutableState.value.copy(
                    sending = false,
                    error = error.message ?: "No se pudo enviar la consulta"
                )
            }
        }
    }

    fun sendImage(original: File, message: String) {
        if (mutableState.value.sending) return
        val clean = message.trim().ifBlank { "Analizá esta fotografía y orientame nutricionalmente." }
        viewModelScope.launch {
            mutableState.value = mutableState.value.copy(sending = true, error = null)
            var compressed: File? = null
            try {
                compressed = withContext(Dispatchers.IO) {
                    File(original.parentFile, "consult-${original.name}").also {
                        ImageCompressor.compress(original, it)
                        original.delete()
                    }
                }
                val response = repository.consultImage(compressed, mutableState.value.threadId, clean)
                acceptResponse(
                    response.threadId,
                    response.userMessage,
                    response.assistantMessage
                )
            } catch (error: Throwable) {
                mutableState.value = mutableState.value.copy(
                    sending = false,
                    error = error.message ?: "No se pudo enviar la fotografía"
                )
            } finally {
                withContext(Dispatchers.IO) {
                    compressed?.delete()
                    original.delete()
                }
            }
        }
    }

    private fun acceptResponse(
        threadId: String,
        userMessage: ConsultationMessage,
        assistantMessage: ConsultationMessage
    ) {
        val existing = mutableState.value.messages
        mutableState.value = mutableState.value.copy(
            threadId = threadId,
            messages = existing + userMessage + assistantMessage,
            sending = false,
            error = null
        )
        refreshThreadList()
    }

    private fun refreshThreadList() {
        viewModelScope.launch {
            runCatching { repository.consultationThreads() }
                .onSuccess { mutableState.value = mutableState.value.copy(threads = it) }
        }
    }

    class Factory(private val repository: NutriRepository) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            ConsultationViewModel(repository) as T
    }
}
