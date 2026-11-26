"use client";

import { ArrowRight, Layers, Lightbulb, Loader2, Timer, Zap } from "lucide-react";
import type { MvpComplexity, ProjectBrief } from "@/types/sdd";

const STACK_PRESETS = [
  "Next.js + TypeScript + Tailwind + SQLite/Local",
  "Python FastAPI + React + PostgreSQL",
  "React Native / PWA",
  "Node.js + Express + Vue + MongoDB",
];

const TIME_PRESETS = [
  { dev: "24 horas de desarrollo", pitch: "3 minutos de pitch" },
  { dev: "48 horas de desarrollo", pitch: "5 minutos de pitch" },
  { dev: "8 horas de desarrollo", pitch: "2 minutos de pitch" },
];

const COMPLEXITY_OPTIONS: { value: MvpComplexity; title: string; desc: string }[] = [
  {
    value: "happy-path",
    title: "Happy Path demostrable",
    desc: "Solo el flujo principal, datos mock/seed, sin auth. Máxima velocidad.",
  },
  {
    value: "persistence-auth",
    title: "MVP con persistencia + auth básica",
    desc: "Base de datos real y login simple. Más robusto, más tiempo.",
  },
];

interface BriefFormProps {
  brief: ProjectBrief;
  onChange: (brief: ProjectBrief) => void;
  onSubmit: () => void;
  loading: boolean;
}

export function BriefForm({ brief, onChange, onSubmit, loading }: BriefFormProps) {
  const set = <K extends keyof ProjectBrief>(k: K, v: ProjectBrief[K]) => onChange({ ...brief, [k]: v });
  const valid =
    brief.idea.trim().length >= 15 &&
    brief.stack.trim() !== "" &&
    brief.hackathonDuration.trim() !== "" &&
    brief.pitchDuration.trim() !== "";

  return (
    <form
      className="panel mx-auto max-w-3xl p-6 sm:p-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !loading) onSubmit();
      }}
    >
      <p className="font-mono text-xs text-ide-accent">fase 1 / 3</p>
      <h1 className="mt-1 text-2xl font-semibold">Definición inicial y alcance del hackathon</h1>
      <p className="mt-1 text-sm text-ide-muted">
        Describe la idea en bruto. La entrevista posterior la afinará y recortará el MVP a lo que puedes demostrar.
      </p>

      <div className="mt-6 space-y-6">
        <div>
          <label htmlFor="idea" className="ide-label flex items-center gap-1.5">
            <Lightbulb size={12} aria-hidden /> Idea del sistema / app / web
          </label>
          <textarea
            id="idea"
            rows={6}
            value={brief.idea}
            onChange={(e) => set("idea", e.target.value)}
            placeholder="Ej.: Una app que ayuda a pequeños restaurantes a predecir cuánta comida preparar cada día usando su historial de ventas y el clima, para reducir desperdicio…"
            className="ide-input resize-y leading-relaxed"
            maxLength={6000}
          />
          <p className="mt-1 text-right font-mono text-[10px] text-ide-muted">{brief.idea.length}/6000</p>
        </div>

        <div>
          <label htmlFor="stack" className="ide-label flex items-center gap-1.5">
            <Layers size={12} aria-hidden /> Stack tecnológico preferido
          </label>
          <input
            id="stack"
            value={brief.stack}
            onChange={(e) => set("stack", e.target.value)}
            className="ide-input"
            maxLength={300}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {STACK_PRESETS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => set("stack", s)}
                className={`chip ${brief.stack === s ? "border-ide-accent text-ide-text" : ""}`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="ide-label flex items-center gap-1.5">
            <Timer size={12} aria-hidden /> Tiempo del hackathon y del pitch
          </span>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              aria-label="Tiempo de desarrollo"
              value={brief.hackathonDuration}
              onChange={(e) => set("hackathonDuration", e.target.value)}
              placeholder="24 horas de desarrollo"
              className="ide-input"
              maxLength={300}
            />
            <input
              aria-label="Tiempo de pitch"
              value={brief.pitchDuration}
              onChange={(e) => set("pitchDuration", e.target.value)}
              placeholder="3 minutos de pitch"
              className="ide-input"
              maxLength={300}
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {TIME_PRESETS.map((t) => (
              <button
                key={t.dev}
                type="button"
                onClick={() => onChange({ ...brief, hackathonDuration: t.dev, pitchDuration: t.pitch })}
                className="chip"
              >
                {t.dev.replace(" de desarrollo", "")} / {t.pitch.replace(" de pitch", "")}
              </button>
            ))}
          </div>
        </div>

        <fieldset>
          <legend className="ide-label flex items-center gap-1.5">
            <Zap size={12} aria-hidden /> Nivel de complejidad del MVP
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {COMPLEXITY_OPTIONS.map((o) => {
              const active = brief.complexity === o.value;
              return (
                <label
                  key={o.value}
                  className={`cursor-pointer rounded-lg border p-4 transition ${
                    active ? "border-ide-accent bg-ide-accent/10" : "border-ide-border bg-ide-bg hover:border-ide-accent/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="complexity"
                    value={o.value}
                    checked={active}
                    onChange={() => set("complexity", o.value)}
                    className="sr-only"
                  />
                  <span className="block text-sm font-medium">{o.title}</span>
                  <span className="mt-1 block text-xs text-ide-muted">{o.desc}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className="mt-8 flex items-center justify-between gap-4">
        <p className="text-xs text-ide-muted">
          {valid ? "Listo para la entrevista (máx. 6 preguntas)." : "La idea necesita al menos 15 caracteres."}
        </p>
        <button type="submit" disabled={!valid || loading} className="btn-primary">
          {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <ArrowRight size={16} aria-hidden />}
          Iniciar Entrevista de Arquitectura
        </button>
      </div>
    </form>
  );
}
