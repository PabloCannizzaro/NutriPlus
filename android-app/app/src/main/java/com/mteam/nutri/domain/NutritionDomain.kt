package com.mteam.nutri.domain

import com.mteam.nutri.data.remote.model.MealItem
import com.mteam.nutri.data.remote.model.NutritionValues

data class GoalOption(val id: String, val label: String, val description: String)

val goalOptions = listOf(
    GoalOption("definition", "Definición", "Déficit moderado con prioridad en proteína y fuerza."),
    GoalOption("maintain_weight", "Mantener peso", "Calorías cercanas al mantenimiento y flexibilidad."),
    GoalOption("gradual_loss", "Bajar gradualmente", "Déficit suave para un descenso sostenible.")
)

fun totalNutrition(items: List<MealItem>): NutritionValues =
    items.fold(NutritionValues(0.0, 0.0, 0.0, 0.0)) { total, item ->
        NutritionValues(
            calories = total.calories + item.calories,
            proteinGrams = total.proteinGrams + item.proteinGrams,
            carbohydrateGrams = total.carbohydrateGrams + item.carbohydrateGrams,
            fatGrams = total.fatGrams + item.fatGrams
        )
    }
