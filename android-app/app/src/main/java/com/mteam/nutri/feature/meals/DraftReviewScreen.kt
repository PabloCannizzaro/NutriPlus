package com.mteam.nutri.feature.meals

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.mteam.nutri.AppContainer
import com.mteam.nutri.data.remote.model.MealItem
import com.mteam.nutri.domain.totalNutrition
import com.mteam.nutri.feature.camera.MealTypeSelector
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.components.ErrorState
import java.util.UUID

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DraftReviewScreen(
    container: AppContainer,
    draftId: String,
    onFinished: () -> Unit
) {
    val viewModel: DraftReviewViewModel = viewModel(
        key = draftId,
        factory = DraftReviewViewModel.Factory(draftId, container.nutriRepository)
    )
    val state by viewModel.draft.collectAsStateWithLifecycle()
    val operation by viewModel.operation.collectAsStateWithLifecycle()
    var confirmDiscard by remember { mutableStateOf(false) }

    LaunchedEffect(operation.finished) {
        if (operation.finished) onFinished()
    }
    BackHandler { confirmDiscard = true }

    if (confirmDiscard) {
        AlertDialog(
            onDismissRequest = { confirmDiscard = false },
            title = { Text("¿Querés descartar este análisis?") },
            text = { Text("Los datos y la fotografía se eliminarán.") },
            confirmButton = {
                Button(
                    onClick = {
                        confirmDiscard = false
                        viewModel.discard()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                ) { Text("Descartar") }
            },
            dismissButton = {
                TextButton(onClick = { confirmDiscard = false }) { Text("Seguir revisando") }
            }
        )
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Revisar análisis") },
                navigationIcon = {
                    IconButton(onClick = { confirmDiscard = true }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Volver")
                    }
                }
            )
        }
    ) { padding ->
        when (val current = state) {
            UiState.Loading, UiState.Idle -> Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
            is UiState.Error -> ErrorState(current.message, viewModel::load, Modifier.fillMaxSize().padding(padding))
            is UiState.Success -> DraftEditor(
                draft = current.data,
                saving = operation.saving,
                error = operation.error,
                onSave = viewModel::save,
                onConfirm = viewModel::confirm,
                onDiscard = { confirmDiscard = true },
                modifier = Modifier.padding(padding)
            )
        }
    }
}

@Composable
private fun DraftEditor(
    draft: com.mteam.nutri.data.remote.model.MealDraft,
    saving: Boolean,
    error: String?,
    onSave: (String, String, List<MealItem>) -> Unit,
    onConfirm: (String, String, List<MealItem>) -> Unit,
    onDiscard: () -> Unit,
    modifier: Modifier = Modifier
) {
    var mealName by remember(draft.id) { mutableStateOf(draft.mealName) }
    var mealType by remember(draft.id) { mutableStateOf(draft.mealType) }
    var editableItems by remember(draft.id) { mutableStateOf(draft.items) }
    val totals = totalNutrition(editableItems)
    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (draft.warnings.isNotEmpty()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer)) {
                    Column(Modifier.padding(14.dp)) {
                        Text("Advertencias", fontWeight = FontWeight.Bold)
                        draft.warnings.forEach { Text("• $it") }
                    }
                }
            }
        }
        if (draft.questions.isNotEmpty()) {
            item {
                Text("Preguntas del análisis", fontWeight = FontWeight.Bold)
                draft.questions.forEach { Text("• $it") }
            }
        }
        item {
            OutlinedTextField(
                value = mealName,
                onValueChange = { mealName = it },
                label = { Text("Nombre de la comida") },
                modifier = Modifier.fillMaxWidth()
            )
        }
        item { MealTypeSelector(mealType) { mealType = it } }
        itemsIndexed(editableItems, key = { _, item -> item.id ?: item.name }) { index, item ->
            EditableMealItem(
                item = item,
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
                Text("Agregar alimento")
            }
        }
        item {
            Card {
                Column(Modifier.fillMaxWidth().padding(16.dp)) {
                    Text("Total editado", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text("${totals.calories.toInt()} kcal")
                    Text("P ${totals.proteinGrams.toInt()} g · C ${totals.carbohydrateGrams.toInt()} g · G ${totals.fatGrams.toInt()} g")
                }
            }
        }
        error?.let { item { Text(it, color = MaterialTheme.colorScheme.error) } }
        item {
            OutlinedButton(
                onClick = { onSave(mealName, mealType, editableItems) },
                enabled = !saving && mealName.isNotBlank() && editableItems.isNotEmpty(),
                modifier = Modifier.fillMaxWidth()
            ) { Text("Guardar cambios del borrador") }
        }
        item {
            Button(
                onClick = { onConfirm(mealName, mealType, editableItems) },
                enabled = !saving && mealName.isNotBlank() && editableItems.isNotEmpty(),
                modifier = Modifier.fillMaxWidth()
            ) {
                if (saving) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                else Text("Confirmar y sumar")
            }
        }
        item {
            TextButton(onClick = onDiscard, enabled = !saving, modifier = Modifier.fillMaxWidth()) {
                Text("Descartar análisis", color = MaterialTheme.colorScheme.error)
            }
        }
    }
}

@Composable
fun EditableMealItem(
    item: MealItem,
    onChange: (MealItem) -> Unit,
    onDelete: () -> Unit
) {
    Card {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = item.name,
                    onValueChange = { onChange(item.copy(name = it)) },
                    label = { Text("Alimento") },
                    modifier = Modifier.weight(1f)
                )
                IconButton(onClick = onDelete) {
                    Icon(Icons.Default.Delete, contentDescription = "Eliminar alimento")
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NumericItemField(item.grams, "Gramos", Modifier.weight(1f)) { onChange(item.copy(grams = it)) }
                NumericItemField(item.calories, "kcal", Modifier.weight(1f)) { onChange(item.copy(calories = it)) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NumericItemField(item.proteinGrams, "Proteína", Modifier.weight(1f)) {
                    onChange(item.copy(proteinGrams = it))
                }
                NumericItemField(item.carbohydrateGrams, "Carbos", Modifier.weight(1f)) {
                    onChange(item.copy(carbohydrateGrams = it))
                }
                NumericItemField(item.fatGrams, "Grasas", Modifier.weight(1f)) {
                    onChange(item.copy(fatGrams = it))
                }
            }
            OutlinedTextField(
                value = item.cookingMethod,
                onValueChange = { onChange(item.copy(cookingMethod = it)) },
                label = { Text("Método de cocción") },
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
private fun NumericItemField(
    value: Double,
    label: String,
    modifier: Modifier = Modifier,
    onChange: (Double) -> Unit
) {
    var text by remember(value) { mutableStateOf(value.toString().removeSuffix(".0")) }
    OutlinedTextField(
        value = text,
        onValueChange = {
            text = it
            it.toDoubleOrNull()?.takeIf { number -> number >= 0 }?.let(onChange)
        },
        label = { Text(label) },
        singleLine = true,
        modifier = modifier
    )
}
