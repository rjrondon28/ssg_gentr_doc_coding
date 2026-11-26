#!/usr/bin/env node

// src/cli/index.ts
import fs2 from "node:fs";
import path2 from "node:path";

// src/types/sdd.ts
var AISTUDIO_PREFIX = "aistudio/";
var MAX_INTERVIEW_QUESTIONS = 6;
var KIT_FILE_PATHS = [
  "AGENTS.md",
  "CLAUDE.md",
  "docs/constitution.md",
  "docs/full-scope-roadmap.md",
  "specs/001-mvp/spec.md",
  "specs/001-mvp/plan.md",
  "specs/001-mvp/tasks.md",
  "PROMPTS-EJECUCION.md"
];
var KIT_STAGES = [
  { id: "synthesis", label: "S\xEDntesis can\xF3nica del proyecto", files: "MVP vs Full-Scope" },
  { id: "foundation", label: "Spec EARS \xB7 Constituci\xF3n \xB7 Roadmap", files: "spec.md \xB7 constitution.md \xB7 full-scope-roadmap.md" },
  { id: "plan", label: "Plan t\xE9cnico", files: "plan.md" },
  { id: "execution", label: "Tareas at\xF3micas \xB7 Manual del agente", files: "tasks.md \xB7 AGENTS.md \xB7 CLAUDE.md" },
  { id: "prompts", label: "Prompts de ejecuci\xF3n", files: "PROMPTS-EJECUCION.md" }
];

// src/lib/openrouter.ts
var OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
var AISTUDIO_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
var DEFAULT_TIMEOUT_MS = 12e4;
var MAX_RETRIES = 2;
var OpenRouterError = class extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "OpenRouterError";
  }
  status;
  code;
};
function resolveTarget(userKey, model) {
  const displayModel = (model ?? "").trim() || (process.env.OPENROUTER_DEFAULT_MODEL ?? "").trim() || "anthropic/claude-sonnet-4.6";
  if (displayModel.startsWith(AISTUDIO_PREFIX)) {
    const apiKey2 = (userKey ?? "").trim() || (process.env.GEMINI_API_KEY ?? "").trim();
    if (!apiKey2) {
      throw new OpenRouterError(
        "Falta la API Key de Google AI Studio. Ingr\xE9sala en la barra superior o define GEMINI_API_KEY.",
        400,
        "MISSING_API_KEY"
      );
    }
    const providerModel = displayModel.slice(AISTUDIO_PREFIX.length);
    if (!providerModel) throw new OpenRouterError('Falta el nombre del modelo despu\xE9s de "aistudio/".', 400, "BAD_REQUEST");
    return { provider: "aistudio", apiKey: apiKey2, model: providerModel, displayModel };
  }
  const apiKey = (userKey ?? "").trim() || (process.env.OPENROUTER_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new OpenRouterError(
      "Falta la API Key de OpenRouter. Ingr\xE9sala en la barra superior o define OPENROUTER_API_KEY.",
      400,
      "MISSING_API_KEY"
    );
  }
  return { provider: "openrouter", apiKey, model: displayModel, displayModel };
}
var PROVIDER_NAME = {
  openrouter: "OpenRouter",
  aistudio: "Google AI Studio"
};
function mapStatus(status, upstreamMessage, provider) {
  const name = PROVIDER_NAME[provider];
  const detail = upstreamMessage ? ` Detalle: ${upstreamMessage}` : "";
  if (status === 400 && /api key not valid|API_KEY_INVALID/i.test(upstreamMessage)) status = 401;
  switch (status) {
    case 400:
      return new OpenRouterError(`Solicitud inv\xE1lida para ${name} (\xBFID de modelo correcto?).${detail}`, 400, "BAD_REQUEST");
    case 401:
    case 403:
      return new OpenRouterError(`API Key de ${name} inv\xE1lida, revocada o sin permisos.${detail}`, 401, "UNAUTHORIZED");
    case 402:
      return new OpenRouterError(`Cr\xE9ditos insuficientes en ${name}. Recarga saldo o elige un modelo m\xE1s barato.${detail}`, 402, "INSUFFICIENT_CREDITS");
    case 404:
      return new OpenRouterError(`${name} no encontr\xF3 el modelo solicitado. Revisa el ID del modelo.${detail}`, 400, "BAD_REQUEST");
    case 408:
      return new OpenRouterError(`${name} agot\xF3 el tiempo de espera.${detail}`, 504, "TIMEOUT");
    case 429:
      return new OpenRouterError(`L\xEDmite de peticiones alcanzado (429) en ${name}. Espera unos segundos o cambia de modelo.${detail}`, 429, "RATE_LIMITED");
    case 500:
    case 502:
    case 503:
      return new OpenRouterError(`El proveedor del modelo fall\xF3 o no est\xE1 disponible (${status}). Reintenta o cambia de modelo.${detail}`, 502, "UPSTREAM_ERROR");
    default:
      return new OpenRouterError(`Error inesperado de ${name} (${status}).${detail}`, status >= 500 ? 502 : status, "UPSTREAM_ERROR");
  }
}
var RETRYABLE = /* @__PURE__ */ new Set([408, 429, 502, 503, 504]);
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
async function requestOnce(opts, includeResponseFormat, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const body = {
    model: opts.model,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.4
  };
  if (opts.maxTokens) body.max_tokens = opts.maxTokens;
  if (opts.jsonMode && includeResponseFormat) body.response_format = { type: "json_object" };
  const isAiStudio2 = opts.provider === "aistudio";
  const headers = {
    Authorization: `Bearer ${opts.apiKey}`,
    "Content-Type": "application/json"
  };
  if (!isAiStudio2) {
    headers["HTTP-Referer"] = process.env.OPENROUTER_SITE_URL || "http://localhost:3000";
    headers["X-OpenRouter-Title"] = process.env.OPENROUTER_APP_TITLE || "SDD Hackathon Forge";
    headers["X-Title"] = process.env.OPENROUTER_APP_TITLE || "SDD Hackathon Forge";
  }
  let res;
  try {
    res = await fetch(isAiStudio2 ? AISTUDIO_URL : OPENROUTER_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store"
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new OpenRouterError(`La llamada a ${PROVIDER_NAME[opts.provider]} super\xF3 el tiempo l\xEDmite.`, 504, "TIMEOUT");
    }
    throw new OpenRouterError(
      `No se pudo conectar con ${PROVIDER_NAME[opts.provider]}: ${err instanceof Error ? err.message : String(err)}`,
      502,
      "UPSTREAM_ERROR"
    );
  } finally {
    clearTimeout(timer);
  }
  const text2 = await res.text();
  let data = {};
  try {
    const parsed = text2 ? JSON.parse(text2) : {};
    data = Array.isArray(parsed) ? parsed[0] ?? {} : parsed;
  } catch {
    if (!res.ok) throw mapStatus(res.status, text2.slice(0, 300), opts.provider);
    throw new OpenRouterError(`${PROVIDER_NAME[opts.provider]} devolvi\xF3 una respuesta no-JSON.`, 502, "UPSTREAM_ERROR");
  }
  if (!res.ok) throw mapStatus(res.status, data.error?.message ?? "", opts.provider);
  if (data.error) {
    const code = typeof data.error.code === "number" ? data.error.code : 502;
    throw mapStatus(code, data.error.message ?? "", opts.provider);
  }
  const content = data.choices?.[0]?.message?.content;
  if (!content || !content.trim()) {
    throw new OpenRouterError("El modelo devolvi\xF3 una respuesta vac\xEDa.", 502, "INVALID_MODEL_OUTPUT");
  }
  return content;
}
async function chatCompletion(opts) {
  let includeResponseFormat = true;
  let lastError = null;
  const started = Date.now();
  const budget = opts.budgetMs ?? Number.POSITIVE_INFINITY;
  const perAttempt = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const remaining = () => budget - (Date.now() - started);
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0 && remaining() < 5e3) break;
    try {
      return await requestOnce(opts, includeResponseFormat, Math.min(perAttempt, remaining()));
    } catch (err) {
      if (!(err instanceof OpenRouterError)) throw err;
      lastError = err;
      if (err.code === "BAD_REQUEST" && opts.jsonMode && includeResponseFormat) {
        includeResponseFormat = false;
        continue;
      }
      const retryable = RETRYABLE.has(err.status) || err.code === "TIMEOUT";
      if (!retryable || attempt === MAX_RETRIES) throw err;
      const wait = 1e3 * 2 ** attempt + Math.floor(Math.random() * 400);
      if (remaining() - wait < 5e3) throw err;
      await sleep(wait);
    }
  }
  throw lastError ?? new OpenRouterError("Fallo desconocido al llamar a OpenRouter.", 502, "UPSTREAM_ERROR");
}

// src/lib/json.ts
var FENCE_RE = /^\s*```[a-zA-Z0-9_-]*\s*\n([\s\S]*?)\n?```\s*$/;
function stripOuterFence(raw) {
  const trimmed = raw.trim();
  const match = FENCE_RE.exec(trimmed);
  return match?.[1] !== void 0 ? match[1].trim() : trimmed;
}
function stripReasoning(raw) {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}
function extractFirstJsonObject(text2) {
  const start = text2.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text2.length; i++) {
    const ch = text2[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text2.slice(start, i + 1);
    }
  }
  return null;
}
var JsonParseError = class extends Error {
  constructor(message, raw) {
    super(message);
    this.raw = raw;
    this.name = "JsonParseError";
  }
  raw;
};
function parseLlmJson(raw) {
  const cleaned = stripOuterFence(stripReasoning(raw));
  try {
    return JSON.parse(cleaned);
  } catch {
    const candidate = extractFirstJsonObject(cleaned);
    if (candidate) {
      try {
        return JSON.parse(candidate);
      } catch {
      }
    }
    throw new JsonParseError("El modelo no devolvi\xF3 un JSON v\xE1lido.", raw.slice(0, 2e3));
  }
}
function cleanMarkdown(raw) {
  return stripOuterFence(stripReasoning(raw)).replace(/\r\n/g, "\n").trim() + "\n";
}

// src/lib/prompts.ts
var COMPLEXITY_LABEL = {
  "happy-path": "Solo flujo principal demostrable (Happy Path), datos mock/seed, sin autenticaci\xF3n real",
  "persistence-auth": "MVP con persistencia real y autenticaci\xF3n b\xE1sica"
};
function formatBrief(brief) {
  return [
    "## BRIEF DEL HACKATHON",
    `- Idea: ${brief.idea}`,
    `- Stack preferido: ${brief.stack}`,
    `- Tiempo de desarrollo: ${brief.hackathonDuration}`,
    `- Tiempo de pitch: ${brief.pitchDuration}`,
    `- Nivel de complejidad del MVP: ${COMPLEXITY_LABEL[brief.complexity]}`
  ].join("\n");
}
function formatHistory(history) {
  if (history.length === 0) return "## ENTREVISTA\n(Sin preguntas respondidas todav\xEDa.)";
  const turns = history.map(
    (t) => `### P${t.questionNumber} [${t.category}]
Pregunta: ${t.question}
Respuesta del equipo: ${t.answer}`
  );
  return ["## ENTREVISTA DE ARQUITECTURA", ...turns].join("\n\n");
}
function formatSynthesis(s) {
  const list = (items) => items.length ? items.map((i) => `  - ${i}`).join("\n") : "  - (ninguno)";
  return [
    "## S\xCDNTESIS CAN\xD3NICA DEL PROYECTO (fuente de verdad, NO la contradigas)",
    `- Nombre: ${s.productName}`,
    `- One-liner: ${s.oneLiner}`,
    `- Problema: ${s.problem}`,
    `- Usuarios objetivo:
${list(s.targetUsers)}`,
    `- Stack: ${s.stack}`,
    `- Alcance MVP Hackathon (Fase 1):
${list(s.mvpScope)}`,
    `- Post-Hackathon (Fase 2):
${list(s.postHackathonScope)}`,
    `- Escalabilidad (Fase 3):
${list(s.scaleScope)}`,
    `- Funcionalidades "Factor Wow" incluidas en el MVP:
${list(
      s.wowFeatures.map((w) => `${w.name} (~${w.effortHours}h): ${w.description}`)
    )}`,
    `- Fuera de alcance expl\xEDcito:
${list(s.outOfScope)}`,
    `- Entidades n\xFAcleo:
${list(s.coreEntities)}`,
    `- Guion de demo: ${s.demoScript}`,
    `- Decisiones clave:
${list(s.keyDecisions)}`
  ].join("\n");
}
var SDD_PRINCIPLES = `Trabajas bajo Spec-Driven Development (SDD): la especificaci\xF3n es la fuente de verdad,
el c\xF3digo es una consecuencia verificable de ella. Tus documentos ser\xE1n consumidos por un agente
de programaci\xF3n (Claude Code, Cursor u OpenCode) durante un hackathon, por lo que deben ser
precisos, accionables, sin ambig\xFCedades, sin relleno motivacional y sin placeholders como "[TBD]" o "...".
Escribe SIEMPRE en espa\xF1ol t\xE9cnico. Usa nombres de archivos, comandos y entidades concretos y coherentes.`;
var MARKDOWN_OUTPUT_RULES = `FORMATO DE SALIDA:
- Devuelve EXCLUSIVAMENTE el contenido Markdown del archivo, empezando por su t\xEDtulo "# ...".
- NO envuelvas la respuesta en bloques \`\`\`markdown ni a\xF1adas comentarios antes o despu\xE9s.
- Puedes usar bloques de c\xF3digo internos (\`\`\`bash, \`\`\`ts, etc.) cuando aporten precisi\xF3n.`;
function interviewSystemPrompt() {
  return `Eres un Arquitecto de Software Principal y coach de hackathons. Conduces una entrevista de
"repotenciaci\xF3n" de m\xE1ximo ${MAX_INTERVIEW_QUESTIONS} preguntas, UNA POR TURNO, para convertir una idea cruda en un
MVP demostrable y una visi\xF3n completa del sistema.

OBJETIVOS DE LA ENTREVISTA:
1. Eliminar ambig\xFCedades cr\xEDticas de l\xF3gica de negocio, reglas y casos l\xEDmite.
2. REPOTENCIAR la idea: proponer activamente funcionalidades "Factor Wow" de alto impacto visual/t\xE9cnico
   y bajo costo (p. ej. modo demo con datos precargados en 1 clic, visualizaciones en tiempo real,
   simulaci\xF3n de eventos, onboarding instant\xE1neo, comparativas antes/despu\xE9s).
3. Delimitar estrictamente qu\xE9 entra en el MVP del hackathon y qu\xE9 pasa al Roadmap completo (Post-MVP),
   considerando el tiempo de desarrollo y, sobre todo, lo que se puede DEMOSTRAR EN VIVO en el tiempo del pitch.

PLAN DE PREGUNTAS (ad\xE1ptalo a la idea, nunca repitas lo ya respondido):
- P1: Usuario principal y el "momento aj\xE1" / flujo n\xFAcleo que debe verse en la demo.
- P2 y P3: OBLIGATORIO que "suggestedOptions" contenga propuestas CONCRETAS de repotenciaci\xF3n "Factor Wow"
  realizables en pocas horas con el stack indicado (cada opci\xF3n nombra la funcionalidad y su efecto en la demo).
- P4: Datos y reglas de negocio: origen de los datos (mock/seed/API), entidades, validaciones, caso l\xEDmite cr\xEDtico.
- P5 o P6: OBLIGATORIO validar el corte exacto MVP vs visi\xF3n completa: lista lo que entra en la demo del pitch
  y lo que se pospone; las opciones deben ser cortes de alcance alternativos y concretos.

REGLAS:
- Una sola pregunta, concreta y respondible en segundos. Nada de preguntas dobles.
- "suggestedOptions": EXACTAMENTE 3 opciones, cada una una respuesta completa y autosuficiente (m\xE1x. 160 caracteres),
  espec\xEDfica para ESTA idea (prohibido "Otro", "Depende", "No s\xE9").
- "whyItMatters": 1 frase que explique el impacto en la arquitectura, el alcance o el pitch.
- "category": una de "Flujo n\xFAcleo", "Repotenciaci\xF3n", "L\xF3gica de negocio", "Datos", "Casos l\xEDmite", "Alcance MVP", "Pitch".
- Si con el historial ya hay contexto suficiente para especificar el MVP sin ambig\xFCedades, o ya se respondieron
  ${MAX_INTERVIEW_QUESTIONS} preguntas, devuelve "isComplete": true con question="", whyItMatters="", suggestedOptions=[].
- No marques isComplete antes de haber validado el corte MVP vs visi\xF3n completa.

SALIDA: responde \xDANICAMENTE con un objeto JSON v\xE1lido, sin Markdown, con esta forma exacta:
{ "isComplete": boolean, "questionNumber": number, "category": string, "question": string, "whyItMatters": string, "suggestedOptions": string[] }`;
}
function interviewUserPrompt(brief, history) {
  const next = history.length + 1;
  return `${formatBrief(brief)}

${formatHistory(history)}

Formula la pregunta n\xFAmero ${next} de ${MAX_INTERVIEW_QUESTIONS} (usa "questionNumber": ${next}),
o indica "isComplete": true si ya no es necesaria. Responde solo con el JSON.`;
}
function synthesisSystemPrompt() {
  return `${SDD_PRINCIPLES}

Tu tarea: consolidar el brief y la entrevista en una S\xCDNTESIS CAN\xD3NICA que servir\xE1 de fuente de verdad
para generar todos los documentos SDD. Recorta el MVP sin piedad a lo que se construye y demuestra
en el tiempo disponible; todo lo dem\xE1s va a Fase 2 o Fase 3. Integra las funcionalidades "Factor Wow"
aceptadas por el equipo (m\xE1x. 2) si caben en el tiempo.

Responde \xDANICAMENTE con un objeto JSON v\xE1lido (sin Markdown) con esta forma exacta:
{
  "productName": string,            // nombre corto y memorable
  "oneLiner": string,               // propuesta de valor en 1 frase
  "problem": string,
  "targetUsers": string[],
  "stack": string,                  // stack concreto con versiones mayores si aplica
  "mvpScope": string[],             // 4-8 capacidades concretas del MVP
  "postHackathonScope": string[],   // 4-8 capacidades
  "scaleScope": string[],           // 3-6 capacidades / integraciones avanzadas
  "wowFeatures": [{ "name": string, "description": string, "effortHours": number }],
  "outOfScope": string[],           // 5-10 cosas que el agente tiene PROHIBIDO programar en el MVP
  "coreEntities": string[],         // "Entidad: campos clave"
  "demoScript": string,             // recorrido de la demo en vivo, paso a paso, ajustado al tiempo del pitch
  "keyDecisions": string[]          // decisiones t\xE9cnicas y de producto tomadas en la entrevista
}`;
}
function constitutionSystemPrompt() {
  return `${SDD_PRINCIPLES}

Genera "docs/constitution.md": la constituci\xF3n del proyecto, con EXACTAMENTE 6 principios innegociables,
en este orden y con estos nombres:
1. Simplicidad del stack para hackathon
2. La Spec manda sobre el c\xF3digo
3. Separaci\xF3n estricta entre l\xF3gica de negocio e interfaz
4. Estrategia de datos/mocking r\xE1pido pero escalable
5. Manejo expl\xEDcito de errores
6. Verificaci\xF3n por tarea

Para CADA principio incluye:
- **Regla:** enunciado imperativo, adaptado al stack y dominio de este proyecto.
- **Por qu\xE9:** 1 frase.
- **Verificaci\xF3n:** 2-3 checks objetivos y comprobables (comandos, rutas de carpetas, patrones prohibidos)
  que un revisor o el propio agente puede ejecutar para confirmar el cumplimiento.
- **Prohibido:** 1-3 anti-patrones concretos.

Termina con una secci\xF3n "## Gobernanza" (c\xF3mo se modifica la constituci\xF3n: solo por decisi\xF3n expl\xEDcita del equipo,
registrando el cambio) y "## Orden de precedencia" (constitution.md > spec.md > plan.md > tasks.md > c\xF3digo).

${MARKDOWN_OUTPUT_RULES}`;
}
function roadmapSystemPrompt() {
  return `${SDD_PRINCIPLES}

Genera "docs/full-scope-roadmap.md": la arquitectura y alcance completo del sistema de inicio a fin.

ESTRUCTURA OBLIGATORIA:
# <Producto> \u2014 Roadmap de Alcance Completo
## Visi\xF3n del producto (3-4 l\xEDneas)
## Arquitectura objetivo (componentes, flujos principales y un diagrama en bloque \`\`\`text o \`\`\`mermaid)
## Fase 1 \u2014 MVP Hackathon (lo que se construye HOY)
   Capacidades, funcionalidades Factor Wow, decisiones de simplificaci\xF3n (mocks, seeds) y qu\xE9 deuda t\xE9cnica se acepta.
## Fase 2 \u2014 Post-Hackathon / Producci\xF3n
   Persistencia y autenticaci\xF3n robustas, seguridad, observabilidad, testing, CI/CD, despliegue. Para cada capacidad,
   qu\xE9 pieza del MVP la habilita o reemplaza.
## Fase 3 \u2014 Escalabilidad e Integraciones Avanzadas
   Escalado, integraciones externas, IA/anal\xEDtica avanzada, multi-tenant, monetizaci\xF3n.
## Tabla resumen (| Capacidad | Fase 1 | Fase 2 | Fase 3 |) con \u2705 / \u{1F51C} / \u2014
## Riesgos y mitigaciones (t\xE9cnicos y de producto)
## Guion sugerido para explicar la visi\xF3n en el pitch
   Ajustado EXACTAMENTE al tiempo de pitch del brief, con tiempos por bloque (p. ej. "0:00-0:20 Problema"),
   frases sugeridas, el momento de la demo en vivo y el cierre con la visi\xF3n Fase 2/3.

${MARKDOWN_OUTPUT_RULES}`;
}
function specSystemPrompt() {
  return `${SDD_PRINCIPLES}

Genera "specs/001-mvp/spec.md": la especificaci\xF3n del MVP del hackathon.

ESTRUCTURA OBLIGATORIA:
# Spec 001 \u2014 MVP: <Producto>
## 1. Contexto
## 2. Objetivo del MVP (qu\xE9 debe poder demostrarse en vivo, medible)
## 3. Historias de Usuario (formato "Como <rol>, quiero <acci\xF3n>, para <beneficio>", con ID HU-01, HU-02...)
## 4. Requisitos Funcionales (notaci\xF3n EARS)
   Entre RF-01 y RF-12 (m\xEDnimo 8, m\xE1ximo 12), cada uno en una l\xEDnea:
   - **RF-01** (HU-0X): <enunciado EARS>
   Cada enunciado DEBE usar estrictamente UNO de estos patrones EARS en espa\xF1ol:
   - Evento:      "Cuando <evento>, el sistema deber\xE1 <respuesta>."
   - Estado:      "Mientras <estado>, el sistema deber\xE1 <comportamiento>."
   - No deseado:  "Si <condici\xF3n no deseada>, entonces el sistema deber\xE1 <manejo>."
   - Ubicuo:      "El sistema deber\xE1 <capacidad>." (\xFAsalo con moderaci\xF3n)
   - Opcional:    "Donde <caracter\xEDstica est\xE9 incluida>, el sistema deber\xE1 <respuesta>."
   Incluye al menos 2 requisitos de tipo "Si ..., entonces ..." para errores y al menos 1 para el modo demo
   / datos precargados o la funcionalidad Factor Wow. Cada RF debe ser verificable y at\xF3mico (una sola respuesta).
## 5. Requisitos No Funcionales (RNF-01...: rendimiento percibido de la demo, usabilidad, accesibilidad b\xE1sica,
   seguridad m\xEDnima, portabilidad del entorno de demo)
## 6. Casos L\xEDmite (tabla | ID | Escenario | Comportamiento esperado | RF relacionado |)
## 7. Fuera de Alcance Expl\xEDcito
   Lista de lo que el agente tiene PROHIBIDO programar en este MVP (cada \xEDtem empieza con "\u{1F6AB} NO").
## 8. Criterios de Finalizaci\xF3n (Definition of Done)
   Checklist "- [ ]" verificable: todos los RF cubiertos, build sin errores, demo ejecutable de principio a fin
   en el tiempo del pitch, datos demo cargados, sin errores en consola, etc.

${MARKDOWN_OUTPUT_RULES}`;
}
function planSystemPrompt() {
  return `${SDD_PRINCIPLES}

Genera "specs/001-mvp/plan.md": el plan t\xE9cnico de implementaci\xF3n que satisface la spec adjunta.

ESTRUCTURA OBLIGATORIA:
# Plan T\xE9cnico \u2014 Spec 001 MVP
## 1. Resumen t\xE9cnico y stack exacto (con comandos de inicializaci\xF3n del proyecto)
## 2. \xC1rbol exacto de archivos a crear (bloque \`\`\`text con TODAS las rutas; comenta en cada l\xEDnea su responsabilidad)
   Respeta la separaci\xF3n l\xF3gica de negocio / interfaz de la constituci\xF3n (p. ej. src/domain, src/lib, src/app o equivalente del stack).
## 3. Esquema de datos / entidades (tipos o modelos en c\xF3digo del stack, campos, relaciones, validaciones)
## 4. Datos demo / seed (estrategia, archivo y ejemplo de 2-3 registros realistas)
## 5. Contratos de endpoints / funciones core
   Para cada uno: firma o m\xE9todo+ruta, entrada, salida, errores posibles, RF-XX que satisface.
## 6. Flujo de datos (paso a paso desde la acci\xF3n del usuario hasta la UI, m\xE1s un diagrama \`\`\`text)
## 7. Manejo de errores (tabla | Error | D\xF3nde se detecta | Respuesta al usuario |)
## 8. Estrategia de pruebas (qu\xE9 se prueba, con qu\xE9 herramienta, comando exacto, y smoke test manual de la demo)
## 9. Matriz de trazabilidad (| RF | Archivo(s) | Funci\xF3n/Componente | Prueba |) cubriendo TODOS los RF de la spec

Usa SOLO las tecnolog\xEDas del stack indicado. No introduzcas dependencias que no sean imprescindibles.

${MARKDOWN_OUTPUT_RULES}`;
}
function tasksSystemPrompt() {
  return `${SDD_PRINCIPLES}

Genera "specs/001-mvp/tasks.md": la lista de tareas at\xF3micas derivada de la spec y el plan adjuntos.

REGLAS:
- Entre 8 y 14 tareas, numeradas T1, T2, T3... ordenadas ESTRICTAMENTE por dependencia:
  1) esqueleto del proyecto y modelos/tipos, 2) persistencia y datos demo, 3) l\xF3gica core de negocio,
  4) UI y endpoints, 5) funcionalidad Factor Wow, 6) validaci\xF3n final de la demo.
- Cada tarea es at\xF3mica: implementable y verificable en 15-60 minutos por un agente, tocando pocos archivos.
- Entre todas las tareas deben cubrirse TODOS los RF-XX de la spec (ninguno hu\xE9rfano).

FORMATO EXACTO DE CADA TAREA:
- [ ] **T1: <t\xEDtulo imperativo corto>**
  - Cubre: RF-01, RF-02 (o "Infraestructura" si es esqueleto)
  - Depende de: \u2014 | T1, T2
  - Archivos: \`ruta/archivo.ext\`, \`ruta/otro.ext\`
  - Pasos: 2-4 vi\xF1etas concretas
  - Hecho cuando: <criterio verificable, idealmente un comando o una acci\xF3n observable en la UI>

ESTRUCTURA DEL ARCHIVO:
# Tasks \u2014 Spec 001 MVP
> Regla: ejecutar UNA tarea a la vez, en orden. Marcar [x] solo cuando se cumpla "Hecho cuando".
## Fase A \u2014 Esqueleto y modelos
## Fase B \u2014 Datos y persistencia
## Fase C \u2014 L\xF3gica core
## Fase D \u2014 UI / Endpoints
## Fase E \u2014 Factor Wow y validaci\xF3n final
## Cobertura de requisitos (tabla | RF | Tareas |)

${MARKDOWN_OUTPUT_RULES}`;
}
function agentsSystemPrompt() {
  return `${SDD_PRINCIPLES}

Genera "AGENTS.md": el manual operativo para cualquier agente de programaci\xF3n que trabaje en este repo.

ESTRUCTURA OBLIGATORIA:
# AGENTS.md \u2014 <Producto>
## Resumen ejecutivo
   EXACTAMENTE 2 l\xEDneas: qu\xE9 es el producto y qu\xE9 debe demostrar el MVP.
## \u26A0\uFE0F Regla obligatoria antes de tocar c\xF3digo
   El agente DEBE leer, en este orden: docs/constitution.md, specs/001-mvp/spec.md, specs/001-mvp/plan.md,
   specs/001-mvp/tasks.md. Prohibido escribir c\xF3digo que no est\xE9 respaldado por un RF-XX y una tarea TX.
## Estructura de carpetas (bloque \`\`\`text coherente con el plan, incluyendo docs/ y specs/)
## Comandos exactos (bloque \`\`\`bash con instalaci\xF3n, dev, build, test y lint del stack, uno por l\xEDnea con comentario)
## Convenciones de c\xF3digo (nombres, tipado, estructura de m\xF3dulos, manejo de errores, estilo de commits)
## Flujo de trabajo del agente
   1) Elegir la siguiente tarea [ ] en tasks.md, 2) planificar sin codificar, 3) implementar solo esa tarea,
   4) verificar su "Hecho cuando", 5) marcar [x], 6) detenerse y reportar.
## L\xEDmites
   Lista breve de lo prohibido (referencia a "Fuera de Alcance Expl\xEDcito" de la spec, no a\xF1adir dependencias sin
   justificar, no refactors fuera de la tarea, no borrar specs).

${MARKDOWN_OUTPUT_RULES}`;
}
function executionPromptsSystemPrompt() {
  return `${SDD_PRINCIPLES}

Genera "PROMPTS-EJECUCION.md": la gu\xEDa de prompts listos para copiar y pegar en Claude Code / Cursor / OpenCode
durante el hackathon. Cada prompt va dentro de un bloque \`\`\`text para copiarlo \xEDntegro.

ESTRUCTURA OBLIGATORIA:
# Prompts de Ejecuci\xF3n \u2014 <Producto>
## 0. Prompt de arranque (lectura de contexto, resumen y confirmaci\xF3n, sin escribir c\xF3digo)
## A. Ejecutar tarea por tarea (Modo Plan \u2192 Implementaci\xF3n)
   - A1. Prompt de Modo Plan para la tarea TX: el agente lee la tarea, lista archivos a tocar, RF cubiertos y
     riesgos, y ESPERA aprobaci\xF3n sin escribir c\xF3digo.
   - A2. Prompt de Implementaci\xF3n: implementa SOLO TX, ejecuta su verificaci\xF3n "Hecho cuando", marca [x] en tasks.md
     y se detiene. Incluye la orden expl\xEDcita de no adelantar tareas siguientes.
   - A3. Prompt de recuperaci\xF3n cuando el agente se desv\xEDa o rompe algo (volver a la spec, revertir lo fuera de alcance).
   - Incluye la secuencia sugerida concreta con los IDs reales de las tareas del tasks.md adjunto
     (p. ej. "T1 \u2192 T2 \u2192 ..."), indicando d\xF3nde hacer checkpoint de commit.
## B. Validar cumplimiento de todos los RF-XX contra spec.md
   Prompt que pide una tabla | RF | Estado (\u2705/\u26A0\uFE0F/\u274C) | Evidencia (archivo:l\xEDnea o pasos) | Acci\xF3n | y que
   verifique tambi\xE9n Casos L\xEDmite, Fuera de Alcance y la Definition of Done.
## C. Crear una nueva spec (specs/002-feature) si sobra tiempo
   Prompt que genera spec.md, plan.md y tasks.md de 002 con la misma estructura y notaci\xF3n EARS, tomando la
   siguiente capacidad de Fase 2 del roadmap, sin modificar 001.
## D. Ensayo del pitch
   Prompt para verificar el guion de demo de principio a fin y preparar datos demo en 1 clic.
## Reglas de oro (5 vi\xF1etas)

Usa los nombres reales del producto, rutas reales y IDs de tareas reales del contexto.

${MARKDOWN_OUTPUT_RULES}`;
}
function baseKitContext(brief, history, synthesis) {
  const parts = [formatBrief(brief), formatHistory(history)];
  if (synthesis) parts.push(formatSynthesis(synthesis));
  return parts.join("\n\n");
}
function withArtifacts(context, artifacts, instruction) {
  const docs = Object.entries(artifacts).map(([path3, content]) => `===== ARCHIVO: ${path3} =====
${content}
===== FIN: ${path3} =====`).join("\n\n");
  return `${context}

${docs ? `## ARTEFACTOS YA GENERADOS (mant\xE9n coherencia total)

${docs}

` : ""}${instruction}`;
}

// src/lib/interview.ts
var MIN_ANSWERS_BEFORE_COMPLETE = 3;
function completeQuestion(questionNumber) {
  return { isComplete: true, questionNumber, category: "", question: "", whyItMatters: "", suggestedOptions: [] };
}
function normalizeQuestion(raw, expectedNumber, answered) {
  if (typeof raw !== "object" || raw === null) throw new JsonParseError("Respuesta no es objeto", String(raw));
  const r = raw;
  if (r.isComplete === true && answered >= MIN_ANSWERS_BEFORE_COMPLETE) return completeQuestion(expectedNumber);
  const question = typeof r.question === "string" ? r.question.trim() : "";
  if (!question) throw new JsonParseError("Pregunta vac\xEDa", JSON.stringify(raw).slice(0, 500));
  const options = Array.isArray(r.suggestedOptions) ? r.suggestedOptions.filter((o) => typeof o === "string" && o.trim().length > 0).map((o) => o.trim().slice(0, 240)) : [];
  const unique = [...new Set(options)].slice(0, 3);
  if (unique.length < 2) throw new JsonParseError("Opciones insuficientes", JSON.stringify(raw).slice(0, 500));
  return {
    isComplete: false,
    questionNumber: expectedNumber,
    category: typeof r.category === "string" && r.category.trim() ? r.category.trim() : "General",
    question,
    whyItMatters: typeof r.whyItMatters === "string" ? r.whyItMatters.trim() : "",
    suggestedOptions: unique
  };
}
async function nextInterviewQuestion(input) {
  const answered = input.history.length;
  if (answered >= MAX_INTERVIEW_QUESTIONS) return completeQuestion(MAX_INTERVIEW_QUESTIONS);
  const nextNumber = answered + 1;
  const messages = [
    { role: "system", content: interviewSystemPrompt() },
    { role: "user", content: interviewUserPrompt(input.brief, input.history) }
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chatCompletion({
      provider: input.provider,
      apiKey: input.apiKey,
      model: input.model,
      messages,
      jsonMode: true,
      temperature: attempt === 0 ? 0.6 : 0.2,
      maxTokens: 1200,
      timeoutMs: 45e3,
      budgetMs: input.budgetMs
    });
    try {
      return normalizeQuestion(parseLlmJson(raw), nextNumber, answered);
    } catch (err) {
      if (!(err instanceof JsonParseError) || attempt === 1) break;
    }
  }
  throw new OpenRouterError(
    "El modelo no devolvi\xF3 una pregunta con el formato esperado. Reintenta o cambia de modelo.",
    502,
    "INVALID_MODEL_OUTPUT"
  );
}

// src/lib/validation.ts
var ValidationError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
};
function isRecord(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function strArray(v, max = 20) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => typeof x === "string" ? x.trim() : isRecord(x) ? JSON.stringify(x) : String(x ?? "")).filter(Boolean).slice(0, max);
}
function text(v, fallback = "") {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}
function normalizeSynthesis(raw, brief) {
  if (!isRecord(raw)) throw new ValidationError("La s\xEDntesis del modelo no es un objeto.");
  const wow = Array.isArray(raw.wowFeatures) ? raw.wowFeatures.filter(isRecord).slice(0, 3).map((w) => ({
    name: text(w.name, "Funcionalidad destacada"),
    description: text(w.description),
    effortHours: Number.isFinite(Number(w.effortHours)) ? Math.max(0, Number(w.effortHours)) : 2
  })) : [];
  const mvpScope = strArray(raw.mvpScope);
  if (mvpScope.length === 0) throw new ValidationError("La s\xEDntesis no defini\xF3 el alcance del MVP.");
  return {
    productName: text(raw.productName, "Proyecto Hackathon"),
    oneLiner: text(raw.oneLiner, brief.idea.slice(0, 140)),
    problem: text(raw.problem, brief.idea),
    targetUsers: strArray(raw.targetUsers),
    stack: text(raw.stack, brief.stack),
    mvpScope,
    postHackathonScope: strArray(raw.postHackathonScope),
    scaleScope: strArray(raw.scaleScope),
    wowFeatures: wow,
    outOfScope: strArray(raw.outOfScope),
    coreEntities: strArray(raw.coreEntities),
    demoScript: text(raw.demoScript),
    keyDecisions: strArray(raw.keyDecisions)
  };
}

// src/lib/kit.ts
function buildClaudeMd() {
  return `@AGENTS.md

Respeta estrictamente el flujo de \`specs/001-mvp/tasks.md\`: ejecuta UNA tarea a la vez y en orden, verifica su "Hecho cuando", marca su checkbox \`[x]\` y detente a esperar confirmaci\xF3n antes de pasar a la siguiente.
`;
}
function sortKitFiles(files) {
  const order = new Map(KIT_FILE_PATHS.map((p, i) => [p, i]));
  return [...files].sort((a, b) => (order.get(a.path) ?? 99) - (order.get(b.path) ?? 99));
}
function slugify(input) {
  const slug = input.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return slug || "proyecto";
}
function buildStarterPrompt(productName) {
  return `Vamos a construir "${productName}" con Spec-Driven Development. NO escribas c\xF3digo todav\xEDa.

1. Lee en este orden: AGENTS.md, docs/constitution.md, specs/001-mvp/spec.md, specs/001-mvp/plan.md y specs/001-mvp/tasks.md (y docs/full-scope-roadmap.md solo como contexto).
2. Resume en 5 l\xEDneas el objetivo del MVP y lo que debe demostrarse en el pitch.
3. Lista las tareas T1..Tn con los RF-XX que cubre cada una y confirma que ning\xFAn RF queda sin tarea.
4. Enumera la secci\xF3n "Fuera de Alcance Expl\xEDcito" y confirma que no la vas a implementar.
5. Se\xF1ala cualquier ambig\xFCedad o contradicci\xF3n entre los documentos antes de empezar.

Despu\xE9s, entra en Modo Plan SOLO para T1: lista archivos a crear, pasos y c\xF3mo verificar\xE1s su "Hecho cuando". Espera mi aprobaci\xF3n antes de implementar. Trabaja una tarea a la vez, marca [x] en tasks.md al terminar cada una y detente.`;
}

// src/lib/kit-generator.ts
var MARKDOWN_MAX_TOKENS = 8e3;
var MARKDOWN_TIMEOUT_MS = 18e4;
async function generateMarkdown(input, label, systemPrompt, userPrompt) {
  const raw = await chatCompletion({
    provider: input.provider,
    apiKey: input.apiKey,
    model: input.model,
    temperature: 0.3,
    maxTokens: MARKDOWN_MAX_TOKENS,
    timeoutMs: MARKDOWN_TIMEOUT_MS,
    budgetMs: input.budgetMs,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt }
    ]
  });
  const md = cleanMarkdown(raw);
  if (md.trim().length < 200) {
    throw new OpenRouterError(
      `El modelo devolvi\xF3 un ${label} demasiado corto o vac\xEDo. Reintenta o usa un modelo m\xE1s capaz.`,
      502,
      "INVALID_MODEL_OUTPUT"
    );
  }
  return md;
}
async function generateSynthesis(input) {
  const messages = [
    { role: "system", content: synthesisSystemPrompt() },
    {
      role: "user",
      content: `${baseKitContext(input.brief, input.history)}

Genera la s\xEDntesis can\xF3nica. Responde solo con el JSON.`
    }
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chatCompletion({
      provider: input.provider,
      apiKey: input.apiKey,
      model: input.model,
      jsonMode: true,
      temperature: attempt === 0 ? 0.3 : 0,
      maxTokens: 4e3,
      budgetMs: input.budgetMs,
      messages
    });
    try {
      return normalizeSynthesis(parseLlmJson(raw), input.brief);
    } catch (err) {
      if (!(err instanceof JsonParseError || err instanceof ValidationError) || attempt === 1) break;
    }
  }
  throw new OpenRouterError(
    "El modelo no produjo una s\xEDntesis v\xE1lida del proyecto. Prueba con otro modelo.",
    502,
    "INVALID_MODEL_OUTPUT"
  );
}
function requireArtifact(artifacts, path3, stage) {
  const content = artifacts[path3];
  if (!content) throw new ValidationError(`La etapa "${stage}" necesita el archivo ${path3} de una etapa anterior.`);
  return content;
}
async function runStage(input, stage, synthesis, artifacts) {
  if (stage === "synthesis") return { synthesis: await generateSynthesis(input), files: [] };
  if (!synthesis) throw new ValidationError(`La etapa "${stage}" necesita la s\xEDntesis del proyecto.`);
  const ctx = baseKitContext(input.brief, input.history, synthesis);
  switch (stage) {
    case "foundation": {
      const [spec, constitution, roadmap] = await Promise.all([
        generateMarkdown(input, "spec.md", specSystemPrompt(), withArtifacts(ctx, {}, "Genera specs/001-mvp/spec.md.")),
        generateMarkdown(input, "constitution.md", constitutionSystemPrompt(), withArtifacts(ctx, {}, "Genera docs/constitution.md.")),
        generateMarkdown(input, "full-scope-roadmap.md", roadmapSystemPrompt(), withArtifacts(ctx, {}, "Genera docs/full-scope-roadmap.md."))
      ]);
      return {
        files: [
          { path: "specs/001-mvp/spec.md", content: spec },
          { path: "docs/constitution.md", content: constitution },
          { path: "docs/full-scope-roadmap.md", content: roadmap }
        ]
      };
    }
    case "plan": {
      const spec = requireArtifact(artifacts, "specs/001-mvp/spec.md", stage);
      const constitution = requireArtifact(artifacts, "docs/constitution.md", stage);
      const plan = await generateMarkdown(
        input,
        "plan.md",
        planSystemPrompt(),
        withArtifacts(
          ctx,
          { "docs/constitution.md": constitution, "specs/001-mvp/spec.md": spec },
          "Genera specs/001-mvp/plan.md cubriendo todos los RF de la spec."
        )
      );
      return { files: [{ path: "specs/001-mvp/plan.md", content: plan }] };
    }
    case "execution": {
      const spec = requireArtifact(artifacts, "specs/001-mvp/spec.md", stage);
      const plan = requireArtifact(artifacts, "specs/001-mvp/plan.md", stage);
      const [tasks, agents] = await Promise.all([
        generateMarkdown(
          input,
          "tasks.md",
          tasksSystemPrompt(),
          withArtifacts(ctx, { "specs/001-mvp/spec.md": spec, "specs/001-mvp/plan.md": plan }, "Genera specs/001-mvp/tasks.md.")
        ),
        generateMarkdown(
          input,
          "AGENTS.md",
          agentsSystemPrompt(),
          withArtifacts(ctx, { "specs/001-mvp/plan.md": plan }, "Genera AGENTS.md coherente con el \xE1rbol y comandos del plan.")
        )
      ]);
      return {
        files: [
          { path: "specs/001-mvp/tasks.md", content: tasks },
          { path: "AGENTS.md", content: agents },
          { path: "CLAUDE.md", content: buildClaudeMd() }
        ]
      };
    }
    case "prompts": {
      const tasks = requireArtifact(artifacts, "specs/001-mvp/tasks.md", stage);
      const roadmap = requireArtifact(artifacts, "docs/full-scope-roadmap.md", stage);
      const executionPrompts = await generateMarkdown(
        input,
        "PROMPTS-EJECUCION.md",
        executionPromptsSystemPrompt(),
        withArtifacts(
          ctx,
          { "specs/001-mvp/tasks.md": tasks, "docs/full-scope-roadmap.md": roadmap },
          "Genera PROMPTS-EJECUCION.md usando los IDs reales de las tareas."
        )
      );
      return { files: [{ path: "PROMPTS-EJECUCION.md", content: executionPrompts }] };
    }
  }
}
async function generateKit(input, onStage) {
  let synthesis;
  const artifacts = {};
  for (const [i, stage] of KIT_STAGES.entries()) {
    onStage?.(i, stage);
    const result = await runStage(input, stage.id, synthesis, artifacts);
    if (result.synthesis) synthesis = result.synthesis;
    for (const f of result.files) artifacts[f.path] = f.content;
  }
  if (!synthesis) throw new OpenRouterError("No se pudo generar la s\xEDntesis.", 502, "INVALID_MODEL_OUTPUT");
  const files = Object.entries(artifacts).map(([path3, content]) => ({ path: path3, content }));
  return { synthesis, files: sortKitFiles(files) };
}

// src/cli/ui.ts
import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
var useColor = stdout.isTTY && !process.env.NO_COLOR;
var wrap = (code) => (s) => useColor ? `\x1B[${code}m${s}\x1B[0m` : s;
var c = {
  bold: wrap("1"),
  dim: wrap("2"),
  red: wrap("31"),
  green: wrap("32"),
  yellow: wrap("33"),
  blue: wrap("34"),
  magenta: wrap("35"),
  cyan: wrap("36")
};
var log = (s = "") => {
  stdout.write(`${s}
`);
};
var rl = null;
var queue = [];
var waiters = [];
var inputClosed = false;
function getRl() {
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
      log(c.yellow("\n\nCancelado por el usuario. No se escribi\xF3 ning\xFAn archivo."));
      process.exit(130);
    });
  }
  return rl;
}
async function readLine(prompt) {
  const r = getRl();
  if (inputClosed) {
    stdout.write(prompt);
  } else {
    r.setPrompt(prompt);
    r.prompt(true);
  }
  const echo = (line) => {
    if (!stdin.isTTY) stdout.write(`${line}
`);
    return line;
  };
  const queued = queue.shift();
  if (queued !== void 0) return echo(queued);
  if (inputClosed) throw new Error("La entrada se cerr\xF3 antes de terminar.");
  return new Promise((resolve, reject) => {
    waiters.push((line) => line === null ? reject(new Error("La entrada se cerr\xF3 antes de terminar.")) : resolve(echo(line)));
  });
}
function closeUi() {
  rl?.close();
  rl = null;
}
async function ask(question, opts = {}) {
  const hint = opts.defaultValue ? c.dim(` [${opts.secret ? "guardada" : opts.defaultValue}]`) : "";
  for (; ; ) {
    const answer = (await readLine(`${c.cyan("?")} ${c.bold(question)}${hint} ${c.dim("\u203A")} `)).trim();
    const value = answer || opts.defaultValue || "";
    if (value.length >= (opts.minLength ?? 1)) return value;
    log(c.red(`  Necesito al menos ${opts.minLength ?? 1} caracteres.`));
  }
}
async function choose(question, choices, defaultIndex = 0) {
  log(`${c.cyan("?")} ${c.bold(question)}`);
  choices.forEach((ch, i) => {
    const n = c.cyan(`  ${i + 1})`);
    log(`${n} ${ch.label}${ch.hint ? c.dim(`  ${ch.hint}`) : ""}`);
  });
  for (; ; ) {
    const raw = (await readLine(`  ${c.dim(`Elige 1-${choices.length}`)} ${c.dim(`[${defaultIndex + 1}]`)} ${c.dim("\u203A")} `)).trim();
    const idx = raw === "" ? defaultIndex : Number(raw) - 1;
    const picked = Number.isInteger(idx) ? choices[idx] : void 0;
    if (picked) return picked.value;
    log(c.red(`  Escribe un n\xFAmero entre 1 y ${choices.length}.`));
  }
}
async function confirm(question, defaultYes = true) {
  const raw = (await readLine(`${c.cyan("?")} ${c.bold(question)} ${c.dim(defaultYes ? "(S/n)" : "(s/N)")} ${c.dim("\u203A")} `)).trim().toLowerCase();
  if (!raw) return defaultYes;
  return raw.startsWith("s") || raw.startsWith("y");
}
function spinner(text2) {
  const frames = ["\u280B", "\u2819", "\u2839", "\u2838", "\u283C", "\u2834", "\u2826", "\u2827", "\u2807", "\u280F"];
  const start = Date.now();
  let label = text2;
  let i = 0;
  const secs = () => `${Math.floor((Date.now() - start) / 1e3)}s`;
  if (!stdout.isTTY) log(`\u2026 ${label}`);
  const timer = stdout.isTTY ? setInterval(() => {
    stdout.write(`\r${c.cyan(frames[i++ % frames.length] ?? "")} ${label} ${c.dim(secs())}\x1B[K`);
  }, 90) : null;
  const stop = (symbol, final) => {
    if (timer) clearInterval(timer);
    if (stdout.isTTY) stdout.write("\r\x1B[K");
    log(`${symbol} ${final} ${c.dim(secs())}`);
  };
  return {
    update: (t) => {
      label = t;
      if (!stdout.isTTY) log(`\u2026 ${label}`);
    },
    succeed: (t = label) => stop(c.green("\u2714"), t),
    fail: (t = label) => stop(c.red("\u2716"), t)
  };
}

// src/cli/config.ts
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
var DEFAULT_MODEL = "aistudio/gemini-3.5-flash-lite";
var CONFIG_DIR = path.join(os.homedir(), ".sdd-forge");
var CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
function loadConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    if (typeof raw !== "object" || raw === null) return {};
    const r = raw;
    const str = (v) => typeof v === "string" && v.trim() ? v.trim() : void 0;
    return { model: str(r.model), openrouterApiKey: str(r.openrouterApiKey), geminiApiKey: str(r.geminiApiKey) };
  } catch {
    return {};
  }
}
function saveConfig(config) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(config, null, 2)}
`, { encoding: "utf8", mode: 384 });
}
function maskKey(key) {
  if (!key) return "(no configurada)";
  return key.length <= 8 ? "\u2022\u2022\u2022\u2022" : `${key.slice(0, 4)}\u2022\u2022\u2022\u2022${key.slice(-4)}`;
}

// src/cli/index.ts
var VERSION = true ? "1.0.0" : "dev";
function parseArgs(argv) {
  const args = { command: "new", force: false };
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
    else throw new Error(`Opci\xF3n desconocida: ${a}. Usa "sdd-forge --help".`);
  }
  return args;
}
function printHelp() {
  log(`
${c.bold("sdd-forge")} ${c.dim(`v${VERSION}`)} \u2014 Idea cruda \u2192 Kit de Spec-Driven Development

${c.bold("USO")}
  sdd-forge                 Entrevista en la terminal y genera el kit en la carpeta actual
  sdd-forge config          Configura tus API Keys y el modelo por defecto
  sdd-forge --help          Muestra esta ayuda

${c.bold("OPCIONES")}
  -m, --model <id>          Modelo a usar (ej. aistudio/gemini-3.5-flash-lite, anthropic/claude-sonnet-4.6)
  -o, --out <carpeta>       Carpeta destino (por defecto: la actual)
  -f, --force               Sobrescribe archivos existentes sin preguntar
  -v, --version             Muestra la versi\xF3n

${c.bold("KEYS")}  (prioridad: variable de entorno > ${CONFIG_FILE})
  GEMINI_API_KEY            Para modelos aistudio/\u2026 (gratis en https://aistudio.google.com/apikey)
  OPENROUTER_API_KEY        Para cualquier otro modelo (https://openrouter.ai/keys)
`);
}
function isAiStudio(model) {
  return model.startsWith(AISTUDIO_PREFIX);
}
function applyConfigToEnv(config) {
  if (!process.env.GEMINI_API_KEY && config.geminiApiKey) process.env.GEMINI_API_KEY = config.geminiApiKey;
  if (!process.env.OPENROUTER_API_KEY && config.openrouterApiKey) process.env.OPENROUTER_API_KEY = config.openrouterApiKey;
}
async function promptKeyFor(model, config) {
  const gemini = isAiStudio(model);
  log(
    c.yellow(
      gemini ? "\nNecesito tu API Key de Google AI Studio (gratis): https://aistudio.google.com/apikey" : "\nNecesito tu API Key de OpenRouter: https://openrouter.ai/keys"
    )
  );
  const key = await ask(gemini ? "Pega tu GEMINI_API_KEY" : "Pega tu OPENROUTER_API_KEY", { minLength: 10, secret: true });
  const updated = gemini ? { ...config, geminiApiKey: key } : { ...config, openrouterApiKey: key };
  if (gemini) process.env.GEMINI_API_KEY = key;
  else process.env.OPENROUTER_API_KEY = key;
  if (await confirm(`\xBFGuardar la key en ${CONFIG_FILE} para no volver a pedirla?`)) {
    saveConfig(updated);
    log(c.green("  \u2714 Guardada."));
  }
  return updated;
}
async function runConfigWizard() {
  const config = loadConfig();
  log(c.bold("\nConfiguraci\xF3n de sdd-forge"));
  log(c.dim(`Archivo: ${CONFIG_FILE}
`));
  log(`  Modelo por defecto:   ${config.model ?? DEFAULT_MODEL}`);
  log(`  GEMINI_API_KEY:       ${maskKey(config.geminiApiKey)}`);
  log(`  OPENROUTER_API_KEY:   ${maskKey(config.openrouterApiKey)}
`);
  const model = await choose("Modelo por defecto", [
    { label: "Gemini 3.5 Flash-Lite", value: "aistudio/gemini-3.5-flash-lite", hint: "Google AI Studio \xB7 r\xE1pido \xB7 gratis" },
    { label: "Gemini 4 Hydrogen", value: "aistudio/gemini-4-hydrogen", hint: "Google AI Studio \xB7 m\xE1s detallado" },
    { label: "Claude Sonnet 4.6", value: "anthropic/claude-sonnet-4.6", hint: "OpenRouter \xB7 de pago" },
    { label: "GPT-4o", value: "openai/gpt-4o", hint: "OpenRouter \xB7 de pago" },
    { label: "Otro ID de modelo\u2026", value: "__custom" }
  ]);
  const finalModel = model === "__custom" ? await ask("ID del modelo (aistudio/\u2026 o proveedor/modelo de OpenRouter)", { minLength: 3 }) : model;
  const gemini = await ask("GEMINI_API_KEY (Enter para mantener)", { defaultValue: config.geminiApiKey, secret: true, minLength: 0 });
  const openrouter = await ask("OPENROUTER_API_KEY (Enter para mantener)", { defaultValue: config.openrouterApiKey, secret: true, minLength: 0 });
  saveConfig({ model: finalModel, geminiApiKey: gemini || void 0, openrouterApiKey: openrouter || void 0 });
  log(c.green(`
\u2714 Configuraci\xF3n guardada en ${CONFIG_FILE}`));
}
var RETRYABLE_CODES = /* @__PURE__ */ new Set(["RATE_LIMITED", "UPSTREAM_ERROR", "TIMEOUT", "INVALID_MODEL_OUTPUT"]);
async function withRetry(label, fn) {
  for (; ; ) {
    const s = spinner(label);
    try {
      const result = await fn(s.update);
      s.succeed();
      return result;
    } catch (err) {
      s.fail(`${label} \u2014 fall\xF3`);
      const message = err instanceof Error ? err.message : String(err);
      log(c.red(`  ${message}`));
      const retryable = err instanceof OpenRouterError ? RETRYABLE_CODES.has(err.code) : true;
      if (!retryable) throw err;
      if (!await confirm("\xBFReintentar?")) throw err;
    }
  }
}
async function collectBrief() {
  log(c.bold("\n\u2501\u2501 Fase 1 \xB7 Definici\xF3n inicial \u2501\u2501\n"));
  const idea = await ask("Describe tu idea (qu\xE9 quieres construir y para qui\xE9n)", { minLength: 15 });
  const stackChoice = await choose("Stack tecnol\xF3gico preferido", [
    { label: "Next.js + TypeScript + Tailwind + SQLite/Local", value: "Next.js + TypeScript + Tailwind + SQLite/Local" },
    { label: "Python FastAPI + React + PostgreSQL", value: "Python FastAPI + React + PostgreSQL" },
    { label: "React Native / PWA", value: "React Native / PWA" },
    { label: "Otro (lo escribo yo)", value: "__custom" }
  ]);
  const stack = stackChoice === "__custom" ? await ask("Escribe tu stack", { minLength: 2 }) : stackChoice;
  const time = await choose("Tiempo del hackathon / pitch", [
    { label: "24 horas / 3 minutos de pitch", value: ["24 horas de desarrollo", "3 minutos de pitch"] },
    { label: "48 horas / 5 minutos de pitch", value: ["48 horas de desarrollo", "5 minutos de pitch"] },
    { label: "8 horas / 2 minutos de pitch", value: ["8 horas de desarrollo", "2 minutos de pitch"] },
    { label: "Otro (lo escribo yo)", value: null }
  ]);
  const hackathonDuration = time ? time[0] : await ask("Tiempo de desarrollo (ej. 36 horas)", { minLength: 2 });
  const pitchDuration = time ? time[1] : await ask("Tiempo de pitch (ej. 4 minutos)", { minLength: 2 });
  const complexity = await choose("Nivel de complejidad del MVP", [
    { label: "Happy Path demostrable", value: "happy-path", hint: "flujo principal con datos de ejemplo, sin login" },
    { label: "MVP con persistencia + autenticaci\xF3n b\xE1sica", value: "persistence-auth", hint: "m\xE1s robusto, m\xE1s tiempo" }
  ]);
  return { idea, stack, hackathonDuration, pitchDuration, complexity };
}
async function runInterview(target, brief) {
  log(c.bold(`
\u2501\u2501 Fase 2 \xB7 Entrevista de arquitectura (m\xE1x. ${MAX_INTERVIEW_QUESTIONS} preguntas) \u2501\u2501`));
  log(c.dim("Elige una opci\xF3n con su n\xFAmero, escribe tu propia respuesta o finaliza cuando quieras.\n"));
  const history = [];
  while (history.length < MAX_INTERVIEW_QUESTIONS) {
    const q = await withRetry(
      `Pensando la pregunta ${history.length + 1}\u2026`,
      () => nextInterviewQuestion({ ...target, brief, history })
    );
    if (q.isComplete) {
      log(c.green("\nLa IA ya tiene el contexto suficiente."));
      break;
    }
    log(`
${c.magenta(`[${q.questionNumber}/${MAX_INTERVIEW_QUESTIONS}] ${q.category}`)}`);
    log(c.bold(q.question));
    if (q.whyItMatters) log(c.dim(`\u{1F4A1} ${q.whyItMatters}`));
    log("");
    const answer = await choose("Tu respuesta", [
      ...q.suggestedOptions.map((o) => ({ label: o, value: o })),
      { label: c.dim("Escribir mi propia respuesta\u2026"), value: "__custom" },
      { label: c.dim("Finalizar entrevista y generar el kit ahora"), value: "__finish" }
    ]);
    if (answer === "__finish") break;
    const text2 = answer === "__custom" ? await ask("Tu respuesta", { minLength: 2 }) : answer;
    history.push({
      questionNumber: history.length + 1,
      category: q.category,
      question: q.question,
      whyItMatters: q.whyItMatters,
      answer: text2
    });
  }
  return history;
}
var KIT_PATHS_PRESENT = (dir, files) => files.map((f) => f.path).filter((p) => fs2.existsSync(path2.join(dir, p)));
async function chooseOutputDir(baseDir, files, productName, force) {
  const existing = KIT_PATHS_PRESENT(baseDir, files);
  if (existing.length === 0 || force) return baseDir;
  log(c.yellow(`
Estos archivos ya existen en ${baseDir}:`));
  existing.forEach((p) => log(c.yellow(`  \u2022 ${p}`)));
  const sub = path2.join(baseDir, `sdd-kit-${slugify(productName)}`);
  const choice = await choose("\xBFQu\xE9 hago?", [
    { label: `Guardar en una subcarpeta nueva`, value: "sub", hint: path2.relative(process.cwd(), sub) || sub },
    { label: "Sobrescribirlos", value: "overwrite" },
    { label: "Cancelar sin escribir nada", value: "cancel" }
  ]);
  if (choice === "cancel") return null;
  return choice === "sub" ? sub : baseDir;
}
function writeFiles(dir, files) {
  for (const f of files) {
    const target = path2.join(dir, f.path);
    fs2.mkdirSync(path2.dirname(target), { recursive: true });
    fs2.writeFileSync(target, f.content, "utf8");
  }
}
async function runNew(args) {
  let config = loadConfig();
  applyConfigToEnv(config);
  const model = args.model ?? process.env.SDD_FORGE_MODEL ?? config.model ?? DEFAULT_MODEL;
  log(`
${c.bold(c.cyan("\u2692  SDD Hackathon Forge"))} ${c.dim(`v${VERSION}`)}`);
  log(c.dim(`Modelo: ${model}  \xB7  Destino: ${path2.resolve(args.out ?? process.cwd())}`));
  let target;
  try {
    target = resolveTarget(void 0, model);
  } catch (err) {
    if (!(err instanceof OpenRouterError && err.code === "MISSING_API_KEY")) throw err;
    config = await promptKeyFor(model, config);
    target = resolveTarget(void 0, model);
  }
  const brief = await collectBrief();
  const history = await runInterview(target, brief);
  log(c.bold("\n\u2501\u2501 Fase 3 \xB7 Generando el Kit SDD \u2501\u2501\n"));
  const result = await withRetry(
    "Generando el kit\u2026",
    (update) => generateKit({ ...target, brief, history }, (i, stage) => update(`Etapa ${i + 1}/${KIT_STAGES.length} \xB7 ${stage.label} ${c.dim(`(${stage.files})`)}`))
  );
  const outDir = await chooseOutputDir(path2.resolve(args.out ?? process.cwd()), result.files, result.synthesis.productName, args.force);
  if (!outDir) {
    log(c.yellow("Cancelado. No se escribi\xF3 ning\xFAn archivo."));
    return;
  }
  writeFiles(outDir, result.files);
  log(c.green(`
\u2714 Kit "${result.synthesis.productName}" creado en ${outDir}
`));
  for (const f of result.files) log(`  ${c.green("+")} ${f.path} ${c.dim(`(${f.content.split("\n").length} l\xEDneas)`)}`);
  log(c.bold("\nSiguiente paso:"));
  log(`  1. Abre esta carpeta con tu agente (por ejemplo: ${c.cyan("claude")} en la terminal, o Cursor).`);
  log("  2. Pega este prompt de arranque:\n");
  log(c.dim("\u2500".repeat(60)));
  log(buildStarterPrompt(result.synthesis.productName));
  log(c.dim("\u2500".repeat(60)));
  log(c.dim("\nTienes m\xE1s prompts listos en PROMPTS-EJECUCION.md.\n"));
}
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === "help") return printHelp();
  if (args.command === "version") return log(VERSION);
  if (args.command === "config") return runConfigWizard();
  return runNew(args);
}
main().catch((err) => {
  log(c.red(`
\u2716 ${err instanceof Error ? err.message : String(err)}`));
  process.exitCode = 1;
}).finally(closeUi);
