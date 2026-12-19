import { rows } from "../../db/pool.js";
import type { MealContext } from "../../integrations/ai/nutrition-ai.js";
import type { NutritionTotals } from "../../shared/types.js";

// Use the same local day and non-negative balances as Inicio. Reading a draft
// must not recalculate targets, register a meal or fetch a consultation history.
export async function mealContext(userId: string): Promise<MealContext | undefined> {
  const [day] = await rows(
    `SELECT t.goal_type,
       greatest(0,t.calories-s.calories) AS calories,
       greatest(0,t.protein_grams-s.protein_grams) AS protein,
       greatest(0,t.carbohydrate_grams-s.carbohydrate_grams) AS carbs,
       greatest(0,t.fat_grams-s.fat_grams) AS fat
     FROM user_profiles p
     JOIN daily_targets t ON t.user_id=p.user_id
       AND t.target_date=(CURRENT_TIMESTAMP AT TIME ZONE p.timezone)::date
     JOIN daily_summaries s ON s.user_id=t.user_id AND s.summary_date=t.target_date
     WHERE p.user_id=$1 AND t.calories>0`, [userId]
  );
  if (!day) return;
  return {
    goal: day.goal_type,
    remaining: {
      calories: day.calories, proteinGrams: day.protein,
      carbohydrateGrams: day.carbs, fatGrams: day.fat
    }
  };
}

export function balanceNote({remaining}: MealContext, meal: NutritionTotals): string {
  const balance = (amount: number, value: number) => Math.round(Math.max(0, amount - value));
  return "Si sumaras esta porción al día del análisis, el saldo estimado sería de " +
    balance(remaining.calories, meal.calories) + " kcal, " +
    balance(remaining.proteinGrams, meal.proteinGrams) + " g de proteínas, " +
    balance(remaining.carbohydrateGrams, meal.carbohydrateGrams) + " g de carbohidratos y " +
    balance(remaining.fatGrams, meal.fatGrams) + " g de grasas. No incluye ediciones posteriores.";
}
