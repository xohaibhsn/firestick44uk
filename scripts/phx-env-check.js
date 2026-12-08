#!/usr/bin/env node
/**
 * PHX-021 — CLI env check against config/phx-env-manifest.json.
 * Usage:
 *   node scripts/phx-env-check.js
 *   node scripts/phx-env-check.js --env-file <path>
 * Never echoes secret values. Exit 1 if any required prod entry is missing/invalid.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const Module = require("module");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..");

function loadTs(rel) {
  const abs = path.join(ROOT, rel);
  const src = fs.readFileSync(abs, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2019,
      esModuleInterop: true,
    },
    fileName: abs,
  }).outputText;
  const m = new Module(abs, module);
  m.filename = abs;
  m.paths = Module._nodeModulePaths(path.dirname(abs));
  const orig = m.require.bind(m);
  m.require = (id) => {
    if (id.startsWith("@/")) {
      const mapped = id.replace("@/", "");
      for (const c of [
        path.join(ROOT, mapped + ".ts"),
        path.join(ROOT, mapped + ".js"),
      ]) {
        if (fs.existsSync(c)) return loadTs(path.relative(ROOT, c).replace(/\\/g, "/"));
      }
    }
    if (id.startsWith("./") || id.startsWith("../")) {
      const resolved = path.normalize(path.join(path.dirname(abs), id));
      for (const c of [resolved + ".ts", resolved + ".js"]) {
        if (fs.existsSync(c)) return loadTs(path.relative(ROOT, c).replace(/\\/g, "/"));
      }
    }
    return orig(id);
  };
  m._compile(out, abs);
  return m.exports;
}

function parseEnvFile(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

function parseArgs(argv) {
  const out = { envFile: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--env-file") {
      out.envFile = argv[++i];
    }
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv);
  const { evaluateEnv, loadEnvManifest } = loadTs("lib/envManifest.ts");
  const manifest = loadEnvManifest(ROOT);
  const env = args.envFile
    ? parseEnvFile(path.resolve(args.envFile))
    : { ...process.env };

  const rows = evaluateEnv(env, { manifest, cwd: ROOT });
  const nameW = Math.max(4, ...rows.map((r) => r.name.length));
  console.log(
    String("NAME").padEnd(nameW) +
      "  STATUS              SECRET  BUILD"
  );
  console.log("-".repeat(nameW + 36));
  for (const r of rows) {
    console.log(
      r.name.padEnd(nameW) +
        "  " +
        String(r.status).padEnd(18) +
        "  " +
        (r.secret ? "yes" : "no ").padEnd(6) +
        "  " +
        (r.buildTime ? "yes" : "no")
    );
  }

  const hardFail = rows.filter(
    (r) =>
      (r.status === "missing" || r.status === "invalid") &&
      manifest.vars.find((v) => v.name === r.name)?.required === "prod"
  );
  if (hardFail.length) {
    console.error(
      "FAIL: " +
        hardFail.length +
        " required prod issue(s): " +
        hardFail.map((r) => r.name + "=" + r.status).join(", ")
    );
    process.exit(1);
  }
  console.log("OK env check");
  process.exit(0);
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(String(err && err.message ? err.message : err));
    process.exit(1);
  }
}

module.exports = { parseEnvFile };
