package com.mteam.nutri.ui.common

sealed interface UiState<out T> {
    data object Idle : UiState<Nothing>
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String, val code: String? = null) : UiState<Nothing>
}

fun Throwable.toUiError(): UiState.Error =
    UiState.Error(
        message = message ?: "Ocurrió un error inesperado",
        code = (this as? com.mteam.nutri.data.remote.NutriException)?.code
    )

