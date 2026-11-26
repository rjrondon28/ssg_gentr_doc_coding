"use client";

import { useEffect, useState } from "react";
import { Circle, CircleCheck, Loader2, RotateCcw, TriangleAlert } from "lucide-react";
import { KIT_STAGES } from "@/types/sdd";

interface GenerationProgressProps {
  /** Índice de la etapa en curso (progreso real: una petición por etapa). */
  activeStage: number;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
}

export function GenerationProgress({ activeStage, error, onRetry, onBack }: GenerationProgressProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (error) return;
    const start = Date.now();
    setElapsed(0);
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(id);
  }, [error]);

  return (
    <div className="panel mx-auto max-w-2xl p-6 sm:p-8">
      <p className="font-mono text-xs text-ide-accent">fase 3 / 3 · generando kit sdd</p>
      <h2 className="mt-1 text-xl font-semibold">
        {error ? "La generación se interrumpió" : "Forjando tus especificaciones…"}
      </h2>
      <p className="mt-1 text-sm text-ide-muted">
        {error
          ? "No se perdió tu entrevista. Puedes reintentar o volver a ella."
          : `Etapa ${activeStage + 1} de ${KIT_STAGES.length}. Según el modelo puede tardar entre 1 y 4 minutos. ${elapsed}s`}
      </p>

      {error ? (
        <div className="mt-6 rounded-lg border border-ide-err/40 bg-ide-err/10 p-4">
          <p className="flex gap-2 text-sm text-ide-err">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> {error}
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={onRetry} className="btn-primary text-xs">
              <RotateCcw size={13} aria-hidden /> Reintentar generación
            </button>
            <button type="button" onClick={onBack} className="btn-ghost text-xs">
              Volver a la entrevista
            </button>
          </div>
        </div>
      ) : (
        <ol className="mt-6 space-y-3">
          {KIT_STAGES.map((s, i) => {
            const state = i < activeStage ? "done" : i === activeStage ? "active" : "pending";
            return (
              <li key={s.id} className="flex items-start gap-3">
                {state === "done" ? (
                  <CircleCheck size={18} className="mt-0.5 text-ide-ok" aria-hidden />
                ) : state === "active" ? (
                  <Loader2 size={18} className="mt-0.5 animate-spin text-ide-accent" aria-hidden />
                ) : (
                  <Circle size={18} className="mt-0.5 text-ide-border" aria-hidden />
                )}
                <div>
                  <p className={`text-sm ${state === "pending" ? "text-ide-muted" : ""}`}>
                    Etapa {i + 1} · {s.label}
                  </p>
                  <p className="font-mono text-[11px] text-ide-muted">{s.files}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
