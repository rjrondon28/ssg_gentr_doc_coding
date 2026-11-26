"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Download, Eye, FileText, Folder, Loader2, Pencil, RotateCcw, WandSparkles } from "lucide-react";
import type { GeneratedFile, KitFilePath, ProjectSynthesis } from "@/types/sdd";
import { buildStarterPrompt, slugify } from "@/lib/kit";
import { MarkdownPreview } from "@/components/MarkdownPreview";

type ViewMode = "edit" | "preview" | "split";

interface KitWorkspaceProps {
  files: GeneratedFile[];
  originals: GeneratedFile[];
  synthesis: ProjectSynthesis;
  model: string;
  generatedAt: string;
  onChangeFile: (path: KitFilePath, content: string) => void;
  onRegenerate: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback para contextos no seguros (http en red local)
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }
}

function groupByFolder(files: GeneratedFile[]): { folder: string; files: GeneratedFile[] }[] {
  const groups = new Map<string, GeneratedFile[]>();
  for (const f of files) {
    const idx = f.path.lastIndexOf("/");
    const folder = idx === -1 ? "" : f.path.slice(0, idx);
    groups.set(folder, [...(groups.get(folder) ?? []), f]);
  }
  return [...groups.entries()].map(([folder, fs]) => ({ folder, files: fs }));
}

export function KitWorkspace({
  files,
  originals,
  synthesis,
  model,
  generatedAt,
  onChangeFile,
  onRegenerate,
}: KitWorkspaceProps) {
  const [activePath, setActivePath] = useState<KitFilePath>(files[0]?.path ?? "AGENTS.md");
  const [mode, setMode] = useState<ViewMode>("preview");
  const [zipping, setZipping] = useState(false);
  const [copied, setCopied] = useState<"starter" | "file" | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);

  const active = files.find((f) => f.path === activePath) ?? files[0];
  const originalMap = useMemo(() => new Map(originals.map((f) => [f.path, f.content])), [originals]);
  const isModified = (f: GeneratedFile) => originalMap.get(f.path) !== f.content;
  const tree = useMemo(() => groupByFolder(files), [files]);

  const flashCopied = (what: "starter" | "file") => {
    setCopied(what);
    setTimeout(() => setCopied(null), 1800);
  };

  const downloadZip = async () => {
    setZipping(true);
    setZipError(null);
    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      for (const f of files) zip.file(f.path, f.content);
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sdd-kit-${slugify(synthesis.productName)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setZipError(`No se pudo generar el ZIP: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setZipping(false);
    }
  };

  if (!active) return null;
  const lineCount = active.content.split("\n").length;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-ide-accent">fase 3 / 3 · kit sdd listo</p>
          <h1 className="mt-1 text-2xl font-semibold">{synthesis.productName}</h1>
          <p className="mt-0.5 max-w-2xl text-sm text-ide-muted">{synthesis.oneLiner}</p>
          <p className="mt-1 font-mono text-[10px] text-ide-muted">
            {model} · {new Date(generatedAt).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onRegenerate} className="btn-ghost" title="Vuelve a ejecutar toda la cadena">
            <WandSparkles size={15} aria-hidden /> Regenerar
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={async () => {
              if (await copyText(buildStarterPrompt(synthesis.productName))) flashCopied("starter");
            }}
          >
            {copied === "starter" ? <Check size={15} className="text-ide-ok" aria-hidden /> : <Copy size={15} aria-hidden />}
            {copied === "starter" ? "¡Copiado!" : "Copiar Prompt de Arranque"}
          </button>
          <button type="button" onClick={downloadZip} disabled={zipping} className="btn-primary">
            {zipping ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Download size={15} aria-hidden />}
            Descargar Paquete SDD (.zip)
          </button>
        </div>
      </div>
      {zipError && <p className="mb-3 text-sm text-ide-err">{zipError}</p>}

      <div className="panel grid min-h-[70vh] overflow-hidden lg:grid-cols-[240px_1fr]">
        <nav className="border-b border-ide-border bg-ide-bg/60 p-3 lg:border-b-0 lg:border-r" aria-label="Archivos del kit">
          <p className="ide-label px-2">Explorador</p>
          {tree.map((g) => (
            <div key={g.folder || "root"} className="mb-2">
              {g.folder && (
                <p className="flex items-center gap-1.5 px-2 py-1 font-mono text-[11px] text-ide-muted">
                  <Folder size={12} aria-hidden /> {g.folder}/
                </p>
              )}
              {g.files.map((f) => {
                const name = f.path.split("/").pop();
                const selected = f.path === active.path;
                return (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => setActivePath(f.path)}
                    className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left font-mono text-xs transition ${
                      g.folder ? "pl-6" : ""
                    } ${selected ? "bg-ide-accent/15 text-white" : "text-ide-muted hover:bg-ide-raised hover:text-ide-text"}`}
                  >
                    <FileText size={13} aria-hidden className={selected ? "text-ide-accent" : ""} />
                    <span className="truncate">{name}</span>
                    {isModified(f) && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-ide-warn" title="Editado" />}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <section className="flex min-w-0 flex-col">
          <div className="flex items-center gap-1 overflow-x-auto border-b border-ide-border bg-ide-bg/40" role="tablist">
            {files.map((f) => (
              <button
                key={f.path}
                type="button"
                role="tab"
                aria-selected={f.path === active.path}
                onClick={() => setActivePath(f.path)}
                className={`whitespace-nowrap border-r border-ide-border px-3 py-2 font-mono text-[11px] transition ${
                  f.path === active.path
                    ? "border-t-2 border-t-ide-accent bg-ide-panel text-white"
                    : "text-ide-muted hover:text-ide-text"
                }`}
              >
                {f.path}
                {isModified(f) && " ●"}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ide-border px-3 py-2">
            <div className="flex rounded-md border border-ide-border p-0.5" role="group" aria-label="Modo de vista">
              {(
                [
                  ["edit", "Editar", Pencil],
                  ["split", "Dividido", FileText],
                  ["preview", "Vista previa", Eye],
                ] as const
              ).map(([m, label, Icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs ${
                    mode === m ? "bg-ide-raised text-white" : "text-ide-muted hover:text-ide-text"
                  }`}
                >
                  <Icon size={12} aria-hidden /> {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-ide-muted">{lineCount} líneas</span>
              {isModified(active) && (
                <button
                  type="button"
                  className="btn-ghost px-2 py-1 text-xs"
                  onClick={() => onChangeFile(active.path, originalMap.get(active.path) ?? active.content)}
                >
                  <RotateCcw size={12} aria-hidden /> Restaurar
                </button>
              )}
              <button
                type="button"
                className="btn-ghost px-2 py-1 text-xs"
                onClick={async () => {
                  if (await copyText(active.content)) flashCopied("file");
                }}
              >
                {copied === "file" ? <Check size={12} className="text-ide-ok" aria-hidden /> : <Copy size={12} aria-hidden />}
                Copiar archivo
              </button>
            </div>
          </div>

          <div className={`grid flex-1 ${mode === "split" ? "md:grid-cols-2" : ""}`}>
            {mode !== "preview" && (
              <textarea
                aria-label={`Editor de ${active.path}`}
                value={active.content}
                onChange={(e) => onChangeFile(active.path, e.target.value)}
                spellCheck={false}
                className="min-h-[60vh] w-full resize-none border-0 bg-ide-bg p-4 font-mono text-xs leading-relaxed text-ide-text outline-none md:border-r md:border-ide-border"
              />
            )}
            {mode !== "edit" && (
              <div className="max-h-[75vh] overflow-y-auto p-6">
                <MarkdownPreview content={active.content} />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
