import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mealAnalysisJsonSchema } from "./nutrition-ai.schemas.js";

function keywordPaths(value: unknown, keyword: string, path = ""): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      keywordPaths(item, keyword, `${path}[${index}]`)
    );
  }
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, nested]) => {
    const currentPath = path.length === 0 ? key : `${path}.${key}`;
    return [
      ...(key === keyword ? [currentPath] : []),
      ...keywordPaths(nested, keyword, currentPath)
    ];
  });
}

describe("mealAnalysisJsonSchema productivo", () => {
  it("elimina solamente maxItems y conserva los límites admitidos", () => {
    expect(keywordPaths(mealAnalysisJsonSchema, "maxItems")).toEqual([]);
    expect(keywordPaths(mealAnalysisJsonSchema, "minItems")).toEqual([
      "properties.foods.minItems"
    ]);
    expect(keywordPaths(mealAnalysisJsonSchema, "minimum")).toEqual([
      "properties.foods.items.properties.estimatedGrams.minimum",
      "properties.foods.items.properties.calories.minimum",
      "properties.foods.items.properties.proteinGrams.minimum",
      "properties.foods.items.properties.carbohydrateGrams.minimum",
      "properties.foods.items.properties.fatGrams.minimum",
      "properties.foods.items.properties.confidence.minimum",
      "properties.totals.properties.calories.minimum",
      "properties.totals.properties.proteinGrams.minimum",
      "properties.totals.properties.carbohydrateGrams.minimum",
      "properties.totals.properties.fatGrams.minimum"
    ]);
    expect(keywordPaths(mealAnalysisJsonSchema, "maximum")).toEqual([
      "properties.foods.items.properties.estimatedGrams.maximum",
      "properties.foods.items.properties.calories.maximum",
      "properties.foods.items.properties.proteinGrams.maximum",
      "properties.foods.items.properties.carbohydrateGrams.maximum",
      "properties.foods.items.properties.fatGrams.maximum",
      "properties.foods.items.properties.confidence.maximum",
      "properties.totals.properties.calories.maximum",
      "properties.totals.properties.proteinGrams.maximum",
      "properties.totals.properties.carbohydrateGrams.maximum",
      "properties.totals.properties.fatGrams.maximum"
    ]);
  });

  it("mantiene intacta toda la estructura productiva restante", () => {
    const fingerprint = createHash("sha256")
      .update(JSON.stringify(mealAnalysisJsonSchema))
      .digest("hex");

    expect(fingerprint).toBe(
      "b073a100bf557ab88b91f7a41f3c5eeae2c6f79e63e762aad285098261ceab42"
    );
  });
});
