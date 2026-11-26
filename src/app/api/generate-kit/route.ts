import { NextResponse } from "next/server";
import type { GenerateKitResponse, GenerateStageResponse } from "@/types/sdd";
import { resolveTarget } from "@/lib/openrouter";
import { generateKit, runStage } from "@/lib/kit-generator";
import { parseAiRequest, parseStageRequest } from "@/lib/validation";
import { errorResponse, readJson } from "@/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Netlify limita cada función a 60 s: la web llama etapa por etapa (`stage`). */
export const maxDuration = 60;
const WEB_BUDGET_MS = 50_000;

/**
 * - Con `stage`: ejecuta solo esa etapa y devuelve sus archivos (modo usado por la web).
 * - Sin `stage`: ejecuta la cadena completa (útil en servidores sin límite de tiempo).
 */
export async function POST(req: Request): Promise<NextResponse> {
  const started = Date.now();
  try {
    const raw = await readJson(req);
    const base = parseAiRequest(raw);
    const stageReq = parseStageRequest(raw, base);
    const { provider, apiKey, model, displayModel } = resolveTarget(base.apiKey, base.model);
    const input = { provider, apiKey, model, brief: base.brief, history: base.history };

    if (stageReq) {
      const result = await runStage({ ...input, budgetMs: WEB_BUDGET_MS }, stageReq.stage, stageReq.synthesis, stageReq.artifacts);
      const response: GenerateStageResponse = { stage: stageReq.stage, ...result };
      return NextResponse.json(response);
    }

    const { synthesis, files } = await generateKit(input);
    const response: GenerateKitResponse = {
      synthesis,
      files,
      model: displayModel,
      generatedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
    };
    return NextResponse.json(response);
  } catch (err) {
    return errorResponse(err);
  }
}
