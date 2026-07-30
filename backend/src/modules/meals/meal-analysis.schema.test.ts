import { describe, expect, it } from "vitest";
import { validateMealAnalysis } from "./meal-analysis.schema.js";

const valid = {
  mealName: "Lomo con fideos",
  foods: [
    {
      name: "Lomo",
      estimatedGrams: 180,
      calories: 360,
      proteinGrams: 48,
      carbohydrateGrams: 0,
      fatGrams: 18,
      cookingMethod: "Plancha",
      confidence: 0.88
    },
    {
      name: "Fideos",
      estimatedGrams: 100,
      calories: 150,
      proteinGrams: 5,
      carbohydrateGrams: 30,
      fatGrams: 1,
      cookingMethod: "Hervidos",
      confidence: 0.9
    }
  ],
  totals: {
    calories: 510,
    proteinGrams: 53,
    carbohydrateGrams: 30,
    fatGrams: 19
  },
  needsClarification: false,
  questions: [],
  warnings: []
};

describe("validateMealAnalysis", () => {
  it("acepta una respuesta estricta y coherente", () => {
    expect(validateMealAnalysis(valid).foods).toHaveLength(2);
  });

  it("rechaza valores negativos o confianza fuera de rango", () => {
    const invalid = structuredClone(valid);
    invalid.foods[0]!.confidence = 2;
    expect(() => validateMealAnalysis(invalid)).toThrow(/formato esperado/i);

    const negative = structuredClone(valid);
    negative.foods[0]!.calories = -1;
    expect(() => validateMealAnalysis(negative)).toThrow(/formato esperado/i);
  });

  it("rechaza totales inconsistentes", () => {
    const invalid = structuredClone(valid);
    invalid.totals.calories = 900;
    expect(() => validateMealAnalysis(invalid)).toThrow(/no coinciden/i);
  });

  it("conserva los máximos de foods, questions y warnings en el validador Zod", () => {
    const tooManyFoods = structuredClone(valid);
    tooManyFoods.foods = Array.from(
      { length: 51 },
      () => structuredClone(valid.foods[0]!)
    );
    expect(() => validateMealAnalysis(tooManyFoods)).toThrow(/formato esperado/i);

    const tooManyQuestions = structuredClone(valid);
    tooManyQuestions.questions = Array.from(
      { length: 11 },
      (_, index) => `Pregunta ${index + 1}`
    );
    expect(() => validateMealAnalysis(tooManyQuestions)).toThrow(/formato esperado/i);

    const tooManyWarnings = structuredClone(valid);
    tooManyWarnings.warnings = Array.from(
      { length: 21 },
      (_, index) => `Advertencia ${index + 1}`
    );
    expect(() => validateMealAnalysis(tooManyWarnings)).toThrow(/formato esperado/i);
  });
});
