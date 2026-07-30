import { Router } from "express";
import type { AuthenticatedRequest } from "../../shared/types.js";
import { goalTypeSchema, paginationSchema } from "../../shared/validation.js";
import {
  exerciseProfileSchema,
  updateGoalSchema,
  updateProfileSchema,
  weightSchema
} from "./user.schemas.js";
import * as userService from "./user.service.js";

export const userRouter = Router();

const userIdFrom = (request: unknown) => (request as AuthenticatedRequest).auth.userId;

userRouter.get("/profile", async (request, response) => {
  response.json(await userService.getProfile(userIdFrom(request)));
});

userRouter.put("/profile", async (request, response) => {
  response.json(
    await userService.updateProfile(userIdFrom(request), updateProfileSchema.parse(request.body))
  );
});

userRouter.put("/exercise-profile", async (request, response) => {
  response.json(
    await userService.updateExerciseProfile(
      userIdFrom(request),
      exerciseProfileSchema.parse(request.body)
    )
  );
});

userRouter.get("/goal/recommendation", async (request, response) => {
  const goalType = goalTypeSchema.parse(request.query.goalType);
  response.json(await userService.previewGoal(userIdFrom(request), goalType));
});

userRouter.put("/goal", async (request, response) => {
  response.json(await userService.updateGoal(userIdFrom(request), updateGoalSchema.parse(request.body)));
});

userRouter.post("/weight", async (request, response) => {
  response.status(201).json(
    await userService.addWeight(userIdFrom(request), weightSchema.parse(request.body))
  );
});

userRouter.get("/weight-history", async (request, response) => {
  const page = paginationSchema.parse(request.query);
  response.json(await userService.getWeightHistory(userIdFrom(request), page.limit, page.offset));
});

