import { GeminiNutritionAi } from "./gemini-nutrition-ai.js";
import type { MealAnalysis } from "../../modules/meals/meal-analysis.schema.js";

import type { GoalType, NutritionTotals } from "../../shared/types.js";

export interface MealContext {
  goal: GoalType;
  remaining: NutritionTotals;
}

export interface NutritionContext {
  userId: string;
  goal: string;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: string;
  primaryExercise: string | null;
  strengthTraining: boolean;
  daysPerWeek: number;
  facts?: string;
  remaining?: {
    calories: number;
    proteinGrams: number;
    carbohydrateGrams: number;
    fatGrams: number;
  };
}

export interface NutritionAi {
  analyzeMeal(
    image: Buffer,
    mimeType: string,
    contextText: string,
    context?: MealContext
  ): Promise<MealAnalysis>;
  consult(
    message: string,
    image: { data: Buffer; mimeType: string } | null,
    context: NutritionContext
  ): Promise<string>;
}

let nutritionAi: NutritionAi = new GeminiNutritionAi();

export function getNutritionAi(): NutritionAi {
  return nutritionAi;
}

export function setNutritionAiForTests(value: NutritionAi): void {
  nutritionAi = value;
}

export function resetNutritionAiForTests(): void {
  nutritionAi = new GeminiNutritionAi();
}
