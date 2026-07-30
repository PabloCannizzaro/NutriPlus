package com.mteam.nutri

import android.app.Application

class NutriApplication : Application() {
    val container by lazy { AppContainer(applicationContext) }
}

