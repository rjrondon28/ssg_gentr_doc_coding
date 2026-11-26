import { AISTUDIO_PREFIX, type ApiErrorCode, type ChatCompletionOptions, type LlmProvider } from "@/types/sdd";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
/** Endpoint compatible con OpenAI de Google AI Studio (Gemini API). */
const AISTUDIO_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_RETRIES = 2;

export class OpenRouterError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: ApiErrorCode,
  ) {
    super(message);
    this.name = "OpenRouterError";
  }
}

interface OpenRouterResponseBody {
  choices?: Array<{
    message?: { content?: string | null };
    finish_reason?: string | null;
  }>;
  error?: { message?: string; code?: number | string };
}

export interface LlmTarget {
  provider: LlmProvider;
  apiKey: string;
  /** ID de modelo tal como lo espera el proveedor (sin prefijo "aistudio/"). */
  model: string;
  /** ID mostrado al usuario (con prefijo si aplica). */
  displayModel: string;
}

/**
 * Decide proveedor, key y modelo.
 * - "aistudio/<modelo>": Google AI Studio; la key enviada por el cliente tiene prioridad sobre GEMINI_API_KEY.
 * - Cualquier otro ID: OpenRouter; la key enviada por el cliente tiene prioridad sobre OPENROUTER_API_KEY.
 * El cliente es responsable de enviar la key del proveedor correspondiente al modelo elegido.
 */
export function resolveTarget(userKey: string | undefined, model: string | undefined): LlmTarget {
  const displayModel =
    (model ?? "").trim() || (process.env.OPENROUTER_DEFAULT_MODEL ?? "").trim() || "anthropic/claude-sonnet-4.6";

  if (displayModel.startsWith(AISTUDIO_PREFIX)) {
    const apiKey = (userKey ?? "").trim() || (process.env.GEMINI_API_KEY ?? "").trim();
    if (!apiKey) {
      throw new OpenRouterError(
        "Falta la API Key de Google AI Studio. Ingrésala en la barra superior o define GEMINI_API_KEY.",
        400,
        "MISSING_API_KEY",
      );
    }
    const providerModel = displayModel.slice(AISTUDIO_PREFIX.length);
    if (!providerModel) throw new OpenRouterError('Falta el nombre del modelo después de "aistudio/".', 400, "BAD_REQUEST");
    return { provider: "aistudio", apiKey, model: providerModel, displayModel };
  }

  const apiKey = (userKey ?? "").trim() || (process.env.OPENROUTER_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new OpenRouterError(
      "Falta la API Key de OpenRouter. Ingrésala en la barra superior o define OPENROUTER_API_KEY.",
      400,
      "MISSING_API_KEY",
    );
  }
  return { provider: "openrouter", apiKey, model: displayModel, displayModel };
}

const PROVIDER_NAME: Record<LlmProvider, string> = {
  openrouter: "OpenRouter",
  aistudio: "Google AI Studio",
};

function mapStatus(status: number, upstreamMessage: string, provider: LlmProvider): OpenRouterError {
  const name = PROVIDER_NAME[provider];
  const detail = upstreamMessage ? ` Detalle: ${upstreamMessage}` : "";
  // Google responde 400 (no 401) cuando la key es inválida.
  if (status === 400 && /api key not valid|API_KEY_INVALID/i.test(upstreamMessage)) status = 401;
  switch (status) {
    case 400:
      return new OpenRouterError(`Solicitud inválida para ${name} (¿ID de modelo correcto?).${detail}`, 400, "BAD_REQUEST");
    case 401:
    case 403:
      return new OpenRouterError(`API Key de ${name} inválida, revocada o sin permisos.${detail}`, 401, "UNAUTHORIZED");
    case 402:
      return new OpenRouterError(`Créditos insuficientes en ${name}. Recarga saldo o elige un modelo más barato.${detail}`, 402, "INSUFFICIENT_CREDITS");
    case 404:
      return new OpenRouterError(`${name} no encontró el modelo solicitado. Revisa el ID del modelo.${detail}`, 400, "BAD_REQUEST");
    case 408:
      return new OpenRouterError(`${name} agotó el tiempo de espera.${detail}`, 504, "TIMEOUT");
    case 429:
      return new OpenRouterError(`Límite de peticiones alcanzado (429) en ${name}. Espera unos segundos o cambia de modelo.${detail}`, 429, "RATE_LIMITED");
    case 500:
    case 502:
    case 503:
      return new OpenRouterError(`El proveedor del modelo falló o no está disponible (${status}). Reintenta o cambia de modelo.${detail}`, 502, "UPSTREAM_ERROR");
    default:
      return new OpenRouterError(`Error inesperado de ${name} (${status}).${detail}`, status >= 500 ? 502 : status, "UPSTREAM_ERROR");
  }
}

const RETRYABLE = new Set([408, 429, 502, 503, 504]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestOnce(
  opts: ChatCompletionOptions,
  includeResponseFormat: boolean,
  timeoutMs: number,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const body: Record<string, unknown> = {
    model: opts.model,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.4,
  };
  if (opts.maxTokens) body.max_tokens = opts.maxTokens;
  if (opts.jsonMode && includeResponseFormat) body.response_format = { type: "json_object" };

  const isAiStudio = opts.provider === "aistudio";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${opts.apiKey}`,
    "Content-Type": "application/json",
  };
  if (!isAiStudio) {
    headers["HTTP-Referer"] = process.env.OPENROUTER_SITE_URL || "http://localhost:3000";
    headers["X-OpenRouter-Title"] = process.env.OPENROUTER_APP_TITLE || "SDD Hackathon Forge";
    // Alias histórico aceptado por OpenRouter para atribución de la app.
    headers["X-Title"] = process.env.OPENROUTER_APP_TITLE || "SDD Hackathon Forge";
  }

  let res: Response;
  try {
    res = await fetch(isAiStudio ? AISTUDIO_URL : OPENROUTER_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new OpenRouterError(`La llamada a ${PROVIDER_NAME[opts.provider]} superó el tiempo límite.`, 504, "TIMEOUT");
    }
    throw new OpenRouterError(
      `No se pudo conectar con ${PROVIDER_NAME[opts.provider]}: ${err instanceof Error ? err.message : String(err)}`,
      502,
      "UPSTREAM_ERROR",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let data: OpenRouterResponseBody = {};
  try {
    const parsed: unknown = text ? JSON.parse(text) : {};
    // Google a veces envuelve el error en un arreglo: [{ "error": {...} }]
    data = (Array.isArray(parsed) ? (parsed[0] ?? {}) : parsed) as OpenRouterResponseBody;
  } catch {
    if (!res.ok) throw mapStatus(res.status, text.slice(0, 300), opts.provider);
    throw new OpenRouterError(`${PROVIDER_NAME[opts.provider]} devolvió una respuesta no-JSON.`, 502, "UPSTREAM_ERROR");
  }

  if (!res.ok) throw mapStatus(res.status, data.error?.message ?? "", opts.provider);

  // OpenRouter puede responder 200 con un objeto de error del proveedor.
  if (data.error) {
    const code = typeof data.error.code === "number" ? data.error.code : 502;
    throw mapStatus(code, data.error.message ?? "", opts.provider);
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content || !content.trim()) {
    throw new OpenRouterError("El modelo devolvió una respuesta vacía.", 502, "INVALID_MODEL_OUTPUT");
  }
  return content;
}

/**
 * Llama a OpenRouter con reintentos exponenciales para 408/429/5xx.
 * Si el modelo rechaza `response_format` (400), reintenta una vez sin él:
 * el parseo tolerante de JSON se encarga del resto.
 * Con `budgetMs`, ningún intento ni espera sobrepasa el presupuesto total.
 */
export async function chatCompletion(opts: ChatCompletionOptions): Promise<string> {
  let includeResponseFormat = true;
  let lastError: OpenRouterError | null = null;
  const started = Date.now();
  const budget = opts.budgetMs ?? Number.POSITIVE_INFINITY;
  const perAttempt = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const remaining = () => budget - (Date.now() - started);

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0 && remaining() < 5_000) break;
    try {
      return await requestOnce(opts, includeResponseFormat, Math.min(perAttempt, remaining()));
    } catch (err) {
      if (!(err instanceof OpenRouterError)) throw err;
      lastError = err;

      if (err.code === "BAD_REQUEST" && opts.jsonMode && includeResponseFormat) {
        includeResponseFormat = false;
        continue;
      }
      const retryable = RETRYABLE.has(err.status) || err.code === "TIMEOUT";
      if (!retryable || attempt === MAX_RETRIES) throw err;
      const wait = 1000 * 2 ** attempt + Math.floor(Math.random() * 400);
      if (remaining() - wait < 5_000) throw err;
      await sleep(wait);
    }
  }
  throw lastError ?? new OpenRouterError("Fallo desconocido al llamar a OpenRouter.", 502, "UPSTREAM_ERROR");
}
