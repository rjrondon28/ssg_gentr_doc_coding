/**
 * Utilidades deterministas del kit SDD (usables en cliente y servidor).
 */
import { KIT_FILE_PATHS, type GeneratedFile, type KitFilePath } from "@/types/sdd";

/** CLAUDE.md es determinista: solo importa AGENTS.md y fija el flujo de tareas una por una. */
export function buildClaudeMd(): string {
  return `@AGENTS.md

Respeta estrictamente el flujo de \`specs/001-mvp/tasks.md\`: ejecuta UNA tarea a la vez y en orden, verifica su "Hecho cuando", marca su checkbox \`[x]\` y detente a esperar confirmación antes de pasar a la siguiente.
`;
}

/** Orden en el que se muestran las pestañas y se empaqueta el ZIP. */
export function sortKitFiles(files: GeneratedFile[]): GeneratedFile[] {
  const order = new Map<KitFilePath, number>(KIT_FILE_PATHS.map((p, i) => [p, i]));
  return [...files].sort((a, b) => (order.get(a.path) ?? 99) - (order.get(b.path) ?? 99));
}

export function slugify(input: string): string {
  const slug = input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "proyecto";
}

/** Prompt de arranque que se copia al portapapeles para el agente de programación. */
export function buildStarterPrompt(productName: string): string {
  return `Vamos a construir "${productName}" con Spec-Driven Development. NO escribas código todavía.

1. Lee en este orden: AGENTS.md, docs/constitution.md, specs/001-mvp/spec.md, specs/001-mvp/plan.md y specs/001-mvp/tasks.md (y docs/full-scope-roadmap.md solo como contexto).
2. Resume en 5 líneas el objetivo del MVP y lo que debe demostrarse en el pitch.
3. Lista las tareas T1..Tn con los RF-XX que cubre cada una y confirma que ningún RF queda sin tarea.
4. Enumera la sección "Fuera de Alcance Explícito" y confirma que no la vas a implementar.
5. Señala cualquier ambigüedad o contradicción entre los documentos antes de empezar.

Después, entra en Modo Plan SOLO para T1: lista archivos a crear, pasos y cómo verificarás su "Hecho cuando". Espera mi aprobación antes de implementar. Trabaja una tarea a la vez, marca [x] en tasks.md al terminar cada una y detente.`;
}

export function isKitFilePath(p: string): p is KitFilePath {
  return (KIT_FILE_PATHS as readonly string[]).includes(p);
}
