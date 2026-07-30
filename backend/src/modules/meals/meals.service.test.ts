import { describe, expect, it } from "vitest";
import { totalsOf } from "./meals.service.js";

describe("totalsOf", () => {
  it("recalcula los totales a partir de los alimentos editados", () => {
    expect(
      totalsOf([
        { calories: 100, proteinGrams: 10, carbohydrateGrams: 12, fatGrams: 2 },
        { calories: 250, proteinGrams: 30, carbohydrateGrams: 20, fatGrams: 8 }
      ])
    ).toEqual({
      calories: 350,
      proteinGrams: 40,
      carbohydrateGrams: 32,
      fatGrams: 10
    });
  });
});

