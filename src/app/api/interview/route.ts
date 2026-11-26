import { NextResponse } from "next/server";
import { resolveTarget } from "@/lib/openrouter";
import { completeQuestion, nextInterviewQuestion } from "@/lib/interview";
import { MAX_INTERVIEW_QUESTIONS } from "@/types/sdd";
import { parseAiRequest } from "@/lib/validation";
import { errorResponse, readJson } from "@/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
/** Margen bajo el límite de 60 s por función de Netlify. */
const WEB_BUDGET_MS = 50_000;

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const body = parseAiRequest(await readJson(req));
    if (body.history.length >= MAX_INTERVIEW_QUESTIONS) {
      return NextResponse.json(completeQuestion(MAX_INTERVIEW_QUESTIONS));
    }
    const { provider, apiKey, model } = resolveTarget(body.apiKey, body.model);
    const question = await nextInterviewQuestion({
      provider,
      apiKey,
      model,
      brief: body.brief,
      history: body.history,
      budgetMs: WEB_BUDGET_MS,
    });
    return NextResponse.json(question);
  } catch (err) {
    return errorResponse(err);
  }
}
