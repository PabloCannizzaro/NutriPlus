package com.mteam.nutri.feature.camera

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.mteam.nutri.core.camera.ImageCompressor
import com.mteam.nutri.data.repository.NutriRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

data class CameraMealState(
    val capturedFile: File? = null,
    val analyzing: Boolean = false,
    val error: String? = null,
    val draftId: String? = null
)

class CameraMealViewModel(private val repository: NutriRepository) : ViewModel() {
    private val mutableState = MutableStateFlow(CameraMealState())
    val state: StateFlow<CameraMealState> = mutableState.asStateFlow()

    fun captured(file: File) {
        mutableState.value.capturedFile?.delete()
        mutableState.value = CameraMealState(capturedFile = file)
    }

    fun analyze(context: String, mealType: String) {
        val original = mutableState.value.capturedFile ?: return
        if (mutableState.value.analyzing) return
        viewModelScope.launch {
            mutableState.value = mutableState.value.copy(analyzing = true, error = null)
            var compressed: File? = null
            try {
                val upload = withContext(Dispatchers.IO) {
                    val result = File(original.parentFile, "compressed-${original.nameWithoutExtension}.jpg")
                    ImageCompressor.compress(original, result)
                }
                compressed = upload
                val draft = repository.analyzeMeal(upload, context, mealType)
                withContext(Dispatchers.IO) { original.delete() }
                mutableState.value = CameraMealState(draftId = draft.id)
            } catch (error: Throwable) {
                mutableState.value = mutableState.value.copy(
                    analyzing = false,
                    error = error.message ?: "No pudimos analizar la fotografía"
                )
            } finally {
                withContext(Dispatchers.IO) { compressed?.delete() }
            }
        }
    }

    fun retake() {
        mutableState.value.capturedFile?.delete()
        mutableState.value = CameraMealState()
    }

    fun navigationConsumed() {
        mutableState.value = CameraMealState()
    }

    override fun onCleared() {
        mutableState.value.capturedFile?.delete()
    }

    class Factory(private val repository: NutriRepository) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            CameraMealViewModel(repository) as T
    }
}
