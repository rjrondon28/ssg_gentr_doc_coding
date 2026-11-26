/**
 * Lógica de la entrevista compartida por la API web y el CLI.
 */
import { MAX_INTERVIEW_QUESTIONS, type InterviewQuestion, type InterviewTurn, type LlmProvider, type ProjectBrief } from "@/types/sdd";
import { chatCompletion, OpenRouterError } from "@/lib/openrouter";
import { JsonParseError, parseLlmJson } from "@/lib/json";
import { interviewSystemPrompt, interviewUserPrompt } from "@/lib/prompts";

export interface InterviewInput {
  provider: LlmProvider;
  apiKey: string;
  model: string;
  brief: ProjectBrief;
  history: InterviewTurn[];
  /** Presupuesto total de tiempo por llamada (incluye reintentos). */
  budgetMs?: number;
}

/** Mínimo de respuestas antes de aceptar que la IA cierre la entrevista (repotenciación + corte de alcance). */
const MIN_ANSWERS_BEFORE_COMPLETE = 3;

export function completeQuestion(questionNumber: number): InterviewQuestion {
  return { isComplete: true, questionNumber, category: "", question: "", whyItMatters: "", suggestedOptions: [] };
}

/** Normaliza y valida la pregunta devuelta por el modelo. Lanza JsonParseError si es inutilizable. */
function normalizeQuestion(raw: unknown, expectedNumber: number, answered: number): InterviewQuestion {
  if (typeof raw !== "object" || raw === null) throw new JsonParseError("Respuesta no es objeto", String(raw));
  const r = raw as Record<string, unknown>;

  if (r.isComplete === true && answered >= MIN_ANSWERS_BEFORE_COMPLETE) return completeQuestion(expectedNumber);

  const question = typeof r.question === "string" ? r.question.trim() : "";
  if (!question) throw new JsonParseError("Pregunta vacía", JSON.stringify(raw).slice(0, 500));

  const options = Array.isArray(r.suggestedOptions)
    ? r.suggestedOptions
        .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
        .map((o) => o.trim().slice(0, 240))
    : [];
  const unique = [...new Set(options)].slice(0, 3);
  if (unique.length < 2) throw new JsonParseError("Opciones insuficientes", JSON.stringify(raw).slice(0, 500));

  return {
    isComplete: false,
    questionNumber: expectedNumber,
    category: typeof r.category === "string" && r.category.trim() ? r.category.trim() : "General",
    question,
    whyItMatters: typeof r.whyItMatters === "string" ? r.whyItMatters.trim() : "",
    suggestedOptions: unique,
  };
}

/** Devuelve la siguiente pregunta o `isComplete: true`. */
export async function nextInterviewQuestion(input: InterviewInput): Promise<InterviewQuestion> {
  const answered = input.history.length;
  if (answered >= MAX_INTERVIEW_QUESTIONS) return completeQuestion(MAX_INTERVIEW_QUESTIONS);
  const nextNumber = answered + 1;

  const messages = [
    { role: "system" as const, content: interviewSystemPrompt() },
    { role: "user" as const, content: interviewUserPrompt(input.brief, input.history) },
  ];

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chatCompletion({
      provider: input.provider,
      apiKey: input.apiKey,
      model: input.model,
      messages,
      jsonMode: true,
      temperature: attempt === 0 ? 0.6 : 0.2,
      maxTokens: 1200,
      timeoutMs: 45_000,
      budgetMs: input.budgetMs,
    });
    try {
      return normalizeQuestion(parseLlmJson(raw), nextNumber, answered);
    } catch (err) {
      if (!(err instanceof JsonParseError) || attempt === 1) break;
    }
  }
  throw new OpenRouterError(
    "El modelo no devolvió una pregunta con el formato esperado. Reintenta o cambia de modelo.",
    502,
    "INVALID_MODEL_OUTPUT",
  );
}
