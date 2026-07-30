import { z } from "zod";
import { goalTypeSchema, isoDateSchema } from "../../shared/validation.js";

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.email().max(254).transform((value) => value.trim().toLowerCase()).optional(),
    birthDate: isoDateSchema.nullable().optional(),
    biologicalSex: z.enum(["female", "male", "unspecified"]).optional(),
    heightCm: z.number().min(80).max(260).nullable().optional(),
    currentWeightKg: z.number().min(25).max(500).nullable().optional(),
    targetWeightKg: z.number().min(25).max(500).nullable().optional(),
    activityLevel: z.enum(["sedentary", "light", "moderate", "high", "very_high"]).optional(),
    timezone: z.string().min(3).max(64).optional()
  })
  .refine((input) => Object.keys(input).length > 0, "No se enviaron cambios");

export const exerciseProfileSchema = z.object({
  exercises: z.boolean(),
  primaryExercise: z.string().trim().max(120).nullable(),
  strengthTraining: z.boolean(),
  daysPerWeek: z.number().int().min(0).max(7),
  sessionMinutes: z.number().int().min(0).max(600)
});

export const updateGoalSchema = z
  .object({
    goalType: goalTypeSchema,
    confirmed: z.literal(true, {
      error: "Debés confirmar el cambio de objetivo antes de recalcular"
    }),
    useRecommendation: z.boolean().default(true),
    calories: z.number().int().min(1000).max(10000).optional(),
    proteinGrams: z.number().min(0).max(1000).optional(),
    carbohydrateGrams: z.number().min(0).max(2000).optional(),
    fatGrams: z.number().min(0).max(1000).optional()
  })
  .superRefine((input, context) => {
    if (
      !input.useRecommendation &&
      [input.calories, input.proteinGrams, input.carbohydrateGrams, input.fatGrams].some(
        (value) => value === undefined
      )
    ) {
      context.addIssue({
        code: "custom",
        message: "Los cuatro valores manuales son obligatorios",
        path: ["calories"]
      });
    }
  });

export const weightSchema = z.object({
  weightKg: z.number().min(25).max(500),
  recordedAt: z.iso.datetime({ offset: true }).default(() => new Date().toISOString())
});

