package com.mteam.nutri.feature.meals

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.mteam.nutri.AppContainer
import com.mteam.nutri.data.remote.model.MealDetail
import com.mteam.nutri.data.remote.model.MealItem
import com.mteam.nutri.feature.camera.MealTypeSelector
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.components.ErrorState
import java.util.UUID

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MealDetailScreen(
    container: AppContainer,
    mealId: String,
    onBack: () -> Unit,
    onDeleted: () -> Unit
) {
    val viewModel: MealDetailViewModel = viewModel(
        key = mealId,
        factory = MealDetailViewModel.Factory(mealId, container.nutriRepository)
    )
    val state by viewModel.meal.collectAsStateWithLifecycle()
    val operation by viewModel.operation.collectAsStateWithLifecycle()
    var confirmDelete by remember { mutableStateOf(false) }

    LaunchedEffect(operation.deleted) { if (operation.deleted) onDeleted() }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("¿Eliminar esta comida?") },
            text = { Text("Se quitará del día y los totales se recalcularán.") },
            confirmButton = {
                Button(
                    onClick = {
                        confirmDelete = false
                        viewModel.delete()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                ) { Text("Eliminar") }
            },
            dismissButton = {
                TextButton(onClick = { confirmDelete = false }) { Text("Cancelar") }
            }
        )
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Detalle de comida") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Volver")
                    }
                },
                actions = {
                    IconButton(onClick = { confirmDelete = true }) {
                        Icon(Icons.Default.Delete, contentDescription = "Eliminar comida")
                    }
                }
            )
        }
    ) { padding ->
        when (val current = state) {
            UiState.Loading, UiState.Idle -> Box(
                Modifier.fillMaxSize().padding(padding),
                contentAlignment = androidx.compose.ui.Alignment.Center
            ) { CircularProgressIndicator() }
            is UiState.Error -> ErrorState(
                current.message,
                viewModel::load,
                Modifier.fillMaxSize().padding(padding)
            )
            is UiState.Success -> MealEditor(
                meal = current.data,
                working = operation.working,
                error = operation.error,
                onSave = viewModel::save,
                modifier = Modifier.padding(padding)
            )
        }
    }
}

@Composable
private fun MealEditor(
    meal: MealDetail,
    working: Boolean,
    error: String?,
    onSave: (String, String, String, List<MealItem>) -> Unit,
    modifier: Modifier = Modifier
) {
    var name by remember(meal.id, meal.updatedAt) { mutableStateOf(meal.mealName) }
    var type by remember(meal.id, meal.updatedAt) { mutableStateOf(meal.mealType) }
    var consumedAt by remember(meal.id, meal.updatedAt) { mutableStateOf(meal.consumedAt) }
    var editableItems by remember(meal.id, meal.updatedAt) { mutableStateOf(meal.items) }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            OutlinedTextField(
                name,
                { name = it },
                label = { Text("Nombre") },
                modifier = Modifier.fillMaxWidth()
            )
        }
        item { MealTypeSelector(type) { type = it } }
        item {
            OutlinedTextField(
                consumedAt,
                { consumedAt = it },
                label = { Text("Fecha y hora (ISO 8601)") },
                supportingText = { Text("Ejemplo: 2026-07-30T13:15:00-03:00") },
                modifier = Modifier.fillMaxWidth()
            )
        }
        itemsIndexed(editableItems, key = { index, item -> item.id ?: "$index-${item.name}" }) { index, item ->
            EditableMealItem(
                item,
                onChange = { updated ->
                    editableItems = editableItems.toMutableList().also { it[index] = updated }
                },
                onDelete = {
                    editableItems = editableItems.toMutableList().also { it.removeAt(index) }
                }
            )
        }
        item {
            OutlinedButton(
                onClick = {
                    editableItems = editableItems + MealItem(
                        id = UUID.randomUUID().toString(),
                        name = "Nuevo alimento",
                        grams = 0.0,
                        calories = 0.0,
                        proteinGrams = 0.0,
                        carbohydrateGrams = 0.0,
                        fatGrams = 0.0,
                        cookingMethod = "Sin especificar",
                        confidence = 1.0
                    )
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Default.Add, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text("Agregar alimento")
            }
        }
        error?.let { item { Text(it, color = MaterialTheme.colorScheme.error) } }
        item {
            Button(
                onClick = { onSave(name, type, consumedAt, editableItems) },
                enabled = !working && name.isNotBlank() && consumedAt.isNotBlank() && editableItems.isNotEmpty(),
                modifier = Modifier.fillMaxWidth()
            ) {
                if (working) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                else Text("Guardar y recalcular")
            }
        }
    }
}
