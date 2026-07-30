import { Router } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../../shared/types.js";
import * as service from "./reports.service.js";

export const reportsRouter = Router();
const userIdFrom = (request: unknown) => (request as AuthenticatedRequest).auth.userId;

reportsRouter.get("/daily", async (request, response) => {
  const query = z.object({ date: z.iso.date().optional() }).parse(request.query);
  response.json(await service.dailyReport(userIdFrom(request), query.date));
});

reportsRouter.get("/weekly", async (request, response) => {
  const query = z.object({ endDate: z.iso.date().optional() }).parse(request.query);
  response.json(await service.weeklyReport(userIdFrom(request), query.endDate));
});

reportsRouter.get("/monthly", async (request, response) => {
  const query = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }).parse(request.query);
  response.json(await service.monthlyReport(userIdFrom(request), query.month));
});

export const streakRouter = Router();
streakRouter.get("/", async (request, response) => {
  response.json(await service.streakReport(userIdFrom(request)));
});

