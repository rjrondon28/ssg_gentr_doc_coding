"use client";

import { useState } from "react";
import { Cpu, Eye, EyeOff, Hammer, KeyRound, RotateCcw } from "lucide-react";
import type { OpenRouterConfig } from "@/types/sdd";

export const MODEL_PRESETS = [
  { id: "anthropic/claude-sonnet-4.6", label: "Claude Sonnet 4.6", group: "OpenRouter" },
  { id: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro", group: "OpenRouter" },
  { id: "openai/gpt-4o", label: "GPT-4o", group: "OpenRouter" },
  { id: "deepseek/deepseek-r1", label: "DeepSeek R1", group: "OpenRouter" },
  { id: "qwen/qwen-2.5-coder-32b-instruct", label: "Qwen 2.5 Coder 32B", group: "OpenRouter" },
  { id: "google/gemma-4-31b-it:free", label: "Gemma 4 31B (gratis)", group: "OpenRouter" },
  { id: "aistudio/gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (rápido)", group: "Google AI Studio · GEMINI_API_KEY" },
  { id: "aistudio/gemini-4-hydrogen", label: "Gemini 4 Hydrogen", group: "Google AI Studio · GEMINI_API_KEY" },
  { id: "aistudio/gemini-3.8-flash", label: "Gemini 3.8 Flash", group: "Google AI Studio · GEMINI_API_KEY" },
  { id: "aistudio/gemini-flash-latest", label: "Gemini Flash (latest)", group: "Google AI Studio · GEMINI_API_KEY" },
] as const;

const PRESET_GROUPS = [...new Set(MODEL_PRESETS.map((m) => m.group))];

interface ConfigBarProps {
  config: OpenRouterConfig;
  onChange: (config: OpenRouterConfig) => void;
  onReset: () => void;
  canReset: boolean;
}

export function ConfigBar({ config, onChange, onReset, canReset }: ConfigBarProps) {
  const [showKey, setShowKey] = useState(false);
  const isPreset = MODEL_PRESETS.some((m) => m.id === config.model);
  const isAiStudio = config.model.startsWith("aistudio/");
  const keyValue = isAiStudio ? config.geminiApiKey : config.apiKey;
  const keyLabel = isAiStudio ? "API Key de Google AI Studio" : "API Key de OpenRouter";

  return (
    <header className="sticky top-0 z-20 border-b border-ide-border bg-ide-panel/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2.5">
        <div className="mr-2 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-ide-accent/15 text-ide-accent">
            <Hammer size={16} aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">SDD Hackathon Forge</p>
            <p className="font-mono text-[10px] text-ide-muted">idea → spec → kit.zip</p>
          </div>
        </div>

        <div className="flex min-w-[240px] flex-1 items-center gap-2">
          <KeyRound size={14} className="shrink-0 text-ide-muted" aria-hidden />
          <label htmlFor="api-key" className="sr-only">
            {keyLabel}
          </label>
          <div className="relative flex-1">
            <input
              id="api-key"
              type={showKey ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              value={keyValue}
              onChange={(e) =>
                onChange(isAiStudio ? { ...config, geminiApiKey: e.target.value } : { ...config, apiKey: e.target.value })
              }
              title={keyLabel}
              placeholder={
                isAiStudio
                  ? "API Key de Google AI Studio (vacío = GEMINI_API_KEY del servidor)"
                  : "API Key de OpenRouter sk-or-... (vacío = OPENROUTER_API_KEY del servidor)"
              }
              className="ide-input py-1.5 pr-9 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-ide-muted hover:text-ide-text"
              aria-label={showKey ? "Ocultar API Key" : "Mostrar API Key"}
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div className="flex min-w-[280px] flex-1 items-center gap-2">
          <Cpu size={14} className="shrink-0 text-ide-muted" aria-hidden />
          <label htmlFor="model-preset" className="sr-only">
            Preset de modelo
          </label>
          <select
            id="model-preset"
            value={isPreset ? config.model : "__custom"}
            onChange={(e) => {
              if (e.target.value !== "__custom") onChange({ ...config, model: e.target.value });
            }}
            className="ide-input w-auto py-1.5 text-xs"
          >
            {PRESET_GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {MODEL_PRESETS.filter((m) => m.group === g).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value="__custom">Personalizado…</option>
          </select>
          <label htmlFor="model-id" className="sr-only">
            ID de modelo de OpenRouter
          </label>
          <input
            id="model-id"
            value={config.model}
            onChange={(e) => onChange({ ...config, model: e.target.value })}
            spellCheck={false}
            placeholder="proveedor/modelo o aistudio/modelo"
            className="ide-input flex-1 py-1.5 font-mono text-xs"
          />
        </div>

        <button
          type="button"
          onClick={onReset}
          disabled={!canReset}
          className="btn-ghost px-3 py-1.5 text-xs"
          title="Descarta la sesión actual y vuelve a la Fase 1"
        >
          <RotateCcw size={13} aria-hidden /> Nuevo proyecto
        </button>
      </div>
    </header>
  );
}
