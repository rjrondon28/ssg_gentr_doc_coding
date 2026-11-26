/**
 * Validación de entrada en la frontera del sistema (route handlers).
 * Sin dependencias externas: validadores manuales con mensajes claros.
 */
import {
  KIT_FILE_PATHS,
  KIT_STAGES,
  MAX_INTERVIEW_QUESTIONS,
  type InterviewTurn,
  type KitArtifacts,
  type KitFilePath,
  type KitStageId,
  type MvpComplexity,
  type ProjectBrief,
  type ProjectSynthesis,
  type WowFeature,
} from "@/types/sdd";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

const LIMITS = {
  idea: 6000,
  shortField: 300,
  answer: 2000,
  question: 1000,
  apiKey: 300,
  model: 200,
} as const;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, field: string, max: number, required = true): string {
  if (v === undefined || v === null) {
    if (required) throw new ValidationError(`Falta el campo "${field}".`);
    return "";
  }
  if (typeof v !== "string") throw new ValidationError(`"${field}" debe ser texto.`);
  const t = v.trim();
  if (required && !t) throw new ValidationError(`"${field}" no puede estar vacío.`);
  if (t.length > max) throw new ValidationError(`"${field}" supera ${max} caracteres.`);
  return t;
}

const COMPLEXITIES: readonly MvpComplexity[] = ["happy-path", "persistence-auth"];

export function parseBrief(v: unknown): ProjectBrief {
  if (!isRecord(v)) throw new ValidationError('Falta el objeto "brief".');
  const complexity = v.complexity;
  if (typeof complexity !== "string" || !COMPLEXITIES.includes(complexity as MvpComplexity)) {
    throw new ValidationError('"brief.complexity" debe ser "happy-path" o "persistence-auth".');
  }
  const idea = str(v.idea, "brief.idea", LIMITS.idea);
  if (idea.length < 15) throw new ValidationError("Describe la idea con al menos 15 caracteres.");
  return {
    idea,
    stack: str(v.stack, "brief.stack", LIMITS.shortField),
    hackathonDuration: str(v.hackathonDuration, "brief.hackathonDuration", LIMITS.shortField),
    pitchDuration: str(v.pitchDuration, "brief.pitchDuration", LIMITS.shortField),
    complexity: complexity as MvpComplexity,
  };
}

export function parseHistory(v: unknown): InterviewTurn[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new ValidationError('"history" debe ser un arreglo.');
  if (v.length > MAX_INTERVIEW_QUESTIONS) {
    throw new ValidationError(`"history" admite como máximo ${MAX_INTERVIEW_QUESTIONS} turnos.`);
  }
  return v.map((t, i): InterviewTurn => {
    if (!isRecord(t)) throw new ValidationError(`history[${i}] es inválido.`);
    return {
      questionNumber: i + 1,
      category: str(t.category, `history[${i}].category`, LIMITS.shortField, false) || "General",
      question: str(t.question, `history[${i}].question`, LIMITS.question),
      whyItMatters: str(t.whyItMatters, `history[${i}].whyItMatters`, LIMITS.question, false),
      answer: str(t.answer, `history[${i}].answer`, LIMITS.answer),
    };
  });
}

export interface ParsedAiRequest {
  apiKey: string;
  model: string;
  brief: ProjectBrief;
  history: InterviewTurn[];
}

export function parseAiRequest(body: unknown): ParsedAiRequest {
  if (!isRecord(body)) throw new ValidationError("El cuerpo de la petición debe ser un objeto JSON.");
  return {
    apiKey: str(body.apiKey, "apiKey", LIMITS.apiKey, false),
    model: str(body.model, "model", LIMITS.model, false),
    brief: parseBrief(body.brief),
    history: parseHistory(body.history),
  };
}

const MAX_ARTIFACT_CHARS = 300_000;

export interface ParsedStageRequest extends ParsedAiRequest {
  stage: KitStageId;
  synthesis?: ProjectSynthesis;
  artifacts: KitArtifacts;
}

/** Valida una petición por etapas de /api/generate-kit. Devuelve null si no trae `stage`. */
export function parseStageRequest(body: unknown, base: ParsedAiRequest): ParsedStageRequest | null {
  if (!isRecord(body) || body.stage === undefined) return null;
  const stage = body.stage;
  if (typeof stage !== "string" || !KIT_STAGES.some((s) => s.id === stage)) {
    throw new ValidationError(`"stage" debe ser uno de: ${KIT_STAGES.map((s) => s.id).join(", ")}.`);
  }

  const artifacts: KitArtifacts = {};
  if (body.artifacts !== undefined) {
    if (!isRecord(body.artifacts)) throw new ValidationError('"artifacts" debe ser un objeto.');
    for (const [path, content] of Object.entries(body.artifacts)) {
      if (!(KIT_FILE_PATHS as readonly string[]).includes(path)) throw new ValidationError(`Archivo desconocido: ${path}`);
      if (typeof content !== "string") throw new ValidationError(`El contenido de ${path} debe ser texto.`);
      if (content.length > MAX_ARTIFACT_CHARS) throw new ValidationError(`${path} supera el tamaño permitido.`);
      artifacts[path as KitFilePath] = content;
    }
  }

  return {
    ...base,
    stage: stage as KitStageId,
    synthesis: body.synthesis === undefined ? undefined : normalizeSynthesis(body.synthesis, base.brief),
    artifacts,
  };
}

/* ------------------------------------------------------------------ */
/* Normalización de salidas del modelo                                 */
/* ------------------------------------------------------------------ */

function strArray(v: unknown, max = 20): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => (typeof x === "string" ? x.trim() : isRecord(x) ? JSON.stringify(x) : String(x ?? "")))
    .filter(Boolean)
    .slice(0, max);
}

function text(v: unknown, fallback = ""): string {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

export function normalizeSynthesis(raw: unknown, brief: ProjectBrief): ProjectSynthesis {
  if (!isRecord(raw)) throw new ValidationError("La síntesis del modelo no es un objeto.");
  const wow: WowFeature[] = Array.isArray(raw.wowFeatures)
    ? raw.wowFeatures.filter(isRecord).slice(0, 3).map((w) => ({
        name: text(w.name, "Funcionalidad destacada"),
        description: text(w.description),
        effortHours: Number.isFinite(Number(w.effortHours)) ? Math.max(0, Number(w.effortHours)) : 2,
      }))
    : [];
  const mvpScope = strArray(raw.mvpScope);
  if (mvpScope.length === 0) throw new ValidationError("La síntesis no definió el alcance del MVP.");
  return {
    productName: text(raw.productName, "Proyecto Hackathon"),
    oneLiner: text(raw.oneLiner, brief.idea.slice(0, 140)),
    problem: text(raw.problem, brief.idea),
    targetUsers: strArray(raw.targetUsers),
    stack: text(raw.stack, brief.stack),
    mvpScope,
    postHackathonScope: strArray(raw.postHackathonScope),
    scaleScope: strArray(raw.scaleScope),
    wowFeatures: wow,
    outOfScope: strArray(raw.outOfScope),
    coreEntities: strArray(raw.coreEntities),
    demoScript: text(raw.demoScript),
    keyDecisions: strArray(raw.keyDecisions),
  };
}
