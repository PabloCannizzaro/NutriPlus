import { z } from "zod";

export const uuidSchema = z.string().uuid();
export const isoDateSchema = z.iso.date();
export const isoDateTimeSchema = z.iso.datetime({ offset: true });
export const goalTypeSchema = z.enum(["definition", "maintain_weight", "gradual_loss", "muscle_gain"]);
export const mealTypeSchema = z.enum(["breakfast", "lunch", "snack", "dinner", "other"]);

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0)
});
