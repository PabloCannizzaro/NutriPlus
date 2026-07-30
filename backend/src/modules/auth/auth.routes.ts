import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../../middleware/auth.js";
import type { AuthenticatedRequest } from "../../shared/types.js";
import { loginSchema, refreshSchema, registerSchema } from "./auth.schemas.js";
import * as authService from "./auth.service.js";

export const authRouter = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1_000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Demasiados intentos. Probá nuevamente más tarde." } }
});

authRouter.post("/register", limiter, async (request, response) => {
  const result = await authService.register(registerSchema.parse(request.body));
  response.status(201).json(result);
});

authRouter.post("/login", limiter, async (request, response) => {
  response.json(await authService.login(loginSchema.parse(request.body)));
});

authRouter.post("/refresh", limiter, async (request, response) => {
  const input = refreshSchema.parse(request.body);
  response.json(await authService.refresh(input.refreshToken));
});

authRouter.post("/logout", authenticate, async (request, response) => {
  const { userId, sessionId } = (request as AuthenticatedRequest).auth;
  await authService.logout(sessionId, userId);
  response.status(204).send();
});

