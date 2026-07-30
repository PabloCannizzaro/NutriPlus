import { describe, expect, it } from "vitest";
import { mealAnalysisJsonSchema } from "../integrations/ai/nutrition-ai.schemas.js";
import {
  diagnosticCases,
  describeDiagnosticError,
  readDiagnosticResponse
} from "./diagnose-gemini-meal.js";

function withoutKeywords(value: unknown, omitted: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) return value.map((item) => withoutKeywords(item, omitted));
  if (typeof value !== "object" || value === null) return value;
  const result: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    if (!omitted.has(key)) result[key] = withoutKeywords(nested, omitted);
  }
  return result;
}

describe("diagnose-gemini-meal", () => {
  it("no rompe al describir undefined", () => {
    expect(() => describeDiagnosticError(undefined)).not.toThrow();
    expect(describeDiagnosticError(undefined)).toMatchObject({
      status: null,
      message: "Error desconocido",
      errorName: "UndefinedError"
    });
  });

  it("describe un Error común sin status y conserva stack local sanitizado", () => {
    const error = new Error("fallo local controlado");

    const description = describeDiagnosticError(error);

    expect(description.status).toBeNull();
    expect(description.errorName).toBe("Error");
    expect(description.message).toBe("fallo local controlado");
    expect(description.localStack).toContain("Error: fallo local controlado");
  });

  it("interpreta un ApiError HTTP 400 con cuerpo JSON en message", () => {
    const error = Object.assign(
      new Error(
        JSON.stringify({
          error: {
            code: 400,
            status: "INVALID_ARGUMENT",
            message: "Request contains an invalid argument."
          }
        })
      ),
      { name: "ApiError", status: 400 }
    );

    const description = describeDiagnosticError(error);

    expect(description.status).toBe(400);
    expect(description.errorName).toBe("ApiError");
    expect(description.message).toBe("Request contains an invalid argument.");
  });

  it("una respuesta sin candidates ni responseInternal sigue siendo exitosa", () => {
    const response = {
      sdkHttpResponse: {
        responseInternal: undefined
      }
    };

    expect(() => readDiagnosticResponse(response)).not.toThrow();
    expect(readDiagnosticResponse(response)).toEqual({
      status: 200,
      responseLength: 0
    });
  });

  it("si el getter text falla usa candidates como alternativa", () => {
    const response = {
      get text(): string {
        throw new TypeError("getter no disponible");
      },
      candidates: [
        {
          content: {
            parts: [{ text: "respuesta alternativa" }]
          }
        }
      ]
    };

    expect(readDiagnosticResponse(response)).toEqual({
      status: 200,
      responseLength: "respuesta alternativa".length
    });
  });

  it.each([
    ["H.", new Set(["minimum", "maximum"])],
    ["I.", new Set(["minItems", "maxItems"])],
    ["J.", new Set(["minimum"])],
    ["K.", new Set(["maximum"])],
    ["L.", new Set(["minItems"])],
    ["M.", new Set(["maxItems"])]
  ] as const)(
    "%s elimina únicamente los keywords indicados desde una copia profunda nueva",
    (prefix, omitted) => {
      const originalSnapshot = structuredClone(mealAnalysisJsonSchema);
      const diagnosticCase = diagnosticCases("modelo-de-prueba").find(({ name }) =>
        name.startsWith(prefix)
      );

      expect(diagnosticCase).toBeDefined();
      const firstRequest = diagnosticCase!.request();
      const secondRequest = diagnosticCase!.request();
      const firstSchema = firstRequest.config?.responseJsonSchema;
      const secondSchema = secondRequest.config?.responseJsonSchema;
      const expected = withoutKeywords(originalSnapshot, omitted);

      expect(firstSchema).toEqual(expected);
      expect(secondSchema).toEqual(expected);
      expect(firstSchema).not.toBe(secondSchema);
      expect(firstSchema).not.toBe(mealAnalysisJsonSchema);
      expect(mealAnalysisJsonSchema).toEqual(originalSnapshot);
    }
  );
});
