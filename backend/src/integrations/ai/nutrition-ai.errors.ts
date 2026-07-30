import { AppError } from "../../shared/app-error.js";

export type AiFailureCategory =
  | "authentication"
  | "blocked"
  | "empty_response"
  | "invalid_request"
  | "invalid_response"
  | "model_unavailable"
  | "network"
  | "provider"
  | "rate_limit"
  | "timeout";

export class AiFailure extends Error {
  public readonly publicError: AppError | undefined;

  constructor(
    public readonly category: AiFailureCategory,
    public readonly retryable: boolean,
    public readonly providerStatus?: number,
    publicError?: AppError
  ) {
    super(category);
    this.name = "AiFailure";
    this.publicError = publicError;
  }
}

function numericStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("status" in error)) return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

function errorCode(error: unknown): string {
  if (!error || typeof error !== "object" || !("code" in error)) return "";
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code.toUpperCase() : "";
}

export function classifyGeminiError(error: unknown): AiFailure {
  if (error instanceof AiFailure) return error;

  if (error instanceof AppError) {
    if (["INVALID_AI_RESPONSE", "INCONSISTENT_AI_TOTALS"].includes(error.code)) {
      return new AiFailure(
        "invalid_response",
        true,
        undefined,
        new AppError(error.statusCode, error.code, error.message)
      );
    }
    return new AiFailure("provider", false);
  }

  const status = numericStatus(error);
  if (status === 401 || status === 403) return new AiFailure("authentication", false, status);
  if (status === 404) return new AiFailure("model_unavailable", false, status);
  if (status === 408) return new AiFailure("timeout", true, status);
  if (status === 429) return new AiFailure("rate_limit", true, status);
  if (status !== undefined && status >= 500) return new AiFailure("provider", true, status);
  if (status !== undefined && status >= 400) return new AiFailure("invalid_request", false, status);

  const code = errorCode(error);
  if (["ABORT_ERR", "ETIMEDOUT", "ESOCKETTIMEDOUT"].includes(code)) {
    return new AiFailure("timeout", true);
  }
  if (
    ["ECONNRESET", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "ENOTFOUND", "EAI_AGAIN"].includes(
      code
    )
  ) {
    return new AiFailure("network", true);
  }
  if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
    return new AiFailure("timeout", true);
  }
  if (error instanceof SyntaxError) return new AiFailure("invalid_response", true);
  return new AiFailure("provider", false);
}

export function aiFailureToAppError(failure: AiFailure): AppError {
  if (failure.publicError) return failure.publicError;
  switch (failure.category) {
    case "authentication":
      return new AppError(
        503,
        "AI_AUTHENTICATION_FAILED",
        "El servicio de inteligencia artificial no está disponible por un problema de configuración"
      );
    case "blocked":
      return new AppError(
        422,
        "AI_RESPONSE_BLOCKED",
        "El servicio de inteligencia artificial no pudo procesar este contenido"
      );
    case "empty_response":
      return new AppError(
        502,
        "AI_RESPONSE_EMPTY",
        "El servicio de inteligencia artificial devolvió una respuesta vacía"
      );
    case "invalid_request":
      return new AppError(
        502,
        "AI_REQUEST_REJECTED",
        "El servicio de inteligencia artificial rechazó la solicitud"
      );
    case "invalid_response":
      return new AppError(
        502,
        "INVALID_AI_RESPONSE",
        "La respuesta del análisis no tiene el formato esperado"
      );
    case "model_unavailable":
      return new AppError(
        503,
        "AI_MODEL_UNAVAILABLE",
        "El modelo de inteligencia artificial configurado no está disponible"
      );
    case "network":
      return new AppError(
        503,
        "AI_NETWORK_ERROR",
        "No pudimos comunicarnos con el servicio de inteligencia artificial"
      );
    case "rate_limit":
      return new AppError(
        503,
        "AI_RATE_LIMITED",
        "El servicio de inteligencia artificial está temporalmente saturado"
      );
    case "timeout":
      return new AppError(
        504,
        "AI_TIMEOUT",
        "El servicio de inteligencia artificial tardó demasiado en responder"
      );
    default:
      return new AppError(
        502,
        "AI_PROVIDER_ERROR",
        "El servicio de inteligencia artificial no pudo completar la solicitud"
      );
  }
}
