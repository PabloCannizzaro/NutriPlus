package com.mteam.nutri.diagnostics

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CrashReportFormatterTest {
    @Test
    fun `redacta credenciales URLs tokens y datos de imagen`() {
        val longBase64 = "A".repeat(220)
        val raw = """
            password=super-secreta
            Authorization: Bearer abc.def-123
            refresh_token=refresh-muy-secreto
            GEMINI_API_KEY=AIza123456789012345678901234567890
            DATABASE_URL=postgresql://usuario:clave@db.example.com/base
            jwt=abcdefghijkl.abcdefghijkl.abcdefghijkl
            foto=data:image/jpeg;base64,$longBase64
            binario=$longBase64
        """.trimIndent()

        val sanitized = CrashReportSanitizer.sanitize(raw)

        listOf(
            "super-secreta",
            "abc.def-123",
            "refresh-muy-secreto",
            "AIza123456789012345678901234567890",
            "postgresql://usuario:clave@db.example.com/base",
            "abcdefghijkl.abcdefghijkl.abcdefghijkl",
            longBase64
        ).forEach { sensitive ->
            assertFalse("No debe conservar $sensitive", sanitized.contains(sensitive))
        }
        assertTrue(sanitized.contains("REDACTAD"))
    }

    @Test
    fun `formatea metadatos mensaje y stack trace completo`() {
        val throwable = IllegalStateException(
            "Fallo controlado",
            IllegalArgumentException("Causa interna")
        )

        val report = CrashReportFormatter.format(
            metadata = CrashReportMetadata(
                timestamp = "2026-07-30T17:00:00-03:00",
                androidVersion = "16 (API 36)",
                device = "Fabricante Modelo",
                appVersion = "1.0.0-debug (1)",
                flow = "cámara:preview",
                threadName = "main"
            ),
            throwable = throwable
        )

        assertTrue(report.contains("Fecha y hora: 2026-07-30T17:00:00-03:00"))
        assertTrue(report.contains("Excepción: java.lang.IllegalStateException"))
        assertTrue(report.contains("Mensaje: Fallo controlado"))
        assertTrue(report.contains("Android: 16 (API 36)"))
        assertTrue(report.contains("Dispositivo: Fabricante Modelo"))
        assertTrue(report.contains("Aplicación: 1.0.0-debug (1)"))
        assertTrue(report.contains("Pantalla/flujo: cámara:preview"))
        assertTrue(report.contains("Stack trace completo:"))
        assertTrue(report.contains("Caused by: java.lang.IllegalArgumentException: Causa interna"))
    }
}
