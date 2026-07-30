import type { QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { rows } from "../../db/pool.js";
import { AppError } from "../../shared/app-error.js";
import { getDashboard } from "../dashboard/dashboard.service.js";
import { localDateRange } from "../meals/meals.service.js";
import { recalculateDay, userTimezone } from "./daily.service.js";

interface SummaryRow extends QueryResultRow {
  summary_date: string | Date;
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
  meal_count: number;
  status: "pending" | "completed" | "incomplete" | "no_records";
}

interface WeightPointRow extends QueryResultRow {
  weight_kg: number;
  recorded_at: Date;
}

interface FrequentMealRow extends QueryResultRow {
  meal_name: string;
  frequency: number;
}

function dateValue(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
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
  for (let index = 0; index < days; index += 1) {
    const date = start.plus({ days: index }).toISODate()!;
    await recalculateDay(userId, date, date < DateTime.now().setZone(timezone).toISODate()!);
  }
  const rangeStart = start.startOf("day").toUTC().toJSDate();
  const rangeEnd = end.plus({ days: 1 }).startOf("day").toUTC().toJSDate();
  const [summaries, weights, frequentMeals] = await Promise.all([
    rows<SummaryRow>(
      `SELECT summary_date, calories, protein_grams, carbohydrate_grams,
              fat_grams, meal_count, status
       FROM daily_summaries
       WHERE user_id = $1 AND summary_date BETWEEN $2 AND $3
       ORDER BY summary_date`,
      [userId, startDate, endDate]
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
    )
  ]);
  const recordedDays = summaries.filter((day) => day.meal_count > 0);
  const divisor = recordedDays.length || 1;
  const sum = summaries.reduce(
    (total, day) => ({
      calories: total.calories + day.calories,
      protein: total.protein + day.protein_grams,
      carbohydrate: total.carbohydrate + day.carbohydrate_grams,
      fat: total.fat + day.fat_grams
    }),
    { calories: 0, protein: 0, carbohydrate: 0, fat: 0 }
  );
  const completedDays = summaries.filter((day) => day.status === "completed").length;
  const noRecordDays = summaries.filter((day) => day.status === "no_records").length;
  return {
    startDate,
    endDate,
    averages: {
      calories: Math.round(sum.calories / divisor),
      proteinGrams: Number((sum.protein / divisor).toFixed(1)),
      carbohydrateGrams: Number((sum.carbohydrate / divisor).toFixed(1)),
      fatGrams: Number((sum.fat / divisor).toFixed(1))
    },
    completedDays,
    noRecordDays,
    incompleteDays: summaries.filter((day) => day.status === "incomplete").length,
    compliancePercentage: Number(((completedDays / days) * 100).toFixed(1)),
    weight: {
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
      date: dateValue(day.summary_date),
      calories: day.calories,
      proteinGrams: day.protein_grams,
      carbohydrateGrams: day.carbohydrate_grams,
      fatGrams: day.fat_grams,
      mealCount: day.meal_count,
      status: day.status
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
  let longest = 0;
  let current = 0;
  for (const day of report.days) {
    current = day.status === "completed" ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return { ...report, month: base.toFormat("yyyy-MM"), longestStreak: longest };
}

export async function streakReport(userId: string) {
  const timezone = await userTimezone(userId);
  const now = DateTime.now().setZone(timezone);
  const startDate = now.startOf("month").toISODate()!;
  const endDate = now.endOf("month").toISODate()!;
  const [streak, days] = await Promise.all([
    rows<QueryResultRow & { current_streak: number; best_streak: number }>(
      "SELECT current_streak, best_streak FROM streaks WHERE user_id = $1",
      [userId]
    ),
    rows<SummaryRow>(
      `SELECT summary_date, calories, protein_grams, carbohydrate_grams,
              fat_grams, meal_count, status
       FROM daily_summaries
       WHERE user_id = $1 AND summary_date BETWEEN $2 AND $3
       ORDER BY summary_date`,
      [userId, startDate, endDate]
    )
  ]);
  const completed = days.filter((day) => day.status === "completed").length;
  return {
    current: streak[0]?.current_streak ?? 0,
    best: streak[0]?.best_streak ?? 0,
    completedDaysInMonth: completed,
    compliancePercentage: Number(((completed / (now.daysInMonth ?? 30)) * 100).toFixed(1)),
    calendar: days.map((day) => ({
      date: dateValue(day.summary_date),
      status: day.status
    }))
  };
}
