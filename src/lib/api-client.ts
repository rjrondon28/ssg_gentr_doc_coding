"use client";

import type { ApiErrorBody } from "@/types/sdd";

export class ClientApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ClientApiError";
  }
}

/** POST JSON tipado con mensajes de error legibles para la UI. */
export async function postJson<TResponse>(url: string, body: unknown, signal?: AbortSignal): Promise<TResponse> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ClientApiError("Operación cancelada.", 0, "ABORTED");
    }
    throw new ClientApiError("No se pudo contactar con el servidor. ¿Está corriendo `npm run dev`?", 0, "NETWORK");
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new ClientApiError(
      res.ok
        ? "El servidor devolvió una respuesta no válida."
        : `El servidor respondió ${res.status} sin cuerpo JSON (¿timeout de la plataforma?).`,
      res.status,
      "INVALID_RESPONSE",
    );
  }

  if (!res.ok) {
    const e = data as Partial<ApiErrorBody> | null;
    throw new ClientApiError(e?.error ?? `Error ${res.status}`, res.status, e?.code ?? "UNKNOWN");
  }
  return data as TResponse;
}
