import { Router } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../../shared/types.js";
import { getDashboard } from "./dashboard.service.js";

export const dashboardRouter = Router();

dashboardRouter.get("/", async (request, response) => {
  const query = z.object({ date: z.iso.date().optional() }).parse(request.query);
  response.json(await getDashboard((request as AuthenticatedRequest).auth.userId, query.date));
});

