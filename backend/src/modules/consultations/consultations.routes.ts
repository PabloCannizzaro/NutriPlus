import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";
import type { AuthenticatedRequest } from "../../shared/types.js";
import { AppError } from "../../shared/app-error.js";
import { consultationListSchema, consultationSchema, textConsultationSchema } from "./consultations.schemas.js";
import * as service from "./consultations.service.js";

export const consultationsRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_IMAGE_BYTES, files: 1 }
});
const limiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false });
const userIdFrom = (request: unknown) => (request as AuthenticatedRequest).auth.userId;

consultationsRouter.post("/", limiter, async (request, response) => {
  const input = textConsultationSchema.parse(request.body);
  response.status(201).json(
    await service.createConsultation({
      userId: userIdFrom(request),
      message: input.message,
      ...(input.requestId ? { requestId: input.requestId } : {}),
      ...(input.threadId ? { threadId: input.threadId } : {})
    })
  );
});

consultationsRouter.post("/image", limiter, upload.single("image"), async (request, response) => {
  if (!request.file) throw new AppError(400, "IMAGE_REQUIRED", "Tomá una fotografía para consultar");
  const input = consultationSchema.parse(request.body);
  response.status(201).json(
    await service.createConsultation({
      userId: userIdFrom(request),
      message: input.message,
      image: request.file.buffer,
      ...(input.threadId ? { threadId: input.threadId } : {})
    })
  );
});

consultationsRouter.get("/", async (request, response) => {
  const query = consultationListSchema.parse(request.query);
  response.json(
    await service.listConsultations(userIdFrom(request), {
      limit: query.limit,
      offset: query.offset,
      ...(query.threadId ? { threadId: query.threadId } : {})
    })
  );
});
