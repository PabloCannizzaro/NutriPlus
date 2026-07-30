package com.mteam.nutri.diagnostics

import android.app.Application
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.mteam.nutri.BuildConfig
import java.io.File
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import kotlin.system.exitProcess

object CrashDiagnostics {
    private const val REPORT_FILE_NAME = "m-team-nutri-debug-crash.txt"

    @Volatile
    private var currentFlow = "inicio"

    @Volatile
    private var installed = false

    @Synchronized
    fun install(application: Application) {
        if (installed) return
        val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            try {
                saveReport(application, thread, throwable)
            } finally {
                if (previousHandler != null) {
                    previousHandler.uncaughtException(thread, throwable)
                } else {
                    Process.killProcess(Process.myPid())
                    exitProcess(10)
                }
            }
        }
        installed = true
    }

    fun updateFlow(flow: String) {
        currentFlow = CrashReportSanitizer.sanitize(flow).take(160)
    }

    private fun saveReport(application: Application, thread: Thread, throwable: Throwable) {
        runCatching {
            val report = CrashReportFormatter.format(
                metadata = CrashReportMetadata(
                    timestamp = OffsetDateTime.now().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
                    androidVersion = "${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})",
                    device = "${Build.MANUFACTURER} ${Build.MODEL}".trim(),
                    appVersion = "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
                    flow = currentFlow,
                    threadName = thread.name
                ),
                throwable = throwable
            )
            val target = reportFile(application)
            val temporary = File(target.parentFile, "${target.name}.tmp")
            temporary.writeText(report, Charsets.UTF_8)
            if (!temporary.renameTo(target)) {
                target.delete()
                check(temporary.renameTo(target)) { "No se pudo guardar el reporte temporal" }
            }
        }
    }

    private fun reportFile(context: Context): File =
        File(context.noBackupFilesDir, REPORT_FILE_NAME)

    private fun readReport(context: Context): String? =
        runCatching {
            reportFile(context).takeIf(File::isFile)?.readText(Charsets.UTF_8)
        }.getOrNull()

    private fun deleteReport(context: Context) {
        runCatching { reportFile(context).delete() }
    }

    @Composable
    fun CrashReportPrompt() {
        val context = LocalContext.current
        var report by remember { mutableStateOf(readReport(context)) }
        var visible by remember { mutableStateOf(report != null) }
        val currentReport = report
        if (!visible || currentReport == null) return

        Dialog(onDismissRequest = { visible = false }) {
            Card(Modifier.fillMaxWidth().heightIn(max = 680.dp)) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text("Se detectó un error", style = MaterialTheme.typography.headlineSmall)
                    Text(
                        "Este reporte debug no incluye fotografías ni credenciales. " +
                            "Podés copiarlo y pegarlo en ChatGPT o Codex."
                    )
                    SelectionContainer(
                        modifier = Modifier.weight(1f, fill = false)
                    ) {
                        Text(
                            text = currentReport,
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.verticalScroll(rememberScrollState())
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = {
                                val clipboard = context.getSystemService(ClipboardManager::class.java)
                                clipboard.setPrimaryClip(
                                    ClipData.newPlainText("Reporte M-Team Nutri", currentReport)
                                )
                                Toast.makeText(context, "Reporte copiado", Toast.LENGTH_SHORT).show()
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Copiar reporte")
                        }
                        Button(
                            onClick = {
                                val intent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_SUBJECT, "Reporte debug M-Team Nutri")
                                    putExtra(Intent.EXTRA_TEXT, currentReport)
                                }
                                runCatching {
                                    context.startActivity(
                                        Intent.createChooser(intent, "Compartir reporte")
                                    )
                                }.onFailure {
                                    Toast.makeText(
                                        context,
                                        "No hay una aplicación para compartir",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Compartir reporte")
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = {
                                deleteReport(context)
                                report = null
                                visible = false
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Borrar reporte")
                        }
                        OutlinedButton(
                            onClick = { visible = false },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Continuar")
                        }
                    }
                }
            }
        }
    }
}
