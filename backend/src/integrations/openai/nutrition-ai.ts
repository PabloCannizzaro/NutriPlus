import crypto from "node:crypto";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/app-error.js";
import { mealAnalysisSchema, validateMealAnalysis, type MealAnalysis } from "../../modules/meals/meal-analysis.schema.js";

export interface NutritionContext {
  userId: string;
  goal: string;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: string;
  primaryExercise: string | null;
  strengthTraining: boolean;
  daysPerWeek: number;
  remaining?: {
    calories: number;
    proteinGrams: number;
    carbohydrateGrams: number;
    fatGrams: number;
  };
}

export interface NutritionAi {
  analyzeMeal(image: Buffer, mimeType: string, contextText: string, context: NutritionContext): Promise<MealAnalysis>;
  consult(message: string, image: { data: Buffer; mimeType: string } | null, context: NutritionContext): Promise<string>;
}

export class OpenAiNutritionAi implements NutritionAi {
  private client(): OpenAI {
    if (!env.OPENAI_API_KEY) {
      throw new AppError(
        503,
        "AI_NOT_CONFIGURED",
        "El análisis con inteligencia artificial todavía no está configurado"
      );
    }
    return new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      timeout: env.OPENAI_TIMEOUT_MS,
      maxRetries: 1
    });
  }

  private safetyIdentifier(userId: string): string {
    return crypto.createHash("sha256").update(`m-team-nutri:${userId}`).digest("hex");
  }

  async analyzeMeal(
    image: Buffer,
    mimeType: string,
    contextText: string,
    context: NutritionContext
  ): Promise<MealAnalysis> {
    const prompt = [
      "Analizá exclusivamente la comida visible. Respondé en español rioplatense.",
      "Estimá cantidades de forma conservadora y expresá toda incertidumbre en warnings.",
      "No presentes diagnósticos médicos. No recomiendes restricciones extremas.",
      `Contexto escrito: ${contextText || "Sin aclaraciones."}`,
      `Objetivo: ${context.goal}; altura: ${context.heightCm ?? "sin dato"} cm; peso: ${context.weightKg ?? "sin dato"} kg.`,
      `Actividad: ${context.activityLevel}; ejercicio: ${context.primaryExercise ?? "sin dato"}; fuerza: ${context.strengthTraining ? "sí" : "no"}; días por semana: ${context.daysPerWeek}.`
    ].join("\n");

    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await this.client().responses.parse({
          model: env.OPENAI_MODEL,
          safety_identifier: this.safetyIdentifier(context.userId),
          input: [
            {
              role: "system",
              content:
                "Sos un asistente de estimación nutricional. Devolvé únicamente datos que cumplan el esquema. Los totales deben ser la suma de los alimentos."
            },
            {
              role: "user",
              content: [
                {
                  type: "input_text",
                  text:
                    attempt === 0
                      ? prompt
                      : `${prompt}\nCorrección controlada: revisá que todos los campos existan, no haya negativos y que los totales coincidan.`
                },
                {
                  type: "input_image",
                  image_url: `data:${mimeType};base64,${image.toString("base64")}`,
                  detail: "auto"
                }
              ]
            }
          ],
          text: {
            format: zodTextFormat(mealAnalysisSchema, "meal_analysis")
          }
        });
        if (!response.output_parsed) throw new Error("OpenAI no devolvió datos estructurados");
        return validateMealAnalysis(response.output_parsed);
      } catch (error) {
        lastError = error;
      }
    }
    throw new AppError(
      502,
      "MEAL_ANALYSIS_FAILED",
      "No pudimos validar el análisis de la comida. Probá nuevamente con otra foto o más contexto.",
      lastError instanceof Error ? lastError.message : undefined
    );
  }

  async consult(
    message: string,
    image: { data: Buffer; mimeType: string } | null,
    context: NutritionContext
  ): Promise<string> {
    const contextText = [
      "Modo consulta: la respuesta no se agregará al registro diario.",
      "Respondé en español rioplatense, con lenguaje claro y sin diagnosticar.",
      `Objetivo: ${context.goal}; altura: ${context.heightCm ?? "sin dato"} cm; peso: ${context.weightKg ?? "sin dato"} kg.`,
      `Actividad: ${context.activityLevel}; entrenamiento: ${context.primaryExercise ?? "sin dato"}; días: ${context.daysPerWeek}.`,
      context.remaining
        ? `Macros restantes hoy: ${context.remaining.calories} kcal, ${context.remaining.proteinGrams} g proteína, ${context.remaining.carbohydrateGrams} g carbohidratos, ${context.remaining.fatGrams} g grasas.`
        : "No hay datos suficientes de macros restantes.",
      `Consulta: ${message}`
    ].join("\n");
    const content: Array<
      | { type: "input_text"; text: string }
      | { type: "input_image"; image_url: string; detail: "auto" }
    > = [{ type: "input_text", text: contextText }];
    if (image) {
      content.push({
        type: "input_image",
        image_url: `data:${image.mimeType};base64,${image.data.toString("base64")}`,
        detail: "auto"
      });
    }
    try {
      const response = await this.client().responses.create({
        model: env.OPENAI_MODEL,
        safety_identifier: this.safetyIdentifier(context.userId),
        input: [{ role: "user", content }]
      });
      if (!response.output_text.trim()) throw new Error("Respuesta vacía");
      return response.output_text.trim();
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        502,
        "CONSULTATION_FAILED",
        "No pudimos responder la consulta en este momento",
        error instanceof Error ? error.message : undefined
      );
    }
  }
}

let nutritionAi: NutritionAi = new OpenAiNutritionAi();

export function getNutritionAi(): NutritionAi {
  return nutritionAi;
}

export function setNutritionAiForTests(value: NutritionAi): void {
  nutritionAi = value;
}

