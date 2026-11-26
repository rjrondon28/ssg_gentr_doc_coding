"use client";

import { useEffect, useState } from "react";
import { CircleCheck, Loader2, RotateCcw, Send, SkipForward, Sparkles } from "lucide-react";
import { MAX_INTERVIEW_QUESTIONS, type InterviewQuestion, type InterviewTurn } from "@/types/sdd";

interface InterviewPanelProps {
  question: InterviewQuestion | null;
  history: InterviewTurn[];
  loading: boolean;
  error: string | null;
  onAnswer: (answer: string) => void;
  onFinish: () => void;
  onRetry: () => void;
}

export function InterviewPanel({ question, history, loading, error, onAnswer, onFinish, onRetry }: InterviewPanelProps) {
  const [draft, setDraft] = useState("");
  const current = question?.questionNumber ?? history.length + 1;
  const progress = Math.min(100, (history.length / MAX_INTERVIEW_QUESTIONS) * 100);

  useEffect(() => setDraft(""), [question?.question]);

  const submit = (answer: string) => {
    const a = answer.trim();
    if (!a || loading) return;
    onAnswer(a);
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1fr_320px]">
      <section className="panel p-6 sm:p-8" aria-live="polite">
        <div className="flex items-center justify-between">
          <p className="font-mono text-xs text-ide-accent">fase 2 / 3 · entrevista de repotenciación</p>
          <p className="font-mono text-xs text-ide-muted">
            Pregunta {Math.min(current, MAX_INTERVIEW_QUESTIONS)} de {MAX_INTERVIEW_QUESTIONS}
          </p>
        </div>
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-ide-raised"
          role="progressbar"
          aria-valuenow={history.length}
          aria-valuemin={0}
          aria-valuemax={MAX_INTERVIEW_QUESTIONS}
        >
          <div className="h-full rounded-full bg-ide-accent transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>

        {error ? (
          <div className="mt-8 rounded-lg border border-ide-err/40 bg-ide-err/10 p-4 text-sm">
            <p className="text-ide-err">{error}</p>
            <button type="button" onClick={onRetry} className="btn-ghost mt-3 text-xs">
              <RotateCcw size={13} aria-hidden /> Reintentar
            </button>
          </div>
        ) : loading || !question ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-ide-muted">
            <Loader2 className="animate-spin text-ide-accent" aria-hidden />
            <p className="text-sm">El arquitecto está analizando tu idea…</p>
          </div>
        ) : (
          <div className="mt-8">
            <span className="rounded-full bg-ide-accent/15 px-2.5 py-1 font-mono text-[11px] text-ide-accent">
              {question.category}
            </span>
            <h2 className="mt-4 text-xl font-semibold leading-snug">{question.question}</h2>
            {question.whyItMatters && (
              <p className="mt-2 flex gap-2 text-sm text-ide-muted">
                <Sparkles size={14} className="mt-0.5 shrink-0 text-ide-warn" aria-hidden />
                {question.whyItMatters}
              </p>
            )}

            <div className="mt-6 grid gap-3">
              {question.suggestedOptions.map((opt, i) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => submit(opt)}
                  className="group flex items-start gap-3 rounded-lg border border-ide-border bg-ide-bg p-4 text-left text-sm transition hover:border-ide-accent hover:bg-ide-accent/5"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-ide-raised font-mono text-[11px] text-ide-muted group-hover:bg-ide-accent group-hover:text-ide-bg">
                    {i + 1}
                  </span>
                  <span>{opt}</span>
                </button>
              ))}
            </div>

            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                submit(draft);
              }}
            >
              <label htmlFor="free-answer" className="sr-only">
                Respuesta libre
              </label>
              <input
                id="free-answer"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="O escribe tu propia respuesta…"
                className="ide-input"
                maxLength={2000}
              />
              <button type="submit" disabled={!draft.trim()} className="btn-primary px-3" aria-label="Enviar respuesta">
                <Send size={16} aria-hidden />
              </button>
            </form>
          </div>
        )}

        <div className="mt-8 flex justify-end border-t border-ide-border pt-5">
          <button type="button" onClick={onFinish} disabled={loading} className="btn-ghost">
            <SkipForward size={15} aria-hidden /> Finalizar entrevista y generar Kit SDD ahora
          </button>
        </div>
      </section>

      <aside className="panel h-fit p-5">
        <h3 className="ide-label">Decisiones tomadas</h3>
        {history.length === 0 ? (
          <p className="text-sm text-ide-muted">Aún no hay respuestas.</p>
        ) : (
          <ol className="space-y-4">
            {history.map((t) => (
              <li key={t.questionNumber} className="text-sm">
                <p className="flex items-center gap-1.5 font-mono text-[11px] text-ide-muted">
                  <CircleCheck size={12} className="text-ide-ok" aria-hidden /> P{t.questionNumber} · {t.category}
                </p>
                <p className="mt-1 text-ide-muted">{t.question}</p>
                <p className="mt-1 border-l-2 border-ide-accent/50 pl-2">{t.answer}</p>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
