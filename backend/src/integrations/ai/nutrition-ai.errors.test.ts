import { describe, expect, it } from "vitest";
import {
  classifyGeminiError,
  extractGeminiProviderError
} from "./nutrition-ai.errors.js";

function sdkApiError(body: unknown, status = 400): Error & { status: number } {
  return Object.assign(new Error(JSON.stringify(body)), {
    name: "ApiError",
    status
  });
}

describe("diagnóstico privado de errores Gemini", () => {
  it("extrae la forma real de ApiError usada por @google/genai", () => {
    const error = sdkApiError({
      error: {
        code: 400,
        status: "INVALID_ARGUMENT",
        message: "Invalid JSON payload received.",
        details: [
          {
            "@type": "type.googleapis.com/google.rpc.BadRequest",
            fieldViolations: [
              {
                field: "generation_config.response_json_schema",
                description: "Unknown schema keyword."
              }
            ]
          }
        ]
      }
    });

    const extracted = extractGeminiProviderError(error);

    expect(extracted.providerStatus).toBe(400);
    expect(extracted.providerMessage).toBe("Invalid JSON payload received.");
    expect(extracted.providerDetails).toContain("INVALID_ARGUMENT");
    expect(extracted.providerDetails).toContain("fieldViolations");
    expect(extracted.providerDetails).toContain("response_json_schema");
  });

  it("admite la forma anidada error.response.data.error", () => {
    const error = {
      response: {
        status: 400,
        data: {
          error: {
            code: 400,
            status: "INVALID_ARGUMENT",
            message: "Nested provider message",
            details: [{ reason: "SCHEMA_VALIDATION_FAILED" }]
          }
        }
      }
    };

    const extracted = extractGeminiProviderError(error);

    expect(extracted.providerStatus).toBe(400);
    expect(extracted.providerMessage).toBe("Nested provider message");
    expect(extracted.providerDetails).toContain("SCHEMA_VALIDATION_FAILED");
  });

  it("sanitiza claves, credenciales, JWT, prompts e imágenes Base64", () => {
    const apiKey = "test-gemini-key-never-log";
    const googleKey = "AIza123456789012345678901234567890";
    const jwt = "abcdefghijkl.abcdefghijkl.abcdefghijkl";
    const imageBase64 = "A".repeat(220);
    const databaseUrl = "postgresql://usuario:clave@db.example.com/nutri";
    const completePrompt = "prompt-completo-no-debe-aparecer";
    const error = {
      status: 400,
      error: {
        message:
          `GEMINI_API_KEY=${googleKey} password=super-secreta ` +
          `Bearer ${jwt} ${databaseUrl} prompt=${completePrompt} ` +
          `data:image/jpeg;base64,${imageBase64}`,
        details: {
          inlineData: { data: imageBase64 },
          apiKey,
          fieldViolations: [{ field: "responseJsonSchema", description: "inválido" }]
        }
      }
    };

    const serialized = JSON.stringify(extractGeminiProviderError(error, [apiKey]));

    for (const sensitive of [
      apiKey,
      googleKey,
      jwt,
      imageBase64,
      databaseUrl,
      "super-secreta",
      completePrompt
    ]) {
      expect(serialized).not.toContain(sensitive);
    }
    expect(serialized).toContain("REDACTAD");
  });

  it("trunca mensaje y detalles a un máximo de 1500 caracteres", () => {
    const error = {
      status: 400,
      error: {
        message: "mensaje extenso ".repeat(400),
        details: [{ description: "detalle extenso ".repeat(400) }]
      }
    };

    const extracted = extractGeminiProviderError(error);

    expect(extracted.providerMessage?.length).toBeLessThanOrEqual(1_500);
    expect(extracted.providerMessage).toContain("[TRUNCADO]");
    expect(extracted.providerDetails?.length).toBeLessThanOrEqual(1_500);
    expect(extracted.providerDetails).toContain("[TRUNCADO]");
  });

  it("mantiene la clasificación invalid_request para HTTP 400", () => {
    const error = sdkApiError({
      error: {
        code: 400,
        status: "INVALID_ARGUMENT",
        message: "Schema rejected"
      }
    });

    const failure = classifyGeminiError(error);

    expect(failure.category).toBe("invalid_request");
    expect(failure.providerStatus).toBe(400);
    expect(failure.retryable).toBe(false);
  });
});
