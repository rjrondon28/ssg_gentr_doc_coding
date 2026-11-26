import { NextResponse } from "next/server";
import type { ApiErrorBody } from "@/types/sdd";
import { OpenRouterError } from "@/lib/openrouter";
import { ValidationError } from "@/lib/validation";

/** Convierte cualquier error en una respuesta JSON tipada y segura (sin filtrar secretos ni stacks). */
export function errorResponse(err: unknown): NextResponse<ApiErrorBody> {
  if (err instanceof ValidationError) {
    return NextResponse.json({ error: err.message, code: "BAD_REQUEST" }, { status: 400 });
  }
  if (err instanceof OpenRouterError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
  }
  console.error("[sdd-forge] Error no controlado:", err instanceof Error ? err.message : err);
  return NextResponse.json(
    { error: "Error interno del servidor. Revisa la consola del servidor.", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("El cuerpo de la petición no es JSON válido.");
  }
}
