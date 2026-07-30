package com.mteam.nutri.domain

import com.mteam.nutri.data.remote.model.MealItem
import org.junit.Assert.assertEquals
import org.junit.Test

class NutritionDomainTest {
    @Test
    fun `expone exactamente los tres objetivos requeridos`() {
        assertEquals(
            listOf("definition", "maintain_weight", "gradual_loss"),
            goalOptions.map { it.id }
        )
        assertEquals(
            listOf("Definición", "Mantener peso", "Bajar gradualmente"),
            goalOptions.map { it.label }
        )
    }

    @Test
    fun `recalcula totales después de editar alimentos`() {
        val items = listOf(
            item("Lomo", 360.0, 48.0, 0.0, 18.0),
            item("Fideos", 150.0, 5.0, 30.0, 1.0)
        )
        val totals = totalNutrition(items)
        assertEquals(510.0, totals.calories, 0.001)
        assertEquals(53.0, totals.proteinGrams, 0.001)
        assertEquals(30.0, totals.carbohydrateGrams, 0.001)
        assertEquals(19.0, totals.fatGrams, 0.001)
    }

    @Test
    fun `un borrador vacío no aporta calorías ni macros`() {
        val totals = totalNutrition(emptyList())
        assertEquals(0.0, totals.calories, 0.001)
        assertEquals(0.0, totals.proteinGrams, 0.001)
        assertEquals(0.0, totals.carbohydrateGrams, 0.001)
        assertEquals(0.0, totals.fatGrams, 0.001)
    }

    private fun item(
        name: String,
        calories: Double,
        protein: Double,
        carbs: Double,
        fat: Double
    ) = MealItem(
        name = name,
        grams = 100.0,
        calories = calories,
        proteinGrams = protein,
        carbohydrateGrams = carbs,
        fatGrams = fat,
        cookingMethod = "Prueba"
    )
}
