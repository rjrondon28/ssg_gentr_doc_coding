"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AISTUDIO_PREFIX,
  KIT_STAGES,
  MAX_INTERVIEW_QUESTIONS,
  type AppPhase,
  type GenerateKitResponse,
  type GenerateStageRequest,
  type GenerateStageResponse,
  type GeneratedFile,
  type KitArtifacts,
  type ProjectSynthesis,
  type InterviewQuestion,
  type InterviewRequest,
  type InterviewTurn,
  type KitFilePath,
  type OpenRouterConfig,
  type ProjectBrief,
} from "@/types/sdd";
import { usePersistentState } from "@/hooks/usePersistentState";
import { ClientApiError, postJson } from "@/lib/api-client";
import { sortKitFiles } from "@/lib/kit";
import { ConfigBar } from "@/components/ConfigBar";
import { BriefForm } from "@/components/BriefForm";
import { InterviewPanel } from "@/components/InterviewPanel";
import { GenerationProgress } from "@/components/GenerationProgress";
import { KitWorkspace } from "@/components/KitWorkspace";

interface SessionState {
  phase: AppPhase;
  brief: ProjectBrief;
  history: InterviewTurn[];
  question: InterviewQuestion | null;
  kit: GenerateKitResponse | null;
  files: GeneratedFile[];
}

const DEFAULT_CONFIG: OpenRouterConfig = { apiKey: "", geminiApiKey: "", model: "aistudio/gemini-3.5-flash-lite" };

/** Envía al servidor solo la key del proveedor del modelo elegido. */
function keyForModel(config: OpenRouterConfig): string {
  return config.model.startsWith(AISTUDIO_PREFIX) ? config.geminiApiKey : config.apiKey;
}

const EMPTY_BRIEF: ProjectBrief = {
  idea: "",
  stack: "Next.js + TypeScript + Tailwind + SQLite/Local",
  hackathonDuration: "24 horas de desarrollo",
  pitchDuration: "3 minutos de pitch",
  complexity: "happy-path",
};

const EMPTY_SESSION: SessionState = {
  phase: "brief",
  brief: EMPTY_BRIEF,
  history: [],
  question: null,
  kit: null,
  files: [],
};

function errorMessage(err: unknown): string {
  if (err instanceof ClientApiError) return err.message;
  return err instanceof Error ? err.message : "Error desconocido.";
}

export default function HomePage() {
  const [config, setConfig] = usePersistentState<OpenRouterConfig>("sdd-forge:config", DEFAULT_CONFIG);
  const [session, setSession, hydrated] = usePersistentState<SessionState>("sdd-forge:session:v1", EMPTY_SESSION);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [activeStage, setActiveStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const patch = useCallback(
    (p: Partial<SessionState>) => setSession((s) => ({ ...s, ...p })),
    [setSession],
  );

  const newController = () => {
    abortRef.current?.abort();
    const c = new AbortController();
    abortRef.current = c;
    return c;
  };

  useEffect(() => () => abortRef.current?.abort(), []);

  /* --------------------------- Generación del kit --------------------------- */

  const generateKit = useCallback(
    async (brief: ProjectBrief, history: InterviewTurn[]) => {
      const controller = newController();
      setGenerating(true);
      setError(null);
      setLoading(false);
      setActiveStage(0);
      patch({ phase: "kit", question: null, kit: null, files: [] });
      const started = Date.now();
      try {
        let synthesis: ProjectSynthesis | undefined;
        const artifacts: KitArtifacts = {};
        // Una petición por etapa: cada una cabe en el límite por función del hosting.
        for (const [i, stage] of KIT_STAGES.entries()) {
          setActiveStage(i);
          const payload: GenerateStageRequest = {
            apiKey: keyForModel(config),
            model: config.model,
            brief,
            history,
            stage: stage.id,
            synthesis,
            artifacts,
          };
          const res = await postJson<GenerateStageResponse>("/api/generate-kit", payload, controller.signal);
          if (res.synthesis) synthesis = res.synthesis;
          for (const f of res.files) artifacts[f.path] = f.content;
        }
        if (!synthesis) throw new Error("El servidor no devolvió la síntesis del proyecto.");
        const files = sortKitFiles(
          Object.entries(artifacts).map(([path, content]) => ({ path, content }) as GeneratedFile),
        );
        const kit: GenerateKitResponse = {
          synthesis,
          files,
          model: config.model,
          generatedAt: new Date().toISOString(),
          durationMs: Date.now() - started,
        };
        patch({ kit, files });
      } catch (err) {
        if (err instanceof ClientApiError && err.code === "ABORTED") return;
        setError(errorMessage(err));
      } finally {
        if (abortRef.current === controller) setGenerating(false);
      }
    },
    [config, patch],
  );

  /* ------------------------------- Entrevista ------------------------------- */

  const fetchQuestion = useCallback(
    async (brief: ProjectBrief, history: InterviewTurn[]) => {
      const controller = newController();
      setLoading(true);
      setError(null);
      try {
        const payload: InterviewRequest = { apiKey: keyForModel(config), model: config.model, brief, history };
        const q = await postJson<InterviewQuestion>("/api/interview", payload, controller.signal);
        if (q.isComplete || history.length >= MAX_INTERVIEW_QUESTIONS) {
          await generateKit(brief, history);
          return;
        }
        patch({ question: q });
      } catch (err) {
        if (err instanceof ClientApiError && err.code === "ABORTED") return;
        setError(errorMessage(err));
      } finally {
        if (abortRef.current === controller) setLoading(false);
      }
    },
    [config, generateKit, patch],
  );

  const startInterview = () => {
    patch({ phase: "interview", history: [], question: null, kit: null, files: [] });
    void fetchQuestion(session.brief, []);
  };

  const answer = (text: string) => {
    const q = session.question;
    if (!q) return;
    const turn: InterviewTurn = {
      questionNumber: session.history.length + 1,
      category: q.category,
      question: q.question,
      whyItMatters: q.whyItMatters,
      answer: text,
    };
    const history = [...session.history, turn];
    patch({ history, question: null });
    if (history.length >= MAX_INTERVIEW_QUESTIONS) void generateKit(session.brief, history);
    else void fetchQuestion(session.brief, history);
  };

  // Tras recargar la página en mitad de la entrevista, recupera la pregunta pendiente.
  const resumedRef = useRef(false);
  useEffect(() => {
    if (!hydrated || resumedRef.current) return;
    resumedRef.current = true;
    if (session.phase === "interview" && !session.question) void fetchQuestion(session.brief, session.history);
  }, [hydrated, session.phase, session.question, session.brief, session.history, fetchQuestion]);

  /* --------------------------------- Kit ----------------------------------- */

  const changeFile = (path: KitFilePath, content: string) =>
    setSession((s) => ({ ...s, files: s.files.map((f) => (f.path === path ? { ...f, content } : f)) }));

  const reset = () => {
    if (session.kit && !window.confirm("¿Descartar el kit actual y empezar un proyecto nuevo?")) return;
    abortRef.current?.abort();
    setLoading(false);
    setGenerating(false);
    setError(null);
    setSession(EMPTY_SESSION);
  };

  const backToInterview = () => {
    setError(null);
    patch({ phase: "interview", question: null });
    void fetchQuestion(session.brief, session.history);
  };

  /* -------------------------------- Render --------------------------------- */

  const renderPhase = () => {
    if (!hydrated) return null;
    switch (session.phase) {
      case "brief":
        return (
          <BriefForm
            brief={session.brief}
            onChange={(brief) => patch({ brief })}
            onSubmit={startInterview}
            loading={loading}
          />
        );
      case "interview":
        return (
          <InterviewPanel
            question={session.question}
            history={session.history}
            loading={loading}
            error={error}
            onAnswer={answer}
            onFinish={() => void generateKit(session.brief, session.history)}
            onRetry={() => void fetchQuestion(session.brief, session.history)}
          />
        );
      case "kit":
        if (session.kit && session.files.length && !generating) {
          return (
            <KitWorkspace
              files={session.files}
              originals={session.kit.files}
              synthesis={session.kit.synthesis}
              model={session.kit.model}
              generatedAt={session.kit.generatedAt}
              onChangeFile={changeFile}
              onRegenerate={() => {
                if (window.confirm("Regenerar descartará tus ediciones. ¿Continuar?")) {
                  void generateKit(session.brief, session.history);
                }
              }}
            />
          );
        }
        return (
          <GenerationProgress
            activeStage={activeStage}
            error={generating ? error : (error ?? "La generación se interrumpió (¿recargaste la página?).")}
            onRetry={() => void generateKit(session.brief, session.history)}
            onBack={backToInterview}
          />
        );
    }
  };

  return (
    <div className="min-h-screen">
      <ConfigBar config={config} onChange={setConfig} onReset={reset} canReset={session.phase !== "brief"} />
      <main className="px-4 py-8 sm:py-12">
        {renderPhase()}
        {session.phase === "brief" && error && (
          <p className="mx-auto mt-4 max-w-3xl text-sm text-ide-err">{error}</p>
        )}
      </main>
      <footer className="pb-6 text-center font-mono text-[10px] text-ide-muted">
        Tus API Keys se guardan solo en este navegador (localStorage) y viajan únicamente al servidor de esta app para llamar al modelo.
      </footer>
    </div>
  );
}
