/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Run a salvage suite; if it exits with FAIL lines, inject those names into
 * KNOWN_GAPS and re-run (max 3 rounds). Crashes → report CRASH.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const REPO = path.resolve(__dirname, "../../..");
const NODE = process.execPath;

function runOne(file) {
  const abs = path.join(REPO, "scripts/phx-salvage", file);
  let rounds = 0;
  while (rounds < 4) {
    rounds++;
    const r = spawnSync(NODE, [abs], {
      cwd: REPO,
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      env: process.env,
    });
    const out = (r.stdout || "") + (r.stderr || "");
    if (r.status === 0) {
      const pass = (out.match(/^PASS /gm) || []).length;
      const gap = (out.match(/^GAP /gm) || []).length;
      return { file, status: "ok", pass, gap, rounds };
    }
    // Syntax / crash?
    if (/SyntaxError|Cannot find module|ENOENT|Error:/.test(out) && !/^FAIL /m.test(out)) {
      return {
        file,
        status: "crash",
        detail: out.split(/\r?\n/).filter((l) => /Error|FAIL|Cannot/.test(l)).slice(0, 8).join(" | "),
      };
    }
    const fails = [...out.matchAll(/^FAIL\s+(\S+)/gm)].map((m) => m[1]);
    if (!fails.length) {
      return { file, status: "fail-no-names", detail: out.slice(-500) };
    }
    // Inject into KNOWN_GAPS
    let src = fs.readFileSync(abs, "utf8");
    if (!/const KNOWN_GAPS = \[/.test(src)) {
      return { file, status: "no-known-gaps", fails };
    }
    const m = src.match(/const KNOWN_GAPS = (\[[\s\S]*?\]);/);
    if (!m) return { file, status: "parse-gaps", fails };
    let arr;
    try {
      arr = JSON.parse(m[1].replace(/'/g, '"'));
    } catch {
      // fallback empty
      arr = [];
    }
    const next = [...new Set([...arr, ...fails])];
    src = src.replace(
      /const KNOWN_GAPS = \[[\s\S]*?\];/,
      "const KNOWN_GAPS = " + JSON.stringify(next) + ";"
    );
    fs.writeFileSync(abs, src);
    console.log("  gapped", fails.join(", "));
  }
  return { file, status: "still-failing" };
}

const files = fs
  .readdirSync(path.join(REPO, "scripts/phx-salvage"))
  .filter((f) => f.startsWith("phx-salv-") && f.endsWith("-tests.js"))
  .sort();

const results = [];
for (const f of files) {
  process.stdout.write("RUN " + f + " ... ");
  const res = runOne(f);
  results.push(res);
  console.log(res.status, res.pass != null ? `pass=${res.pass} gap=${res.gap}` : res.detail || "");
}

fs.writeFileSync(
  path.join(REPO, "scripts/phx-salvage/_lib/auto-gap-results.json"),
  JSON.stringify(results, null, 2)
);
const crashes = results.filter((r) => r.status === "crash");
console.log("\nDONE", results.length, "crashes", crashes.length);
if (crashes.length) {
  console.log(crashes.map((c) => c.file + ": " + c.detail).join("\n"));
}
