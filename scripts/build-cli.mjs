// Empaqueta el CLI en un único archivo sin dependencias: dist/cli.mjs
import { build } from "esbuild";
import { readFileSync, chmodSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const outfile = "dist/cli.mjs";

await build({
  entryPoints: ["src/cli/index.ts"],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  tsconfig: "tsconfig.json",
  banner: { js: "#!/usr/bin/env node" },
  define: { __VERSION__: JSON.stringify(pkg.version) },
  legalComments: "none",
  logLevel: "info",
});

try {
  chmodSync(outfile, 0o755);
} catch {
  /* Windows: npm crea el shim .cmd automáticamente */
}
