package com.mteam.nutri.feature.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.mteam.nutri.data.repository.AuthRepository
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.common.toUiError
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class AuthViewModel(private val repository: AuthRepository) : ViewModel() {
    private val mutableState = MutableStateFlow<UiState<Unit>>(UiState.Idle)
    val state: StateFlow<UiState<Unit>> = mutableState.asStateFlow()

    fun login(email: String, password: String) {
        submit {
            repository.login(email.trim(), password)
        }
    }

    fun register(name: String, email: String, password: String) {
        submit {
            repository.register(name.trim(), email.trim(), password)
        }
    }

    fun clearError() {
        if (mutableState.value is UiState.Error) mutableState.value = UiState.Idle
    }

    private fun submit(block: suspend () -> Unit) {
        if (mutableState.value is UiState.Loading) return
        viewModelScope.launch {
            mutableState.value = UiState.Loading
            mutableState.value = try {
                block()
                UiState.Success(Unit)
            } catch (error: Throwable) {
                error.toUiError()
            }
        }
    }

    class Factory(private val repository: AuthRepository) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            AuthViewModel(repository) as T
    }
}

