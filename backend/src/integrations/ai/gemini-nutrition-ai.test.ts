import type { GenerateContentParameters } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../../shared/app-error.js";
import {
  GeminiNutritionAi,
  type GeminiGateway,
  type GeminiResponseLike
} from "./gemini-nutrition-ai.js";
import type { NutritionContext } from "./nutrition-ai.js";

const context: NutritionContext = {
  userId: "internal-user-id-must-not-leave-backend",
  goal: "definition",
  heightCm: 179,
  weightKg: 86,
  activityLevel: "moderate",
  primaryExercise: "Gimnasio",
  strengthTraining: true,
  daysPerWeek: 3,
  remaining: {
    calories: 900,
    proteinGrams: 80,
    carbohydrateGrams: 100,
    fatGrams: 25
  }
};

const mealContext = { goal: "definition" as const, remaining: context.remaining! };

const validAnalysis = {
  mealName: "Pollo con arroz",
  foods: [
    {
      name: "Pechuga de pollo",
      estimatedGrams: 180,
      calories: 300,
      proteinGrams: 54,
      carbohydrateGrams: 0,
      fatGrams: 7,
      cookingMethod: "Plancha",
      confidence: 0.88
    },
    {
      name: "Arroz",
      estimatedGrams: 150,
      calories: 195,
      proteinGrams: 4,
      carbohydrateGrams: 42,
      fatGrams: 1,
      cookingMethod: "Hervido",
      confidence: 0.85
    }
  ],
  totals: {
    calories: 495,
    proteinGrams: 58,
    carbohydrateGrams: 42,
    fatGrams: 8
  },
  needsClarification: false,
  questions: [],
  warnings: ["El aceite no puede verificarse visualmente."]
};

const runtimeConfig = {
  apiKey: "test-gemini-key-never-log",
  model: "gemini-configurable-test",
  timeoutMs: 12_345
};

function mockAi(
  implementation: (request: GenerateContentParameters) => Promise<GeminiResponseLike>,
  options: { maxAttempts?: 1 | 2 } = {}
) {
  const generateContent = vi.fn(implementation);
  const gateway: GeminiGateway = { generateContent };
  const sleep = vi.fn(async () => undefined);
  const log = vi.fn();
  const ai = new GeminiNutritionAi({
    config: runtimeConfig,
    gatewayFactory: () => gateway,
    sleep,
    log,
    ...(options.maxAttempts === undefined ? {} : { maxAttempts: options.maxAttempts })
  });
  return { ai, generateContent, sleep, log };
}

async function expectAppError(promise: Promise<unknown>, code: string): Promise<AppError> {
  try {
    await promise;
    throw new Error("La promesa debía fallar");
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    return error as AppError;
  }
}

describe("GeminiNutritionAi", () => {
  it.each([undefined, "gemini-2.5-flash-lite", "models/gemini-2.5-flash-lite", "photo-test"])(
    "selecciona el modelo de fotos al arrancar con override %s",
    async (override) => {
      vi.stubEnv("GEMINI_API_KEY", "mock-only");
      vi.stubEnv("GEMINI_MODEL", "gemini-2.5-flash-lite");
      vi.stubEnv("GEMINI_MEAL_MODEL", override);
      vi.resetModules();
      try {
        const { GeminiNutritionAi: RuntimeAi } = await import("./gemini-nutrition-ai.js");
        const generateContent = vi.fn(async (request: GenerateContentParameters) => {
          if (request.model.includes("2.5")) throw Object.assign(new Error(), { status: 404 });
          return { text: JSON.stringify(validAnalysis) };
        });
        const ai = new RuntimeAi({ gatewayFactory: () => ({ generateContent }), log: () => {} });
        await ai.analyzeMeal(Buffer.from([1]), "image/jpeg", "", mealContext);
        expect(generateContent).toHaveBeenCalledTimes(1);
        expect(generateContent.mock.calls[0]![0].model).toBe(
          override === "photo-test" ? override : "gemini-3.5-flash-lite"
        );
      } finally {
        vi.unstubAllEnvs();
        vi.resetModules();
      }
    }
  );

  it("no reenvia la foto si el proveedor devuelve 404", async () => {
    const { ai, generateContent } = mockAi(async () => {
      throw Object.assign(new Error(), { status: 404 });
    });
    await expectAppError(ai.analyzeMeal(Buffer.from([1]), "image/webp", ""), "AI_MODEL_UNAVAILABLE");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("falla de forma controlada sin clave y no crea el cliente", async () => {
    const gatewayFactory = vi.fn();
    const ai = new GeminiNutritionAi({
      config: { ...runtimeConfig, apiKey: "" },
      gatewayFactory
    });

    await expectAppError(
      ai.consult("¿Qué puedo cenar?", null, context),
      "AI_NOT_CONFIGURED"
    );
    expect(gatewayFactory).not.toHaveBeenCalled();
  });

  it("construye análisis multimodal con texto primero, JSON Schema y modelo configurable", async () => {
    const { ai, generateContent } = mockAi(async () => ({
      text: JSON.stringify(validAnalysis),
      usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 30, totalTokenCount: 50 }
    }));

    const result = await ai.analyzeMeal(
      Buffer.from([0xff, 0xd8, 0xff]),
      "image/jpeg",
      "Sin aceite",
      mealContext
    );

    expect(result.mealName).toBe("Pollo con arroz");
    expect(generateContent).toHaveBeenCalledTimes(1);
    const request = generateContent.mock.calls[0]![0];
    expect(request.model).toBe("gemini-configurable-test");
    expect(request.config).toMatchObject({
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "object",
        additionalProperties: false
      },
      httpOptions: {
        timeout: 12_345,
        retryOptions: { attempts: 1 }
      }
    });
    const contents = request.contents as Array<{
      role: string;
      parts: Array<{ text?: string; inlineData?: { mimeType?: string; data?: string } }>;
    }>;
    expect(contents[0]?.parts[0]?.text).toContain("Sin aceite");
    expect(contents[0]?.parts[1]?.inlineData).toEqual({
      mimeType: "image/jpeg",
      data: Buffer.from([0xff, 0xd8, 0xff]).toString("base64")
    });
    expect(JSON.stringify(request)).not.toContain(context.userId);
  });

  it("limita el contexto de la foto y separa el comentario de los nutrientes", async () => {
    const { ai, generateContent } = mockAi(async () => ({
      text: JSON.stringify({ ...validAnalysis, comment: "Este plato aporta proteínas." })
    }));
    const extra = {
      ...mealContext, userId:"private-id", email:"qa@example.invalid", heightCm:187,
      facts:"private history", remaining:{ ...mealContext.remaining, weight:85 }
    };
    const result = await ai.analyzeMeal(Buffer.from("QA"), "image/jpeg", "QA", extra);
    const request = generateContent.mock.calls[0]![0];
    const parts = request.contents as Array<{parts:Array<{text:string}>}>;
    const prompt = parts[0]!.parts[0]!.text;
    expect(prompt).toContain(JSON.stringify(mealContext));
    expect(prompt).not.toMatch(/private|weight|heightCm|email|userId/);
    expect(request.config?.responseJsonSchema).toMatchObject({properties:{comment:{type:"string"}}});
    expect(result.warnings[0]).toBe(validAnalysis.warnings[0]);
    expect(result.warnings[1]).toContain("Este plato aporta proteínas.");
    expect(result.foods).toEqual(validAnalysis.foods);
    expect(result.totals).toEqual(validAnalysis.totals);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("sin meta diaria mantiene el análisis original y no inventa saldos", async () => {
    const { ai, generateContent } = mockAi(async () => ({text:JSON.stringify(validAnalysis)}));
    const result = await ai.analyzeMeal(Buffer.from("QA"), "image/jpeg", "");
    const request = generateContent.mock.calls[0]![0];
    expect(JSON.stringify(request.contents)).not.toMatch(/remaining|comment|goal/);
    expect(request.config?.responseJsonSchema).not.toHaveProperty("properties.comment");
    expect(result).toEqual(validAnalysis);
  });

  it("reintenta una sola vez un JSON inválido y agrega la corrección al prompt", async () => {
    const responses: GeminiResponseLike[] = [
      { text: "{json inválido" },
      { text: JSON.stringify(validAnalysis) }
    ];
    const { ai, generateContent, sleep } = mockAi(async () => responses.shift()!);

    await expect(
      ai.analyzeMeal(Buffer.from([0x89, 0x50, 0x4e, 0x47]), "image/png", "", mealContext)
    ).resolves.toMatchObject({ mealName: "Pollo con arroz" });

    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledOnce();
    expect(sleep).toHaveBeenCalledWith(500);
    const second = generateContent.mock.calls[1]![0].contents as Array<{
      parts: Array<{ text?: string }>;
    }>;
    expect(second[0]?.parts[0]?.text).toContain("Corrección controlada");
  });

  it("rechaza definitivamente una respuesta fuera del esquema después de un reintento", async () => {
    const invalid = structuredClone(validAnalysis);
    invalid.foods[0]!.confidence = 3;
    const { ai, generateContent } = mockAi(async () => ({
      text: JSON.stringify(invalid)
    }));

    await expectAppError(
      ai.analyzeMeal(Buffer.from([0xff]), "image/webp", "", mealContext),
      "INVALID_AI_RESPONSE"
    );
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("reintenta un 5xx transitorio y luego devuelve la consulta", async () => {
    let attempt = 0;
    const { ai, generateContent, sleep } = mockAi(async () => {
      attempt += 1;
      if (attempt === 1) throw Object.assign(new Error("detalle privado"), { status: 503 });
      return { text: "Priorizá proteínas y vegetales." };
    });

    await expect(ai.consult("¿Qué ceno?", null, context)).resolves.toBe(
      "Priorizá proteínas y vegetales."
    );
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledOnce();
  });

  it("mapea timeout agotado y limita el total a dos solicitudes", async () => {
    const { ai, generateContent } = mockAi(async () => {
      throw Object.assign(new Error("timeout con datos internos"), { code: "ETIMEDOUT" });
    });

    await expectAppError(ai.consult("Consulta", null, context), "AI_TIMEOUT");
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("mapea rate limit después del único reintento", async () => {
    const { ai, generateContent } = mockAi(async () => {
      throw Object.assign(new Error("cuota"), { status: 429 });
    });

    await expectAppError(ai.consult("Consulta", null, context), "AI_RATE_LIMITED");
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("usa y registra el modelo específico de Consultas sin cambiar el análisis de comidas", async () => {
    const log = vi.fn();
    const generateContent = vi.fn(async ({model}: GenerateContentParameters) => ({
      text: model === "gemini-3.5-flash-lite" ? "OK" : JSON.stringify(validAnalysis)
    }));
    const ai = new GeminiNutritionAi({
      config: { ...runtimeConfig, consultationModel: "gemini-3.5-flash-lite" },
      gatewayFactory: () => ({ generateContent }), log
    });
    await expect(ai.consult("QA", null, context)).resolves.toBe("OK");
    await ai.analyzeMeal(Buffer.from("QA"), "image/jpeg", "QA", mealContext);
    expect(generateContent.mock.calls.map(([req]) => req.model)).toEqual(["gemini-3.5-flash-lite",runtimeConfig.model]);
    expect(log.mock.calls.map(([event]) => event.model)).toEqual(["gemini-3.5-flash-lite",runtimeConfig.model]);
  });

  it("no reintenta un modelo inexistente", async () => {
    const { ai, generateContent } = mockAi(async () => {
      throw Object.assign(new Error("modelo privado"), { status: 404 });
    });

    await expectAppError(ai.consult("Consulta", null, context), "AI_MODEL_UNAVAILABLE");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("no reintenta una respuesta bloqueada", async () => {
    const { ai, generateContent } = mockAi(async () => ({
      promptFeedback: { blockReason: "SAFETY" }
    }));

    await expectAppError(ai.consult("Consulta", null, context), "AI_RESPONSE_BLOCKED");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("mapea una respuesta vacía después de un único reintento", async () => {
    const { ai, generateContent } = mockAi(async () => ({ text: "   " }));

    await expectAppError(ai.consult("Consulta", null, context), "AI_RESPONSE_EMPTY");
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("no reintenta errores de autenticación del proveedor", async () => {
    const { ai, generateContent } = mockAi(async () => {
      throw Object.assign(new Error("credencial rechazada"), { status: 401 });
    });

    await expectAppError(ai.consult("Consulta", null, context), "AI_AUTHENTICATION_FAILED");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("rechaza MIME no soportado antes de llamar a Gemini", async () => {
    const { ai, generateContent } = mockAi(async () => ({ text: "no debe usarse" }));

    await expectAppError(
      ai.analyzeMeal(Buffer.from("gif"), "image/gif", "", mealContext),
      "UNSUPPORTED_IMAGE_TYPE"
    );
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("arma la consulta con texto antes de la imagen y sin esquema de análisis", async () => {
    const { ai, generateContent } = mockAi(async () => ({ text: "Respuesta segura." }));

    await ai.consult(
      "¿Cómo completo mis macros?",
      { data: Buffer.from([0x52, 0x49]), mimeType: "image/webp" },
      context
    );

    const request = generateContent.mock.calls[0]![0];
    expect(request.config).not.toHaveProperty("responseJsonSchema");
    const contents = request.contents as Array<{
      parts: Array<{ text?: string; inlineData?: { mimeType?: string } }>;
    }>;
    expect(contents[0]?.parts[0]?.text).toContain("esta respuesta no se agregará");
    expect(contents[0]?.parts[1]?.inlineData?.mimeType).toBe("image/webp");
  });

  it("registra el detalle sanitizado de un 400 sólo en logs y conserva la respuesta genérica", async () => {
    const providerError = Object.assign(
      new Error(
        JSON.stringify({
          error: {
            code: 400,
            status: "INVALID_ARGUMENT",
            message: "Unknown name pattern at response_json_schema.",
            details: [
              {
                "@type": "type.googleapis.com/google.rpc.BadRequest",
                fieldViolations: [
                  {
                    field: "generation_config.response_json_schema",
                    description: "Unsupported field."
                  }
                ]
              }
            ]
          }
        })
      ),
      { name: "ApiError", status: 400 }
    );
    const { ai, log } = mockAi(
      async () => {
        throw providerError;
      },
      { maxAttempts: 1 }
    );

    const appError = await expectAppError(
      ai.analyzeMeal(Buffer.from([0xff, 0xd8]), "image/jpeg", "", mealContext),
      "AI_REQUEST_REJECTED"
    );

    expect(appError.message).toBe(
      "El servicio de inteligencia artificial rechazó la solicitud"
    );
    const entry = log.mock.calls[0]![0] as Record<string, unknown>;
    expect(entry["errorCategory"]).toBe("invalid_request");
    expect(entry["providerStatus"]).toBe(400);
    expect(entry["providerMessage"]).toBe(
      "Unknown name pattern at response_json_schema."
    );
    expect(entry["providerDetails"]).toContain("INVALID_ARGUMENT");
    expect(entry["providerDetails"]).toContain("fieldViolations");
  });

  it("registra sólo metadatos y nunca clave, contenido ni base64", async () => {
    const providerError = new Error(
      "test-gemini-key-never-log contenido-super-privado /9j/4AAQSk"
    );
    Object.assign(providerError, { status: 503 });
    const { ai, log } = mockAi(async () => {
      throw providerError;
    });

    const appError = await expectAppError(
      ai.consult("contenido-super-privado", null, context),
      "AI_PROVIDER_ERROR"
    );
    expect(appError.message).not.toContain("test-gemini-key-never-log");
    expect(appError.message).not.toContain("contenido-super-privado");
    expect(appError.message).not.toContain("/9j/4AAQSk");
    const serializedLogs = JSON.stringify(log.mock.calls);
    expect(serializedLogs).toContain("nutrition_ai_request");
    expect(serializedLogs).toContain("gemini-configurable-test");
    expect(serializedLogs).not.toContain("test-gemini-key-never-log");
    expect(serializedLogs).not.toContain("contenido-super-privado");
    expect(serializedLogs).not.toContain("/9j/4AAQSk");
  });
});
