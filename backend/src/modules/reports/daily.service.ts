import crypto from "node:crypto";
import type { PoolClient, QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { env } from "../../config/env.js";
import { execute, inTransaction, rows } from "../../db/pool.js";
import type { GoalType } from "../../shared/types.js";

interface TimezoneRow extends QueryResultRow {
  timezone: string;
}

interface TargetRow extends QueryResultRow {
  goal_type: GoalType;
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
}

interface AggregateRow extends QueryResultRow {
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
  meal_count: number;
}

interface RuleRow extends QueryResultRow {
  calorie_min_ratio: number;
  calorie_max_ratio: number;
  protein_min_ratio: number;
  extreme_low_ratio: number;
}

interface SummaryStatusRow extends QueryResultRow {
  summary_date: string | Date;
  status: "completed" | "incomplete" | "no_records";
}

export interface StreakSummary {
  date: string;
  status: "completed" | "incomplete" | "no_records";
}

export function calculateStreakMetrics(
  summaries: StreakSummary[],
  lastEligibleDate: string
): { current: number; best: number; lastCompletedDate: string | null } {
  let best = 0;
  let run = 0;
  let previous: DateTime | null = null;
  for (const summary of summaries) {
    const date = DateTime.fromISO(summary.date, { zone: "UTC" });
    if (
      summary.status === "completed" &&
      (!previous || Math.round(date.diff(previous, "days").days) === 1)
    ) {
      run += 1;
    } else {
      run = summary.status === "completed" ? 1 : 0;
    }
    best = Math.max(best, run);
    previous = date;
  }

  let current = 0;
  let expected = DateTime.fromISO(lastEligibleDate, { zone: "UTC" });
  for (const summary of [...summaries].reverse()) {
    const date = DateTime.fromISO(summary.date, { zone: "UTC" });
    if (Math.round(expected.diff(date, "days").days) !== 0) break;
    if (summary.status !== "completed") break;
    current += 1;
    expected = expected.minus({ days: 1 });
  }
  const lastCompletedDate =
    [...summaries].reverse().find((summary) => summary.status === "completed")?.date ?? null;
  return { current, best, lastCompletedDate };
}

export async function userTimezone(userId: string, connection?: PoolClient): Promise<string> {
  const result = await rows<TimezoneRow>(
    "SELECT timezone FROM user_profiles WHERE user_id = $1",
    [userId],
    connection
  );
  return result[0]?.timezone ?? "UTC";
}

async function targetForDate(
  userId: string,
  date: string,
  connection: PoolClient
): Promise<TargetRow> {
  const direct = await rows<TargetRow>(
    `SELECT goal_type, calories, protein_grams, carbohydrate_grams, fat_grams
       FROM daily_targets
      WHERE user_id = $1 AND target_date = $2`,
    [userId, date],
    connection
  );
  if (direct[0]) return direct[0];

  const historical = await rows<TargetRow>(
    `SELECT goal_type, calories, protein_grams, carbohydrate_grams, fat_grams
       FROM goal_history
      WHERE user_id = $1
        AND effective_from <= $2
        AND (effective_to IS NULL OR effective_to >= $2)
      ORDER BY effective_from DESC
      LIMIT 1`,
    [userId, date],
    connection
  );
  const target = historical[0] ?? (
    await rows<TargetRow>(
      `SELECT goal_type, calories, protein_grams, carbohydrate_grams, fat_grams
         FROM user_goals WHERE user_id = $1`,
      [userId],
      connection
    )
  )[0];
  if (!target) throw new Error("El usuario no tiene un objetivo configurado");
  await execute(
    `INSERT INTO daily_targets (
      id, user_id, target_date, goal_type, calories, protein_grams, carbohydrate_grams, fat_grams
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8
    ) ON CONFLICT (user_id, target_date) DO NOTHING`,
    [
      crypto.randomUUID(),
      userId,
      date,
      target.goal_type,
      target.calories,
      target.protein_grams,
      target.carbohydrate_grams,
      target.fat_grams
    ],
    connection
  );
  return target;
}

export async function recalculateDayWithConnection(
  userId: string,
  localDate: string,
  connection: PoolClient,
  forceEvaluation = false
): Promise<void> {
  const timezone = await userTimezone(userId, connection);
  const start = DateTime.fromISO(localDate, { zone: timezone }).startOf("day").toUTC();
  const end = start.plus({ days: 1 });
  const aggregate = (
    await rows<AggregateRow>(
      `SELECT
         COALESCE(SUM(total_calories), 0) AS calories,
         COALESCE(SUM(total_protein_grams), 0) AS protein_grams,
         COALESCE(SUM(total_carbohydrate_grams), 0) AS carbohydrate_grams,
         COALESCE(SUM(total_fat_grams), 0) AS fat_grams,
         COUNT(*) AS meal_count
       FROM meals
       WHERE user_id = $1 AND consumed_at >= $2 AND consumed_at < $3`,
      [userId, start.toJSDate(), end.toJSDate()],
      connection
    )
  )[0]!;
  const target = await targetForDate(userId, localDate, connection);
  const rule = (
    await rows<RuleRow>(
      `SELECT calorie_min_ratio, calorie_max_ratio, protein_min_ratio, extreme_low_ratio
       FROM compliance_rules WHERE goal_type = $1`,
      [target.goal_type],
      connection
    )
  )[0] ?? {
    calorie_min_ratio: env.DAILY_CALORIE_MIN_RATIO,
    calorie_max_ratio: env.DAILY_CALORIE_MAX_RATIO,
    protein_min_ratio: env.DAILY_PROTEIN_MIN_RATIO,
    extreme_low_ratio: 0.65
  };

  const today = DateTime.now().setZone(timezone).toISODate()!;
  const shouldEvaluate = forceEvaluation || localDate < today;
  let status: "pending" | "completed" | "incomplete" | "no_records" = "pending";
  if (shouldEvaluate && aggregate.meal_count === 0) status = "no_records";
  else if (shouldEvaluate) {
    const calorieRatio = aggregate.calories / target.calories;
    const proteinRatio = target.protein_grams > 0 ? aggregate.protein_grams / target.protein_grams : 1;
    const meets =
      calorieRatio >= Math.max(rule.calorie_min_ratio, rule.extreme_low_ratio) &&
      calorieRatio <= rule.calorie_max_ratio &&
      proteinRatio >= rule.protein_min_ratio;
    status = meets ? "completed" : "incomplete";
  }

  await execute(
    `INSERT INTO daily_summaries (
      id, user_id, summary_date, calories, protein_grams, carbohydrate_grams,
      fat_grams, meal_count, status, evaluated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10
    ) ON CONFLICT (user_id, summary_date) DO UPDATE SET
      calories = EXCLUDED.calories,
      protein_grams = EXCLUDED.protein_grams,
      carbohydrate_grams = EXCLUDED.carbohydrate_grams,
      fat_grams = EXCLUDED.fat_grams,
      meal_count = EXCLUDED.meal_count,
      status = EXCLUDED.status,
      evaluated_at = EXCLUDED.evaluated_at`,
    [
      crypto.randomUUID(),
      userId,
      localDate,
      aggregate.calories,
      aggregate.protein_grams,
      aggregate.carbohydrate_grams,
      aggregate.fat_grams,
      aggregate.meal_count,
      status,
      shouldEvaluate ? new Date() : null
    ],
    connection
  );
  await recalculateStreakWithConnection(userId, connection);
}

export async function recalculateStreakWithConnection(
  userId: string,
  connection: PoolClient
): Promise<void> {
  const [summaryRows, timezone] = await Promise.all([
    rows<SummaryStatusRow>(
      `SELECT summary_date, status
         FROM daily_summaries
        WHERE user_id = $1 AND status <> 'pending'
        ORDER BY summary_date ASC`,
      [userId],
      connection
    ),
    userTimezone(userId, connection)
  ]);
  const summaries: StreakSummary[] = summaryRows.map((summary) => ({
    date:
      summary.summary_date instanceof Date
        ? summary.summary_date.toISOString().slice(0, 10)
        : String(summary.summary_date).slice(0, 10),
    status: summary.status
  }));
  const yesterday = DateTime.now().setZone(timezone).minus({ days: 1 }).toISODate()!;
  const { current, best, lastCompletedDate } = calculateStreakMetrics(summaries, yesterday);

  await execute(
    `UPDATE streaks SET
      current_streak = $1,
      best_streak = GREATEST(best_streak, $2),
      last_completed_date = $3
    WHERE user_id = $4`,
    [current, best, lastCompletedDate, userId],
    connection
  );
}

export async function recalculateDay(
  userId: string,
  localDate: string,
  forceEvaluation = false
): Promise<void> {
  await inTransaction((connection) =>
    recalculateDayWithConnection(userId, localDate, connection, forceEvaluation)
  );
}

export function dateForInstant(instant: Date, timezone: string): string {
  return DateTime.fromJSDate(instant, { zone: "utc" }).setZone(timezone).toISODate()!;
}
