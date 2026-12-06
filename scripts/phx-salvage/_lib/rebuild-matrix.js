/**
 * PHX-017: regenerate salvage-matrix.csv from actual run-all + reclassify-142.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { ROWS, bySuite, summarize } = require("./reclassify-142");

const ROOT = path.resolve(__dirname, "../../..");
const DIR = path.resolve(__dirname, "..");
const NODE = process.execPath;

const TIER_A = new Set([
  "multi-97",
  "multi-122",
  "multi-123",
  "multi-151",
  "multi-153",
  "multi-154",
  "multi-155",
  "multi-156",
  "multi-157",
  "multi-159",
  "multi-160",
  "home-reviews-61",
]);

const files = fs
  .readdirSync(DIR)
  .filter((f) => f.startsWith("phx-salv-") && f.endsWith("-tests.js"))
  .sort();

const suiteMap = bySuite();
const rows = [
  "suite,tier,pass,promoted,rebased,skip_history,skip_brand,skip_superseded,known_gap",
];

let sumPass = 0;
let sumFail = 0;
let sumGap = 0;
const totals = {
  promoted: 0,
  rebased: 0,
  skip_history: 0,
  skip_brand: 0,
  skip_superseded: 0,
  known_gap: 0,
};

for (const f of files) {
  const id = f.replace(/^phx-salv-/, "").replace(/-tests\.js$/, "");
  const r = spawnSync(NODE, [path.join(DIR, f)], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 30 * 1024 * 1024,
  });
  const out = (r.stdout || "") + (r.stderr || "");
  const pass = (out.match(/^PASS /gm) || []).length;
  const fail = (out.match(/^FAIL /gm) || []).length;
  const gap = (out.match(/^GAP /gm) || []).length;
  sumPass += pass;
  sumFail += fail;
  sumGap += gap;

  const classified = suiteMap.get(id) || [];
  const c = {
    promoted: 0,
    rebased: 0,
    skip_history: 0,
    skip_brand: 0,
    skip_superseded: 0,
    known_gap: 0,
  };
  for (const row of classified) {
    const key = row.status.toLowerCase();
    if (key in c) c[key]++;
    if (key in totals) totals[key]++;
  }

  const tier = TIER_A.has(id) ? "A" : "B";
  rows.push(
    [
      id,
      tier,
      pass,
      c.promoted,
      c.rebased,
      c.skip_history,
      c.skip_brand,
      c.skip_superseded,
      c.known_gap,
    ].join(",")
  );
}

rows.push(
  [
    "TOTAL",
    "",
    sumPass,
    totals.promoted,
    totals.rebased,
    totals.skip_history,
    totals.skip_brand,
    totals.skip_superseded,
    totals.known_gap,
  ].join(",")
);

fs.writeFileSync(path.join(__dirname, "salvage-matrix.csv"), rows.join("\n") + "\n");
fs.writeFileSync(
  path.join(__dirname, "known-gaps.md"),
  `# PHX-017 KNOWN_GAPs\n\nExpected empty after reclassification (dynamic gap list).\n\n` +
    `Reconciliation of original 142 listed asserts: ${JSON.stringify(summarize().counts)}\n` +
    `run-all snapshot: pass=${sumPass} fail=${sumFail} gap=${sumGap}\n`
);

console.log("matrix written; run totals pass/fail/gap", sumPass, sumFail, sumGap);
console.log("142 counts", summarize().counts);
console.log(
  "sum142",
  Object.values(totals).reduce((a, b) => a + b, 0)
);
