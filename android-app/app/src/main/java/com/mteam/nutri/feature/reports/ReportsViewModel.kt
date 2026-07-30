package com.mteam.nutri.feature.reports

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.mteam.nutri.data.remote.model.DashboardResponse
import com.mteam.nutri.data.remote.model.MealSummary
import com.mteam.nutri.data.remote.model.RangeReport
import com.mteam.nutri.data.remote.model.StreakReport
import com.mteam.nutri.data.repository.NutriRepository
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.supervisorScope

data class ReportsState(
    val daily: DashboardResponse? = null,
    val weekly: RangeReport? = null,
    val monthly: RangeReport? = null,
    val streak: StreakReport? = null,
    val meals: List<MealSummary> = emptyList(),
    val loading: Boolean = true,
    val error: String? = null
)

class ReportsViewModel(private val repository: NutriRepository) : ViewModel() {
    private val mutableState = MutableStateFlow(ReportsState())
    val state: StateFlow<ReportsState> = mutableState.asStateFlow()

    init { load() }

    fun load() {
        viewModelScope.launch {
            mutableState.value = mutableState.value.copy(loading = true, error = null)
            try {
                val result = supervisorScope {
                    val daily = async { repository.dailyReport() }
                    val weekly = async { repository.weeklyReport() }
                    val monthly = async { repository.monthlyReport() }
                    val streak = async { repository.streak() }
                    val meals = async { repository.meals(limit = 100) }
                    ReportsState(
                        daily = daily.await(),
                        weekly = weekly.await(),
                        monthly = monthly.await(),
                        streak = streak.await(),
                        meals = meals.await(),
                        loading = false
                    )
                }
                mutableState.value = result
            } catch (error: Throwable) {
                mutableState.value = mutableState.value.copy(
                    loading = false,
                    error = error.message ?: "No se pudieron cargar los informes"
                )
            }
        }
    }

    class Factory(private val repository: NutriRepository) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            ReportsViewModel(repository) as T
    }
}
