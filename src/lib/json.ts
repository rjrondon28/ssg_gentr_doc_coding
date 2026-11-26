/**
 * Utilidades para limpiar respuestas de LLM antes de parsearlas.
 * Muchos modelos envuelven el contenido en bloques ```json ... ``` o ```markdown ... ```
 * aunque se les pida lo contrario.
 */

const FENCE_RE = /^\s*```[a-zA-Z0-9_-]*\s*\n([\s\S]*?)\n?```\s*$/;

/** Elimina un bloque de código Markdown que envuelve TODA la respuesta. */
export function stripOuterFence(raw: string): string {
  const trimmed = raw.trim();
  const match = FENCE_RE.exec(trimmed);
  return match?.[1] !== undefined ? match[1].trim() : trimmed;
}

/** Elimina bloques de razonamiento (<think>...</think>) que emiten algunos modelos (p. ej. DeepSeek R1). */
export function stripReasoning(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

/**
 * Extrae el primer objeto JSON balanceado del texto, respetando strings y escapes.
 * Devuelve null si no encuentra uno completo.
 */
function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export class JsonParseError extends Error {
  constructor(
    message: string,
    public readonly raw: string,
  ) {
    super(message);
    this.name = "JsonParseError";
  }
}

/**
 * Parsea JSON proveniente de un LLM de forma tolerante:
 * 1. Quita bloques <think>.
 * 2. Quita fences ```json.
 * 3. Intenta JSON.parse directo; si falla, extrae el primer objeto balanceado.
 */
export function parseLlmJson<T = unknown>(raw: string): T {
  const cleaned = stripOuterFence(stripReasoning(raw));
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const candidate = extractFirstJsonObject(cleaned);
    if (candidate) {
      try {
        return JSON.parse(candidate) as T;
      } catch {
        /* cae al error final */
      }
    }
    throw new JsonParseError("El modelo no devolvió un JSON válido.", raw.slice(0, 2000));
  }
}

/** Limpia una respuesta que debe ser Markdown puro. */
export function cleanMarkdown(raw: string): string {
  return stripOuterFence(stripReasoning(raw)).replace(/\r\n/g, "\n").trim() + "\n";
}
