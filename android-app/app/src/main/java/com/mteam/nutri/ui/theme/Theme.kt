package com.mteam.nutri.ui.theme

import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val MTeamRed = Color(0xFFD71920)
val MTeamBlack = Color(0xFF161616)
val MTeamDarkGray = Color(0xFF303030)
val MTeamGray = Color(0xFF757575)
val MTeamLightGray = Color(0xFFF1F1F1)
val MTeamWhite = Color(0xFFFFFFFF)
val MTeamGreen = Color(0xFF2E7D32)

private val LightColors = lightColorScheme(
    primary = MTeamRed,
    onPrimary = MTeamWhite,
    primaryContainer = Color(0xFFFFDAD7),
    onPrimaryContainer = Color(0xFF410004),
    secondary = MTeamDarkGray,
    onSecondary = MTeamWhite,
    background = Color(0xFFF6F6F6),
    onBackground = MTeamBlack,
    surface = MTeamWhite,
    onSurface = MTeamBlack,
    surfaceVariant = MTeamLightGray,
    onSurfaceVariant = MTeamDarkGray,
    error = Color(0xFFB3261E)
)

@Composable
fun MTeamNutriTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColors,
        typography = Typography(),
        content = content
    )
}

