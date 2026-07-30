import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";
import dotenv from "dotenv";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { extractGeminiProviderError } from "../integrations/ai/nutrition-ai.errors.js";
import { mealAnalysisJsonSchema } from "../integrations/ai/nutrition-ai.schemas.js";

dotenv.config({ path: path.resolve(process.cwd(), "../.env"), quiet: true });
dotenv.config({ quiet: true });

const DEFAULT_MODEL = "gemini-3.1-flash-lite";
const REQUEST_TIMEOUT_MS = 60_000;

// PNG 1x1 válido generado localmente. No contiene fotografías ni datos de usuario.
const SYNTHETIC_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489" +
    "0000000d49444154789c6360f8cff000000401010899c2c70000000049454e44ae426082",
  "hex"
);

const MINIMAL_JSON_SCHEMA = {
  type: "object",
  properties: {
    result: { type: "string" }
  },
  required: ["result"],
  additionalProperties: false
} as const;

const OMIT_PROPERTY_ORDERING = new Set(["propertyOrdering"]);
const OMIT_NUMERIC_LIMITS = new Set(["minimum", "maximum", "minItems", "maxItems"]);
const OMIT_NUMBER_BOUNDS = new Set(["minimum", "maximum"]);
const OMIT_ARRAY_BOUNDS = new Set(["minItems", "maxItems"]);
const OMIT_MINIMUM = new Set(["minimum"]);
const OMIT_MAXIMUM = new Set(["maximum"]);
const OMIT_MIN_ITEMS = new Set(["minItems"]);
const OMIT_MAX_ITEMS = new Set(["maxItems"]);

interface DiagnosticCase {
  name: string;
  request: () => GenerateContentParameters;
}

interface DiagnosticResult {
  name: string;
  result: "PASS" | "FAIL";
  status: number | null;
  message: string | null;
  durationMs: number;
  responseLength: number;
  stage?: "request" | "response_read";
  errorName?: string;
  localStack?: string;
}

export interface DiagnosticErrorDescription {
  status: number | null;
  message: string;
  errorName: string;
  localStack?: string;
}

export interface DiagnosticResponseDescription {
  status: number;
  responseLength: number;
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | undefined {
  return typeof value === "object" && value !== null
    ? (value as UnknownRecord)
    : undefined;
}

function safeProperty(record: UnknownRecord | undefined, key: string): unknown {
  if (!record) return undefined;
  try {
    return record[key];
  } catch {
    return undefined;
  }
}

function safeString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function sanitizeDiagnosticText(value: string, knownSecrets: readonly string[]): string {
  try {
    return (
      extractGeminiProviderError({ message: value }, knownSecrets).providerMessage ??
      "Mensaje no disponible"
    );
  } catch {
    return "Mensaje no disponible";
  }
}

export function describeDiagnosticError(
  error: unknown,
  knownSecrets: readonly string[] = []
): DiagnosticErrorDescription {
  try {
    const record = asRecord(error);
    const extracted = (() => {
      try {
        return extractGeminiProviderError(error, knownSecrets);
      } catch {
        return {};
      }
    })();
    const directStatus = safeProperty(record, "status");
    const directStatusCode = safeProperty(record, "statusCode");
    const directCode = safeProperty(record, "code");
    const numericStatus = [directStatus, directStatusCode, directCode]
      .map((value) =>
        typeof value === "number"
          ? value
          : typeof value === "string" && /^\d{3}$/.test(value)
            ? Number(value)
            : undefined
      )
      .find((value) => value !== undefined && value >= 100 && value <= 599);
    const rawMessage =
      extracted.providerMessage ??
      safeString(safeProperty(record, "message")) ??
      (typeof error === "string" ? error : undefined) ??
      "Error desconocido";
    const errorName =
      safeString(safeProperty(record, "name")) ??
      (error === undefined ? "UndefinedError" : "UnknownError");
    const rawStack = safeString(safeProperty(record, "stack"));
    const localStack =
      rawStack === undefined
        ? undefined
        : sanitizeDiagnosticText(
            rawStack.split(/\r?\n/).slice(0, 6).join("\n"),
            knownSecrets
          );

    return {
      status: extracted.providerStatus ?? numericStatus ?? null,
      message: sanitizeDiagnosticText(rawMessage, knownSecrets),
      errorName,
      ...(localStack === undefined ? {} : { localStack })
    };
  } catch {
    return {
      status: null,
      message: "Error desconocido",
      errorName: "UnknownError"
    };
  }
}

function httpStatusFromResponse(response: unknown): number {
  const responseRecord = asRecord(response);
  const sdkHttpResponse = asRecord(safeProperty(responseRecord, "sdkHttpResponse"));
  const responseInternal = asRecord(safeProperty(sdkHttpResponse, "responseInternal"));
  const status = safeProperty(responseInternal, "status");
  return typeof status === "number" && status >= 100 && status <= 599 ? status : 200;
}

function textFromCandidates(response: unknown): string {
  const responseRecord = asRecord(response);
  const candidates = safeProperty(responseRecord, "candidates");
  if (!Array.isArray(candidates)) return "";
  const texts: string[] = [];
  for (const candidate of candidates) {
    const content = asRecord(safeProperty(asRecord(candidate), "content"));
    const parts = safeProperty(content, "parts");
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      const text = safeProperty(asRecord(part), "text");
      if (typeof text === "string") texts.push(text);
    }
  }
  return texts.join("");
}

export function readDiagnosticResponse(response: unknown): DiagnosticResponseDescription {
  const status = httpStatusFromResponse(response);
  const directText = safeProperty(asRecord(response), "text");
  const text = typeof directText === "string" ? directText : textFromCandidates(response);
  return {
    status,
    responseLength: text.length
  };
}

function schemaWithoutKeywords(value: unknown, omitted: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => schemaWithoutKeywords(item, omitted));
  }
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !omitted.has(key))
      .map(([key, nested]) => [key, schemaWithoutKeywords(nested, omitted)])
  );
}

export function buildMealSchemaVariant(omitted: ReadonlySet<string>): unknown {
  return schemaWithoutKeywords(structuredClone(mealAnalysisJsonSchema), omitted);
}

function requestConfig(responseJsonSchema?: unknown) {
  return {
    httpOptions: {
      timeout: REQUEST_TIMEOUT_MS,
      retryOptions: { attempts: 1 }
    },
    ...(responseJsonSchema === undefined
      ? {}
      : {
          responseMimeType: "application/json",
          responseJsonSchema
        })
  };
}

function textContents(text: string) {
  return [
    {
      role: "user",
      parts: [{ text }]
    }
  ];
}

function imageContents(text: string) {
  return [
    {
      role: "user",
      parts: [
        { text },
        {
          inlineData: {
            mimeType: "image/png",
            data: SYNTHETIC_PNG.toString("base64")
          }
        }
      ]
    }
  ];
}

export function diagnosticCases(model: string): DiagnosticCase[] {
  const textPrompt = "Respondé brevemente a esta prueba técnica.";
  const imagePrompt = "Describí brevemente esta imagen sintética de diagnóstico.";
  const jsonPrompt = "Devolvé un objeto JSON válido que cumpla exactamente el esquema.";
  const mealPrompt =
    "Analizá esta imagen sintética como una prueba técnica y devolvé un resultado que cumpla el esquema.";

  return [
    {
      name: "A. Texto solamente, sin JSON Schema",
      request: () => ({
        model,
        contents: textContents(textPrompt),
        config: requestConfig()
      })
    },
    {
      name: "B. Imagen PNG + texto, sin JSON Schema",
      request: () => ({
        model,
        contents: imageContents(imagePrompt),
        config: requestConfig()
      })
    },
    {
      name: "C. Texto solamente + esquema mínimo",
      request: () => ({
        model,
        contents: textContents(jsonPrompt),
        config: requestConfig(MINIMAL_JSON_SCHEMA)
      })
    },
    {
      name: "D. Imagen PNG + texto + esquema mínimo",
      request: () => ({
        model,
        contents: imageContents(jsonPrompt),
        config: requestConfig(MINIMAL_JSON_SCHEMA)
      })
    },
    {
      name: "E. Imagen PNG + texto + mealAnalysisJsonSchema completo",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(new Set()))
      })
    },
    {
      name: "F. Imagen PNG + texto + esquema sin propertyOrdering",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(OMIT_PROPERTY_ORDERING))
      })
    },
    {
      name: "G. Imagen PNG + texto + esquema sin límites numéricos",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(OMIT_NUMERIC_LIMITS))
      })
    },
    {
      name: "H. Imagen PNG + texto + esquema sin minimum ni maximum",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(OMIT_NUMBER_BOUNDS))
      })
    },
    {
      name: "I. Imagen PNG + texto + esquema sin minItems ni maxItems",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(OMIT_ARRAY_BOUNDS))
      })
    },
    {
      name: "J. Imagen PNG + texto + esquema sin minimum",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(OMIT_MINIMUM))
      })
    },
    {
      name: "K. Imagen PNG + texto + esquema sin maximum",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(OMIT_MAXIMUM))
      })
    },
    {
      name: "L. Imagen PNG + texto + esquema sin minItems",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(OMIT_MIN_ITEMS))
      })
    },
    {
      name: "M. Imagen PNG + texto + esquema sin maxItems",
      request: () => ({
        model,
        contents: imageContents(mealPrompt),
        config: requestConfig(buildMealSchemaVariant(OMIT_MAX_ITEMS))
      })
    }
  ];
}

async function executeCase(
  client: GoogleGenAI,
  diagnosticCase: DiagnosticCase,
  apiKey: string
): Promise<DiagnosticResult> {
  const startedAt = performance.now();
  let response: unknown;
  try {
    response = await client.models.generateContent(diagnosticCase.request());
  } catch (error) {
    return failureResult(
      diagnosticCase.name,
      "request",
      error,
      apiKey,
      startedAt
    );
  }

  try {
    const responseDescription = readDiagnosticResponse(response);
    return {
      name: diagnosticCase.name,
      result: "PASS",
      status: responseDescription.status,
      message: null,
      durationMs: Math.round(performance.now() - startedAt),
      responseLength: responseDescription.responseLength
    };
  } catch (error) {
    return failureResult(
      diagnosticCase.name,
      "response_read",
      error,
      apiKey,
      startedAt
    );
  }
}

function failureResult(
  name: string,
  stage: "request" | "response_read",
  error: unknown,
  apiKey: string,
  startedAt: number
): DiagnosticResult {
  try {
    const description = describeDiagnosticError(error, [apiKey]);
    const unexpected = description.status === null;
    return {
      name,
      result: "FAIL",
      status: description.status,
      message: description.message,
      durationMs: Math.round(performance.now() - startedAt),
      responseLength: 0,
      stage,
      ...(unexpected ? { errorName: description.errorName } : {}),
      ...(unexpected && description.localStack !== undefined
        ? { localStack: description.localStack }
        : {})
    };
  } catch {
    return {
      name,
      result: "FAIL",
      status: null,
      message: "No se pudo describir el error de forma segura",
      durationMs: Math.round(performance.now() - startedAt),
      responseLength: 0,
      stage,
      errorName: "UnknownError"
    };
  }
}

export async function main(): Promise<number> {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim() ?? "";
  if (!apiKey) {
    console.error(
      JSON.stringify({
        error: "No se pudo iniciar el diagnóstico: falta GEMINI_API_KEY"
      })
    );
    return 1;
  }

  const model = process.env["GEMINI_MODEL"]?.trim() || DEFAULT_MODEL;
  const client = new GoogleGenAI({ apiKey });
  for (const diagnosticCase of diagnosticCases(model)) {
    const result = await executeCase(client, diagnosticCase, apiKey);
    console.log(JSON.stringify(result));
  }
  return 0;
}

const entryPoint = process.argv[1];
if (
  entryPoint !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(entryPoint)).href
) {
  process.exitCode = await main();
}
