/**
 * Utilidades de terminal sin dependencias: colores ANSI, spinner y preguntas con readline.
 */
import { createInterface, type Interface } from "node:readline";
import { stdin, stdout } from "node:process";

const useColor = stdout.isTTY && !process.env.NO_COLOR;
const wrap = (code: string) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);

export const c = {
  bold: wrap("1"),
  dim: wrap("2"),
  red: wrap("31"),
  green: wrap("32"),
  yellow: wrap("33"),
  blue: wrap("34"),
  magenta: wrap("35"),
  cyan: wrap("36"),
};

export const log = (s = ""): void => {
  stdout.write(`${s}\n`);
};

/*
 * Cola de líneas: evita perder respuestas cuando llegan varias juntas
 * (texto pegado o entrada redirigida), algo que readline.question() no garantiza.
 */
let rl: Interface | null = null;
const queue: string[] = [];
const waiters: ((line: string | null) => void)[] = [];
let inputClosed = false;

function getRl(): Interface {
  if (!rl) {
    rl = createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY });
    rl.on("line", (line) => {
      const waiter = waiters.shift();
      if (waiter) waiter(line);
      else queue.push(line);
    });
    rl.on("close", () => {
      inputClosed = true;
      waiters.splice(0).forEach((w) => w(null));
    });
    rl.on("SIGINT", () => {
      log(c.yellow("\n\nCancelado por el usuario. No se escribió ningún archivo."));
      process.exit(130);
    });
  }
  return rl;
}

async function readLine(prompt: string): Promise<string> {
  const r = getRl();
  if (inputClosed) {
    // La entrada redirigida ya terminó pero quedan líneas en cola: readline no admite prompt().
    stdout.write(prompt);
  } else {
    r.setPrompt(prompt);
    r.prompt(true);
  }
  const echo = (line: string) => {
    if (!stdin.isTTY) stdout.write(`${line}\n`);
    return line;
  };
  const queued = queue.shift();
  if (queued !== undefined) return echo(queued);
  if (inputClosed) throw new Error("La entrada se cerró antes de terminar.");
  return new Promise((resolve, reject) => {
    waiters.push((line) => (line === null ? reject(new Error("La entrada se cerró antes de terminar.")) : resolve(echo(line))));
  });
}

export function closeUi(): void {
  rl?.close();
  rl = null;
}

/** Pregunta texto libre. Con `defaultValue`, Enter acepta el valor por defecto. */
export async function ask(question: string, opts: { defaultValue?: string; minLength?: number; secret?: boolean } = {}): Promise<string> {
  const hint = opts.defaultValue ? c.dim(` [${opts.secret ? "guardada" : opts.defaultValue}]`) : "";
  for (;;) {
    const answer = (await readLine(`${c.cyan("?")} ${c.bold(question)}${hint} ${c.dim("›")} `)).trim();
    const value = answer || opts.defaultValue || "";
    if (value.length >= (opts.minLength ?? 1)) return value;
    log(c.red(`  Necesito al menos ${opts.minLength ?? 1} caracteres.`));
  }
}

export interface Choice<T> {
  label: string;
  value: T;
  hint?: string;
}

/** Menú numerado. Devuelve el valor de la opción elegida. */
export async function choose<T>(question: string, choices: Choice<T>[], defaultIndex = 0): Promise<T> {
  log(`${c.cyan("?")} ${c.bold(question)}`);
  choices.forEach((ch, i) => {
    const n = c.cyan(`  ${i + 1})`);
    log(`${n} ${ch.label}${ch.hint ? c.dim(`  ${ch.hint}`) : ""}`);
  });
  for (;;) {
    const raw = (await readLine(`  ${c.dim(`Elige 1-${choices.length}`)} ${c.dim(`[${defaultIndex + 1}]`)} ${c.dim("›")} `)).trim();
    const idx = raw === "" ? defaultIndex : Number(raw) - 1;
    const picked = Number.isInteger(idx) ? choices[idx] : undefined;
    if (picked) return picked.value;
    log(c.red(`  Escribe un número entre 1 y ${choices.length}.`));
  }
}

export async function confirm(question: string, defaultYes = true): Promise<boolean> {
  const raw = (await readLine(`${c.cyan("?")} ${c.bold(question)} ${c.dim(defaultYes ? "(S/n)" : "(s/N)")} ${c.dim("›")} `))
    .trim()
    .toLowerCase();
  if (!raw) return defaultYes;
  return raw.startsWith("s") || raw.startsWith("y");
}

/** Spinner con tiempo transcurrido. En terminales no interactivas imprime una sola línea. */
export function spinner(text: string) {
  const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  const start = Date.now();
  let label = text;
  let i = 0;
  const secs = () => `${Math.floor((Date.now() - start) / 1000)}s`;
  if (!stdout.isTTY) log(`… ${label}`);
  const timer = stdout.isTTY
    ? setInterval(() => {
        stdout.write(`\r${c.cyan(frames[i++ % frames.length] ?? "")} ${label} ${c.dim(secs())}\x1b[K`);
      }, 90)
    : null;
  const stop = (symbol: string, final: string) => {
    if (timer) clearInterval(timer);
    if (stdout.isTTY) stdout.write("\r\x1b[K");
    log(`${symbol} ${final} ${c.dim(secs())}`);
  };
  return {
    update: (t: string) => {
      label = t;
      if (!stdout.isTTY) log(`… ${label}`);
    },
    succeed: (t = label) => stop(c.green("✔"), t),
    fail: (t = label) => stop(c.red("✖"), t),
  };
}
