import type { NextFunction, Request, Response } from "express";
import { unauthorized } from "../shared/app-error.js";
import type { AuthenticatedRequest } from "../shared/types.js";
import { verifyAccessToken } from "../modules/auth/token.service.js";

export function authenticate(request: Request, _response: Response, next: NextFunction): void {
  const authorization = request.header("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    next(unauthorized());
    return;
  }
  try {
    const payload = verifyAccessToken(authorization.slice(7));
    (request as AuthenticatedRequest).auth = {
      userId: payload.sub,
      sessionId: payload.sessionId
    };
    next();
  } catch (error) {
    next(error);
  }
}

