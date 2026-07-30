package com.mteam.nutri.diagnostics

import android.app.Application
import androidx.compose.runtime.Composable

object CrashDiagnostics {
    fun install(@Suppress("UNUSED_PARAMETER") application: Application) = Unit

    fun updateFlow(@Suppress("UNUSED_PARAMETER") flow: String) = Unit

    @Composable
    fun CrashReportPrompt() = Unit
}
