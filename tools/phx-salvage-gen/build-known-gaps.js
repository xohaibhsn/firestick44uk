/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const fs = require("fs");
const path = require("path");

const DIR = path.resolve(__dirname, "..");
const lines = [
  "# PHX-014 KNOWN_GAPs",
  "",
  "KEEP assertions that fail on the current tree. Reported as GAP (not FAIL).",
  "Berlin decides runtime fixes — do not fix in PHX-014.",
  "",
];

for (const f of fs
  .readdirSync(DIR)
  .filter((x) => x.startsWith("phx-salv-") && x.endsWith(".js"))
  .sort()) {
  const src = fs.readFileSync(path.join(DIR, f), "utf8");
  const m = src.match(/const KNOWN_GAPS = (\[[\s\S]*?\]);/);
  if (!m) continue;
  let arr = [];
  try {
    arr = JSON.parse(m[1].replace(/'/g, '"'));
  } catch {
    continue;
  }
  if (!arr.length) continue;
  lines.push(`## ${f}`);
  for (const name of arr) {
    lines.push(
      `- **${name}** — legacy ref via \`[legacy:…#${name}]\`; current tree does not satisfy assertion (see salvage suite source).`
    );
  }
  lines.push("");
}

const out = path.join(DIR, "_lib/known-gaps.md");
fs.writeFileSync(out, lines.join("\n"));
console.log("wrote", out);
