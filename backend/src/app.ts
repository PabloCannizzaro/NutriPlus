import { workouts } from "./modules/workouts/routes.js";
import crypto from "node:crypto";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { authenticate } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/errors.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { consultationsRouter } from "./modules/consultations/consultations.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { mealsRouter } from "./modules/meals/meals.routes.js";
import { reportsRouter, streakRouter } from "./modules/reports/reports.routes.js";
import { userRouter } from "./modules/user/user.routes.js";

export function createApp() {
  const app = express();
  if (env.TRUST_PROXY) app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: env.NODE_ENV === "development" ? true : env.APP_ORIGIN,
      methods: ["GET", "POST", "PUT", "DELETE"],
      allowedHeaders: ["authorization", "content-type", "x-request-id"],
      maxAge: 86_400
    })
  );
  app.use((request, response, next) => {
    const requestId = request.header("x-request-id") ?? crypto.randomUUID();
    response.setHeader("x-request-id", requestId);
    next();
  });
  app.use(express.json({ limit: "256kb" }));
  app.use(express.urlencoded({ extended: false, limit: "64kb" }));

  app.get("/health", (_request, response) => {
    response.json({ status: "ok", service: "m-team-nutri-backend" });
  });
  app.use("/api/auth", authRouter);
  app.use("/api/user", authenticate, userRouter);
  app.use("/api/workouts", authenticate, workouts);
  app.use("/api/dashboard", authenticate, dashboardRouter);
  app.use("/api/meals", authenticate, mealsRouter);
  app.use("/api/consultations", authenticate, consultationsRouter);
  app.use("/api/reports", authenticate, reportsRouter);
  app.use("/api/streak", authenticate, streakRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
