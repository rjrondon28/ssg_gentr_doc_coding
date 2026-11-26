/**
 * sdd-forge — CLI de SDD Hackathon Forge.
 * Ejecuta la entrevista en la terminal y escribe el Kit SDD en la carpeta actual.
 */
import fs from "node:fs";
import path from "node:path";
import {
  AISTUDIO_PREFIX,
  KIT_STAGES,
  MAX_INTERVIEW_QUESTIONS,
  type GeneratedFile,
  type InterviewTurn,
  type MvpComplexity,
  type ProjectBrief,
} from "@/types/sdd";
import { OpenRouterError, resolveTarget, type LlmTarget } from "@/lib/openrouter";
import { nextInterviewQuestion } from "@/lib/interview";
import { generateKit } from "@/lib/kit-generator";
import { buildStarterPrompt, slugify } from "@/lib/kit";
import { ask, c, choose, closeUi, confirm, log, spinner } from "@/cli/ui";
import { CONFIG_FILE, DEFAULT_MODEL, loadConfig, maskKey, saveConfig, type CliConfig } from "@/cli/config";

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === "string" ? __VERSION__ : "dev";

/* ------------------------------------------------------------------ */
/* Argumentos                                                          */
/* ------------------------------------------------------------------ */

interface Args {
  command: "new" | "config" | "help" | "version";
  model?: string;
  out?: string;
  force: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { command: "new", force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    const next = () => {
      const v = argv[++i];
      if (!v || v.startsWith("-")) throw new Error(`Falta el valor de ${a}.`);
      return v;
    };
    if (a === "-h" || a === "--help" || a === "help") args.command = "help";
    else if (a === "-v" || a === "--version") args.command = "version";
    else if (a === "config") args.command = "config";
    else if (a === "new" || a === "init") args.command = "new";
    else if (a === "-m" || a === "--model") args.model = next();
    else if (a === "-o" || a === "--out") args.out = next();
    else if (a === "-f" || a === "--force") args.force = true;
    else throw new Error(`Opción desconocida: ${a}. Usa "sdd-forge --help".`);
  }
  return args;
}

function printHelp(): void {
  log(`
${c.bold("sdd-forge")} ${c.dim(`v${VERSION}`)} — Idea cruda → Kit de Spec-Driven Development

${c.bold("USO")}
  sdd-forge                 Entrevista en la terminal y genera el kit en la carpeta actual
  sdd-forge config          Configura tus API Keys y el modelo por defecto
  sdd-forge --help          Muestra esta ayuda

${c.bold("OPCIONES")}
  -m, --model <id>          Modelo a usar (ej. aistudio/gemini-3.5-flash-lite, anthropic/claude-sonnet-4.6)
  -o, --out <carpeta>       Carpeta destino (por defecto: la actual)
  -f, --force               Sobrescribe archivos existentes sin preguntar
  -v, --version             Muestra la versión

${c.bold("KEYS")}  (prioridad: variable de entorno > ${CONFIG_FILE})
  GEMINI_API_KEY            Para modelos aistudio/… (gratis en https://aistudio.google.com/apikey)
  OPENROUTER_API_KEY        Para cualquier otro modelo (https://openrouter.ai/keys)
`);
}

/* ------------------------------------------------------------------ */
/* Keys y modelo                                                       */
/* ------------------------------------------------------------------ */

function isAiStudio(model: string): boolean {
  return model.startsWith(AISTUDIO_PREFIX);
}

/** Copia las keys del archivo de configuración al entorno sin pisar variables ya definidas. */
function applyConfigToEnv(config: CliConfig): void {
  if (!process.env.GEMINI_API_KEY && config.geminiApiKey) process.env.GEMINI_API_KEY = config.geminiApiKey;
  if (!process.env.OPENROUTER_API_KEY && config.openrouterApiKey) process.env.OPENROUTER_API_KEY = config.openrouterApiKey;
}

async function promptKeyFor(model: string, config: CliConfig): Promise<CliConfig> {
  const gemini = isAiStudio(model);
  log(
    c.yellow(
      gemini
        ? "\nNecesito tu API Key de Google AI Studio (gratis): https://aistudio.google.com/apikey"
        : "\nNecesito tu API Key de OpenRouter: https://openrouter.ai/keys",
    ),
  );
  const key = await ask(gemini ? "Pega tu GEMINI_API_KEY" : "Pega tu OPENROUTER_API_KEY", { minLength: 10, secret: true });
  const updated: CliConfig = gemini ? { ...config, geminiApiKey: key } : { ...config, openrouterApiKey: key };
  if (gemini) process.env.GEMINI_API_KEY = key;
  else process.env.OPENROUTER_API_KEY = key;
  if (await confirm(`¿Guardar la key en ${CONFIG_FILE} para no volver a pedirla?`)) {
    saveConfig(updated);
    log(c.green("  ✔ Guardada."));
  }
  return updated;
}

async function runConfigWizard(): Promise<void> {
  const config = loadConfig();
  log(c.bold("\nConfiguración de sdd-forge"));
  log(c.dim(`Archivo: ${CONFIG_FILE}\n`));
  log(`  Modelo por defecto:   ${config.model ?? DEFAULT_MODEL}`);
  log(`  GEMINI_API_KEY:       ${maskKey(config.geminiApiKey)}`);
  log(`  OPENROUTER_API_KEY:   ${maskKey(config.openrouterApiKey)}\n`);

  const model = await choose("Modelo por defecto", [
    { label: "Gemini 3.5 Flash-Lite", value: "aistudio/gemini-3.5-flash-lite", hint: "Google AI Studio · rápido · gratis" },
    { label: "Gemini 4 Hydrogen", value: "aistudio/gemini-4-hydrogen", hint: "Google AI Studio · más detallado" },
    { label: "Claude Sonnet 4.6", value: "anthropic/claude-sonnet-4.6", hint: "OpenRouter · de pago" },
    { label: "GPT-4o", value: "openai/gpt-4o", hint: "OpenRouter · de pago" },
    { label: "Otro ID de modelo…", value: "__custom" },
  ]);
  const finalModel = model === "__custom" ? await ask("ID del modelo (aistudio/… o proveedor/modelo de OpenRouter)", { minLength: 3 }) : model;

  const gemini = await ask("GEMINI_API_KEY (Enter para mantener)", { defaultValue: config.geminiApiKey, secret: true, minLength: 0 });
  const openrouter = await ask("OPENROUTER_API_KEY (Enter para mantener)", { defaultValue: config.openrouterApiKey, secret: true, minLength: 0 });

  saveConfig({ model: finalModel, geminiApiKey: gemini || undefined, openrouterApiKey: openrouter || undefined });
  log(c.green(`\n✔ Configuración guardada en ${CONFIG_FILE}`));
}

/* ------------------------------------------------------------------ */
/* Manejo de errores con reintento                                     */
/* ------------------------------------------------------------------ */

const RETRYABLE_CODES = new Set(["RATE_LIMITED", "UPSTREAM_ERROR", "TIMEOUT", "INVALID_MODEL_OUTPUT"]);

async function withRetry<T>(label: string, fn: (update: (text: string) => void) => Promise<T>): Promise<T> {
  for (;;) {
    const s = spinner(label);
    try {
      const result = await fn(s.update);
      s.succeed();
      return result;
    } catch (err) {
      s.fail(`${label} — falló`);
      const message = err instanceof Error ? err.message : String(err);
      log(c.red(`  ${message}`));
      const retryable = err instanceof OpenRouterError ? RETRYABLE_CODES.has(err.code) : true;
      if (!retryable) throw err;
      if (!(await confirm("¿Reintentar?"))) throw err;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Flujo principal                                                     */
/* ------------------------------------------------------------------ */

async function collectBrief(): Promise<ProjectBrief> {
  log(c.bold("\n━━ Fase 1 · Definición inicial ━━\n"));
  const idea = await ask("Describe tu idea (qué quieres construir y para quién)", { minLength: 15 });

  const stackChoice = await choose("Stack tecnológico preferido", [
    { label: "Next.js + TypeScript + Tailwind + SQLite/Local", value: "Next.js + TypeScript + Tailwind + SQLite/Local" },
    { label: "Python FastAPI + React + PostgreSQL", value: "Python FastAPI + React + PostgreSQL" },
    { label: "React Native / PWA", value: "React Native / PWA" },
    { label: "Otro (lo escribo yo)", value: "__custom" },
  ]);
  const stack = stackChoice === "__custom" ? await ask("Escribe tu stack", { minLength: 2 }) : stackChoice;

  const time = await choose("Tiempo del hackathon / pitch", [
    { label: "24 horas / 3 minutos de pitch", value: ["24 horas de desarrollo", "3 minutos de pitch"] as const },
    { label: "48 horas / 5 minutos de pitch", value: ["48 horas de desarrollo", "5 minutos de pitch"] as const },
    { label: "8 horas / 2 minutos de pitch", value: ["8 horas de desarrollo", "2 minutos de pitch"] as const },
    { label: "Otro (lo escribo yo)", value: null },
  ]);
  const hackathonDuration = time ? time[0] : await ask("Tiempo de desarrollo (ej. 36 horas)", { minLength: 2 });
  const pitchDuration = time ? time[1] : await ask("Tiempo de pitch (ej. 4 minutos)", { minLength: 2 });

  const complexity = await choose<MvpComplexity>("Nivel de complejidad del MVP", [
    { label: "Happy Path demostrable", value: "happy-path", hint: "flujo principal con datos de ejemplo, sin login" },
    { label: "MVP con persistencia + autenticación básica", value: "persistence-auth", hint: "más robusto, más tiempo" },
  ]);

  return { idea, stack, hackathonDuration, pitchDuration, complexity };
}

async function runInterview(target: LlmTarget, brief: ProjectBrief): Promise<InterviewTurn[]> {
  log(c.bold(`\n━━ Fase 2 · Entrevista de arquitectura (máx. ${MAX_INTERVIEW_QUESTIONS} preguntas) ━━`));
  log(c.dim("Elige una opción con su número, escribe tu propia respuesta o finaliza cuando quieras.\n"));
  const history: InterviewTurn[] = [];

  while (history.length < MAX_INTERVIEW_QUESTIONS) {
    const q = await withRetry(`Pensando la pregunta ${history.length + 1}…`, () =>
      nextInterviewQuestion({ ...target, brief, history }),
    );
    if (q.isComplete) {
      log(c.green("\nLa IA ya tiene el contexto suficiente."));
      break;
    }

    log(`\n${c.magenta(`[${q.questionNumber}/${MAX_INTERVIEW_QUESTIONS}] ${q.category}`)}`);
    log(c.bold(q.question));
    if (q.whyItMatters) log(c.dim(`💡 ${q.whyItMatters}`));
    log("");

    const answer = await choose<string>("Tu respuesta", [
      ...q.suggestedOptions.map((o) => ({ label: o, value: o })),
      { label: c.dim("Escribir mi propia respuesta…"), value: "__custom" },
      { label: c.dim("Finalizar entrevista y generar el kit ahora"), value: "__finish" },
    ]);
    if (answer === "__finish") break;
    const text = answer === "__custom" ? await ask("Tu respuesta", { minLength: 2 }) : answer;

    history.push({
      questionNumber: history.length + 1,
      category: q.category,
      question: q.question,
      whyItMatters: q.whyItMatters,
      answer: text,
    });
  }
  return history;
}

const KIT_PATHS_PRESENT = (dir: string, files: GeneratedFile[]) =>
  files.map((f) => f.path).filter((p) => fs.existsSync(path.join(dir, p)));

async function chooseOutputDir(baseDir: string, files: GeneratedFile[], productName: string, force: boolean): Promise<string | null> {
  const existing = KIT_PATHS_PRESENT(baseDir, files);
  if (existing.length === 0 || force) return baseDir;

  log(c.yellow(`\nEstos archivos ya existen en ${baseDir}:`));
  existing.forEach((p) => log(c.yellow(`  • ${p}`)));
  const sub = path.join(baseDir, `sdd-kit-${slugify(productName)}`);
  const choice = await choose("¿Qué hago?", [
    { label: `Guardar en una subcarpeta nueva`, value: "sub", hint: path.relative(process.cwd(), sub) || sub },
    { label: "Sobrescribirlos", value: "overwrite" },
    { label: "Cancelar sin escribir nada", value: "cancel" },
  ]);
  if (choice === "cancel") return null;
  return choice === "sub" ? sub : baseDir;
}

function writeFiles(dir: string, files: GeneratedFile[]): void {
  for (const f of files) {
    const target = path.join(dir, f.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, f.content, "utf8");
  }
}

async function runNew(args: Args): Promise<void> {
  let config = loadConfig();
  applyConfigToEnv(config);
  const model = args.model ?? process.env.SDD_FORGE_MODEL ?? config.model ?? DEFAULT_MODEL;

  log(`\n${c.bold(c.cyan("⚒  SDD Hackathon Forge"))} ${c.dim(`v${VERSION}`)}`);
  log(c.dim(`Modelo: ${model}  ·  Destino: ${path.resolve(args.out ?? process.cwd())}`));

  let target: LlmTarget;
  try {
    target = resolveTarget(undefined, model);
  } catch (err) {
    if (!(err instanceof OpenRouterError && err.code === "MISSING_API_KEY")) throw err;
    config = await promptKeyFor(model, config);
    target = resolveTarget(undefined, model);
  }

  const brief = await collectBrief();
  const history = await runInterview(target, brief);

  log(c.bold("\n━━ Fase 3 · Generando el Kit SDD ━━\n"));
  const result = await withRetry("Generando el kit…", (update) =>
    generateKit({ ...target, brief, history }, (i, stage) => update(`Etapa ${i + 1}/${KIT_STAGES.length} · ${stage.label} ${c.dim(`(${stage.files})`)}`)),
  );

  const outDir = await chooseOutputDir(path.resolve(args.out ?? process.cwd()), result.files, result.synthesis.productName, args.force);
  if (!outDir) {
    log(c.yellow("Cancelado. No se escribió ningún archivo."));
    return;
  }
  writeFiles(outDir, result.files);

  log(c.green(`\n✔ Kit "${result.synthesis.productName}" creado en ${outDir}\n`));
  for (const f of result.files) log(`  ${c.green("+")} ${f.path} ${c.dim(`(${f.content.split("\n").length} líneas)`)}`);

  log(c.bold("\nSiguiente paso:"));
  log(`  1. Abre esta carpeta con tu agente (por ejemplo: ${c.cyan("claude")} en la terminal, o Cursor).`);
  log("  2. Pega este prompt de arranque:\n");
  log(c.dim("─".repeat(60)));
  log(buildStarterPrompt(result.synthesis.productName));
  log(c.dim("─".repeat(60)));
  log(c.dim("\nTienes más prompts listos en PROMPTS-EJECUCION.md.\n"));
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === "help") return printHelp();
  if (args.command === "version") return log(VERSION);
  if (args.command === "config") return runConfigWizard();
  return runNew(args);
}

main()
  .catch((err: unknown) => {
    log(c.red(`\n✖ ${err instanceof Error ? err.message : String(err)}`));
    process.exitCode = 1;
  })
  .finally(closeUi);
