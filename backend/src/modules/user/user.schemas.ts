import { z } from "zod";
import { goalTypeSchema, isoDateSchema } from "../../shared/validation.js";

const description = z.string().trim().max(250);
export const preferences = z.object({
  work: description.optional(), routine: description.optional(), intensity: description.optional(),
  food: description.optional(), avoid: description.optional(), restrictions: description.optional(),
  allergies: description.optional(), meals: z.number().int().min(1).max(15).optional(),
  schedule: description.optional(), goalDate: z.iso.date().optional(), pace: description.optional(),
  preserveMuscle: z.boolean().optional(), surplusPercent: z.number().min(3).max(8).optional(),
  professionalReview: z.boolean().optional(), dailyOnly: z.boolean().optional()
});
export type Preferences = z.infer<typeof preferences>;

export const updateProfileSchema = z
  .object({
    preferences: preferences.optional(),
    name: z.string().trim().min(2).max(120).optional(),
    email: z.email().max(254).transform((value) => value.trim().toLowerCase()).optional(),
    birthDate: isoDateSchema.nullable().optional(),
    biologicalSex: z.enum(["female", "male", "unspecified"]).optional(),
    heightCm: z.number().min(80).max(260).nullable().optional(),
    currentWeightKg: z.number().min(25).max(500).nullable().optional(),
    targetWeightKg: z.number().min(25).max(500).nullable().optional(),
    activityLevel: z.enum(["sedentary", "light", "moderate", "high", "very_high"]).optional(),
    timezone: z.string().min(3).max(64).refine(zone => { try { new Intl.DateTimeFormat("es",{timeZone:zone}); return true; } catch { return false; } }).optional()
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
    if (!input.useRecommendation && input.calories && input.proteinGrams != null &&
        input.carbohydrateGrams != null && input.fatGrams != null &&
        Math.abs(input.calories - 4 * (input.proteinGrams + input.carbohydrateGrams) - 9 * input.fatGrams) > 10) {
      context.addIssue({code:"custom",message:"Las calorías no coinciden con los macros",path:["calories"]});
    }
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
  recordedAt: z.iso.datetime({ offset: true }).refine(t=>Date.parse(t)<=Date.now()+60000,"La fecha no puede ser futura").default(() => new Date().toISOString())
});
