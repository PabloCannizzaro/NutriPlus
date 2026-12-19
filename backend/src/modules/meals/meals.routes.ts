import { execute } from "../../db/pool.js";
import { filters, timeline } from "./timeline.js";
import { photoEnabled, readPhoto, savePhoto } from "../../storage/meal-photos.js";
import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";
import type { AuthenticatedRequest } from "../../shared/types.js";
import { uuidSchema } from "../../shared/validation.js";
import {
  analyzeMealSchema,
  createMealSchema,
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

mealsRouter.get("/capabilities", (_req,res) => { res.json({ photos: photoEnabled(), timeline: true }); });
mealsRouter.get("/timeline", async (req,res) => {
  res.json(await timeline(userIdFrom(req),filters.parse(req.query)));
});
const photos = multer({storage:multer.memoryStorage(),limits:{fileSize:524288,files:2,fields:0}})
  .fields([{name:"detail",maxCount:1},{name:"thumb",maxCount:1}]);
for (const owner of ["draft","meal"] as const) {
  mealsRouter.post(owner==="draft" ? "/drafts/:id/images" : "/:id/images",photos,async(req,res)=>{
    const files = req.files as Record<string,Express.Multer.File[]>;
    const detail=files?.detail?.[0], thumb=files?.thumb?.[0];
    if (!detail || !thumb) throw new AppError(400,"MISSING_IMAGE","Faltan la foto o la miniatura");
    res.status(201).json(await savePhoto(userIdFrom(req),owner,uuidSchema.parse(req.params.id),detail.buffer,thumb.buffer));
  });
}
mealsRouter.get("/:id/images/:image",async(req,res)=>{
  const data = await readPhoto(userIdFrom(req),uuidSchema.parse(req.params.id),uuidSchema.parse(req.params.image),req.query.size==="thumb");
  res.set("Cache-Control","private, no-store").type("image/webp").send(data);
});
mealsRouter.delete("/:id/images/:image",async(req,res)=>{
  await execute("DELETE FROM meal_images WHERE user_id=$1 AND meal_id=$2 AND id=$3",
    [userIdFrom(req),uuidSchema.parse(req.params.id),uuidSchema.parse(req.params.image)]);
  res.sendStatus(204);
});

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

mealsRouter.post("/", async (request, response) => {
  const input = createMealSchema.parse(request.body);
  response.status(201).json(await mealsService.createMeal(userIdFrom(request), input));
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
