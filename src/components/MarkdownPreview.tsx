"use client";

import { Fragment, useMemo, type ReactNode } from "react";

/**
 * Renderizador Markdown mínimo y seguro (sin dangerouslySetInnerHTML).
 * Cubre lo que generan los documentos SDD: títulos, listas (con tareas), tablas,
 * bloques de código, citas, separadores y formato en línea.
 */

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "code"; lang: string; text: string }
  | { kind: "quote"; text: string }
  | { kind: "hr" }
  | { kind: "list"; items: { indent: number; ordered: boolean; checked: boolean | null; text: string }[] }
  | { kind: "table"; header: string[]; rows: string[][] }
  | { kind: "paragraph"; text: string };

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TASK_RE = /^\[( |x|X)\]\s+(.*)$/;

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function parseBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = /^\s*```(\S*)/.exec(line);
    if (fence) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i] ?? "")) buf.push(lines[i++] ?? "");
      i++;
      blocks.push({ kind: "code", lang: fence[1] ?? "", text: buf.join("\n") });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1]!.length, text: heading[2] ?? "" });
      i++;
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ kind: "hr" });
      i++;
      continue;
    }

    if (line.trim().startsWith("|") && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
      const header = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) rows.push(splitRow(lines[i++] ?? ""));
      blocks.push({ kind: "table", header, rows });
      continue;
    }

    if (/^\s*>/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i] ?? "")) buf.push((lines[i++] ?? "").replace(/^\s*>\s?/, ""));
      blocks.push({ kind: "quote", text: buf.join(" ") });
      continue;
    }

    if (LIST_RE.test(line)) {
      const items: Extract<Block, { kind: "list" }>["items"] = [];
      while (i < lines.length) {
        const m = LIST_RE.exec(lines[i] ?? "");
        if (!m) {
          // Continuación de un ítem (línea indentada sin viñeta)
          const cont = lines[i] ?? "";
          if (cont.trim() && /^\s{2,}/.test(cont) && items.length) {
            items[items.length - 1]!.text += ` ${cont.trim()}`;
            i++;
            continue;
          }
          break;
        }
        const task = TASK_RE.exec(m[3] ?? "");
        items.push({
          indent: Math.floor((m[1] ?? "").replace(/\t/g, "  ").length / 2),
          ordered: /\d/.test(m[2] ?? ""),
          checked: task ? task[1]!.toLowerCase() === "x" : null,
          text: task ? (task[2] ?? "") : (m[3] ?? ""),
        });
        i++;
      }
      blocks.push({ kind: "list", items });
      continue;
    }

    const buf: string[] = [];
    while (i < lines.length) {
      const l = lines[i] ?? "";
      if (!l.trim() || /^(#{1,6})\s/.test(l) || /^\s*```/.test(l) || LIST_RE.test(l) || /^\s*>/.test(l)) break;
      if (l.trim().startsWith("|")) break;
      buf.push(l.trim());
      i++;
    }
    blocks.push({ kind: "paragraph", text: buf.join(" ") });
  }
  return blocks;
}

const INLINE_RE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g;

function renderInline(text: string): ReactNode[] {
  return text.split(INLINE_RE).map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 1) {
      return (
        <code key={idx} className="rounded bg-ide-raised px-1 py-0.5 font-mono text-[0.85em] text-ide-accent">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx} className="font-semibold text-white">{renderInline(part.slice(2, -2))}</strong>;
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const href = link[2] ?? "";
      return /^https?:\/\//.test(href) ? (
        <a key={idx} href={href} target="_blank" rel="noopener noreferrer" className="text-ide-accent underline">
          {link[1]}
        </a>
      ) : (
        <span key={idx} className="text-ide-accent">{link[1]}</span>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

const HEADING_CLASS = [
  "mt-2 mb-4 border-b border-ide-border pb-2 text-2xl font-semibold text-white",
  "mt-8 mb-3 text-xl font-semibold text-white",
  "mt-6 mb-2 text-lg font-semibold text-white",
  "mt-5 mb-2 text-base font-semibold",
  "mt-4 mb-1 text-sm font-semibold",
  "mt-4 mb-1 text-sm font-semibold text-ide-muted",
];

export function MarkdownPreview({ content }: { content: string }) {
  const blocks = useMemo(() => parseBlocks(content), [content]);

  return (
    <article className="max-w-none text-sm leading-relaxed text-ide-text">
      {blocks.map((b, idx) => {
        switch (b.kind) {
          case "heading": {
            const Tag = `h${b.level}` as "h1";
            return (
              <Tag key={idx} className={HEADING_CLASS[b.level - 1]}>
                {renderInline(b.text)}
              </Tag>
            );
          }
          case "code":
            return (
              <pre key={idx} className="my-3 overflow-x-auto rounded-lg border border-ide-border bg-ide-bg p-3 font-mono text-xs leading-relaxed">
                {b.lang && <span className="mb-2 block text-[10px] uppercase text-ide-muted">{b.lang}</span>}
                <code>{b.text}</code>
              </pre>
            );
          case "quote":
            return (
              <blockquote key={idx} className="my-3 border-l-2 border-ide-warn/60 bg-ide-warn/5 px-3 py-2 text-ide-muted">
                {renderInline(b.text)}
              </blockquote>
            );
          case "hr":
            return <hr key={idx} className="my-6 border-ide-border" />;
          case "table":
            return (
              <div key={idx} className="my-3 overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      {b.header.map((h, j) => (
                        <th key={j} className="border border-ide-border bg-ide-raised px-2 py-1.5 text-left font-semibold">
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, k) => (
                          <td key={k} className="border border-ide-border px-2 py-1.5 align-top">
                            {renderInline(c)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "list":
            return (
              <ul key={idx} className="my-2 space-y-1">
                {b.items.map((it, j) => (
                  <li key={j} className="flex gap-2" style={{ paddingLeft: `${it.indent * 1.25}rem` }}>
                    {it.checked !== null ? (
                      <input type="checkbox" checked={it.checked} readOnly className="mt-1 accent-ide-accent" aria-label="tarea" />
                    ) : (
                      <span className="select-none text-ide-muted">{it.ordered ? "›" : "•"}</span>
                    )}
                    <span>{renderInline(it.text)}</span>
                  </li>
                ))}
              </ul>
            );
          default:
            return (
              <p key={idx} className="my-2">
                {renderInline(b.text)}
              </p>
            );
        }
      })}
    </article>
  );
}
