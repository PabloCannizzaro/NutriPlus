import type { QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { rows } from "../../db/pool.js";
import type { GoalType, MealType } from "../../shared/types.js";
import { localDateRange } from "../meals/meals.service.js";
import { recordStatus, recalculateDay, userTimezone } from "../reports/daily.service.js";
import { goalVisibleName } from "../user/user.service.js";

interface SummaryRow extends QueryResultRow {
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
  meal_count: number;
  status: string;
}

interface TargetRow extends QueryResultRow {
  goal_type: GoalType;
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
}

interface RecentMealRow extends QueryResultRow {
  id: string;
  meal_name: string;
  meal_type: MealType;
  consumed_at: Date;
  total_calories: number;
  total_protein_grams: number;
  total_carbohydrate_grams: number;
  total_fat_grams: number;
}

export async function getDashboard(userId: string, requestedDate?: string) {
  const timezone = await userTimezone(userId);
  const date = requestedDate ?? DateTime.now().setZone(timezone).toISODate()!;
  await recalculateDay(userId, date);
  const range = localDateRange(date, timezone);
  const [summaries, targets, recentMeals] = await Promise.all([
    rows<SummaryRow>(
      `SELECT calories, protein_grams, carbohydrate_grams, fat_grams, meal_count, status
       FROM daily_summaries WHERE user_id = $1 AND summary_date = $2`,
      [userId, date]
    ),
    rows<TargetRow>(
      `SELECT goal_type, calories, protein_grams, carbohydrate_grams, fat_grams, calculation - 'inputs' AS calculation
       FROM daily_targets WHERE user_id = $1 AND target_date = $2`,
      [userId, date]
    ),
    rows<RecentMealRow>(
      `SELECT id, (SELECT i.id FROM meal_images i WHERE i.user_id=$1 AND i.meal_id=meals.id AND i.status='ready') AS image_id, meal_name, meal_type, consumed_at, total_calories,
              total_protein_grams, total_carbohydrate_grams, total_fat_grams
       FROM meals
       WHERE user_id = $1 AND consumed_at >= $2 AND consumed_at < $3
       ORDER BY consumed_at DESC LIMIT 5`,
      [userId, range.start, range.end]
    )
  ]);
  const summary = summaries[0] ?? {
    calories: 0,
    protein_grams: 0,
    carbohydrate_grams: 0,
    fat_grams: 0,
    meal_count: 0,
    status: "pending"
  };
  const target = targets[0] ?? {goal_type:null,calories:0,protein_grams:0,carbohydrate_grams:0,fat_grams:0,calculation:null};
  return {
    date,
    timezone,
    calculation: target.calculation ?? null,
    goal: { type: target.goal_type ?? "none", visibleName: target.goal_type ? goalVisibleName(target.goal_type) : "Sin objetivo" },
    consumed: {
      calories: summary.calories,
      proteinGrams: summary.protein_grams,
      carbohydrateGrams: summary.carbohydrate_grams,
      fatGrams: summary.fat_grams
    },
    target: {
      calories: target.calories,
      proteinGrams: target.protein_grams,
      carbohydrateGrams: target.carbohydrate_grams,
      fatGrams: target.fat_grams
    },
    remaining: {
      calories: Math.max(0, target.calories - summary.calories),
      proteinGrams: Math.max(0, target.protein_grams - summary.protein_grams),
      carbohydrateGrams: Math.max(0, target.carbohydrate_grams - summary.carbohydrate_grams),
      fatGrams: Math.max(0, target.fat_grams - summary.fat_grams)
    },
    mealCount: summary.meal_count,
    status: recordStatus(summary.meal_count),
    streak: { current: 0, best: 0 }, // Compatibilidad temporal con clientes anteriores.
    recentMeals: recentMeals.map((meal) => ({
      id: meal.id,
      imageId: meal.image_id ?? null,
      mealName: meal.meal_name,
      mealType: meal.meal_type,
      consumedAt: meal.consumed_at.toISOString(),
      totals: {
        calories: meal.total_calories,
        proteinGrams: meal.total_protein_grams,
        carbohydrateGrams: meal.total_carbohydrate_grams,
        fatGrams: meal.total_fat_grams
      }
    }))
  };
}
