import { GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from "@google/genai";
import { env } from "../../config/env.js";
import { validateMealAnalysis, type MealAnalysis } from "../../modules/meals/meal-analysis.schema.js";
import { AppError } from "../../shared/app-error.js";
import {
  AiFailure,
  aiFailureToAppError,
  classifyGeminiError,
  extractGeminiProviderError
} from "./nutrition-ai.errors.js";
import {
  buildConsultationPrompt,
  buildMealAnalysisPrompt,
  CONSULTATION_SYSTEM_INSTRUCTION,
  MEAL_ANALYSIS_SYSTEM_INSTRUCTION
} from "./nutrition-ai.prompts.js";
import { mealAnalysisJsonSchema, mealWithCommentSchema } from "./nutrition-ai.schemas.js";
import type { MealContext, NutritionAi, NutritionContext } from "./nutrition-ai.js";

const SUPPORTED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const BLOCKED_FINISH_REASONS = new Set([
  "SAFETY",
  "RECITATION",
  "LANGUAGE",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
  "IMAGE_SAFETY",
  "IMAGE_PROHIBITED_CONTENT"
]);

export interface GeminiResponseLike {
  readonly text?: string | undefined;
  readonly promptFeedback?: { readonly blockReason?: string | undefined } | undefined;
  readonly candidates?:
    | ReadonlyArray<{ readonly finishReason?: string | undefined }>
    | undefined;
  readonly usageMetadata?: {
    readonly promptTokenCount?: number | undefined;
    readonly candidatesTokenCount?: number | undefined;
    readonly totalTokenCount?: number | undefined;
  } | undefined;
}

export interface GeminiGateway {
  generateContent(request: GenerateContentParameters): Promise<GeminiResponseLike>;
}

export interface GeminiRuntimeConfig {
  apiKey: string;
  model: string;
  consultationModel?: string;
  timeoutMs: number;
}

interface GeminiLogEntry {
  event: "nutrition_ai_request";
  provider: "gemini";
  operation: "analyze_meal" | "consult";
  model: string;
  attempt: number;
  maxAttempts: number;
  outcome: "success" | "error";
  durationMs: number;
  retry: boolean;
  errorCategory?: string;
  providerStatus?: number;
  providerMessage?: string;
  providerDetails?: string;
  promptTokens?: number;
  responseTokens?: number;
  totalTokens?: number;
}

export interface GeminiNutritionAiOptions {
  config?: GeminiRuntimeConfig;
  gatewayFactory?: (apiKey: string) => GeminiGateway;
  maxAttempts?: 1 | 2;
  sleep?: (milliseconds: number) => Promise<void>;
  now?: () => number;
  log?: (entry: GeminiLogEntry) => void;
}

function defaultGatewayFactory(apiKey: string): GeminiGateway {
  const client = new GoogleGenAI({ apiKey });
  return {
    async generateContent(request: GenerateContentParameters): Promise<GenerateContentResponse> {
      return client.models.generateContent(request);
    }
  };
}

function defaultLogger(entry: GeminiLogEntry): void {
  const line = JSON.stringify(entry);
  if (entry.outcome === "error") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

function assertSupportedImageMime(mimeType: string): void {
  if (!SUPPORTED_IMAGE_MIME_TYPES.has(mimeType)) {
    throw new AppError(
      415,
      "UNSUPPORTED_IMAGE_TYPE",
      "La imagen debe ser JPEG, PNG o WebP"
    );
  }
}

function isBlocked(response: GeminiResponseLike): boolean {
  if (response.promptFeedback?.blockReason) return true;
  const finishReason = response.candidates?.[0]?.finishReason;
  return Boolean(finishReason && BLOCKED_FINISH_REASONS.has(finishReason));
}

function parseResponseText(response: GeminiResponseLike): string {
  if (isBlocked(response)) throw new AiFailure("blocked", false);
  const text = response.text?.trim();
  if (!text) throw new AiFailure("empty_response", true);
  return text;
}

export class GeminiNutritionAi implements NutritionAi {
  private readonly config: GeminiRuntimeConfig;
  private readonly gatewayFactory: (apiKey: string) => GeminiGateway;
  private readonly maxAttempts: 1 | 2;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly now: () => number;
  private readonly log: (entry: GeminiLogEntry) => void;
  private gateway: GeminiGateway | undefined;

  constructor(options: GeminiNutritionAiOptions = {}) {
    this.config =
      options.config ??
      {
        apiKey: env.GEMINI_API_KEY,
        model: env.GEMINI_MEAL_MODEL,
        consultationModel: env.GEMINI_CONSULTATION_MODEL,
        timeoutMs: env.GEMINI_TIMEOUT_MS
      };
    this.gatewayFactory = options.gatewayFactory ?? defaultGatewayFactory;
    this.maxAttempts = options.maxAttempts ?? 2;
    this.sleep =
      options.sleep ??
      ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    this.now = options.now ?? Date.now;
    this.log = options.log ?? defaultLogger;
  }

  private client(): GeminiGateway {
    if (!this.config.apiKey) {
      throw new AppError(
        503,
        "AI_NOT_CONFIGURED",
        "El análisis con inteligencia artificial todavía no está configurado"
      );
    }
    this.gateway ??= this.gatewayFactory(this.config.apiKey);
    return this.gateway;
  }

  private requestConfig(systemInstruction: string) {
    return {
      systemInstruction,
      httpOptions: {
        timeout: this.config.timeoutMs,
        retryOptions: {
          attempts: 1
        }
      }
    };
  }

  private async execute<T>(
    operation: GeminiLogEntry["operation"],
    requestForAttempt: (attempt: number) => Omit<GenerateContentParameters, "model">,
    parse: (response: GeminiResponseLike) => T
  ): Promise<T> {
    const client = this.client();
    const model = operation === "consult" ? this.config.consultationModel ?? this.config.model : this.config.model;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const startedAt = this.now();
      try {
        const response = await client.generateContent({ ...requestForAttempt(attempt), model });
        const value = parse(response);
        this.log({
          event: "nutrition_ai_request",
          provider: "gemini",
          operation,
          model,
          attempt,
          maxAttempts: this.maxAttempts,
          outcome: "success",
          durationMs: Math.max(0, this.now() - startedAt),
          retry: false,
          ...(response.usageMetadata?.promptTokenCount === undefined
            ? {}
            : { promptTokens: response.usageMetadata.promptTokenCount }),
          ...(response.usageMetadata?.candidatesTokenCount === undefined
            ? {}
            : { responseTokens: response.usageMetadata.candidatesTokenCount }),
          ...(response.usageMetadata?.totalTokenCount === undefined
            ? {}
            : { totalTokens: response.usageMetadata.totalTokenCount })
        });
        return value;
      } catch (error) {
        if (error instanceof AppError && error.code === "UNSUPPORTED_IMAGE_TYPE") throw error;
        const failure = classifyGeminiError(error);
        const retry = failure.retryable && attempt < this.maxAttempts;
        const providerError =
          failure.providerStatus === 400
            ? extractGeminiProviderError(error, [this.config.apiKey])
            : {};
        this.log({
          event: "nutrition_ai_request",
          provider: "gemini",
          operation,
          model,
          attempt,
          maxAttempts: this.maxAttempts,
          outcome: "error",
          durationMs: Math.max(0, this.now() - startedAt),
          retry,
          errorCategory: failure.category,
          ...(failure.providerStatus === undefined
            ? {}
            : { providerStatus: failure.providerStatus }),
          ...(providerError.providerMessage === undefined
            ? {}
            : { providerMessage: providerError.providerMessage }),
          ...(providerError.providerDetails === undefined
            ? {}
            : { providerDetails: providerError.providerDetails })
        });
        if (!retry) throw aiFailureToAppError(failure);
        await this.sleep(500 * attempt);
      }
    }
    throw new AppError(502, "AI_PROVIDER_ERROR", "No pudimos completar la solicitud");
  }

  async analyzeMeal(
    image: Buffer,
    mimeType: string,
    contextText: string,
    context?: MealContext
  ): Promise<MealAnalysis> {
    assertSupportedImageMime(mimeType);
    const imageData = image.toString("base64");
    return this.execute(
      "analyze_meal",
      (attempt) => ({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: buildMealAnalysisPrompt(contextText, context, attempt > 1)
              },
              {
                inlineData: {
                  mimeType,
                  data: imageData
                }
              }
            ]
          }
        ],
        config: {
          ...this.requestConfig(MEAL_ANALYSIS_SYSTEM_INSTRUCTION),
          responseMimeType: "application/json",
          responseJsonSchema: context ? mealWithCommentSchema : mealAnalysisJsonSchema,
          temperature: 0.2
        }
      }),
      (response) => {
        const text = parseResponseText(response);
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new AiFailure("invalid_response", true);
        }
        if (context && parsed && typeof parsed === "object" && "comment" in parsed) {
          const { comment, ...estimate } = parsed;
          const analysis = validateMealAnalysis(estimate);
          // Keep the existing Android draft contract. A missing comment must
          // never force a second upload or invalidate an otherwise valid meal.
          if (typeof comment === "string" && comment.trim() && comment.length <= 400) {
            analysis.warnings.push("Para tu objetivo al analizar la foto: " + comment.trim());
          }
          return analysis;
        }
        return validateMealAnalysis(parsed);
      }
    );
  }

  async consult(
    message: string,
    image: { data: Buffer; mimeType: string } | null,
    context: NutritionContext
  ): Promise<string> {
    if (image) assertSupportedImageMime(image.mimeType);
    return this.execute(
      "consult",
      () => ({
        contents: [
          {
            role: "user",
            parts: [
              { text: buildConsultationPrompt(message, context) },
              ...(image
                ? [
                    {
                      inlineData: {
                        mimeType: image.mimeType,
                        data: image.data.toString("base64")
                      }
                    }
                  ]
                : [])
            ]
          }
        ],
        config: {
          ...this.requestConfig(CONSULTATION_SYSTEM_INSTRUCTION),
          temperature: 0.4
        }
      }),
      parseResponseText
    );
  }
}
