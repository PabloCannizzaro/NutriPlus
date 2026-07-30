package com.mteam.nutri.feature.camera

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.view.Surface
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Camera
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.mteam.nutri.AppContainer
import com.mteam.nutri.ui.theme.MTeamRed
import java.io.File

@Composable
fun CameraMealScreen(
    container: AppContainer,
    onDraftReady: (String) -> Unit
) {
    val viewModel: CameraMealViewModel = viewModel(factory = CameraMealViewModel.Factory(container.nutriRepository))
    val state by viewModel.state.collectAsStateWithLifecycle()
    var contextText by rememberSaveable { mutableStateOf("") }
    var mealType by rememberSaveable { mutableStateOf("other") }

    LaunchedEffect(state.draftId) {
        state.draftId?.let {
            onDraftReady(it)
            viewModel.navigationConsumed()
        }
    }

    if (state.capturedFile == null) {
        CameraCapture(
            onCaptured = viewModel::captured,
            error = state.error
        )
    } else {
        CaptureReview(
            file = state.capturedFile!!,
            contextText = contextText,
            onContextChange = { contextText = it },
            mealType = mealType,
            onMealTypeChange = { mealType = it },
            analyzing = state.analyzing,
            error = state.error,
            onRetake = viewModel::retake,
            onAnalyze = { viewModel.analyze(contextText, mealType) }
        )
    }
}

@Composable
fun CameraCapture(onCaptured: (File) -> Unit, error: String?) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var granted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        granted = it
    }

    if (!granted) {
        Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Card {
                Column(
                    Modifier.padding(28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text("Permiso de cámara", style = MaterialTheme.typography.headlineSmall)
                    Text("M-Team Nutri sólo usa la cámara para tomar una foto nueva. No accede a tu galería.")
                    Button(onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }) {
                        Text("Permitir cámara")
                    }
                }
            }
        }
        return
    }

    var imageCapture by remember { mutableStateOf<ImageCapture?>(null) }
    var provider by remember { mutableStateOf<ProcessCameraProvider?>(null) }
    var cameraError by remember { mutableStateOf<String?>(null) }
    Box(Modifier.fillMaxSize().background(androidx.compose.ui.graphics.Color.Black)) {
        AndroidView(
            factory = { viewContext ->
                PreviewView(viewContext).apply {
                    scaleType = PreviewView.ScaleType.FILL_CENTER
                    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                    val providerFuture = ProcessCameraProvider.getInstance(viewContext)
                    providerFuture.addListener({
                        runCatching {
                            val cameraProvider = providerFuture.get()
                            provider = cameraProvider
                            val preview = Preview.Builder().build().also {
                                it.surfaceProvider = surfaceProvider
                            }
                            val capture = ImageCapture.Builder()
                                .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                                .setTargetRotation(display?.rotation ?: Surface.ROTATION_0)
                                .build()
                            imageCapture = capture
                            cameraProvider.unbindAll()
                            cameraProvider.bindToLifecycle(
                                lifecycleOwner,
                                CameraSelector.DEFAULT_BACK_CAMERA,
                                preview,
                                capture
                            )
                        }.onFailure {
                            cameraError = "No se pudo iniciar la cámara en este dispositivo."
                        }
                    }, ContextCompat.getMainExecutor(viewContext))
                }
            },
            modifier = Modifier.fillMaxSize()
        )
        DisposableEffect(Unit) {
            onDispose { provider?.unbindAll() }
        }
        Column(
            Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            (error ?: cameraError)?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            Surface(
                onClick = {
                    val capture = imageCapture ?: return@Surface
                    val file = File(context.cacheDir, "meal-${System.currentTimeMillis()}.jpg")
                    val output = ImageCapture.OutputFileOptions.Builder(file).build()
                    capture.takePicture(
                        output,
                        ContextCompat.getMainExecutor(context),
                        object : ImageCapture.OnImageSavedCallback {
                            override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
                                onCaptured(file)
                            }

                            override fun onError(exception: ImageCaptureException) {
                                file.delete()
                                cameraError = "No se pudo tomar la fotografía. Intentá nuevamente."
                            }
                        }
                    )
                },
                shape = CircleShape,
                color = MTeamRed,
                modifier = Modifier.size(82.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        Icons.Default.Camera,
                        contentDescription = "Tomar fotografía",
                        tint = androidx.compose.ui.graphics.Color.White,
                        modifier = Modifier.size(38.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun CaptureReview(
    file: File,
    contextText: String,
    onContextChange: (String) -> Unit,
    mealType: String,
    onMealTypeChange: (String) -> Unit,
    analyzing: Boolean,
    error: String?,
    onRetake: () -> Unit,
    onAnalyze: () -> Unit
) {
    val bitmap = remember(file) { BitmapFactory.decodeFile(file.absolutePath)?.asImageBitmap() }
    Column(
        Modifier.fillMaxSize().padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Revisá la fotografía", style = MaterialTheme.typography.headlineSmall)
        bitmap?.let {
            Image(
                bitmap = it,
                contentDescription = "Fotografía tomada",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxWidth().weight(1f)
            )
        }
        OutlinedTextField(
            value = contextText,
            onValueChange = onContextChange,
            label = { Text("Agregá información que no pueda verse en la foto.") },
            supportingText = { Text("${contextText.length}/2000") },
            maxLines = 4,
            modifier = Modifier.fillMaxWidth()
        )
        MealTypeSelector(mealType, onMealTypeChange)
        error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = onRetake, enabled = !analyzing, modifier = Modifier.weight(1f)) {
                Icon(Icons.Default.Refresh, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text("Repetir")
            }
            Button(onClick = onAnalyze, enabled = !analyzing, modifier = Modifier.weight(1f)) {
                if (analyzing) {
                    CircularProgressIndicator(
                        color = MaterialTheme.colorScheme.onPrimary,
                        modifier = Modifier.size(20.dp),
                        strokeWidth = 2.dp
                    )
                } else Text("Analizar")
            }
        }
    }
}

@Composable
fun MealTypeSelector(selected: String, onSelect: (String) -> Unit) {
    val choices = listOf(
        "breakfast" to "Desayuno",
        "lunch" to "Almuerzo",
        "snack" to "Merienda",
        "dinner" to "Cena",
        "other" to "Otro"
    )
    var expanded by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick = { expanded = true }, modifier = Modifier.fillMaxWidth()) {
            Text(choices.firstOrNull { it.first == selected }?.second ?: "Tipo de comida")
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            choices.forEach { (id, label) ->
                DropdownMenuItem(
                    text = { Text(label) },
                    onClick = {
                        onSelect(id)
                        expanded = false
                    }
                )
            }
        }
    }
}
