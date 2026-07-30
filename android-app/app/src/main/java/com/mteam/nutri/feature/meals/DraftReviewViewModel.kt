package com.mteam.nutri.feature.meals

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.mteam.nutri.data.remote.model.*
import com.mteam.nutri.data.repository.NutriRepository
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.common.toUiError
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.OffsetDateTime

data class DraftOperation(
    val saving: Boolean = false,
    val error: String? = null,
    val finished: Boolean = false
)

class DraftReviewViewModel(
    private val draftId: String,
    private val repository: NutriRepository
) : ViewModel() {
    private val mutableDraft = MutableStateFlow<UiState<MealDraft>>(UiState.Loading)
    val draft: StateFlow<UiState<MealDraft>> = mutableDraft.asStateFlow()
    private val mutableOperation = MutableStateFlow(DraftOperation())
    val operation: StateFlow<DraftOperation> = mutableOperation.asStateFlow()

    init { load() }

    fun load() {
        viewModelScope.launch {
            mutableDraft.value = UiState.Loading
            mutableDraft.value = try {
                UiState.Success(repository.draft(draftId))
            } catch (error: Throwable) {
                error.toUiError()
            }
        }
    }

    fun save(mealName: String, mealType: String, items: List<MealItem>) {
        operate {
            mutableDraft.value = UiState.Success(
                repository.updateDraft(draftId, UpdateDraftRequest(mealName, mealType, items))
            )
        }
    }

    fun confirm(mealName: String, mealType: String, items: List<MealItem>) {
        operate(finish = true) {
            repository.updateDraft(draftId, UpdateDraftRequest(mealName, mealType, items))
            repository.confirmDraft(
                draftId,
                ConfirmDraftRequest(mealType, OffsetDateTime.now().toString())
            )
        }
    }

    fun discard() {
        operate(finish = true) { repository.discardDraft(draftId) }
    }

    private fun operate(finish: Boolean = false, block: suspend () -> Unit) {
        if (mutableOperation.value.saving) return
        viewModelScope.launch {
            mutableOperation.value = DraftOperation(saving = true)
            mutableOperation.value = try {
                block()
                DraftOperation(finished = finish)
            } catch (error: Throwable) {
                DraftOperation(error = error.message ?: "No se pudo actualizar el borrador")
            }
        }
    }

    class Factory(
        private val draftId: String,
        private val repository: NutriRepository
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            DraftReviewViewModel(draftId, repository) as T
    }
}
