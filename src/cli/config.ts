/**
 * Configuración persistente del CLI en ~/.sdd-forge/config.json.
 * Prioridad: flags > variables de entorno > archivo de configuración > valores por defecto.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface CliConfig {
  model?: string;
  openrouterApiKey?: string;
  geminiApiKey?: string;
}

export const DEFAULT_MODEL = "aistudio/gemini-3.5-flash-lite";

export const CONFIG_DIR = path.join(os.homedir(), ".sdd-forge");
export const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

export function loadConfig(): CliConfig {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")) as unknown;
    if (typeof raw !== "object" || raw === null) return {};
    const r = raw as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
    return { model: str(r.model), openrouterApiKey: str(r.openrouterApiKey), geminiApiKey: str(r.geminiApiKey) };
  } catch {
    return {};
  }
}

export function saveConfig(config: CliConfig): void {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  // 0o600: solo el usuario actual puede leer las keys (ignorado en Windows, donde aplica el perfil de usuario).
  fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
}

export function maskKey(key: string | undefined): string {
  if (!key) return "(no configurada)";
  return key.length <= 8 ? "••••" : `${key.slice(0, 4)}••••${key.slice(-4)}`;
}
