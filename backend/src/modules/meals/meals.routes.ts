import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";
import type { AuthenticatedRequest } from "../../shared/types.js";
import { uuidSchema } from "../../shared/validation.js";
import {
  analyzeMealSchema,
  confirmDraftSchema,
  mealListQuerySchema,
  updateDraftSchema,
  updateMealSchema
} from "./meals.schemas.js";
import * as mealsService from "./meals.service.js";
import { AppError } from "../../shared/app-error.js";

export const mealsRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_IMAGE_BYTES, files: 1, fields: 10 }
});
const aiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false
});
const userIdFrom = (request: unknown) => (request as AuthenticatedRequest).auth.userId;

mealsRouter.post("/analyze", aiLimiter, upload.single("image"), async (request, response) => {
  if (!request.file) throw new AppError(400, "IMAGE_REQUIRED", "Tomá una fotografía para analizar");
  const input = analyzeMealSchema.parse({
    contextText: request.body.contextText,
    mealType: request.body.mealType
  });
  response.status(201).json(await mealsService.analyzeMeal(userIdFrom(request), request.file.buffer, input));
});

mealsRouter.get("/drafts/:id", async (request, response) => {
  response.json(await mealsService.getDraft(userIdFrom(request), uuidSchema.parse(request.params.id)));
});

mealsRouter.put("/drafts/:id", async (request, response) => {
  response.json(
    await mealsService.updateDraft(
      userIdFrom(request),
      uuidSchema.parse(request.params.id),
      updateDraftSchema.parse(request.body)
    )
  );
});

mealsRouter.delete("/drafts/:id", async (request, response) => {
  await mealsService.discardDraft(userIdFrom(request), uuidSchema.parse(request.params.id));
  response.status(204).send();
});

mealsRouter.post("/drafts/:id/confirm", async (request, response) => {
  response.status(201).json(
    await mealsService.confirmDraft(
      userIdFrom(request),
      uuidSchema.parse(request.params.id),
      confirmDraftSchema.parse(request.body)
    )
  );
});

mealsRouter.get("/", async (request, response) => {
  response.json(await mealsService.listMeals(userIdFrom(request), mealListQuerySchema.parse(request.query)));
});

mealsRouter.get("/:id", async (request, response) => {
  response.json(await mealsService.getMeal(userIdFrom(request), uuidSchema.parse(request.params.id)));
});

mealsRouter.put("/:id", async (request, response) => {
  response.json(
    await mealsService.updateMeal(
      userIdFrom(request),
      uuidSchema.parse(request.params.id),
      updateMealSchema.parse(request.body)
    )
  );
});

mealsRouter.delete("/:id", async (request, response) => {
  await mealsService.deleteMeal(userIdFrom(request), uuidSchema.parse(request.params.id));
  response.status(204).send();
});

