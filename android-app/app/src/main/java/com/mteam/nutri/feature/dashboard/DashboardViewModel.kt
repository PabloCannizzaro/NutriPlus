package com.mteam.nutri.feature.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.mteam.nutri.data.remote.model.DashboardResponse
import com.mteam.nutri.data.repository.NutriRepository
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.common.toUiError
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class DashboardViewModel(private val repository: NutriRepository) : ViewModel() {
    private val mutableState = MutableStateFlow<UiState<DashboardResponse>>(UiState.Loading)
    val state: StateFlow<UiState<DashboardResponse>> = mutableState.asStateFlow()

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            mutableState.value = UiState.Loading
            mutableState.value = try {
                UiState.Success(repository.dashboard())
            } catch (error: Throwable) {
                error.toUiError()
            }
        }
    }

    class Factory(private val repository: NutriRepository) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            DashboardViewModel(repository) as T
    }
}

