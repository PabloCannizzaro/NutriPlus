import { DateTime } from "luxon";
import type { ActivityLevel, BiologicalSex, GoalType } from "../../shared/types.js";

export interface NutritionCalculationInput {
  birthDate: string;
  biologicalSex: BiologicalSex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  exercises: boolean;
  strengthTraining: boolean;
  daysPerWeek: number;
  sessionMinutes: number;
  goalType: GoalType;
  today?: string;
}

export interface NutritionRecommendation {
  calories: number;
  proteinGrams: number;
  carbohydrateGrams: number;
  fatGrams: number;
  maintenanceCalories: number;
  estimatedDeficitCalories: number;
  estimatedWeeklyChangeKg: number;
  disclaimer: string;
}

const activityFactors: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  high: 1.725,
  very_high: 1.9
};

const deficitRatios: Record<GoalType, number> = {
  definition: 0.18,
  maintain_weight: 0,
  gradual_loss: 0.1
};

export function calculateNutrition(input: NutritionCalculationInput): NutritionRecommendation {
  const today = DateTime.fromISO(input.today ?? DateTime.utc().toISODate()!);
  const birthDate = DateTime.fromISO(input.birthDate);
  const age = Math.floor(today.diff(birthDate, "years").years);
  if (!birthDate.isValid || age < 14 || age > 100) {
    throw new Error("La fecha de nacimiento debe corresponder a una edad entre 14 y 100 años");
  }
  if (input.biologicalSex === "unspecified") {
    throw new Error("El sexo biológico es necesario únicamente para calcular esta estimación energética");
  }

  const sexConstant = input.biologicalSex === "male" ? 5 : -161;
  const basalMetabolicRate = 10 * input.weightKg + 6.25 * input.heightCm - 5 * age + sexConstant;
  const exerciseAdjustment =
    input.exercises && input.daysPerWeek > 0
      ? Math.min(0.08, input.daysPerWeek * Math.min(input.sessionMinutes, 180) * 0.00006)
      : 0;
  const strengthAdjustment = input.strengthTraining ? 0.02 : 0;
  const maintenance = Math.round(basalMetabolicRate * (activityFactors[input.activityLevel] + exerciseAdjustment + strengthAdjustment));
  const proposedDeficit = Math.round(maintenance * deficitRatios[input.goalType]);
  const minimumCalories = input.biologicalSex === "male" ? 1_500 : 1_200;
  const calories = Math.max(minimumCalories, maintenance - proposedDeficit);
  const actualDeficit = Math.max(0, maintenance - calories);

  const proteinPerKg = input.goalType === "definition" ? 2 : input.strengthTraining ? 1.8 : 1.6;
  const protein = Math.round(input.weightKg * proteinPerKg);
  const fat = Math.round(Math.max(input.weightKg * 0.7, (calories * 0.25) / 9));
  const carbohydrate = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));

  return {
    calories,
    proteinGrams: protein,
    carbohydrateGrams: carbohydrate,
    fatGrams: fat,
    maintenanceCalories: maintenance,
    estimatedDeficitCalories: actualDeficit,
    estimatedWeeklyChangeKg: Number(((actualDeficit * 7) / 7_700).toFixed(3)),
    disclaimer: "Estimación orientativa. No reemplaza una evaluación médica o nutricional profesional."
  };
}

