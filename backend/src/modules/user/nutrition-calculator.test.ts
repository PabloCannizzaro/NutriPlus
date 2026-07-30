import { describe, expect, it } from "vitest";
import { calculateNutrition } from "./nutrition-calculator.js";

const base = {
  birthDate: "1990-06-15",
  biologicalSex: "male" as const,
  heightCm: 179,
  weightKg: 90,
  activityLevel: "moderate" as const,
  exercises: true,
  strengthTraining: true,
  daysPerWeek: 3,
  sessionMinutes: 60,
  today: "2026-07-30"
};

describe("calculateNutrition", () => {
  it("calcula objetivos orientativos y macros no negativos", () => {
    const result = calculateNutrition({ ...base, goalType: "definition" });
    expect(result.calories).toBeGreaterThanOrEqual(1_500);
    expect(result.proteinGrams).toBe(180);
    expect(result.carbohydrateGrams).toBeGreaterThanOrEqual(0);
    expect(result.estimatedDeficitCalories).toBeGreaterThan(0);
  });

  it("mantener peso no genera déficit", () => {
    const result = calculateNutrition({ ...base, goalType: "maintain_weight" });
    expect(result.calories).toBe(result.maintenanceCalories);
    expect(result.estimatedWeeklyChangeKg).toBe(0);
  });

  it("rechaza cálculos sin datos biológicos necesarios", () => {
    expect(() =>
      calculateNutrition({ ...base, biologicalSex: "unspecified", goalType: "gradual_loss" })
    ).toThrow(/sexo biológico/i);
  });
});

