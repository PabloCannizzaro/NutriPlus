import { balanceNote, mealContext } from "./meal-context.js";
import crypto from "node:crypto";
import type { PoolClient, QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { env } from "../../config/env.js";
import { execute, inTransaction, rows } from "../../db/pool.js";
import { getNutritionAi } from "../../integrations/ai/nutrition-ai.js";
import { AppError, notFound } from "../../shared/app-error.js";
import type { MealItemInput, MealType, NutritionTotals } from "../../shared/types.js";
import { removeTemporaryImage, saveTemporaryImage } from "../../storage/images.js";
import { dateForInstant, recalculateDayWithConnection, userTimezone } from "../reports/daily.service.js";
import type {
  analyzeMealSchema,
  createMealSchema,
  confirmDraftSchema,
  mealListQuerySchema,
  updateDraftSchema,
  updateMealSchema
} from "./meals.schemas.js";
import type { z } from "zod";

interface DraftRow extends QueryResultRow {
  id: string;
  user_id: string;
  meal_name: string;
  context_text: string | null;
  meal_type: MealType;
  image_path: string | null;
  needs_clarification: boolean;
  questions: unknown;
  warnings: unknown;
  analyzed_at: Date;
  expires_at: Date;
}

interface DraftItemRow extends QueryResultRow {
  id: string;
  draft_id: string;
  name: string;
  estimated_grams: number;
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
  cooking_method: string;
  confidence: number;
  sort_order: number;
}

interface MealRow extends QueryResultRow {
  id: string;
  user_id: string;
  meal_name: string;
  meal_type: MealType;
  consumed_at: Date;
  total_calories: number;
  total_protein_grams: number;
  total_carbohydrate_grams: number;
  total_fat_grams: number;
  created_at: Date;
  updated_at: Date;
}

interface MealItemRow extends QueryResultRow {
  id: string;
  meal_id: string;
  name: string;
  grams: number;
  calories: number;
  protein_grams: number;
  carbohydrate_grams: number;
  fat_grams: number;
  cooking_method: string;
  sort_order: number;
}

function jsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapDraft(row: DraftRow, itemRows: DraftItemRow[]) {
  const items = itemRows.map((item) => ({
    id: item.id,
    name: item.name,
    grams: item.estimated_grams,
    calories: item.calories,
    proteinGrams: item.protein_grams,
    carbohydrateGrams: item.carbohydrate_grams,
    fatGrams: item.fat_grams,
    cookingMethod: item.cooking_method,
    confidence: item.confidence
  }));
  return {
    id: row.id,
    mealName: row.meal_name,
    contextText: row.context_text,
    mealType: row.meal_type,
    needsClarification: Boolean(row.needs_clarification),
    questions: jsonArray(row.questions),
    warnings: jsonArray(row.warnings),
    analyzedAt: row.analyzed_at.toISOString(),
    expiresAt: row.expires_at.toISOString(),
    items,
    totals: totalsOf(items)
  };
}

function mapMeal(row: MealRow, itemRows?: MealItemRow[]) {
  return {
    imageId: row.image_id ?? null,
    id: row.id,
    mealName: row.meal_name,
    mealType: row.meal_type,
    consumedAt: row.consumed_at.toISOString(),
    totals: {
      calories: row.total_calories,
      proteinGrams: row.total_protein_grams,
      carbohydrateGrams: row.total_carbohydrate_grams,
      fatGrams: row.total_fat_grams
    },
    ...(itemRows
      ? {
          items: itemRows.map((item) => ({
            id: item.id,
            name: item.name,
            grams: item.grams,
            calories: item.calories,
            proteinGrams: item.protein_grams,
            carbohydrateGrams: item.carbohydrate_grams,
            fatGrams: item.fat_grams,
            cookingMethod: item.cooking_method
          }))
        }
      : {}),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

export function totalsOf(items: Array<Pick<MealItemInput, keyof NutritionTotals>>): NutritionTotals {
  return items.reduce(
    (total, item) => ({
      calories: total.calories + item.calories,
      proteinGrams: total.proteinGrams + item.proteinGrams,
      carbohydrateGrams: total.carbohydrateGrams + item.carbohydrateGrams,
      fatGrams: total.fatGrams + item.fatGrams
    }),
    { calories: 0, proteinGrams: 0, carbohydrateGrams: 0, fatGrams: 0 }
  );
}

type AnalyzeInput = z.infer<typeof analyzeMealSchema>;

export async function analyzeMeal(
  userId: string,
  image: Buffer,
  input: AnalyzeInput
) {
  const temporary = await saveTemporaryImage(image);
  try {
    const context = await mealContext(userId);
    const analysis = await getNutritionAi().analyzeMeal(
      image,
      temporary.mimeType,
      input.contextText,
      context
    );
    const warnings = [...analysis.warnings];
    if (context) warnings.push(balanceNote(context, totalsOf(analysis.foods)));
    const draftId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + env.IMAGE_RETENTION_MINUTES * 60_000);
    await inTransaction(async (connection) => {
      await execute(
        `INSERT INTO meal_drafts (
          id, user_id, meal_name, context_text, meal_type, image_path,
          needs_clarification, questions, warnings, expires_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8::jsonb, $9::jsonb, $10
        )`,
        [
          draftId,
          userId,
          analysis.mealName,
          input.contextText || null,
          input.mealType,
          temporary.path,
          analysis.needsClarification,
          JSON.stringify(analysis.questions),
          JSON.stringify(warnings),
          expiresAt
        ],
        connection
      );
      for (const [index, item] of analysis.foods.entries()) {
        await execute(
          `INSERT INTO meal_draft_items (
            id, draft_id, name, estimated_grams, calories, protein_grams,
            carbohydrate_grams, fat_grams, cooking_method, confidence, sort_order
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10, $11
          )`,
          [
            crypto.randomUUID(),
            draftId,
            item.name,
            item.estimatedGrams,
            item.calories,
            item.proteinGrams,
            item.carbohydrateGrams,
            item.fatGrams,
            item.cookingMethod,
            item.confidence,
            index
          ],
          connection
        );
      }
    });
    return getDraft(userId, draftId);
  } catch (error) {
    await removeTemporaryImage(temporary.path);
    throw error;
  }
}

async function draftRows(
  userId: string,
  draftId: string,
  connection?: PoolClient,
  forUpdate = false
): Promise<{ draft: DraftRow; items: DraftItemRow[] }> {
  const drafts = await rows<DraftRow>(
    `SELECT * FROM meal_drafts
      WHERE id = $1 AND user_id = $2
        AND expires_at > CURRENT_TIMESTAMP
      LIMIT 1${forUpdate ? " FOR UPDATE" : ""}`,
    [draftId, userId],
    connection
  );
  if (!drafts[0]) throw notFound("El borrador fue eliminado o venció");
  const items = await rows<DraftItemRow>(
    `SELECT * FROM meal_draft_items WHERE draft_id = $1 ORDER BY sort_order`,
    [draftId],
    connection
  );
  return { draft: drafts[0], items };
}

export async function getDraft(userId: string, draftId: string) {
  const { draft, items } = await draftRows(userId, draftId);
  return mapDraft(draft, items);
}

type DraftUpdate = z.infer<typeof updateDraftSchema>;

export async function updateDraft(userId: string, draftId: string, input: DraftUpdate) {
  await inTransaction(async (connection) => {
    await draftRows(userId, draftId, connection, true);
    await execute(
      "UPDATE meal_drafts SET meal_name = $1, meal_type = $2 WHERE id = $3",
      [input.mealName, input.mealType, draftId],
      connection
    );
    await execute("DELETE FROM meal_draft_items WHERE draft_id = $1", [draftId], connection);
    for (const [index, item] of input.items.entries()) {
      await execute(
        `INSERT INTO meal_draft_items (
          id, draft_id, name, estimated_grams, calories, protein_grams,
          carbohydrate_grams, fat_grams, cooking_method, confidence, sort_order
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11
        )`,
        [
          crypto.randomUUID(),
          draftId,
          item.name,
          item.grams,
          item.calories,
          item.proteinGrams,
          item.carbohydrateGrams,
          item.fatGrams,
          item.cookingMethod,
          item.confidence ?? 1,
          index
        ],
        connection
      );
    }
  });
  return getDraft(userId, draftId);
}

export async function discardDraft(userId: string, draftId: string): Promise<void> {
  const { draft } = await draftRows(userId, draftId);
  await execute("DELETE FROM meal_drafts WHERE id = $1 AND user_id = $2", [draftId, userId]);
  await removeTemporaryImage(draft.image_path);
}

type ConfirmInput = z.infer<typeof confirmDraftSchema>;

export async function confirmDraft(userId: string, draftId: string, input: ConfirmInput) {
  let imagePath: string | null = null;
  let mealId = crypto.randomUUID();
  const consumedAt = new Date(input.consumedAt);
  await inTransaction(async (connection) => {
    await rows("SELECT id FROM users WHERE id=$1 FOR UPDATE",[userId],connection);
    const [saved] = await rows("SELECT id FROM meals WHERE user_id=$1 AND source_draft_id=$2",[userId,draftId],connection);
    if (saved) { mealId = saved.id; return; }
    const { draft, items } = await draftRows(userId, draftId, connection, true);
    if (!items.length) throw new AppError(422, "EMPTY_DRAFT", "El borrador no tiene alimentos");
    imagePath = draft.image_path;
    const totals = totalsOf(
      items.map((item) => ({
        calories: item.calories,
        proteinGrams: item.protein_grams,
        carbohydrateGrams: item.carbohydrate_grams,
        fatGrams: item.fat_grams
      }))
    );
    await execute(
      `INSERT INTO meals (
        id, user_id, meal_name, meal_type, consumed_at, total_calories,
        total_protein_grams, total_carbohydrate_grams, total_fat_grams
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9
      )`,
      [
        mealId,
        userId,
        draft.meal_name,
        input.mealType ?? draft.meal_type,
        consumedAt,
        totals.calories,
        totals.proteinGrams,
        totals.carbohydrateGrams,
        totals.fatGrams
      ],
      connection
    );
    for (const item of items) {
      await execute(
        `INSERT INTO meal_items (
          id, meal_id, name, grams, calories, protein_grams,
          carbohydrate_grams, fat_grams, cooking_method, sort_order
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10
        )`,
        [
          crypto.randomUUID(),
          mealId,
          item.name,
          item.estimated_grams,
          item.calories,
          item.protein_grams,
          item.carbohydrate_grams,
          item.fat_grams,
          item.cooking_method,
          item.sort_order
        ],
        connection
      );
    }
    await execute("UPDATE meals SET source_draft_id=$1 WHERE id=$2",[draftId,mealId],connection);
    // A previous upload may have completed after Android lost the response.
    // Only promote the exact receipt confirmed by the user. Remaining draft
    // images follow the existing cascade and cleanup queue.
    if (input.imageId) {
      const linked = await rows(
        "UPDATE meal_images SET meal_id=$1,draft_id=NULL,updated_at=now() WHERE draft_id=$2 AND user_id=$3 AND id=$4 AND status='ready' RETURNING id",
        [mealId, draftId, userId, input.imageId], connection
      );
      if (!linked.length) {
        throw new AppError(409, "PHOTO_PENDING", "Volvé a intentar la subida de la foto.");
      }
    }
    await execute("DELETE FROM meal_drafts WHERE id = $1", [draftId], connection);
    const timezone = await userTimezone(userId, connection);
    await recalculateDayWithConnection(
      userId,
      dateForInstant(consumedAt, timezone),
      connection
    );
  });
  await removeTemporaryImage(imagePath);
  return getMeal(userId, mealId);
}

export async function getMeal(userId: string, mealId: string) {
  const result = await rows<MealRow>(
    "SELECT m.*, i.id AS image_id FROM meals m LEFT JOIN meal_images i ON i.meal_id=m.id AND i.user_id=m.user_id AND i.status='ready' WHERE m.id=$1 AND m.user_id=$2 LIMIT 1",
    [mealId, userId]
  );
  if (!result[0]) throw notFound("Comida no encontrada");
  const items = await rows<MealItemRow>(
    "SELECT * FROM meal_items WHERE meal_id = $1 ORDER BY sort_order",
    [mealId]
  );
  return mapMeal(result[0], items);
}

type MealListQuery = z.infer<typeof mealListQuerySchema>;

export async function listMeals(userId: string, query: MealListQuery) {
  const conditions = ["user_id = $1"];
  const params: unknown[] = [userId];
  if (query.from) {
    params.push(new Date(query.from));
    conditions.push(`consumed_at >= $${params.length}`);
  }
  if (query.to) {
    params.push(new Date(query.to));
    conditions.push(`consumed_at < $${params.length}`);
  }
  params.push(query.limit);
  const limitPlaceholder = `$${params.length}`;
  params.push(query.offset);
  const offsetPlaceholder = `$${params.length}`;
  const result = await rows<MealRow>(
    `SELECT meals.*, (SELECT i.id FROM meal_images i WHERE i.user_id=meals.user_id AND i.meal_id=meals.id AND i.status='ready') AS image_id FROM meals
      WHERE ${conditions.join(" AND ")}
      ORDER BY consumed_at DESC, id DESC
      LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
    params
  );
  return result.map((meal) => mapMeal(meal));
}

type MealUpdate = z.infer<typeof updateMealSchema>;

async function insertMealItems(connection: PoolClient, mealId: string, input: MealUpdate) {
  for (const [index, item] of input.items.entries()) {
    await execute(
      `INSERT INTO meal_items (
        id, meal_id, name, grams, calories, protein_grams,
        carbohydrate_grams, fat_grams, cooking_method, sort_order
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10
      )`,
      [
        crypto.randomUUID(),
        mealId,
        item.name,
        item.grams,
        item.calories,
        item.proteinGrams,
        item.carbohydrateGrams,
        item.fatGrams,
        item.cookingMethod,
        index
      ],
      connection
    );
  }
}

export async function createMeal(userId: string, input: z.infer<typeof createMealSchema>) {
  const mealId = input.requestId ?? crypto.randomUUID();
  const consumedAt = new Date(input.consumedAt);
  const totals = totalsOf(input.items);
  const created = await inTransaction(async (connection) => {
    const inserted = await execute(
      `INSERT INTO meals (
        id, user_id, meal_name, meal_type, consumed_at, total_calories,
        total_protein_grams, total_carbohydrate_grams, total_fat_grams
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9
      ) ON CONFLICT (id) DO NOTHING`,
      [
        mealId,
        userId,
        input.mealName,
        input.mealType,
        consumedAt,
        totals.calories,
        totals.proteinGrams,
        totals.carbohydrateGrams,
        totals.fatGrams
      ],
      connection
    );
    if (!inserted.rowCount) return false;
    await insertMealItems(connection, mealId, input);
    const timezone = await userTimezone(userId, connection);
    await recalculateDayWithConnection(userId, dateForInstant(consumedAt, timezone), connection);
    return true;
  });
  // Always read through the owner-filtered method, including when a response was lost.
  const meal = await getMeal(userId, mealId);
  if (!created) {
    const same = meal.mealName === input.mealName && meal.mealType === input.mealType &&
      meal.consumedAt === consumedAt.toISOString() && meal.items?.length === input.items.length &&
      meal.items.every((saved, index) => {
        const item = input.items[index]!;
        const numbers = ["grams","calories","proteinGrams","carbohydrateGrams","fatGrams"] as const;
        return saved.name === item.name && saved.cookingMethod === item.cookingMethod &&
          numbers.every(key => Math.abs(saved[key] - item[key]) <= 0.00500001);
      });
    if (!same) throw new AppError(409,"MEAL_ALREADY_SAVED",
      "La comida ya se guardó con otros datos. Abrila desde el diario para editarla.");
  }
  return meal;
}

export async function updateMeal(userId: string, mealId: string, input: MealUpdate) {
  await inTransaction(async (connection) => {
    const current = await rows<MealRow>(
      "SELECT * FROM meals WHERE id = $1 AND user_id = $2 LIMIT 1 FOR UPDATE",
      [mealId, userId],
      connection
    );
    if (!current[0]) throw notFound("Comida no encontrada");
    const totals = totalsOf(input.items);
    const newConsumedAt = new Date(input.consumedAt);
    await execute(
      `UPDATE meals SET
        meal_name = $1, meal_type = $2, consumed_at = $3,
        total_calories = $4, total_protein_grams = $5,
        total_carbohydrate_grams = $6, total_fat_grams = $7
      WHERE id = $8 AND user_id = $9`,
      [
        input.mealName,
        input.mealType,
        newConsumedAt,
        totals.calories,
        totals.proteinGrams,
        totals.carbohydrateGrams,
        totals.fatGrams,
        mealId,
        userId
      ],
      connection
    );
    await execute("DELETE FROM meal_items WHERE meal_id = $1", [mealId], connection);
    await insertMealItems(connection, mealId, input);
    const timezone = await userTimezone(userId, connection);
    const oldDate = dateForInstant(current[0].consumed_at, timezone);
    const newDate = dateForInstant(newConsumedAt, timezone);
    await recalculateDayWithConnection(userId, oldDate, connection);
    if (newDate !== oldDate) await recalculateDayWithConnection(userId, newDate, connection);
  });
  return getMeal(userId, mealId);
}

export async function deleteMeal(userId: string, mealId: string): Promise<void> {
  await inTransaction(async (connection) => {
    const current = await rows<MealRow>(
      "SELECT * FROM meals WHERE id = $1 AND user_id = $2 LIMIT 1 FOR UPDATE",
      [mealId, userId],
      connection
    );
    if (!current[0]) throw notFound("Comida no encontrada");
    await execute(
      "DELETE FROM meals WHERE id = $1 AND user_id = $2",
      [mealId, userId],
      connection
    );
    const timezone = await userTimezone(userId, connection);
    await recalculateDayWithConnection(
      userId,
      dateForInstant(current[0].consumed_at, timezone),
      connection
    );
  });
}

interface ExpiredDraftRow extends QueryResultRow {
  id: string;
  image_path: string | null;
}

export async function cleanupExpiredDrafts(): Promise<number> {
  const expired = await rows<ExpiredDraftRow>(
    "SELECT id, image_path FROM meal_drafts WHERE expires_at < CURRENT_TIMESTAMP"
  );
  for (const draft of expired) {
    await execute("DELETE FROM meal_drafts WHERE id = $1", [draft.id]);
    await removeTemporaryImage(draft.image_path);
  }
  return expired.length;
}

export function localDateRange(date: string, timezone: string): { start: Date; end: Date } {
  const start = DateTime.fromISO(date, { zone: timezone }).startOf("day");
  return { start: start.toJSDate(), end: start.plus({ days: 1 }).toJSDate() };
}
