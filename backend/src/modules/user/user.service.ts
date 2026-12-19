import { recalculateDayWithConnection, userTimezone } from "../reports/daily.service.js";
import crypto from "node:crypto";
import type { QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { execute, inTransaction, rows } from "../../db/pool.js";
import { AppError, notFound } from "../../shared/app-error.js";
import type { ActivityLevel, BiologicalSex, GoalType } from "../../shared/types.js";
import { calculateNutrition, type NutritionRecommendation } from "./nutrition-calculator.js";
import type {
  Preferences,
  exerciseProfileSchema,
  updateGoalSchema,
  updateProfileSchema,
  weightSchema
} from "./user.schemas.js";
import type { z } from "zod";

interface ProfileRow extends QueryResultRow {
  preferences: Preferences;
  weight_updated_at: Date | null;
  user_id: string;
  email: string;
  name: string;
  birth_date: string | null;
  biological_sex: BiologicalSex;
  height_cm: number | null;
  current_weight_kg: number | null;
  target_weight_kg: number | null;
  activity_level: ActivityLevel;
  timezone: string;
  exercises: boolean;
  primary_exercise: string | null;
  strength_training: boolean;
  days_per_week: number;
  session_minutes: number;
  goal_type: GoalType;
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
  is_manual: boolean;
  effective_from: string;
  biometric_enabled: boolean;
}

export async function getProfileRow(userId: string): Promise<ProfileRow> {
  const result = await rows<ProfileRow>(
    `SELECT
       u.id AS user_id, u.email, EXISTS (SELECT 1 FROM workout_versions v WHERE v.user_id=u.id AND v.kind='plan') AS has_plan, p.preferences, p.weight_updated_at, p.name, to_char(p.birth_date, 'YYYY-MM-DD') AS birth_date, p.biological_sex,
       p.height_cm, p.current_weight_kg, p.target_weight_kg, p.activity_level, p.timezone,
       e.exercises, e.primary_exercise, e.strength_training, e.days_per_week, e.session_minutes,
       g.goal_type, g.calories, g.protein_grams, g.carbohydrate_grams, g.fat_grams,
       g.is_manual, g.effective_from, b.enabled AS biometric_enabled
     FROM users u
     JOIN user_profiles p ON p.user_id = u.id
     JOIN exercise_profiles e ON e.user_id = u.id
     JOIN user_goals g ON g.user_id = u.id
     JOIN biometric_preferences b ON b.user_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [userId]
  );
  if (!result[0]) throw notFound("Perfil no encontrado");
  return result[0];
}

const toIsoDate = (value: string | Date | null): string | null => {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
};

export function mapProfile(row: ProfileRow) {
  return {
    id: row.user_id,
    hasPlan: row.has_plan,
    preferences: row.preferences,
    weightUpdatedAt: row.weight_updated_at?.toISOString() ?? null,
    email: row.email,
    name: row.name,
    birthDate: toIsoDate(row.birth_date),
    biologicalSex: row.biological_sex,
    heightCm: row.height_cm,
    currentWeightKg: row.current_weight_kg,
    targetWeightKg: row.target_weight_kg,
    activityLevel: row.activity_level,
    timezone: row.timezone,
    exercise: {
      exercises: Boolean(row.exercises),
      primaryExercise: row.primary_exercise,
      strengthTraining: Boolean(row.strength_training),
      daysPerWeek: row.days_per_week,
      sessionMinutes: row.session_minutes
    },
    goal: {
      type: row.goal_type,
      visibleName: goalVisibleName(row.goal_type),
      calories: row.calories,
      proteinGrams: row.protein_grams,
      carbohydrateGrams: row.carbohydrate_grams,
      fatGrams: row.fat_grams,
      isManual: Boolean(row.is_manual),
      effectiveFrom: toIsoDate(row.effective_from)
    },
    biometricEnabled: Boolean(row.biometric_enabled)
  };
}

export async function getProfile(userId: string) {
  return mapProfile(await getProfileRow(userId));
}

type ProfileInput = z.infer<typeof updateProfileSchema>;

export async function updateProfile(userId: string, input: ProfileInput) {
  await inTransaction(async (connection) => {
    if (input.email !== undefined) {
      try {
        await execute(
          "UPDATE users SET email = $1 WHERE id = $2",
          [input.email, userId],
          connection
        );
      } catch (error) {
        if (typeof error === "object" && error && "code" in error && error.code === "23505") {
          throw new AppError(409, "EMAIL_ALREADY_EXISTS", "Ya existe una cuenta con ese correo");
        }
        throw error;
      }
    }

    const fields: string[] = [];
    const params: unknown[] = [];
    const mapping: Array<[keyof ProfileInput, string]> = [
      ["preferences", "preferences"],
      ["name", "name"],
      ["birthDate", "birth_date"],
      ["biologicalSex", "biological_sex"],
      ["heightCm", "height_cm"],
      ["currentWeightKg", "current_weight_kg"],
      ["targetWeightKg", "target_weight_kg"],
      ["activityLevel", "activity_level"],
      ["timezone", "timezone"]
    ];
    for (const [key, column] of mapping) {
      if (input[key] !== undefined) {
        params.push(input[key]);
        if (key === "currentWeightKg") fields.push("weight_updated_at = CASE WHEN current_weight_kg IS DISTINCT FROM $" + params.length + " THEN now() ELSE weight_updated_at END");
        fields.push(`${column} = $${params.length}`);
      }
    }
    if (fields.length) {
      await execute(
        `UPDATE user_profiles SET ${fields.join(", ")} WHERE user_id = $${params.length + 1}`,
        [...params, userId],
        connection
      );
      const zone = await userTimezone(userId,connection);
      await recalculateDayWithConnection(userId,DateTime.now().setZone(zone).toISODate()!,connection);
    }
  });
  return getProfile(userId);
}

type ExerciseInput = z.infer<typeof exerciseProfileSchema>;

export async function updateExerciseProfile(userId: string, input: ExerciseInput) {
  await inTransaction(async connection => {
    const result = await execute(
    `UPDATE exercise_profiles SET
      exercises = $1,
      primary_exercise = $2,
      strength_training = $3,
      days_per_week = $4,
      session_minutes = $5
    WHERE user_id = $6 AND NOT EXISTS (SELECT 1 FROM workout_versions WHERE user_id=$6 AND kind='plan')`,
    [
      input.exercises,
      input.primaryExercise,
      input.strengthTraining,
      input.daysPerWeek,
      input.sessionMinutes,
      userId
    ],connection
    );
    if (result.rowCount) {
      const zone=await userTimezone(userId,connection);
      await recalculateDayWithConnection(userId,DateTime.now().setZone(zone).toISODate()!,connection);
    }
  });
  return getProfile(userId);
}

function recommendationFrom(row: ProfileRow, goalType: GoalType): NutritionRecommendation {
  if (!row.birth_date || !row.height_cm || !row.current_weight_kg) {
    throw new AppError(
      422,
      "PROFILE_INCOMPLETE",
      "Completá fecha de nacimiento, altura, peso y sexo biológico para obtener una recomendación"
    );
  }
  try {
    return calculateNutrition({
      birthDate: toIsoDate(row.birth_date)!,
      biologicalSex: row.biological_sex,
      heightCm: row.height_cm,
      weightKg: row.current_weight_kg,
      activityLevel: row.activity_level,
      exercises: Boolean(row.exercises),
      strengthTraining: Boolean(row.strength_training),
      daysPerWeek: row.days_per_week,
      sessionMinutes: row.session_minutes,
      today: DateTime.now().setZone(row.timezone).toISODate()!,
      surplusPercent: row.preferences.surplusPercent ?? 5,
      preserveMuscle: row.preferences.preserveMuscle ?? false,
      professionalReview: row.preferences.professionalReview ?? false,
      goalType
    });
  } catch (error) {
    throw new AppError(
      422,
      "CALCULATION_DATA_INVALID",
      error instanceof Error ? error.message : "No se pudo calcular la recomendación"
    );
  }
}

export async function previewGoal(userId: string, goalType: GoalType) {
  return recommendationFrom(await getProfileRow(userId), goalType);
}

type GoalInput = z.infer<typeof updateGoalSchema>;

export async function updateGoal(userId: string, input: GoalInput) {
  const profile = await getProfileRow(userId);
  const today = DateTime.now().setZone(profile.timezone).toISODate()!;
  const recommendation = input.useRecommendation ? recommendationFrom(profile, input.goalType) : null;
  const values = recommendation ?? {
    calories: input.calories!,
    proteinGrams: input.proteinGrams!,
    carbohydrateGrams: input.carbohydrateGrams!,
    fatGrams: input.fatGrams!,
    estimatedSurplusCalories: 0,
    estimatedDeficitCalories: 0,
    estimatedWeeklyChangeKg: 0,
    maintenanceCalories: input.calories!,
    disclaimer: "Valores configurados manualmente por el usuario."
  };
  const historyId = crypto.randomUUID();
  const dailyTargetId = crypto.randomUUID();

  await inTransaction(async (connection) => {
    await rows("SELECT user_id FROM user_profiles WHERE user_id=$1 FOR UPDATE",[userId],connection);
    await execute(
      `UPDATE goal_history
          SET effective_to = ($1::date - INTERVAL '1 day')::date
        WHERE user_id = $2 AND effective_to IS NULL AND effective_from < $1`,
      [today, userId],
      connection
    );
    await execute(
      `UPDATE goal_history SET effective_to = effective_from
        WHERE user_id = $1 AND effective_from = $2 AND effective_to IS NULL`,
      [userId, today],
      connection
    );
    await execute(
      `INSERT INTO goal_history (
        id, user_id, goal_type, calories, protein_grams, carbohydrate_grams, fat_grams,
        estimated_deficit_calories, estimated_weekly_change_kg, is_manual, effective_from, estimated_surplus_calories
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12
      )`,
      [
        historyId,
        userId,
        input.goalType,
        values.calories,
        values.proteinGrams,
        values.carbohydrateGrams,
        values.fatGrams,
        values.estimatedDeficitCalories,
        values.estimatedWeeklyChangeKg,
        !input.useRecommendation,
        today,
        values.estimatedSurplusCalories
      ],
      connection
    );
    await execute(
      `UPDATE user_goals SET
        goal_type = $1,
        calories = $2,
        protein_grams = $3,
        carbohydrate_grams = $4,
        fat_grams = $5,
        is_manual = $6,
        effective_from = $7
      WHERE user_id = $8`,
      [
        input.goalType,
        values.calories,
        values.proteinGrams,
        values.carbohydrateGrams,
        values.fatGrams,
        !input.useRecommendation,
        today,
        userId
      ],
      connection
    );
    await execute(
      `INSERT INTO daily_targets (
        id, user_id, target_date, goal_type, calories, protein_grams, carbohydrate_grams, fat_grams
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8
      ) ON CONFLICT (user_id, target_date) DO UPDATE SET
        goal_type = EXCLUDED.goal_type,
        calories = EXCLUDED.calories,
        protein_grams = EXCLUDED.protein_grams,
        carbohydrate_grams = EXCLUDED.carbohydrate_grams,
        fat_grams = EXCLUDED.fat_grams`,
      [
        dailyTargetId,
        userId,
        today,
        input.goalType,
        values.calories,
        values.proteinGrams,
        values.carbohydrateGrams,
        values.fatGrams
      ],
      connection
    );
    await recalculateDayWithConnection(userId,today,connection);
  });

  return {
    profile: await getProfile(userId),
    recommendation: values
  };
}

type WeightInput = z.infer<typeof weightSchema>;

export async function addWeight(userId: string, input: WeightInput) {
  const id = crypto.randomUUID();
  await inTransaction(async (connection) => {
    await execute(
      `INSERT INTO weight_records (id, user_id, weight_kg, recorded_at)
       VALUES ($1, $2, $3, $4)`,
      [id, userId, input.weightKg, new Date(input.recordedAt)],
      connection
    );
    await execute(
      "UPDATE user_profiles SET current_weight_kg = $1, weight_updated_at = $3 WHERE user_id = $2 AND (weight_updated_at IS NULL OR weight_updated_at <= $3)",
      [input.weightKg, userId, new Date(input.recordedAt)],
      connection
    );
    const zone = await userTimezone(userId,connection);
    await recalculateDayWithConnection(userId,DateTime.now().setZone(zone).toISODate()!,connection);
  });
  return { id, weightKg: input.weightKg, recordedAt: input.recordedAt };
}

interface WeightRow extends QueryResultRow {
  id: string;
  weight_kg: number;
  recorded_at: Date;
}

export async function getWeightHistory(userId: string, limit = 100, offset = 0) {
  const result = await rows<WeightRow>(
    `SELECT id, weight_kg, recorded_at
      FROM weight_records
      WHERE user_id = $1
      ORDER BY recorded_at DESC
      LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );
  return result.map((row) => ({
    id: row.id,
    weightKg: row.weight_kg,
    recordedAt: row.recorded_at.toISOString()
  }));
}

export function goalVisibleName(goal: GoalType): string {
  return {
    definition: "Definición",
    maintain_weight: "Mantener peso",
    gradual_loss: "Bajar gradualmente",
    muscle_gain: "Volumen muscular"
  }[goal];
}
