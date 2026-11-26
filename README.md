# ⚒ SDD Hackathon Forge

> De una idea cruda a un **kit de especificaciones profesional** en ~2 minutos, listo para que un agente de programación (Claude Code, Cursor, OpenCode…) construya tu proyecto **sin improvisar**.

En un hackathon, el error más común al programar con IA es el *vibe coding*: le pides algo vago al agente, inventa la mitad, se sale del alcance y a las 4 de la mañana tienes algo que no se puede demostrar. **SDD Hackathon Forge** aplica *Spec-Driven Development* (SDD): primero se especifica, luego se programa. Te entrevista como lo haría un arquitecto de software, recorta tu idea a lo que realmente cabe en el tiempo del hackathon, te propone funcionalidades "Factor Wow" baratas de construir, y genera los documentos que el agente debe seguir **tarea por tarea**.

Funciona de dos formas:

| | 🖥️ **Terminal (CLI)** | 🌐 **Web** |
|---|---|---|
| Para qué | Generar el kit directamente dentro de la carpeta de tu proyecto | Usarlo desde el navegador, editar los archivos y descargarlos en `.zip` |
| Cómo | `sdd-forge` en cualquier carpeta | Abrir la URL de Netlify o `npm run dev` |

---

## Índice

1. [Qué genera](#-qué-genera)
2. [Cómo funciona](#-cómo-funciona)
3. [Requisitos](#-requisitos)
4. [Conseguir una API Key (gratis)](#-conseguir-una-api-key-gratis)
5. [Instalación del CLI con un solo comando](#-instalación-del-cli-con-un-solo-comando)
6. [Uso del CLI paso a paso](#-uso-del-cli-paso-a-paso)
7. [Uso de la versión web](#-uso-de-la-versión-web)
8. [Después de generar el kit: trabajar con tu agente](#-después-de-generar-el-kit-trabajar-con-tu-agente)
9. [Modelos disponibles](#-modelos-disponibles)
10. [Despliegue en Netlify](#-despliegue-en-netlify)
11. [Desarrollo local del proyecto](#-desarrollo-local-del-proyecto)
12. [Arquitectura](#-arquitectura)
13. [Solución de problemas](#-solución-de-problemas)
14. [Seguridad y privacidad](#-seguridad-y-privacidad)

---

## 📦 Qué genera

Al terminar, en tu carpeta (o en el `.zip`) tendrás esta estructura exacta:

```text
tu-proyecto/
├── AGENTS.md                     # Manual del agente: resumen, estructura de carpetas, comandos, convenciones
├── CLAUDE.md                     # "@AGENTS.md" + regla de ejecutar UNA tarea a la vez (para Claude Code)
├── PROMPTS-EJECUCION.md          # Prompts listos para copiar: tarea a tarea, validación, nueva spec, ensayo del pitch
├── docs/
│   ├── constitution.md           # 6 principios innegociables y verificables del proyecto
│   └── full-scope-roadmap.md     # Visión completa: Fase 1 (MVP hoy), Fase 2 (producción), Fase 3 (escala) + guion del pitch
└── specs/
    └── 001-mvp/
        ├── spec.md               # Historias de usuario, requisitos RF-01…RF-12 en notación EARS, casos límite, fuera de alcance
        ├── plan.md               # Árbol de archivos, modelo de datos, contratos, flujo de datos, pruebas, trazabilidad
        └── tasks.md              # 8-14 tareas atómicas T1…Tn ordenadas por dependencia, cada una con "Hecho cuando"
```

**¿Qué es la notación EARS?** Es una forma estricta de escribir requisitos para que no haya ambigüedad, por ejemplo:

- *"**Cuando** el usuario pulse 'Pedir prestado', **el sistema deberá** marcar la herramienta como prestada."*
- *"**Si** la búsqueda no tiene resultados, **entonces el sistema deberá** mostrar 'No se encontraron herramientas'."*

Así el agente sabe exactamente qué construir y tú puedes verificar que lo hizo.

---

## 🧠 Cómo funciona

```text
 1. Brief            2. Entrevista (≤ 6 preguntas)        3. Generación en 5 etapas          4. Resultado
┌──────────────┐    ┌────────────────────────────┐    ┌──────────────────────────────┐    ┌──────────────┐
│ Idea         │    │ P1 Flujo núcleo            │    │ 1 Síntesis (alcance MVP)     │    │ 8 archivos   │
│ Stack        │ →  │ P2-P3 Repotenciación (Wow) │ →  │ 2 spec · constitución · road │ →  │ en tu carpeta│
│ Tiempo/pitch │    │ P4 Datos y reglas          │    │ 3 plan                       │    │ o en un .zip │
│ Complejidad  │    │ P5-P6 Corte MVP vs visión  │    │ 4 tasks · AGENTS · CLAUDE    │    │              │
└──────────────┘    └────────────────────────────┘    │ 5 prompts de ejecución       │    └──────────────┘
                                                      └──────────────────────────────┘
```

- **Entrevista inteligente:** la IA hace una sola pregunta por turno con **3 respuestas sugeridas** (las eliges con un número o un clic) o puedes escribir la tuya. Puedes terminar antes cuando quieras.
- **Repotenciación:** en las preguntas 2 y 3 la IA te propone funcionalidades de alto impacto visual que se construyen en pocas horas (modo demo en 1 clic, paneles en tiempo real, simulaciones…).
- **Corte de alcance:** antes de terminar, valida qué entra en la demo del pitch y qué pasa al roadmap.
- **Coherencia:** primero se genera una *síntesis canónica* del proyecto y todos los documentos se escriben a partir de ella, así no se contradicen entre sí.

---

## ✅ Requisitos

| Requisito | Para qué | Cómo comprobarlo |
|---|---|---|
| **Node.js 20 o superior** | Ejecutar el CLI / la web | `node -v` → debe mostrar `v20.x` o mayor. Descarga: <https://nodejs.org> (versión LTS) |
| **Git** | Instalar el CLI desde GitHub | `git --version`. Descarga: <https://git-scm.com> |
| **Una API Key** | Que la IA pueda pensar | Ver la siguiente sección (hay opción gratuita) |

---

## 🔑 Conseguir una API Key (gratis)

Necesitas **una** de estas dos:

### Opción A — Google AI Studio (recomendada, tiene nivel gratuito)

1. Entra a <https://aistudio.google.com/apikey> con tu cuenta de Google.
2. Pulsa **"Create API key"**.
3. Copia la key (es un texto largo). Guárdala; la usarás en el paso de configuración.

Con esta key usas los modelos que empiezan por `aistudio/` (por ejemplo `aistudio/gemini-3.5-flash-lite`).

### Opción B — OpenRouter (acceso a Claude, GPT, DeepSeek, Qwen…)

1. Entra a <https://openrouter.ai/keys> y crea una cuenta.
2. Pulsa **"Create Key"** y copia la key (empieza por `sk-or-`).
3. La mayoría de modelos son de pago (céntimos por kit); los modelos que terminan en `:free` son gratis pero suelen estar saturados.

---

## 🚀 Instalación del CLI con un solo comando

Abre una terminal (en Windows: **PowerShell** o **Terminal**; en Mac/Linux: **Terminal**) y ejecuta:

```bash
npm install -g github:TU-USUARIO/sdd-hackathon-forge
```

> Reemplaza `TU-USUARIO/sdd-hackathon-forge` por la ruta real del repositorio en GitHub.

Eso es todo. El CLI no tiene dependencias, así que la instalación tarda unos segundos. Comprueba que funcionó:

```bash
sdd-forge --version
```

**Actualizar** a la última versión: vuelve a ejecutar el mismo comando de instalación.
**Desinstalar:** `npm uninstall -g sdd-hackathon-forge`

---

## 🖥️ Uso del CLI paso a paso

### 1. Configura tu key (solo la primera vez)

```bash
sdd-forge config
```

Te preguntará el modelo por defecto y tus keys. Se guardan en tu equipo en `~/.sdd-forge/config.json` (en Windows: `C:\Users\TU-USUARIO\.sdd-forge\config.json`).

> Si te saltas este paso no pasa nada: la primera vez que ejecutes `sdd-forge` te pedirá la key y te ofrecerá guardarla.

### 2. Ve a la carpeta de tu proyecto

```bash
mkdir mi-hackathon
cd mi-hackathon
```

### 3. Ejecuta el generador

```bash
sdd-forge
```

### 4. Responde (todo se contesta con números o texto)

```text
⚒  SDD Hackathon Forge v1.0.0
Modelo: aistudio/gemini-3.5-flash-lite  ·  Destino: C:\proyectos\mi-hackathon

━━ Fase 1 · Definición inicial ━━
? Describe tu idea (qué quieres construir y para quién) › Una app para que los vecinos se presten herramientas
? Stack tecnológico preferido
  1) Next.js + TypeScript + Tailwind + SQLite/Local
  2) Python FastAPI + React + PostgreSQL
  3) React Native / PWA
  4) Otro (lo escribo yo)
  Elige 1-4 [1] › 1
...
━━ Fase 2 · Entrevista de arquitectura (máx. 6 preguntas) ━━
[2/6] Repotenciación
¿Qué funcionalidad 'Factor Wow' añadimos para que el jurado vea el impacto de forma inmediata?
💡 Un panel de impacto visual diferencia una app básica de una solución disruptiva.
? Tu respuesta
  1) Contador de ahorros en tiempo real en el header
  2) Mapa interactivo del edificio con quién tiene qué herramienta
  3) Simulador de emergencia con 1 clic
  4) Escribir mi propia respuesta…
  5) Finalizar entrevista y generar el kit ahora
  Elige 1-5 [1] › 1
...
━━ Fase 3 · Generando el Kit SDD ━━
✔ Etapa 5/5 · Prompts de ejecución 54s

✔ Kit "VeciShare" creado en C:\proyectos\mi-hackathon
  + AGENTS.md (79 líneas)
  + CLAUDE.md (4 líneas)
  ...
```

Pulsar **Enter** sin escribir nada elige la opción marcada entre corchetes (por ejemplo `[1]`). Puedes cancelar en cualquier momento con **Ctrl + C**: no se escribe ningún archivo hasta el final.

### 5. Si ya existen archivos con el mismo nombre

Si la carpeta ya tiene, por ejemplo, un `CLAUDE.md`, el CLI **no lo pisa sin preguntar**. Te ofrece:

1. Guardar el kit en una subcarpeta nueva (`sdd-kit-nombre-del-proyecto/`).
2. Sobrescribir los archivos.
3. Cancelar.

### Opciones del CLI

| Comando / opción | Qué hace |
|---|---|
| `sdd-forge` | Entrevista + genera el kit en la carpeta actual |
| `sdd-forge config` | Configura modelo por defecto y API Keys |
| `-m, --model <id>` | Usa otro modelo solo esta vez. Ej: `sdd-forge -m aistudio/gemini-4-hydrogen` |
| `-o, --out <carpeta>` | Escribe el kit en otra carpeta. Ej: `sdd-forge -o ./specs-kit` |
| `-f, --force` | Sobrescribe archivos existentes sin preguntar |
| `-v, --version` | Muestra la versión |
| `-h, --help` | Muestra la ayuda |

**Variables de entorno** (tienen prioridad sobre `~/.sdd-forge/config.json`): `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `SDD_FORGE_MODEL`.

---

## 🌐 Uso de la versión web

1. Abre la web (la URL de Netlify, o `http://localhost:3000` si la ejecutas tú).
2. **Barra superior:** elige el modelo en el selector y pega tu API Key en el campo de la izquierda. El campo cambia según el proveedor del modelo (Google AI Studio u OpenRouter). Se guarda solo en tu navegador.
3. **Fase 1:** escribe tu idea, elige stack, tiempos y complejidad. Pulsa **"Iniciar Entrevista de Arquitectura"**.
4. **Fase 2:** responde cada pregunta pulsando una de las 3 opciones o escribiendo la tuya. A la derecha verás las decisiones tomadas. Puedes pulsar **"Finalizar entrevista y generar Kit SDD ahora"** cuando quieras.
5. **Fase 3:** verás el progreso real de las 5 etapas. Al terminar se abre un editor tipo IDE:
   - Pestañas y explorador con los 8 archivos.
   - Modos **Editar**, **Dividido** y **Vista previa**. Los archivos editados se marcan con un punto y puedes **Restaurar** el original.
   - **"Descargar Paquete SDD (.zip)"**: descarga la estructura completa para descomprimir en tu proyecto.
   - **"Copiar Prompt de Arranque"**: copia la primera orden para tu agente.

Tu sesión (entrevista y kit) se conserva si recargas la página. **"Nuevo proyecto"** la descarta.

---

## 🤖 Después de generar el kit: trabajar con tu agente

1. Abre la carpeta del proyecto con tu agente:
   - **Claude Code:** `cd mi-hackathon` y luego `claude`. Lee `CLAUDE.md` automáticamente.
   - **Cursor / OpenCode:** abre la carpeta; `AGENTS.md` contiene las reglas.
2. Pega el **prompt de arranque** (el CLI lo imprime al final; en la web está en el botón "Copiar Prompt de Arranque"). El agente leerá las specs, resumirá el MVP y **no escribirá código** hasta que apruebes el plan de la tarea T1.
3. Avanza con los prompts de `PROMPTS-EJECUCION.md`:
   - **A.** Ejecutar tarea por tarea (Modo Plan → Implementación), marcando `[x]` en `tasks.md`.
   - **B.** Validar que todos los `RF-XX` de `spec.md` se cumplen.
   - **C.** Crear `specs/002-feature` si te sobra tiempo.
   - **D.** Ensayar la demo del pitch.

---

## 🧩 Modelos disponibles

Cualquier modelo funciona escribiendo su ID. Estos son los recomendados:

| ID | Proveedor | Key necesaria | Notas |
|---|---|---|---|
| `aistudio/gemini-3.5-flash-lite` | Google AI Studio | `GEMINI_API_KEY` | **Recomendado.** Rápido (kit en ~1 min), nivel gratuito |
| `aistudio/gemini-4-hydrogen` | Google AI Studio | `GEMINI_API_KEY` | Respuestas más elaboradas, más lento (ver nota de Netlify) |
| `aistudio/gemini-3.8-flash` | Google AI Studio | `GEMINI_API_KEY` | Puede estar saturado en horas pico |
| `anthropic/claude-sonnet-4.6` | OpenRouter | `OPENROUTER_API_KEY` | Muy buena calidad de especificación. De pago |
| `openai/gpt-4o` | OpenRouter | `OPENROUTER_API_KEY` | De pago |
| `deepseek/deepseek-r1` | OpenRouter | `OPENROUTER_API_KEY` | De pago |
| `qwen/qwen-2.5-coder-32b-instruct` | OpenRouter | `OPENROUTER_API_KEY` | De pago |

**Regla:** si el ID empieza por `aistudio/`, la petición va directo a Google; cualquier otro ID va a OpenRouter (lista completa en <https://openrouter.ai/models>).

---

## ☁️ Despliegue en Netlify

### Opción 1 — Conectar el repositorio de GitHub (recomendada: cada push se despliega solo)

1. Sube el proyecto a GitHub.
2. En <https://app.netlify.com> → **Add new project → Import an existing project → GitHub** → elige el repositorio.
3. Netlify detecta Next.js y lee `netlify.toml` (comando `npm run build`, Node 22). Pulsa **Deploy**.

### Opción 2 — Desde la terminal

```bash
npx netlify-cli login           # abre el navegador para iniciar sesión
npx netlify-cli init            # crea/enlaza el sitio
npx netlify-cli deploy --build --prod
```

### ⚠️ Keys en Netlify: léelo antes de configurarlas

Puedes definir `GEMINI_API_KEY` u `OPENROUTER_API_KEY` en **Site configuration → Environment variables**, pero entonces **cualquier persona que abra tu web gastará tu cuota**. Para una web pública lo recomendado es **no definirlas**: cada visitante pega su propia key en la barra superior (se guarda solo en su navegador).

### Límite de tiempo por función

Netlify corta cada función a los ~60 s. Por eso la web genera el kit **en 5 peticiones** (una por etapa), cada una con un presupuesto de 50 s. Con `gemini-3.5-flash-lite` cada etapa tarda entre 3 y 15 s. Con modelos lentos (p. ej. `gemini-4-hydrogen`), la etapa del plan podría superar el límite en Netlify; en ese caso usa el CLI, que no tiene límite de tiempo.

---

## 🛠️ Desarrollo local del proyecto

```bash
git clone https://github.com/TU-USUARIO/sdd-hackathon-forge.git
cd sdd-hackathon-forge
npm install
```

Crea un archivo `.env` en la raíz (opcional; si no, pega la key en la barra superior de la web):

```bash
GEMINI_API_KEY=tu-key-de-google-ai-studio
OPENROUTER_API_KEY=sk-or-tu-key-de-openrouter
# Opcionales
OPENROUTER_DEFAULT_MODEL=anthropic/claude-sonnet-4.6
OPENROUTER_SITE_URL=http://localhost:3000
OPENROUTER_APP_TITLE=SDD Hackathon Forge
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | Web en modo desarrollo → <http://localhost:3000> |
| `npm run build` / `npm start` | Build y servidor de producción |
| `npm run build:cli` | Regenera `dist/cli.mjs` (**hazlo y haz commit antes de publicar cambios del CLI**) |
| `npm run typecheck` | Comprobación de tipos |
| `node dist/cli.mjs` | Prueba el CLI sin instalarlo globalmente |

> `dist/cli.mjs` se versiona a propósito: así `npm install -g github:…` funciona sin compilar nada en la máquina del usuario.

---

## 🏗️ Arquitectura

```text
src/
├── app/
│   ├── page.tsx                    # Web: orquesta las 3 fases y llama a la API etapa por etapa
│   ├── api/interview/route.ts      # POST → siguiente pregunta o isComplete
│   └── api/generate-kit/route.ts   # POST → una etapa (campo "stage") o la cadena completa
├── cli/
│   ├── index.ts                    # CLI sdd-forge: argumentos, entrevista, escritura de archivos
│   ├── ui.ts                       # Colores, spinner y preguntas en terminal (sin dependencias)
│   └── config.ts                   # ~/.sdd-forge/config.json
├── components/                     # ConfigBar, BriefForm, InterviewPanel, GenerationProgress, KitWorkspace, MarkdownPreview
├── hooks/usePersistentState.ts     # Estado + localStorage seguro para hidratación
├── lib/
│   ├── openrouter.ts               # Cliente LLM: OpenRouter + Google AI Studio, reintentos, presupuesto de tiempo, errores
│   ├── interview.ts                # Lógica de entrevista (compartida web/CLI)
│   ├── kit-generator.ts            # Pipeline de 5 etapas (compartido web/CLI)
│   ├── prompts.ts                  # System prompts del motor SDD
│   ├── json.ts                     # Limpieza de ```json / <think> antes de JSON.parse
│   ├── validation.ts               # Validación de entrada y normalización de respuestas del modelo
│   └── kit.ts                      # CLAUDE.md determinista, prompt de arranque, utilidades
└── types/sdd.ts                    # Tipos de dominio
scripts/build-cli.mjs               # Empaqueta el CLI con esbuild → dist/cli.mjs
```

Web y CLI comparten exactamente el mismo motor (`lib/`), así que generan los mismos documentos.

---

## 🩺 Solución de problemas

| Síntoma | Causa | Solución |
|---|---|---|
| `sdd-forge: command not found` / "no se reconoce" | La carpeta global de npm no está en el PATH, o la terminal se abrió antes de instalar | Cierra y abre la terminal. Comprueba `npm prefix -g` y que esa carpeta esté en tu PATH |
| `Límite de peticiones alcanzado (429)` | El modelo gratuito está saturado o agotaste tu cuota | Espera un minuto y reintenta, o cambia de modelo (`-m aistudio/gemini-3.5-flash-lite`) |
| `El proveedor del modelo falló (503)` / "high demand" | El modelo está saturado temporalmente | Reintenta o usa otro modelo |
| `API Key ... inválida` | Key mal copiada o revocada | `sdd-forge config` y pégala de nuevo (sin comillas ni espacios) |
| `no encontró el modelo` / "no longer available" | El ID del modelo no existe o fue retirado | Usa uno de la tabla de modelos |
| La web se queda en negro en `localhost:3000` con errores de `vite` / `workbox` | Un *service worker* de otro proyecto antiguo en el mismo puerto | DevTools (F12) → Application → Service workers → **Unregister** → Clear site data → Ctrl+Shift+R. O usa `npm run dev -- -p 3001` |
| La generación falla en Netlify con modelos lentos | Límite de ~60 s por función | Usa un modelo rápido en la web o genera con el CLI |

---

## 🔒 Seguridad y privacidad

- **Web:** tus keys se guardan solo en el `localStorage` de tu navegador y viajan únicamente al servidor de la app, que las reenvía al proveedor del modelo elegido. La key de OpenRouter nunca se envía a Google y viceversa.
- **CLI:** las keys se guardan en `~/.sdd-forge/config.json`, solo en tu equipo.
- **Nunca** subas tu archivo `.env` a GitHub (ya está en `.gitignore`).
- Si pegaste una key en algún lugar público (un chat, un issue, una captura), revócala y crea una nueva.
- Tu idea y tus respuestas se envían al proveedor del modelo (Google u OpenRouter) para generar el kit.
