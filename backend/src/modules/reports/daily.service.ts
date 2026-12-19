import { personalize } from "../workouts/target.js";
import crypto from "node:crypto";
import type { PoolClient, QueryResultRow } from "pg";
import { DateTime } from "luxon";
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

// La columna heredada solo admite pending/no_records como valores neutrales.
export function recordStatus(mealCount: number) {
  return mealCount > 0 ? "recorded" : "no_records";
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
): Promise<TargetRow | undefined> {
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
      ORDER BY effective_from DESC, effective_to DESC NULLS FIRST, created_at DESC
      LIMIT 1`,
    [userId, date],
    connection
  );
  const target = historical[0] ?? (
    await rows<TargetRow>(
      `SELECT goal_type, calories, protein_grams, carbohydrate_grams, fat_grams
         FROM user_goals WHERE user_id = $1 AND effective_from <= $2`,
      [userId,date],
      connection
    )
  )[0];
  if (!target) return;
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
  connection: PoolClient
): Promise<void> {
  const timezone = await userTimezone(userId, connection);
  const start = DateTime.fromISO(localDate, { zone: timezone }).startOf("day");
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
  await targetForDate(userId, localDate, connection);
  await personalize(userId, localDate, timezone, connection);
  const status = aggregate.meal_count > 0 ? "pending" : "no_records";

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
      status = CASE WHEN daily_summaries.evaluated_at IS NULL THEN EXCLUDED.status ELSE daily_summaries.status END`,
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
      null
    ],
    connection
  );
}

export async function recalculateDay(
  userId: string,
  localDate: string
): Promise<void> {
  await inTransaction((connection) =>
    recalculateDayWithConnection(userId, localDate, connection)
  );
}

export function dateForInstant(instant: Date, timezone: string): string {
  return DateTime.fromJSDate(instant, { zone: "utc" }).setZone(timezone).toISODate()!;
}
