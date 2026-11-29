/**
 * PHX-014 aggregator — run every phx-salv-*-tests.js and print totals.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const DIR = __dirname;
const files = fs
  .readdirSync(DIR)
  .filter((f) => f.startsWith("phx-salv-") && f.endsWith("-tests.js"))
  .sort();

let totalPass = 0;
let totalFail = 0;
let totalGap = 0;
let failedSuites = 0;

console.log(`phx-salvage run-all: ${files.length} suites\n`);

for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(DIR, f)], {
    cwd: path.resolve(DIR, "../.."),
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
  const out = (r.stdout || "") + (r.stderr || "");
  const p = (out.match(/^PASS /gm) || []).length;
  const fail = (out.match(/^FAIL /gm) || []).length;
  const g = (out.match(/^GAP /gm) || []).length;
  totalPass += p;
  totalFail += fail;
  totalGap += g;
  const status = r.status === 0 && fail === 0 ? "OK" : "FAIL";
  if (status === "FAIL") failedSuites++;
  console.log(
    `${status.padEnd(4)} ${f}  pass=${p} fail=${fail} gap=${g} exit=${r.status}`
  );
}

console.log(
  `\nTOTALS  suites=${files.length} passed=${totalPass} failed=${totalFail} gaps=${totalGap} failed_suites=${failedSuites}`
);
process.exit(failedSuites || totalFail ? 1 : 0);
