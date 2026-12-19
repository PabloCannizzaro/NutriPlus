import type { QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { rows } from "../../db/pool.js";
import { AppError } from "../../shared/app-error.js";
import { getDashboard } from "../dashboard/dashboard.service.js";
import { recordStatus, userTimezone } from "./daily.service.js";

interface SummaryRow extends QueryResultRow {
  summary_date: string;
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
  meal_count: number;
  target_calories: number | null;
  activity: Record<string, unknown> | null;
}

interface WeightPointRow extends QueryResultRow {
  weight_kg: number;
  recorded_at: Date;
}

interface FrequentMealRow extends QueryResultRow {
  meal_name: string;
  frequency: number;
}

export async function dailyReport(userId: string, date?: string) {
  const dashboard = await getDashboard(userId, date);
  return {
    ...dashboard,
    compliance: dashboard.status,
    meals: dashboard.recentMeals
  };
}

async function rangeReport(userId: string, startDate: string, endDate: string) {
  const timezone = await userTimezone(userId);
  const start = DateTime.fromISO(startDate, { zone: timezone });
  const end = DateTime.fromISO(endDate, { zone: timezone });
  if (!start.isValid || !end.isValid || end < start) {
    throw new AppError(400, "INVALID_DATE_RANGE", "El rango de fechas no es válido");
  }
  const days = Math.floor(end.diff(start, "days").days) + 1;
  if (days > 366) throw new AppError(400, "DATE_RANGE_TOO_LARGE", "El rango no puede superar un año");
  const today = DateTime.now().setZone(timezone).toISODate()!;
  const rangeStart = start.startOf("day").toUTC().toJSDate();
  const rangeEnd = end.plus({ days: 1 }).startOf("day").toUTC().toJSDate();
  const [summaries, weights, frequentMeals, profile] = await Promise.all([
    rows<SummaryRow>(
      `SELECT to_char(d.day, 'YYYY-MM-DD') AS summary_date, t.calories AS target_calories, t.calculation - 'inputs' AS activity,
              (array_agg(i.id ORDER BY m.consumed_at) FILTER (WHERE i.id IS NOT NULL))[1] AS image_id,
              (array_agg(m.id ORDER BY m.consumed_at) FILTER (WHERE i.id IS NOT NULL))[1] AS meal_id,
              COALESCE(SUM(m.total_calories), 0) AS calories,
              COALESCE(SUM(m.total_protein_grams), 0) AS protein_grams,
              COALESCE(SUM(m.total_carbohydrate_grams), 0) AS carbohydrate_grams,
              COALESCE(SUM(m.total_fat_grams), 0) AS fat_grams, COUNT(m.id) AS meal_count
       FROM generate_series($2::timestamp, $3::timestamp, interval '1 day') AS d(day)
       LEFT JOIN daily_targets t ON t.user_id=$1 AND t.target_date=d.day::date
       LEFT JOIN meals m ON m.user_id = $1
         AND m.consumed_at >= (d.day AT TIME ZONE $4)
         AND m.consumed_at < ((d.day + interval '1 day') AT TIME ZONE $4)
       LEFT JOIN meal_images i ON i.user_id=$1 AND i.meal_id=m.id AND i.status='ready'
       GROUP BY d.day,t.calories,t.calculation ORDER BY d.day`,
      [userId, startDate, endDate, timezone]
    ),
    rows<WeightPointRow>(
      `SELECT weight_kg, recorded_at FROM weight_records
       WHERE user_id = $1 AND recorded_at >= $2 AND recorded_at < $3
       ORDER BY recorded_at`,
      [userId, rangeStart, rangeEnd]
    ),
    rows<FrequentMealRow>(
      `SELECT meal_name, COUNT(*) AS frequency FROM meals
       WHERE user_id = $1 AND consumed_at >= $2 AND consumed_at < $3
       GROUP BY meal_name ORDER BY frequency DESC, meal_name LIMIT 5`,
      [userId, rangeStart, rangeEnd]
    ),
    rows("SELECT current_weight_kg,target_weight_kg FROM user_profiles WHERE user_id=$1",[userId])
  ]);
  const recordedDays = summaries.filter((day) => day.meal_count > 0 && day.summary_date <= today);
  const divisor = recordedDays.length || 1;
  const sum = recordedDays.reduce(
    (total, day) => ({
      calories: total.calories + day.calories,
      protein: total.protein + day.protein_grams,
      carbohydrate: total.carbohydrate + day.carbohydrate_grams,
      fat: total.fat + day.fat_grams
    }),
    { calories: 0, protein: 0, carbohydrate: 0, fat: 0 }
  );
  const noRecordDays = summaries.filter((day) => day.meal_count === 0 && day.summary_date <= today).length;
  return {
    startDate,
    endDate,
    averages: {
      calories: Math.round(sum.calories / divisor),
      proteinGrams: Number((sum.protein / divisor).toFixed(1)),
      carbohydrateGrams: Number((sum.carbohydrate / divisor).toFixed(1)),
      fatGrams: Number((sum.fat / divisor).toFixed(1))
    },
    recordedDays: recordedDays.length,
    noRecordDays,
    completedDays: 0,
    incompleteDays: 0,
    compliancePercentage: 0,
    weight: {
      current:profile[0]?.current_weight_kg ?? null, target:profile[0]?.target_weight_kg ?? null,
      initial: weights[0]?.weight_kg ?? null,
      final: weights.at(-1)?.weight_kg ?? null,
      change:
        weights.length >= 2
          ? Number((weights.at(-1)!.weight_kg - weights[0]!.weight_kg).toFixed(2))
          : null,
      points: weights.map((weight) => ({
        weightKg: weight.weight_kg,
        recordedAt: weight.recorded_at.toISOString()
      }))
    },
    frequentMeals: frequentMeals.map((meal) => ({
      name: meal.meal_name,
      frequency: meal.frequency
    })),
    days: summaries.map((day) => ({
      date: day.summary_date,
      targetCalories: day.target_calories,
      activity: day.activity,
      imageId: day.image_id, mealId: day.meal_id,
      calories: day.calories,
      proteinGrams: day.protein_grams,
      carbohydrateGrams: day.carbohydrate_grams,
      fatGrams: day.fat_grams,
      mealCount: day.meal_count,
      status: day.summary_date > today ? "future" : recordStatus(day.meal_count)
    }))
  };
}

export async function weeklyReport(userId: string, endDate?: string) {
  const timezone = await userTimezone(userId);
  const end = endDate
    ? DateTime.fromISO(endDate, { zone: timezone })
    : DateTime.now().setZone(timezone);
  return rangeReport(userId, end.minus({ days: 6 }).toISODate()!, end.toISODate()!);
}

export async function monthlyReport(userId: string, month?: string) {
  const timezone = await userTimezone(userId);
  const base = month
    ? DateTime.fromFormat(month, "yyyy-MM", { zone: timezone })
    : DateTime.now().setZone(timezone);
  if (!base.isValid) throw new AppError(400, "INVALID_MONTH", "El mes debe tener formato AAAA-MM");
  const report = await rangeReport(
    userId,
    base.startOf("month").toISODate()!,
    base.endOf("month").toISODate()!
  );
  return { ...report, month: base.toFormat("yyyy-MM"), longestStreak: 0 };
}
