/**
 * Pipeline de generación del Kit SDD (servidor y CLI).
 *
 * Etapas (las llamadas dentro de una etapa corren en paralelo):
 *   synthesis   Síntesis canónica (JSON)                    -> fuente de verdad común
 *   foundation  spec.md · constitution.md · full-scope-roadmap.md
 *   plan        plan.md                                     (depende de spec)
 *   execution   tasks.md · AGENTS.md · CLAUDE.md            (dependen de spec + plan)
 *   prompts     PROMPTS-EJECUCION.md                        (depende de tasks)
 *   CLAUDE.md se construye de forma determinista.
 */
import {
  KIT_STAGES,
  type GeneratedFile,
  type InterviewTurn,
  type KitArtifacts,
  type KitFilePath,
  type KitStageId,
  type LlmProvider,
  type ProjectBrief,
  type ProjectSynthesis,
} from "@/types/sdd";
import { chatCompletion, OpenRouterError } from "@/lib/openrouter";
import { cleanMarkdown, JsonParseError, parseLlmJson } from "@/lib/json";
import { normalizeSynthesis, ValidationError } from "@/lib/validation";
import { buildClaudeMd, sortKitFiles } from "@/lib/kit";
import {
  agentsSystemPrompt,
  baseKitContext,
  constitutionSystemPrompt,
  executionPromptsSystemPrompt,
  planSystemPrompt,
  roadmapSystemPrompt,
  specSystemPrompt,
  synthesisSystemPrompt,
  tasksSystemPrompt,
  withArtifacts,
} from "@/lib/prompts";

export interface GeneratorInput {
  provider: LlmProvider;
  apiKey: string;
  model: string;
  brief: ProjectBrief;
  history: InterviewTurn[];
  /** Presupuesto total por llamada al LLM (incluye reintentos). */
  budgetMs?: number;
}

const MARKDOWN_MAX_TOKENS = 8000;
const MARKDOWN_TIMEOUT_MS = 180_000;

async function generateMarkdown(
  input: GeneratorInput,
  label: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const raw = await chatCompletion({
    provider: input.provider,
    apiKey: input.apiKey,
    model: input.model,
    temperature: 0.3,
    maxTokens: MARKDOWN_MAX_TOKENS,
    timeoutMs: MARKDOWN_TIMEOUT_MS,
    budgetMs: input.budgetMs,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });
  const md = cleanMarkdown(raw);
  if (md.trim().length < 200) {
    throw new OpenRouterError(
      `El modelo devolvió un ${label} demasiado corto o vacío. Reintenta o usa un modelo más capaz.`,
      502,
      "INVALID_MODEL_OUTPUT",
    );
  }
  return md;
}

async function generateSynthesis(input: GeneratorInput): Promise<ProjectSynthesis> {
  const messages = [
    { role: "system" as const, content: synthesisSystemPrompt() },
    {
      role: "user" as const,
      content: `${baseKitContext(input.brief, input.history)}\n\nGenera la síntesis canónica. Responde solo con el JSON.`,
    },
  ];

  // Dos intentos: si el JSON viene roto, se pide de nuevo con temperatura 0.
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chatCompletion({
      provider: input.provider,
      apiKey: input.apiKey,
      model: input.model,
      jsonMode: true,
      temperature: attempt === 0 ? 0.3 : 0,
      maxTokens: 4000,
      budgetMs: input.budgetMs,
      messages,
    });
    try {
      return normalizeSynthesis(parseLlmJson(raw), input.brief);
    } catch (err) {
      if (!(err instanceof JsonParseError || err instanceof ValidationError) || attempt === 1) break;
    }
  }
  throw new OpenRouterError(
    "El modelo no produjo una síntesis válida del proyecto. Prueba con otro modelo.",
    502,
    "INVALID_MODEL_OUTPUT",
  );
}

function requireArtifact(artifacts: KitArtifacts, path: KitFilePath, stage: KitStageId): string {
  const content = artifacts[path];
  if (!content) throw new ValidationError(`La etapa "${stage}" necesita el archivo ${path} de una etapa anterior.`);
  return content;
}

export interface StageResult {
  synthesis?: ProjectSynthesis;
  files: GeneratedFile[];
}

/** Ejecuta una etapa. `synthesis` es obligatoria salvo en la etapa "synthesis". */
export async function runStage(
  input: GeneratorInput,
  stage: KitStageId,
  synthesis: ProjectSynthesis | undefined,
  artifacts: KitArtifacts,
): Promise<StageResult> {
  if (stage === "synthesis") return { synthesis: await generateSynthesis(input), files: [] };
  if (!synthesis) throw new ValidationError(`La etapa "${stage}" necesita la síntesis del proyecto.`);

  const ctx = baseKitContext(input.brief, input.history, synthesis);

  switch (stage) {
    case "foundation": {
      const [spec, constitution, roadmap] = await Promise.all([
        generateMarkdown(input, "spec.md", specSystemPrompt(), withArtifacts(ctx, {}, "Genera specs/001-mvp/spec.md.")),
        generateMarkdown(input, "constitution.md", constitutionSystemPrompt(), withArtifacts(ctx, {}, "Genera docs/constitution.md.")),
        generateMarkdown(input, "full-scope-roadmap.md", roadmapSystemPrompt(), withArtifacts(ctx, {}, "Genera docs/full-scope-roadmap.md.")),
      ]);
      return {
        files: [
          { path: "specs/001-mvp/spec.md", content: spec },
          { path: "docs/constitution.md", content: constitution },
          { path: "docs/full-scope-roadmap.md", content: roadmap },
        ],
      };
    }
    case "plan": {
      const spec = requireArtifact(artifacts, "specs/001-mvp/spec.md", stage);
      const constitution = requireArtifact(artifacts, "docs/constitution.md", stage);
      const plan = await generateMarkdown(
        input,
        "plan.md",
        planSystemPrompt(),
        withArtifacts(
          ctx,
          { "docs/constitution.md": constitution, "specs/001-mvp/spec.md": spec },
          "Genera specs/001-mvp/plan.md cubriendo todos los RF de la spec.",
        ),
      );
      return { files: [{ path: "specs/001-mvp/plan.md", content: plan }] };
    }
    case "execution": {
      const spec = requireArtifact(artifacts, "specs/001-mvp/spec.md", stage);
      const plan = requireArtifact(artifacts, "specs/001-mvp/plan.md", stage);
      const [tasks, agents] = await Promise.all([
        generateMarkdown(
          input,
          "tasks.md",
          tasksSystemPrompt(),
          withArtifacts(ctx, { "specs/001-mvp/spec.md": spec, "specs/001-mvp/plan.md": plan }, "Genera specs/001-mvp/tasks.md."),
        ),
        generateMarkdown(
          input,
          "AGENTS.md",
          agentsSystemPrompt(),
          withArtifacts(ctx, { "specs/001-mvp/plan.md": plan }, "Genera AGENTS.md coherente con el árbol y comandos del plan."),
        ),
      ]);
      return {
        files: [
          { path: "specs/001-mvp/tasks.md", content: tasks },
          { path: "AGENTS.md", content: agents },
          { path: "CLAUDE.md", content: buildClaudeMd() },
        ],
      };
    }
    case "prompts": {
      const tasks = requireArtifact(artifacts, "specs/001-mvp/tasks.md", stage);
      const roadmap = requireArtifact(artifacts, "docs/full-scope-roadmap.md", stage);
      const executionPrompts = await generateMarkdown(
        input,
        "PROMPTS-EJECUCION.md",
        executionPromptsSystemPrompt(),
        withArtifacts(
          ctx,
          { "specs/001-mvp/tasks.md": tasks, "docs/full-scope-roadmap.md": roadmap },
          "Genera PROMPTS-EJECUCION.md usando los IDs reales de las tareas.",
        ),
      );
      return { files: [{ path: "PROMPTS-EJECUCION.md", content: executionPrompts }] };
    }
  }
}

export interface KitGenerationResult {
  synthesis: ProjectSynthesis;
  files: GeneratedFile[];
}

/** Ejecuta todas las etapas en orden. `onStage` informa el progreso real (CLI). */
export async function generateKit(
  input: GeneratorInput,
  onStage?: (index: number, stage: (typeof KIT_STAGES)[number]) => void,
): Promise<KitGenerationResult> {
  let synthesis: ProjectSynthesis | undefined;
  const artifacts: KitArtifacts = {};

  for (const [i, stage] of KIT_STAGES.entries()) {
    onStage?.(i, stage);
    const result = await runStage(input, stage.id, synthesis, artifacts);
    if (result.synthesis) synthesis = result.synthesis;
    for (const f of result.files) artifacts[f.path] = f.content;
  }

  if (!synthesis) throw new OpenRouterError("No se pudo generar la síntesis.", 502, "INVALID_MODEL_OUTPUT");
  const files = Object.entries(artifacts).map(([path, content]) => ({ path, content }) as GeneratedFile);
  return { synthesis, files: sortKitFiles(files) };
}
