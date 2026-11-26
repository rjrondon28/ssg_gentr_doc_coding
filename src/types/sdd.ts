/**
 * Tipos de dominio de SDD Hackathon Forge.
 * Compartidos entre cliente (page.tsx / componentes) y servidor (route handlers).
 */

/* ------------------------------------------------------------------ */
/* Configuración de OpenRouter                                         */
/* ------------------------------------------------------------------ */

export interface OpenRouterConfig {
  /** API Key de OpenRouter. Vacía => el servidor usa process.env.OPENROUTER_API_KEY. */
  apiKey: string;
  /** API Key de Google AI Studio. Vacía => el servidor usa process.env.GEMINI_API_KEY. */
  geminiApiKey: string;
  /** ID de modelo de OpenRouter, p. ej. "anthropic/claude-sonnet-4.6". */
  model: string;
}

/**
 * Proveedor de LLM. Los IDs de modelo con prefijo "aistudio/" van directo a
 * Google AI Studio (GEMINI_API_KEY); el resto, a OpenRouter.
 */
export type LlmProvider = "openrouter" | "aistudio";

export const AISTUDIO_PREFIX = "aistudio/";

export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatCompletionOptions {
  provider: LlmProvider;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  /** Activa response_format: { type: "json_object" }. */
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  /** Timeout por intento en milisegundos. */
  timeoutMs?: number;
  /** Presupuesto total (incluidos reintentos) en ms. Útil en hosting con límite por función. */
  budgetMs?: number;
}

/* ------------------------------------------------------------------ */
/* Fase 1: Brief del hackathon                                         */
/* ------------------------------------------------------------------ */

export type MvpComplexity = "happy-path" | "persistence-auth";

export interface ProjectBrief {
  idea: string;
  stack: string;
  hackathonDuration: string;
  pitchDuration: string;
  complexity: MvpComplexity;
}

/* ------------------------------------------------------------------ */
/* Fase 2: Entrevista                                                  */
/* ------------------------------------------------------------------ */

export const MAX_INTERVIEW_QUESTIONS = 6;

export interface InterviewQuestion {
  isComplete: boolean;
  questionNumber: number;
  category: string;
  question: string;
  whyItMatters: string;
  suggestedOptions: string[];
}

export interface InterviewTurn {
  questionNumber: number;
  category: string;
  question: string;
  whyItMatters: string;
  answer: string;
}

export interface InterviewRequest {
  apiKey?: string;
  model: string;
  brief: ProjectBrief;
  history: InterviewTurn[];
}

export type InterviewResponse = InterviewQuestion;

/* ------------------------------------------------------------------ */
/* Alcance: MVP vs Full-Scope                                          */
/* ------------------------------------------------------------------ */

export type ScopeTier = "mvp-hackathon" | "post-hackathon" | "scale";

export interface WowFeature {
  name: string;
  description: string;
  /** Estimación de esfuerzo en horas dentro del hackathon. */
  effortHours: number;
}

/**
 * Síntesis estructurada que se genera una sola vez a partir del brief + entrevista
 * y alimenta a todos los generadores de Markdown para garantizar coherencia.
 */
export interface ProjectSynthesis {
  productName: string;
  oneLiner: string;
  problem: string;
  targetUsers: string[];
  stack: string;
  mvpScope: string[];
  postHackathonScope: string[];
  scaleScope: string[];
  wowFeatures: WowFeature[];
  outOfScope: string[];
  coreEntities: string[];
  demoScript: string;
  keyDecisions: string[];
}

/* ------------------------------------------------------------------ */
/* Fase 3: Kit SDD                                                     */
/* ------------------------------------------------------------------ */

export const KIT_FILE_PATHS = [
  "AGENTS.md",
  "CLAUDE.md",
  "docs/constitution.md",
  "docs/full-scope-roadmap.md",
  "specs/001-mvp/spec.md",
  "specs/001-mvp/plan.md",
  "specs/001-mvp/tasks.md",
  "PROMPTS-EJECUCION.md",
] as const;

export type KitFilePath = (typeof KIT_FILE_PATHS)[number];

export interface GeneratedFile {
  path: KitFilePath;
  content: string;
}

export interface GenerateKitRequest {
  apiKey?: string;
  model: string;
  brief: ProjectBrief;
  history: InterviewTurn[];
}

/**
 * Etapas del pipeline. La web las ejecuta una por petición (cada una cabe en el
 * límite por función del hosting); el CLI las encadena en proceso.
 */
export const KIT_STAGES = [
  { id: "synthesis", label: "Síntesis canónica del proyecto", files: "MVP vs Full-Scope" },
  { id: "foundation", label: "Spec EARS · Constitución · Roadmap", files: "spec.md · constitution.md · full-scope-roadmap.md" },
  { id: "plan", label: "Plan técnico", files: "plan.md" },
  { id: "execution", label: "Tareas atómicas · Manual del agente", files: "tasks.md · AGENTS.md · CLAUDE.md" },
  { id: "prompts", label: "Prompts de ejecución", files: "PROMPTS-EJECUCION.md" },
] as const;

export type KitStageId = (typeof KIT_STAGES)[number]["id"];

export type KitArtifacts = Partial<Record<KitFilePath, string>>;

export interface GenerateStageRequest extends GenerateKitRequest {
  stage: KitStageId;
  /** Requerida en todas las etapas excepto "synthesis". */
  synthesis?: ProjectSynthesis;
  /** Archivos generados en etapas anteriores. */
  artifacts?: KitArtifacts;
}

export interface GenerateStageResponse {
  stage: KitStageId;
  synthesis?: ProjectSynthesis;
  files: GeneratedFile[];
}

export interface GenerateKitResponse {
  synthesis: ProjectSynthesis;
  files: GeneratedFile[];
  model: string;
  generatedAt: string;
  durationMs: number;
}

/* ------------------------------------------------------------------ */
/* Errores de API                                                      */
/* ------------------------------------------------------------------ */

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "MISSING_API_KEY"
  | "UNAUTHORIZED"
  | "INSUFFICIENT_CREDITS"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR"
  | "TIMEOUT"
  | "INVALID_MODEL_OUTPUT"
  | "INTERNAL_ERROR";

export interface ApiErrorBody {
  error: string;
  code: ApiErrorCode;
}

/* ------------------------------------------------------------------ */
/* Estado de la UI                                                     */
/* ------------------------------------------------------------------ */

export type AppPhase = "brief" | "interview" | "kit";
