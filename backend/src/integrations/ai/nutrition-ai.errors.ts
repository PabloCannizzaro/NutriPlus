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

export interface GeminiProviderErrorLog {
  providerStatus?: number;
  providerMessage?: string;
  providerDetails?: string;
}

const PROVIDER_LOG_MAX_LENGTH = 1_500;
const PROVIDER_JSON_PARSE_MAX_LENGTH = 100_000;
const PROVIDER_DETAIL_MAX_DEPTH = 6;
const PROVIDER_DETAIL_MAX_KEYS = 30;
const PROVIDER_DETAIL_MAX_ITEMS = 20;
const REDACTED = "[REDACTADO]";
const TRUNCATED_SUFFIX = "…[TRUNCADO]";

type UnknownRecord = Record<string, unknown>;

interface GeminiErrorContext {
  root?: UnknownRecord;
  rootError?: UnknownRecord;
  response?: UnknownRecord;
  responseData?: UnknownRecord;
  responseDataError?: UnknownRecord;
  parsedMessage?: UnknownRecord;
  parsedMessageError?: UnknownRecord;
}

function asRecord(value: unknown): UnknownRecord | undefined {
  return typeof value === "object" && value !== null
    ? (value as UnknownRecord)
    : undefined;
}

function readProperty(record: UnknownRecord | undefined, key: string): unknown {
  if (!record) return undefined;
  try {
    return record[key];
  } catch {
    return undefined;
  }
}

function parseJsonRecord(value: unknown): UnknownRecord | undefined {
  if (typeof value !== "string") return asRecord(value);
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > PROVIDER_JSON_PARSE_MAX_LENGTH ||
    (!trimmed.startsWith("{") && !trimmed.startsWith("["))
  ) {
    return undefined;
  }
  try {
    return asRecord(JSON.parse(trimmed));
  } catch {
    return undefined;
  }
}

function geminiErrorContext(error: unknown): GeminiErrorContext {
  const root = asRecord(error);
  const rootError = asRecord(readProperty(root, "error"));
  const response = asRecord(readProperty(root, "response"));
  const responseData = parseJsonRecord(readProperty(response, "data"));
  const responseDataError = asRecord(readProperty(responseData, "error"));
  const parsedMessage = parseJsonRecord(readProperty(root, "message"));
  const parsedMessageError = asRecord(readProperty(parsedMessage, "error"));
  return {
    ...(root === undefined ? {} : { root }),
    ...(rootError === undefined ? {} : { rootError }),
    ...(response === undefined ? {} : { response }),
    ...(responseData === undefined ? {} : { responseData }),
    ...(responseDataError === undefined ? {} : { responseDataError }),
    ...(parsedMessage === undefined ? {} : { parsedMessage }),
    ...(parsedMessageError === undefined ? {} : { parsedMessageError })
  };
}

function httpStatus(value: unknown): number | undefined {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d{3}$/.test(value)
        ? Number(value)
        : undefined;
  return numeric !== undefined &&
    Number.isInteger(numeric) &&
    numeric >= 100 &&
    numeric <= 599
    ? numeric
    : undefined;
}

function numericStatus(error: unknown): number | undefined {
  const context = geminiErrorContext(error);
  const candidates = [
    readProperty(context.root, "status"),
    readProperty(context.root, "statusCode"),
    readProperty(context.root, "code"),
    readProperty(context.response, "status"),
    readProperty(context.response, "statusCode"),
    readProperty(context.responseDataError, "code"),
    readProperty(context.responseDataError, "status"),
    readProperty(context.rootError, "code"),
    readProperty(context.rootError, "status"),
    readProperty(context.parsedMessageError, "code"),
    readProperty(context.parsedMessageError, "status"),
    readProperty(context.responseData, "code"),
    readProperty(context.responseData, "status"),
    readProperty(context.parsedMessage, "code"),
    readProperty(context.parsedMessage, "status")
  ];
  for (const candidate of candidates) {
    const status = httpStatus(candidate);
    if (status !== undefined) return status;
  }
  return undefined;
}

function errorCode(error: unknown): string {
  if (!error || typeof error !== "object" || !("code" in error)) return "";
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code.toUpperCase() : "";
}

function firstString(values: readonly unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

function firstPresent(values: readonly unknown[]): unknown {
  return values.find((value) => value !== undefined && value !== null);
}

function safeObjectKeys(record: UnknownRecord): string[] {
  try {
    return Object.keys(record);
  } catch {
    return [];
  }
}

function findFieldViolations(
  value: unknown,
  depth = 0,
  seen: WeakSet<object> = new WeakSet()
): unknown {
  if (value === null || value === undefined || depth > PROVIDER_DETAIL_MAX_DEPTH) {
    return undefined;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, PROVIDER_DETAIL_MAX_ITEMS)) {
      const found = findFieldViolations(item, depth + 1, seen);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  const record = asRecord(value);
  if (!record || seen.has(record)) return undefined;
  seen.add(record);
  const direct = readProperty(record, "fieldViolations");
  if (direct !== undefined && direct !== null) return direct;
  for (const key of safeObjectKeys(record).slice(0, PROVIDER_DETAIL_MAX_KEYS)) {
    const found = findFieldViolations(readProperty(record, key), depth + 1, seen);
    if (found !== undefined) return found;
  }
  return undefined;
}

function truncateProviderLog(value: string): string {
  if (value.length <= PROVIDER_LOG_MAX_LENGTH) return value;
  return `${value.slice(0, PROVIDER_LOG_MAX_LENGTH - TRUNCATED_SUFFIX.length)}${TRUNCATED_SUFFIX}`;
}

function sanitizeProviderLog(value: string, knownSecrets: readonly string[]): string {
  let sanitized = value;
  for (const secret of knownSecrets) {
    if (secret.length >= 6) sanitized = sanitized.replaceAll(secret, REDACTED);
  }

  sanitized = sanitized
    .replace(
      /data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=_-]+/gi,
      "[IMAGEN BASE64 REDACTADA]"
    )
    .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[DATABASE_URL REDACTADA]")
    .replace(/\bBearer\s+[a-z0-9._~+/=-]+/gi, `Bearer ${REDACTED}`)
    .replace(
      /\b[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\b/g,
      "[JWT REDACTADO]"
    )
    .replace(/\bAIza[a-zA-Z0-9_-]{20,}\b/g, "[API KEY REDACTADA]")
    .replace(
      /\b([a-z][a-z0-9+.-]*:\/\/)[^/@\s:]+:[^/@\s]+@/gi,
      "$1[CREDENCIALES REDACTADAS]@"
    )
    .replace(
      /("(?:api[_-]?key|gemini[_-]?api[_-]?key|password|contraseña|authorization|access[_-]?token|refresh[_-]?token|token|secret|database[_-]?url|prompt|systemInstruction|contents|inlineData|image|imageData|photo|base64|data)"\s*:\s*)("(?:\\.|[^"])*"|[^,}\s]+)/gi,
      `$1"${REDACTED}"`
    )
    .replace(
      /\b(api[_-]?key|gemini[_-]?api[_-]?key|password|contraseña|authorization|access[_-]?token|refresh[_-]?token|token|secret|database[_-]?url|prompt|systemInstruction|contents|inlineData|image|imageData|photo|base64)\b(\s*[:=]\s*)(?:"(?:\\.|[^"])*"|'[^']*'|[^\s,;]+)/gi,
      `$1$2${REDACTED}`
    )
    .replace(
      /(?<![a-zA-Z0-9+/_-])[a-zA-Z0-9+/_-]{80,}={0,2}(?![a-zA-Z0-9+/=_-])/g,
      "[BASE64 REDACTADO]"
    );

  return sanitized;
}

function isSensitiveDetailKey(key: string): boolean {
  return /^(?:api[_-]?key|gemini[_-]?api[_-]?key|password|contraseña|authorization|access[_-]?token|refresh[_-]?token|token|secret|database[_-]?url|prompt|systemInstruction|contents|inlineData|image|imageData|photo|base64|data|request|headers)$/i.test(
    key
  );
}

function normalizeProviderDetail(
  value: unknown,
  knownSecrets: readonly string[],
  depth = 0,
  seen: WeakSet<object> = new WeakSet()
): unknown {
  if (value === null || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") {
    return truncateProviderLog(sanitizeProviderLog(value, knownSecrets));
  }
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Uint8Array) return "[BINARIO REDACTADO]";
  if (depth >= PROVIDER_DETAIL_MAX_DEPTH) return "[PROFUNDIDAD TRUNCADA]";
  if (Array.isArray(value)) {
    const normalized = value
      .slice(0, PROVIDER_DETAIL_MAX_ITEMS)
      .map((item) => normalizeProviderDetail(item, knownSecrets, depth + 1, seen));
    if (value.length > PROVIDER_DETAIL_MAX_ITEMS) normalized.push("[ELEMENTOS TRUNCADOS]");
    return normalized;
  }
  const record = asRecord(value);
  if (!record) return String(value);
  if (seen.has(record)) return "[REFERENCIA CIRCULAR]";
  seen.add(record);
  const result: UnknownRecord = {};
  const keys = safeObjectKeys(record);
  for (const key of keys.slice(0, PROVIDER_DETAIL_MAX_KEYS)) {
    const nested = readProperty(record, key);
    if (nested === undefined) continue;
    result[key] = isSensitiveDetailKey(key)
      ? REDACTED
      : normalizeProviderDetail(nested, knownSecrets, depth + 1, seen);
  }
  if (keys.length > PROVIDER_DETAIL_MAX_KEYS) result["_truncatedKeys"] = true;
  return result;
}

function serializeProviderDetails(
  value: unknown,
  knownSecrets: readonly string[]
): string | undefined {
  try {
    const normalized = normalizeProviderDetail(value, knownSecrets);
    const serialized =
      typeof normalized === "string" ? normalized : JSON.stringify(normalized);
    if (!serialized) return undefined;
    return truncateProviderLog(sanitizeProviderLog(serialized, knownSecrets));
  } catch {
    return undefined;
  }
}

export function extractGeminiProviderError(
  error: unknown,
  knownSecrets: readonly string[] = []
): GeminiProviderErrorLog {
  const context = geminiErrorContext(error);
  const rootMessage = firstString([readProperty(context.root, "message")]);
  const providerMessage = firstString([
    readProperty(context.responseDataError, "message"),
    readProperty(context.rootError, "message"),
    readProperty(context.parsedMessageError, "message"),
    readProperty(context.responseData, "message"),
    readProperty(context.parsedMessage, "message"),
    context.parsedMessage === undefined ? rootMessage : undefined,
    typeof error === "string" ? error : undefined
  ]);
  const providerStatusText = firstString([
    readProperty(context.responseDataError, "status"),
    readProperty(context.rootError, "status"),
    readProperty(context.parsedMessageError, "status"),
    readProperty(context.responseData, "status"),
    readProperty(context.parsedMessage, "status")
  ]);
  const details = firstPresent([
    readProperty(context.responseDataError, "details"),
    readProperty(context.rootError, "details"),
    readProperty(context.parsedMessageError, "details"),
    readProperty(context.responseData, "details"),
    readProperty(context.parsedMessage, "details"),
    readProperty(context.root, "details")
  ]);
  const fieldViolations =
    firstPresent([
      readProperty(context.responseDataError, "fieldViolations"),
      readProperty(context.rootError, "fieldViolations"),
      readProperty(context.parsedMessageError, "fieldViolations"),
      readProperty(context.responseData, "fieldViolations"),
      readProperty(context.parsedMessage, "fieldViolations"),
      readProperty(context.root, "fieldViolations")
    ]) ?? findFieldViolations(details);

  const providerDetails: UnknownRecord = {};
  if (providerStatusText !== undefined && httpStatus(providerStatusText) === undefined) {
    providerDetails["status"] = providerStatusText;
  }
  if (fieldViolations !== undefined) providerDetails["fieldViolations"] = fieldViolations;
  if (details !== undefined) providerDetails["details"] = details;

  const status = numericStatus(error);
  const sanitizedMessage =
    providerMessage === undefined
      ? undefined
      : truncateProviderLog(sanitizeProviderLog(providerMessage, knownSecrets));
  const serializedDetails =
    Object.keys(providerDetails).length === 0
      ? undefined
      : serializeProviderDetails(providerDetails, knownSecrets);

  return {
    ...(status === undefined ? {} : { providerStatus: status }),
    ...(sanitizedMessage === undefined ? {} : { providerMessage: sanitizedMessage }),
    ...(serializedDetails === undefined ? {} : { providerDetails: serializedDetails })
  };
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
