package com.mteam.nutri.feature.dashboard

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import com.mteam.nutri.AppContainer
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.components.*
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun DashboardScreen(
    container: AppContainer,
    onProfile: () -> Unit,
    onMeal: (String) -> Unit
) {
    val viewModel: DashboardViewModel = viewModel(factory = DashboardViewModel.Factory(container.nutriRepository))
    val state by viewModel.state.collectAsStateWithLifecycle()
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { viewModel.refresh() }

    when (val current = state) {
        UiState.Loading, UiState.Idle -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        is UiState.Error -> ErrorState(current.message, viewModel::refresh, Modifier.fillMaxSize())
        is UiState.Success -> {
            val dashboard = current.data
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                runCatching {
                                    LocalDate.parse(dashboard.date).format(
                                        DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", Locale.forLanguageTag("es-AR"))
                                    ).replaceFirstChar { it.uppercase() }
                                }.getOrDefault(dashboard.date),
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.Black
                            )
                            Text(dashboard.goal.visibleName, color = MaterialTheme.colorScheme.primary)
                        }
                        IconButton(onClick = onProfile) {
                            Icon(Icons.Default.Person, contentDescription = "Abrir perfil")
                        }
                    }
                }
                item {
                    Card {
                        Column(
                            Modifier.fillMaxWidth().padding(18.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            CalorieRing(dashboard.consumed.calories, dashboard.target.calories)
                            Text(
                                "${dashboard.remaining.calories.toInt()} kcal restantes",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MacroProgressCard(
                            "Proteína",
                            dashboard.consumed.proteinGrams,
                            dashboard.target.proteinGrams,
                            Modifier.weight(1f)
                        )
                        MacroProgressCard(
                            "Carbos",
                            dashboard.consumed.carbohydrateGrams,
                            dashboard.target.carbohydrateGrams,
                            Modifier.weight(1f)
                        )
                        MacroProgressCard(
                            "Grasas",
                            dashboard.consumed.fatGrams,
                            dashboard.target.fatGrams,
                            Modifier.weight(1f)
                        )
                    }
                }
                item { StreakCard(dashboard.streak.current, dashboard.streak.best) }
                item { Text("Últimas comidas", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
                if (dashboard.recentMeals.isEmpty()) {
                    item {
                        EmptyState(
                            "Todavía no registraste comidas",
                            "Usá la cámara central para analizar tu primera comida."
                        )
                    }
                } else {
                    items(dashboard.recentMeals, key = { it.id }) {
                        MealCard(it, onClick = { onMeal(it.id) })
                    }
                }
            }
        }
    }
}
