package com.mteam.nutri.feature.meals

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.mteam.nutri.data.remote.model.MealDetail
import com.mteam.nutri.data.remote.model.MealItem
import com.mteam.nutri.data.remote.model.UpdateMealRequest
import com.mteam.nutri.data.repository.NutriRepository
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.common.toUiError
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class MealOperation(
    val working: Boolean = false,
    val error: String? = null,
    val deleted: Boolean = false
)

class MealDetailViewModel(
    private val mealId: String,
    private val repository: NutriRepository
) : ViewModel() {
    private val mutableMeal = MutableStateFlow<UiState<MealDetail>>(UiState.Loading)
    val meal: StateFlow<UiState<MealDetail>> = mutableMeal.asStateFlow()

    private val mutableOperation = MutableStateFlow(MealOperation())
    val operation: StateFlow<MealOperation> = mutableOperation.asStateFlow()

    init { load() }

    fun load() {
        viewModelScope.launch {
            mutableMeal.value = UiState.Loading
            mutableMeal.value = try {
                UiState.Success(repository.meal(mealId))
            } catch (error: Throwable) {
                error.toUiError()
            }
        }
    }

    fun save(name: String, type: String, consumedAt: String, items: List<MealItem>) {
        if (mutableOperation.value.working) return
        viewModelScope.launch {
            mutableOperation.value = MealOperation(working = true)
            try {
                val updated = repository.updateMeal(
                    mealId,
                    UpdateMealRequest(name, type, consumedAt, items)
                )
                mutableMeal.value = UiState.Success(updated)
                mutableOperation.value = MealOperation()
            } catch (error: Throwable) {
                mutableOperation.value = MealOperation(error = error.message ?: "No se pudo guardar")
            }
        }
    }

    fun delete() {
        if (mutableOperation.value.working) return
        viewModelScope.launch {
            mutableOperation.value = MealOperation(working = true)
            mutableOperation.value = try {
                repository.deleteMeal(mealId)
                MealOperation(deleted = true)
            } catch (error: Throwable) {
                MealOperation(error = error.message ?: "No se pudo eliminar la comida")
            }
        }
    }

    class Factory(
        private val mealId: String,
        private val repository: NutriRepository
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            MealDetailViewModel(mealId, repository) as T
    }
}
