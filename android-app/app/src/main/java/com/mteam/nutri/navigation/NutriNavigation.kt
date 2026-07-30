package com.mteam.nutri.navigation

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.*
import androidx.navigation.navArgument
import com.mteam.nutri.AppContainer
import com.mteam.nutri.diagnostics.CrashDiagnostics
import com.mteam.nutri.feature.camera.CameraMealScreen
import com.mteam.nutri.feature.consultation.ConsultationScreen
import com.mteam.nutri.feature.dashboard.DashboardScreen
import com.mteam.nutri.feature.meals.DraftReviewScreen
import com.mteam.nutri.feature.meals.MealDetailScreen
import com.mteam.nutri.feature.profile.ProfileScreen
import com.mteam.nutri.feature.reports.ReportsScreen
import com.mteam.nutri.ui.theme.MTeamRed

object Routes {
    const val Dashboard = "dashboard"
    const val Consultation = "consultation"
    const val Camera = "camera"
    const val Reports = "reports"
    const val Profile = "profile"
    const val Meal = "meal/{mealId}"
    const val Draft = "draft/{draftId}"
}

private data class BottomDestination(
    val route: String,
    val label: String,
    val icon: ImageVector
)

private val bottomDestinations = listOf(
    BottomDestination(Routes.Dashboard, "Inicio", Icons.Default.Home),
    BottomDestination(Routes.Consultation, "Consultar", Icons.AutoMirrored.Filled.Chat),
    BottomDestination(Routes.Camera, "Cámara", Icons.Default.PhotoCamera),
    BottomDestination(Routes.Reports, "Informe", Icons.Default.Assessment)
)

@Composable
fun NutriNavigation(
    container: AppContainer,
    biometricEnabled: Boolean,
    onEnableBiometric: ((Boolean) -> Unit) -> Unit,
    onDisableBiometric: (() -> Unit) -> Unit
) {
    val navController = rememberNavController()
    val backStack by navController.currentBackStackEntryAsState()
    val route = backStack?.destination?.route
    val showBottom = route in bottomDestinations.map { it.route }

    LaunchedEffect(route) {
        CrashDiagnostics.updateFlow("navegación:${route ?: "desconocida"}")
    }

    Scaffold(
        bottomBar = {
            if (showBottom) {
                NavigationBar {
                    bottomDestinations.forEach { destination ->
                        val selected = backStack?.destination?.hierarchy?.any {
                            it.route == destination.route
                        } == true
                        NavigationBarItem(
                            selected = selected,
                            onClick = {
                                navController.navigate(destination.route) {
                                    popUpTo(navController.graph.findStartDestination().id) {
                                        saveState = true
                                    }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = {
                                if (destination.route == Routes.Camera) {
                                    Surface(
                                        color = MTeamRed,
                                        shape = MaterialTheme.shapes.extraLarge,
                                        modifier = Modifier.size(50.dp)
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Icon(
                                                destination.icon,
                                                contentDescription = destination.label,
                                                tint = MaterialTheme.colorScheme.onPrimary,
                                                modifier = Modifier.size(28.dp)
                                            )
                                        }
                                    }
                                } else {
                                    Icon(destination.icon, contentDescription = destination.label)
                                }
                            },
                            label = { Text(destination.label) }
                        )
                    }
                }
            }
        }
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = Routes.Dashboard,
            modifier = Modifier.padding(padding)
        ) {
            composable(Routes.Dashboard) {
                DashboardScreen(
                    container = container,
                    onProfile = { navController.navigate(Routes.Profile) },
                    onMeal = { navController.navigate("meal/$it") }
                )
            }
            composable(Routes.Consultation) {
                ConsultationScreen(container)
            }
            composable(Routes.Camera) {
                CameraMealScreen(
                    container = container,
                    onBack = { navController.popBackStack() },
                    onDraftReady = { draftId -> navController.navigate("draft/$draftId") }
                )
            }
            composable(Routes.Reports) {
                ReportsScreen(container) { mealId ->
                    navController.navigate("meal/$mealId")
                }
            }
            composable(Routes.Profile) {
                var enabled by remember(biometricEnabled) { mutableStateOf(biometricEnabled) }
                ProfileScreen(
                    container = container,
                    onBack = { navController.popBackStack() },
                    biometricEnabled = enabled,
                    onEnableBiometric = {
                        onEnableBiometric { success -> if (success) enabled = true }
                    },
                    onDisableBiometric = {
                        onDisableBiometric { enabled = false }
                    }
                )
            }
            composable(
                Routes.Meal,
                arguments = listOf(navArgument("mealId") { type = NavType.StringType })
            ) { entry ->
                val mealId = requireNotNull(entry.arguments?.getString("mealId"))
                MealDetailScreen(
                    container = container,
                    mealId = mealId,
                    onBack = { navController.popBackStack() },
                    onDeleted = {
                        navController.navigate(Routes.Dashboard) {
                            popUpTo(Routes.Dashboard) { inclusive = true }
                        }
                    }
                )
            }
            composable(
                Routes.Draft,
                arguments = listOf(navArgument("draftId") { type = NavType.StringType })
            ) { entry ->
                val draftId = requireNotNull(entry.arguments?.getString("draftId"))
                DraftReviewScreen(container, draftId) {
                    navController.navigate(Routes.Dashboard) {
                        popUpTo(Routes.Dashboard) { inclusive = true }
                    }
                }
            }
        }
    }
}
