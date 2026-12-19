import { DateTime } from "luxon";
import type { ActivityLevel, BiologicalSex, GoalType } from "../../shared/types.js";

export interface NutritionCalculationInput {
  birthDate?: string;
  ageAtDate?: number;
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
  surplusPercent?: number;
  activityCalories?: number;
  preserveMuscle?: boolean;
  professionalReview?: boolean;
}

export interface NutritionRecommendation {
  calories: number;
  proteinGrams: number;
  carbohydrateGrams: number;
  fatGrams: number;
  maintenanceCalories: number;
  estimatedDeficitCalories: number;
  estimatedSurplusCalories: number;
  restingCalories: number;
  activityCredit: number;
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
  gradual_loss: 0.1,
  muscle_gain: 0
};

export function calculateNutrition(input: NutritionCalculationInput): NutritionRecommendation {
  const today = DateTime.fromISO(input.today ?? DateTime.utc().toISODate()!);
  const birthDate = DateTime.fromISO(input.birthDate ?? "");
  const age = input.ageAtDate ?? Math.floor(today.diff(birthDate, "years").years);
  if (!today.isValid || !Number.isInteger(age) || age < 19 || age > 78 || input.professionalReview) {
    throw new Error("Esta estimación para adultos de 19 a 78 años requiere revisión profesional en tu caso.");
  }
  const active = input.activityCalories ?? 0;
  const surplus = input.surplusPercent ?? 5;
  if (![input.weightKg, input.heightCm, active, surplus].every(Number.isFinite) ||
      input.weightKg < 25 || input.weightKg > 500 || input.heightCm < 80 || input.heightCm > 260 ||
      active < 0 || surplus < 3 || surplus > 8) throw new Error("Revisá las unidades y los límites del perfil");
  if (input.biologicalSex === "unspecified") {
    throw new Error("El sexo biológico es necesario únicamente para calcular esta estimación energética");
  }

  const sexConstant = input.biologicalSex === "male" ? 5 : -161;
  const basalMetabolicRate = 10 * input.weightKg + 6.25 * input.heightCm - 5 * age + sexConstant;
  const base = Math.round(basalMetabolicRate * activityFactors[input.activityLevel]);
  // Actividad cotidiana sin ejercicio. Crédito prudente, limitado al 10 % de la base.
  const activityCredit = Math.round(Math.min(active * 0.5, base * 0.1));
  const maintenance = base + activityCredit;
  const gain = input.goalType === "muscle_gain" ? Math.round(maintenance * surplus / 100) : 0;
  const proposedDeficit = Math.round(maintenance * deficitRatios[input.goalType]);
  const minimumCalories = input.biologicalSex === "male" ? 1_500 : 1_200;
  const calories = Math.max(minimumCalories, maintenance - proposedDeficit + gain);
  const actualDeficit = Math.max(0, maintenance - calories);

  const proteinPerKg = input.goalType === "definition" || input.preserveMuscle ? 2 : input.strengthTraining ? 1.8 : 1.6;
  const protein = Math.round(input.weightKg * proteinPerKg);
  const fat = Math.round(Math.max(input.weightKg * 0.7, (calories * 0.25) / 9));
  const carbohydrate = Number(((calories - protein * 4 - fat * 9) / 4).toFixed(2));
  if (!Number.isFinite(carbohydrate) || carbohydrate <= 0 || fat * 9 > calories * 0.35 ||
      calories > 10000 || base < minimumCalories || protein * 4 > calories * .4) {
    throw new Error("La distribución requiere revisión profesional. Revisá los datos del perfil.");
  }

  return {
    calories,
    proteinGrams: protein,
    carbohydrateGrams: carbohydrate,
    fatGrams: fat,
    maintenanceCalories: maintenance,
    restingCalories: Math.round(basalMetabolicRate),
    activityCredit,
    estimatedSurplusCalories: gain,
    estimatedDeficitCalories: actualDeficit,
    estimatedWeeklyChangeKg: Number((((gain - actualDeficit) * 7) / 7_700).toFixed(3)),
    disclaimer: "Estimación orientativa. El aumento de peso puede incluir grasa y agua. No reemplaza una evaluación médica o nutricional profesional."
  };
}
