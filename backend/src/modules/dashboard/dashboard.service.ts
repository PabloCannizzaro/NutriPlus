import type { QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { rows } from "../../db/pool.js";
import type { GoalType, MealType } from "../../shared/types.js";
import { localDateRange } from "../meals/meals.service.js";
import { recalculateDay, userTimezone } from "../reports/daily.service.js";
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

interface StreakRow extends QueryResultRow {
  current_streak: number;
  best_streak: number;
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
  const [summaries, targets, streaks, recentMeals] = await Promise.all([
    rows<SummaryRow>(
      `SELECT calories, protein_grams, carbohydrate_grams, fat_grams, meal_count, status
       FROM daily_summaries WHERE user_id = $1 AND summary_date = $2`,
      [userId, date]
    ),
    rows<TargetRow>(
      `SELECT goal_type, calories, protein_grams, carbohydrate_grams, fat_grams
       FROM daily_targets WHERE user_id = $1 AND target_date = $2`,
      [userId, date]
    ),
    rows<StreakRow>(
      "SELECT current_streak, best_streak FROM streaks WHERE user_id = $1",
      [userId]
    ),
    rows<RecentMealRow>(
      `SELECT id, meal_name, meal_type, consumed_at, total_calories,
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
  const target = targets[0]!;
  const streak = streaks[0] ?? { current_streak: 0, best_streak: 0 };
  return {
    date,
    timezone,
    goal: { type: target.goal_type, visibleName: goalVisibleName(target.goal_type) },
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
    status: summary.status,
    streak: {
      current: streak.current_streak,
      best: streak.best_streak
    },
    recentMeals: recentMeals.map((meal) => ({
      id: meal.id,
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
