package com.mteam.nutri.feature.profile

import androidx.compose.foundation.clickable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.mteam.nutri.AppContainer
import com.mteam.nutri.data.remote.model.*
import com.mteam.nutri.domain.GoalOption
import com.mteam.nutri.domain.goalOptions
import com.mteam.nutri.ui.common.UiState
import com.mteam.nutri.ui.components.ErrorState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(
    container: AppContainer,
    onBack: () -> Unit,
    biometricEnabled: Boolean,
    onEnableBiometric: () -> Unit,
    onDisableBiometric: () -> Unit
) {
    val viewModel: ProfileViewModel = viewModel(
        factory = ProfileViewModel.Factory(container.nutriRepository, container.authRepository)
    )
    val state by viewModel.profile.collectAsStateWithLifecycle()
    val operation by viewModel.operation.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(operation.message, operation.error) {
        (operation.message ?: operation.error)?.let {
            snackbar.showSnackbar(it)
            viewModel.clearMessage()
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Perfil") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Volver")
                    }
                }
            )
        },
        snackbarHost = { SnackbarHost(snackbar) }
    ) { padding ->
        when (val current = state) {
            UiState.Loading, UiState.Idle -> Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
            is UiState.Error -> ErrorState(current.message, viewModel::load, Modifier.fillMaxSize().padding(padding))
            is UiState.Success -> ProfileForm(
                initial = current.data,
                saving = operation.saving,
                biometricEnabled = biometricEnabled,
                onSave = viewModel::save,
                onGoal = viewModel::changeGoal,
                onManualGoal = viewModel::saveManualGoal,
                onWeight = viewModel::recordWeight,
                onEnableBiometric = onEnableBiometric,
                onDisableBiometric = onDisableBiometric,
                onLogout = viewModel::logout,
                modifier = Modifier.padding(padding)
            )
        }
    }
}

@Composable
private fun ProfileForm(
    initial: UserProfile,
    saving: Boolean,
    biometricEnabled: Boolean,
    onSave: (UpdateProfileRequest, UpdateExerciseRequest) -> Unit,
    onGoal: (String) -> Unit,
    onManualGoal: (String, Int, Double, Double, Double) -> Unit,
    onWeight: (Double) -> Unit,
    onEnableBiometric: () -> Unit,
    onDisableBiometric: () -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier
) {
    var name by remember(initial) { mutableStateOf(initial.name) }
    var email by remember(initial) { mutableStateOf(initial.email) }
    var birthDate by remember(initial) { mutableStateOf(initial.birthDate.orEmpty()) }
    var sex by remember(initial) { mutableStateOf(initial.biologicalSex) }
    var height by remember(initial) { mutableStateOf(initial.heightCm?.toString().orEmpty()) }
    var weight by remember(initial) { mutableStateOf(initial.currentWeightKg?.toString().orEmpty()) }
    var targetWeight by remember(initial) { mutableStateOf(initial.targetWeightKg?.toString().orEmpty()) }
    var activity by remember(initial) { mutableStateOf(initial.activityLevel) }
    var exercises by remember(initial) { mutableStateOf(initial.exercise.exercises) }
    var primaryExercise by remember(initial) { mutableStateOf(initial.exercise.primaryExercise.orEmpty()) }
    var strength by remember(initial) { mutableStateOf(initial.exercise.strengthTraining) }
    var days by remember(initial) { mutableIntStateOf(initial.exercise.daysPerWeek) }
    var minutes by remember(initial) { mutableStateOf(initial.exercise.sessionMinutes.toString()) }
    var calories by remember(initial) { mutableStateOf(initial.goal.calories.toString()) }
    var protein by remember(initial) { mutableStateOf(initial.goal.proteinGrams.toString()) }
    var carbs by remember(initial) { mutableStateOf(initial.goal.carbohydrateGrams.toString()) }
    var fat by remember(initial) { mutableStateOf(initial.goal.fatGrams.toString()) }
    var pendingGoal by remember { mutableStateOf<GoalOption?>(null) }

    pendingGoal?.let { goal ->
        AlertDialog(
            onDismissRequest = { pendingGoal = null },
            title = { Text("¿Aplicar la recomendación de ${goal.label}?") },
            text = {
                Text("Se recalcularán tus valores desde hoy. Tus comidas y objetivos históricos no se modificarán.")
            },
            confirmButton = {
                Button(onClick = {
                    onGoal(goal.id)
                    pendingGoal = null
                }) { Text("Confirmar y recalcular") }
            },
            dismissButton = {
                TextButton(onClick = { pendingGoal = null }) { Text("Cancelar") }
            }
        )
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { SectionTitle("Datos personales") }
        item { TextFieldValue(name, { name = it }, "Nombre") }
        item { TextFieldValue(email, { email = it }, "Correo electrónico") }
        item { TextFieldValue(birthDate, { birthDate = it }, "Fecha de nacimiento (AAAA-MM-DD)") }
        item {
            ChoiceRow(
                "Sexo biológico para estimación",
                listOf("female" to "Femenino", "male" to "Masculino", "unspecified" to "Sin especificar"),
                sex,
                onSelect = { sex = it }
            )
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NumberField(height, { height = it }, "Altura (cm)", Modifier.weight(1f))
                NumberField(weight, { weight = it }, "Peso (kg)", Modifier.weight(1f))
            }
        }
        item { NumberField(targetWeight, { targetWeight = it }, "Peso objetivo opcional") }
        item {
            ChoiceRow(
                "Actividad diaria",
                listOf(
                    "sedentary" to "Sedentaria",
                    "light" to "Ligera",
                    "moderate" to "Moderada",
                    "high" to "Alta",
                    "very_high" to "Muy alta"
                ),
                activity,
                onSelect = { activity = it }
            )
        }

        item { SectionTitle("Entrenamiento") }
        item {
            SwitchRow("Realiza ejercicio", exercises) { exercises = it }
        }
        item { TextFieldValue(primaryExercise, { primaryExercise = it }, "Tipo principal de ejercicio") }
        item { SwitchRow("Gimnasio o entrenamiento de fuerza", strength) { strength = it } }
        item {
            Text("Días por semana: $days", fontWeight = FontWeight.SemiBold)
            Slider(
                value = days.toFloat(),
                onValueChange = { days = it.toInt() },
                valueRange = 0f..7f,
                steps = 6
            )
        }
        item { NumberField(minutes, { minutes = it }, "Duración por sesión (minutos)") }
        item {
            Button(
                onClick = {
                    onSave(
                        UpdateProfileRequest(
                            name = name,
                            email = email,
                            birthDate = birthDate.ifBlank { null },
                            biologicalSex = sex,
                            heightCm = height.toDoubleOrNull(),
                            currentWeightKg = weight.toDoubleOrNull(),
                            targetWeightKg = targetWeight.toDoubleOrNull(),
                            activityLevel = activity,
                            timezone = initial.timezone
                        ),
                        UpdateExerciseRequest(
                            exercises = exercises,
                            primaryExercise = primaryExercise.ifBlank { null },
                            strengthTraining = strength,
                            daysPerWeek = days,
                            sessionMinutes = minutes.toIntOrNull() ?: 0
                        )
                    )
                },
                enabled = !saving && name.isNotBlank() && email.isNotBlank(),
                modifier = Modifier.fillMaxWidth()
            ) { Text("Guardar perfil") }
        }
        item {
            OutlinedButton(
                onClick = { weight.toDoubleOrNull()?.let(onWeight) },
                enabled = !saving && weight.toDoubleOrNull() != null,
                modifier = Modifier.fillMaxWidth()
            ) { Text("Registrar peso de hoy") }
        }

        item { SectionTitle("Objetivo nutricional") }
        items(goalOptions) { option ->
            Card(
                modifier = Modifier.fillMaxWidth().clickable {
                    pendingGoal = option
                },
                colors = CardDefaults.cardColors(
                    containerColor = if (option.id == initial.goal.type)
                        MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
                )
            ) {
                Column(Modifier.padding(16.dp)) {
                    Text(option.label, fontWeight = FontWeight.Bold)
                    Text(option.description, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        item {
            Text(
                "Estimaciones orientativas; no reemplazan una evaluación médica o nutricional.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NumberField(calories, { calories = it }, "kcal", Modifier.weight(1f))
                NumberField(protein, { protein = it }, "Proteína", Modifier.weight(1f))
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NumberField(carbs, { carbs = it }, "Carbos", Modifier.weight(1f))
                NumberField(fat, { fat = it }, "Grasas", Modifier.weight(1f))
            }
        }
        item {
            OutlinedButton(
                onClick = {
                    onManualGoal(
                        initial.goal.type,
                        calories.toIntOrNull() ?: return@OutlinedButton,
                        protein.toDoubleOrNull() ?: return@OutlinedButton,
                        carbs.toDoubleOrNull() ?: return@OutlinedButton,
                        fat.toDoubleOrNull() ?: return@OutlinedButton
                    )
                },
                enabled = !saving,
                modifier = Modifier.fillMaxWidth()
            ) { Text("Guardar valores manuales") }
        }

        item { SectionTitle("Seguridad") }
        item {
            SwitchRow("Ingreso con biometría", biometricEnabled) {
                if (it) onEnableBiometric() else onDisableBiometric()
            }
        }
        item {
            Text(
                "La biometría sólo desbloquea la sesión cifrada en este dispositivo. No se envía al servidor.",
                style = MaterialTheme.typography.bodySmall
            )
        }
        item {
            OutlinedButton(
                onClick = onLogout,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
            ) { Text("Cerrar sesión") }
        }
        item { Spacer(Modifier.height(32.dp)) }
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(text, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Black)
}

@Composable
private fun TextFieldValue(value: String, onChange: (String) -> Unit, label: String) {
    OutlinedTextField(value, onChange, label = { Text(label) }, modifier = Modifier.fillMaxWidth(), singleLine = true)
}

@Composable
private fun NumberField(
    value: String,
    onChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier
) {
    OutlinedTextField(
        value,
        onChange,
        label = { Text(label) },
        modifier = modifier.fillMaxWidth(),
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
    )
}

@Composable
private fun SwitchRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f))
        Switch(checked, onCheckedChange = onChange)
    }
}

@Composable
private fun ChoiceRow(
    title: String,
    choices: List<Pair<String, String>>,
    selected: String,
    onSelect: (String) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, fontWeight = FontWeight.SemiBold)
        SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
            choices.forEachIndexed { index, (value, label) ->
                SegmentedButton(
                    selected = selected == value,
                    onClick = { onSelect(value) },
                    shape = SegmentedButtonDefaults.itemShape(index, choices.size)
                ) { Text(label, maxLines = 1) }
            }
        }
    }
}
