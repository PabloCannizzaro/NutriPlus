package com.mteam.nutri.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.mteam.nutri.data.remote.model.*
import com.mteam.nutri.data.repository.AuthRepository
import com.mteam.nutri.data.repository.NutriRepository
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.common.toUiError
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.OffsetDateTime

data class ProfileOperation(
    val saving: Boolean = false,
    val message: String? = null,
    val error: String? = null
)

class ProfileViewModel(
    private val repository: NutriRepository,
    private val authRepository: AuthRepository
) : ViewModel() {
    private val mutableProfile = MutableStateFlow<UiState<UserProfile>>(UiState.Loading)
    val profile: StateFlow<UiState<UserProfile>> = mutableProfile.asStateFlow()

    private val mutableOperation = MutableStateFlow(ProfileOperation())
    val operation: StateFlow<ProfileOperation> = mutableOperation.asStateFlow()

    init { load() }

    fun load() {
        viewModelScope.launch {
            mutableProfile.value = UiState.Loading
            mutableProfile.value = try {
                UiState.Success(repository.profile())
            } catch (error: Throwable) {
                error.toUiError()
            }
        }
    }

    fun save(profile: UpdateProfileRequest, exercise: UpdateExerciseRequest) {
        operation("Perfil actualizado") {
            repository.updateProfile(profile)
            mutableProfile.value = UiState.Success(repository.updateExercise(exercise))
        }
    }

    fun changeGoal(goalType: String) {
        operation("Objetivo actualizado desde hoy") {
            val result = repository.updateGoal(
                GoalRequest(goalType = goalType, useRecommendation = true)
            )
            mutableProfile.value = UiState.Success(result.profile)
        }
    }

    fun saveManualGoal(
        goalType: String,
        calories: Int,
        protein: Double,
        carbohydrate: Double,
        fat: Double
    ) {
        operation("Valores diarios personalizados") {
            val result = repository.updateGoal(
                GoalRequest(
                    goalType = goalType,
                    useRecommendation = false,
                    calories = calories,
                    proteinGrams = protein,
                    carbohydrateGrams = carbohydrate,
                    fatGrams = fat
                )
            )
            mutableProfile.value = UiState.Success(result.profile)
        }
    }

    fun recordWeight(weight: Double) {
        operation("Peso registrado sin sobrescribir el historial") {
            repository.addWeight(WeightRequest(weight, OffsetDateTime.now().toString()))
            mutableProfile.value = UiState.Success(repository.profile())
        }
    }

    fun logout() {
        viewModelScope.launch { authRepository.logout() }
    }

    fun clearMessage() {
        mutableOperation.value = ProfileOperation()
    }

    private fun operation(successMessage: String, block: suspend () -> Unit) {
        if (mutableOperation.value.saving) return
        viewModelScope.launch {
            mutableOperation.value = ProfileOperation(saving = true)
            mutableOperation.value = try {
                block()
                ProfileOperation(message = successMessage)
            } catch (error: Throwable) {
                ProfileOperation(error = error.message ?: "No se pudo guardar")
            }
        }
    }

    class Factory(
        private val repository: NutriRepository,
        private val authRepository: AuthRepository
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            ProfileViewModel(repository, authRepository) as T
    }
}

