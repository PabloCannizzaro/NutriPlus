import { z } from "zod";
import { mealTypeSchema } from "../../shared/validation.js";

export const mealItemInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(180),
  grams: z.number().min(0).max(20_000),
  calories: z.number().min(0).max(100_000),
  proteinGrams: z.number().min(0).max(10_000),
  carbohydrateGrams: z.number().min(0).max(10_000),
  fatGrams: z.number().min(0).max(10_000),
  cookingMethod: z.string().trim().min(1).max(120),
  confidence: z.number().min(0).max(1).optional()
});

export const analyzeMealSchema = z.object({
  contextText: z.string().trim().max(2000).default(""),
  mealType: mealTypeSchema.default("other")
});

export const updateDraftSchema = z.object({
  mealName: z.string().trim().min(1).max(180),
  mealType: mealTypeSchema,
  items: z.array(mealItemInputSchema).min(1).max(50)
});

export const confirmDraftSchema = z.object({
  imageId: z.uuid().optional(),
  mealType: mealTypeSchema.optional(),
  consumedAt: z.iso.datetime({ offset: true }).default(() => new Date().toISOString())
});

export const updateMealSchema = z.object({
  mealName: z.string().trim().min(1).max(180),
  mealType: mealTypeSchema,
  consumedAt: z.iso.datetime({ offset: true }),
  items: z.array(mealItemInputSchema.omit({ confidence: true })).min(1).max(50)
});

// A client-generated UUID stays stable while retrying one manual entry.
export const createMealSchema = updateMealSchema.extend({
  requestId: z.uuidv4().optional()
});

export const mealListQuerySchema = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0)
});
