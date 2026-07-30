import { z } from "zod";
import { AppError } from "../../shared/app-error.js";

export const analyzedFoodSchema = z
  .object({
    name: z.string().trim().min(1).max(180),
    estimatedGrams: z.number().min(0).max(20_000),
    calories: z.number().min(0).max(100_000),
    proteinGrams: z.number().min(0).max(10_000),
    carbohydrateGrams: z.number().min(0).max(10_000),
    fatGrams: z.number().min(0).max(10_000),
    cookingMethod: z.string().trim().min(1).max(120),
    confidence: z.number().min(0).max(1)
  })
  .strict();

export const mealAnalysisSchema = z
  .object({
    mealName: z.string().trim().min(1).max(180),
    foods: z.array(analyzedFoodSchema).min(1).max(50),
    totals: z
      .object({
        calories: z.number().min(0).max(100_000),
        proteinGrams: z.number().min(0).max(10_000),
        carbohydrateGrams: z.number().min(0).max(10_000),
        fatGrams: z.number().min(0).max(10_000)
      })
      .strict(),
    needsClarification: z.boolean(),
    questions: z.array(z.string().trim().min(1).max(300)).max(10),
    warnings: z.array(z.string().trim().min(1).max(500)).max(20)
  })
  .strict();

export type MealAnalysis = z.infer<typeof mealAnalysisSchema>;

function closeEnough(expected: number, actual: number, absoluteTolerance: number): boolean {
  return Math.abs(expected - actual) <= Math.max(absoluteTolerance, expected * 0.05);
}

export function validateMealAnalysis(value: unknown): MealAnalysis {
  const parsed = mealAnalysisSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(
      502,
      "INVALID_AI_RESPONSE",
      "La respuesta del análisis no tiene el formato esperado",
      parsed.error.flatten()
    );
  }
  const sum = parsed.data.foods.reduce(
    (total, food) => ({
      calories: total.calories + food.calories,
      proteinGrams: total.proteinGrams + food.proteinGrams,
      carbohydrateGrams: total.carbohydrateGrams + food.carbohydrateGrams,
      fatGrams: total.fatGrams + food.fatGrams
    }),
    { calories: 0, proteinGrams: 0, carbohydrateGrams: 0, fatGrams: 0 }
  );
  const totals = parsed.data.totals;
  if (
    !closeEnough(sum.calories, totals.calories, 10) ||
    !closeEnough(sum.proteinGrams, totals.proteinGrams, 2) ||
    !closeEnough(sum.carbohydrateGrams, totals.carbohydrateGrams, 2) ||
    !closeEnough(sum.fatGrams, totals.fatGrams, 2)
  ) {
    throw new AppError(
      502,
      "INCONSISTENT_AI_TOTALS",
      "Los totales del análisis no coinciden con los alimentos detectados"
    );
  }
  return parsed.data;
}

