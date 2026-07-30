import type { ErrorRequestHandler, RequestHandler } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { AppError } from "../shared/app-error.js";

export const notFoundHandler: RequestHandler = (request, _response, next) => {
  next(new AppError(404, "ROUTE_NOT_FOUND", `No existe ${request.method} ${request.path}`));
};

export const errorHandler: ErrorRequestHandler = (error, request, response, _next) => {
  let normalized: AppError;
  if (error instanceof AppError) {
    normalized = error;
  } else if (error instanceof ZodError) {
    normalized = new AppError(
      400,
      "VALIDATION_ERROR",
      "Revisá los datos enviados",
      error.flatten()
    );
  } else if (error instanceof multer.MulterError) {
    normalized = new AppError(
      error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
      error.code === "LIMIT_FILE_SIZE" ? "IMAGE_TOO_LARGE" : "UPLOAD_ERROR",
      error.code === "LIMIT_FILE_SIZE"
        ? "La imagen supera el tamaño máximo permitido"
        : "No se pudo recibir la imagen"
    );
  } else {
    normalized = new AppError(500, "INTERNAL_ERROR", "Ocurrió un error inesperado");
  }

  if (normalized.statusCode >= 500) {
    const safeError = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      JSON.stringify({
        level: "error",
        requestId: request.header("x-request-id"),
        method: request.method,
        path: request.path,
        error: safeError
      }) + "\n"
    );
  }

  response.status(normalized.statusCode).json({
    error: {
      code: normalized.code,
      message: normalized.message,
      ...(normalized.details !== undefined && env.NODE_ENV !== "production"
        ? { details: normalized.details }
        : {})
    }
  });
};

