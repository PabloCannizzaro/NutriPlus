import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: path.resolve(process.cwd(), "../.env"), quiet: true });
dotenv.config({ quiet: true });

const booleanFromString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const textModel = z
  .string()
  .trim()
  .min(1)
  .refine((model) => !model.toLowerCase().endsWith("-image"), {
    message: "debe ser un modelo de generación de texto/multimodal, no un modelo *-image"
  });

const defaultMealModel = "gemini-3.5-flash-lite";
// Never inherit the legacy Blueprint model or send a photo to it first.
const mealModel = textModel.default(defaultMealModel).transform((model) =>
  /^(?:models\/)?gemini-2\.5-flash-lite$/i.test(model) ? defaultMealModel : model
);

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    APP_ORIGIN: z.string().default("http://localhost:3000"),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
    DATABASE_URL: z
      .string()
      .url()
      .default("postgresql://nutri_app:local_development_password@127.0.0.1:5432/m_team_nutri"),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    DB_SSL: booleanFromString,
    DB_SSL_CA_PATH: z.string().trim().min(1).default("certs/supabase-ca.crt"),
    DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(10_000),
    DB_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(30_000),
    JWT_ACCESS_SECRET: z.string().min(32).default("development-access-secret-change-me-0001"),
    JWT_REFRESH_SECRET: z.string().min(32).default("development-refresh-secret-change-me-001"),
    JWT_ACCESS_TTL: z.string().default("15m"),
    JWT_REFRESH_TTL: z.string().default("30d"),
    BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
    GEMINI_API_KEY: z.string().trim().default(""),
    GEMINI_MODEL: textModel.default("gemini-3.5-flash-lite"),
    GEMINI_MEAL_MODEL: mealModel,
    GEMINI_CONSULTATION_MODEL: textModel.default("gemini-3.5-flash-lite"),
    GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(45_000),
    RUN_GEMINI_SMOKE_TEST: booleanFromString,
    MAX_IMAGE_BYTES: z.coerce.number().int().min(100_000).max(20_000_000).default(5_242_880),
    IMAGE_RETENTION_MINUTES: z.coerce.number().int().min(5).max(1_440).default(60),
    UPLOAD_DIRECTORY: z.string().default("uploads"),
    DAILY_CALORIE_MIN_RATIO: z.coerce.number().min(0.5).max(1).default(0.9),
    DAILY_CALORIE_MAX_RATIO: z.coerce.number().min(1).max(2).default(1.1),
    DAILY_PROTEIN_MIN_RATIO: z.coerce.number().min(0.5).max(1.5).default(0.9),
    TRUST_PROXY: booleanFromString
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === "production" && !value.GEMINI_API_KEY) {
      context.addIssue({
        code: "custom",
        path: ["GEMINI_API_KEY"],
        message: "es obligatoria en producción"
      });
    }
  });

export function parseEnvironment(values: NodeJS.ProcessEnv) {
  const parsed = envSchema.safeParse(values);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Configuración inválida: ${details}`);
  }
  return parsed.data;
}

export const env = parseEnvironment(process.env);
export type Environment = typeof env;
