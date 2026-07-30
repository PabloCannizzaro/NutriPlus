export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (message = "Recurso no encontrado") =>
  new AppError(404, "NOT_FOUND", message);

export const forbidden = (message = "No tenés permiso para acceder a este recurso") =>
  new AppError(403, "FORBIDDEN", message);

export const unauthorized = (message = "Tu sesión no es válida o expiró") =>
  new AppError(401, "UNAUTHORIZED", message);

