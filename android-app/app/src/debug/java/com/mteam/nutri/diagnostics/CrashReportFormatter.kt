package com.mteam.nutri.diagnostics

import java.io.PrintWriter
import java.io.StringWriter

data class CrashReportMetadata(
    val timestamp: String,
    val androidVersion: String,
    val device: String,
    val appVersion: String,
    val flow: String,
    val threadName: String
)

object CrashReportFormatter {
    fun format(metadata: CrashReportMetadata, throwable: Throwable): String {
        val stackTrace = StringWriter().also { writer ->
            throwable.printStackTrace(PrintWriter(writer))
        }.toString()
        val rawReport = buildString {
            appendLine("M-Team Nutri — reporte temporal de crash (debug)")
            appendLine("Fecha y hora: ${metadata.timestamp}")
            appendLine("Excepción: ${throwable.javaClass.name}")
            appendLine("Mensaje: ${throwable.message ?: "sin mensaje"}")
            appendLine("Android: ${metadata.androidVersion}")
            appendLine("Dispositivo: ${metadata.device}")
            appendLine("Aplicación: ${metadata.appVersion}")
            appendLine("Pantalla/flujo: ${metadata.flow}")
            appendLine("Hilo: ${metadata.threadName}")
            appendLine()
            appendLine("Stack trace completo:")
            append(stackTrace)
        }
        return CrashReportSanitizer.sanitize(rawReport)
    }
}

object CrashReportSanitizer {
    private val imageDataUrl = Regex(
        """(?i)data:image/[a-z0-9.+-]+;base64,[a-z0-9+/=_-]+"""
    )
    private val databaseUrl = Regex(
        """(?i)postgres(?:ql)?://[^\s"'<>]+"""
    )
    private val bearerToken = Regex(
        """(?i)\bBearer\s+[a-z0-9._~+/=-]+"""
    )
    private val jwt = Regex(
        """\b[a-zA-Z0-9_-]{12,}\.[a-zA-Z0-9_-]{12,}\.[a-zA-Z0-9_-]{12,}\b"""
    )
    private val googleApiKey = Regex(
        """\bAIza[a-zA-Z0-9_-]{20,}\b"""
    )
    private val namedSecret = Regex(
        """(?i)\b(password|contraseña|access[_-]?token|refresh[_-]?token|token|authorization|api[_-]?key|gemini[_-]?api[_-]?key|database[_-]?url|secret|clave)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)"""
    )
    private val urlCredentials = Regex(
        """(?i)\b([a-z][a-z0-9+.-]*://)[^/@\s:]+:[^/@\s]+@"""
    )
    private val longEncodedData = Regex(
        """(?<![a-zA-Z0-9+/_-])[a-zA-Z0-9+/_-]{160,}={0,2}(?![a-zA-Z0-9+/=_-])"""
    )

    fun sanitize(value: String): String {
        var sanitized = value
        sanitized = imageDataUrl.replace(sanitized, "[IMAGEN BASE64 REDACTADA]")
        sanitized = databaseUrl.replace(sanitized, "[DATABASE_URL REDACTADA]")
        sanitized = bearerToken.replace(sanitized, "Bearer [REDACTADO]")
        sanitized = jwt.replace(sanitized, "[JWT REDACTADO]")
        sanitized = googleApiKey.replace(sanitized, "[API KEY REDACTADA]")
        sanitized = urlCredentials.replace(sanitized) {
            "${it.groupValues[1]}[CREDENCIALES REDACTADAS]@"
        }
        sanitized = namedSecret.replace(sanitized) {
            "${it.groupValues[1]}${it.groupValues[2]}[REDACTADO]"
        }
        return longEncodedData.replace(sanitized, "[DATOS CODIFICADOS REDACTADOS]")
    }
}
