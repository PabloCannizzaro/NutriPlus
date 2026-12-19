import { z } from "zod";

export const consultationSchema = z.object({
  threadId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(4000)
});

export const textConsultationSchema = consultationSchema.extend({
  requestId: z.string().uuid().optional()
});

export const consultationListSchema = z.object({
  threadId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0)
});
