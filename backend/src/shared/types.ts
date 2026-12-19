import type { Request } from "express";

export type GoalType = "definition" | "maintain_weight" | "gradual_loss" | "muscle_gain";
export type BiologicalSex = "female" | "male" | "unspecified";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "high" | "very_high";
export type MealType = "breakfast" | "lunch" | "snack" | "dinner" | "other";

export interface AuthenticatedRequest extends Request {
  auth: {
    userId: string;
    sessionId: string;
  };
}

export interface NutritionTotals {
  calories: number;
  proteinGrams: number;
  carbohydrateGrams: number;
  fatGrams: number;
}

export interface MealItemInput extends NutritionTotals {
  id?: string;
  name: string;
  grams: number;
  cookingMethod: string;
  confidence?: number;
}
