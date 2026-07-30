package com.mteam.nutri

import android.app.Application
import com.mteam.nutri.diagnostics.CrashDiagnostics

class NutriApplication : Application() {
    val container by lazy { AppContainer(applicationContext) }

    override fun onCreate() {
        super.onCreate()
        CrashDiagnostics.install(this)
    }
}
