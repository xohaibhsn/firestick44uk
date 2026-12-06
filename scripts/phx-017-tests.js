/**
 * PHX-017 self-checks — salvage hardening gate (tests only; no runtime changes).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const {
  createRunner,
  evaluateDynamicGap,
  ROOT,
} = require("./phx-salvage/_lib/harness");
const { ROWS, summarize } = require("./phx-salvage/_lib/reclassify-142");

const NODE = process.execPath;
let passed = 0;
let failed = 0;

function ok(name, cond, detail = "") {
  if (cond) {
    passed++;
    console.log(`PASS  ${name}${detail ? " — " + detail : ""}`);
  } else {
    failed++;
    console.error(`FAIL  ${name}${detail ? " — " + detail : ""}`);
  }
}

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

console.log("phx-017-tests");

// 1) 0 dead SHAs / 0 git-show in scripts/phx-salvage/**
{
  const hex = /[0-9a-f]{40}/i;
  const gitShow = /git\s+show|spawnSync\(\s*["']git["']|execSync\(\s*[`'"]git\b|execFileSync\(\s*["']git["']/i;
  const hits = [];
  for (const p of walk(path.join(ROOT, "scripts/phx-salvage"))) {
    const rel = path.relative(ROOT, p).replace(/\\/g, "/");
    const src = fs.readFileSync(p, "utf8");
    if (hex.test(src)) hits.push("HEX:" + rel);
    if (gitShow.test(src)) hits.push("GIT:" + rel);
  }
  ok("no_dead_sha_or_git_show_in_salvage", hits.length === 0, hits.slice(0, 12).join(",") || "clean");
}

// 2) Every salv file uses shared dynamic-gap harness (createRunner)
{
  const dir = path.join(ROOT, "scripts/phx-salvage");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("phx-salv-") && f.endsWith("-tests.js"));
  const missing = files.filter(
    (f) => !/createRunner/.test(fs.readFileSync(path.join(dir, f), "utf8"))
  );
  ok("every_salv_uses_createRunner", missing.length === 0, missing.join(",") || `n=${files.length}`);
}

// 3) Synthetic dynamic-gap self-test
{
  const a = evaluateDynamicGap(true, true);
  const b = evaluateDynamicGap(true, false);
  const c = evaluateDynamicGap(false, true);
  const d = evaluateDynamicGap(false, false);
  ok(
    "stale_gap_listed_passing_exits_1",
    a.status === "FAIL_stale_gap" && a.exit === 1
  );
  ok(
    "listed_failing_is_gap_exit_0",
    b.status === "GAP" && b.exit === 0
  );
  ok("unlisted_pass_ok", c.status === "PASS" && c.exit === 0);
  ok("unlisted_fail_ok", d.status === "FAIL" && d.exit === 1);

  // Live mini-suite via createRunner
  const counters = { passed: 0, failed: 0, gaps: 0, skipped: 0 };
  const runner = createRunner({
    counters,
    legacyFile: "synthetic-phx017.js",
    knownGaps: [
      {
        name: "should_be_gap",
        reason: "synthetic failing listed",
        evidence: "phx-017-tests.js:0",
      },
      {
        name: "stale",
        reason: "synthetic passing listed",
        evidence: "phx-017-tests.js:0",
      },
    ],
  });
  runner.ok("should_be_gap", false);
  runner.ok("stale", true);
  ok(
    "createRunner_gap_and_stale",
    counters.gaps === 1 && counters.failed === 1 && counters.passed === 0,
    `g=${counters.gaps} f=${counters.failed}`
  );
}

// 4) Every KNOWN_GAPS / skip entry has reason (+ evidence for KNOWN_GAP, + PHX for SUPERSEDED)
{
  const dir = path.join(ROOT, "scripts/phx-salvage");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("phx-salv-") && f.endsWith("-tests.js"));
  let bad = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    for (const key of ["KNOWN_GAPS", "SKIP_HISTORY", "SKIP_BRAND", "SKIP_SUPERSEDED"]) {
      const m = src.match(new RegExp(`const ${key} = (\\[[\\s\\S]*?\\]);`));
      if (!m) {
        bad.push(`${f}:missing_${key}`);
        continue;
      }
      let arr;
      try {
        arr = eval(m[1]);
      } catch (e) {
        bad.push(`${f}:${key}:parse`);
        continue;
      }
      if (!Array.isArray(arr)) {
        bad.push(`${f}:${key}:not_array`);
        continue;
      }
      for (const e of arr) {
        if (!e || typeof e !== "object" || !e.name || !e.reason) {
          bad.push(`${f}:${key}:bad_entry`);
          continue;
        }
        if (key === "KNOWN_GAPS" && !e.evidence) bad.push(`${f}:KG:${e.name}:no_evidence`);
        if (key === "SKIP_SUPERSEDED" && !e.phx) bad.push(`${f}:SUP:${e.name}:no_phx`);
      }
    }
  }
  ok("skip_and_gap_entries_structured", bad.length === 0, bad.slice(0, 15).join(",") || "ok");
}

// 5) 142 reconciliation
{
  const s = summarize();
  const sum =
    (s.counts.PROMOTED || 0) +
    (s.counts.REBASED || 0) +
    (s.counts.SKIP_HISTORY || 0) +
    (s.counts.SKIP_BRAND || 0) +
    (s.counts.SKIP_SUPERSEDED || 0) +
    (s.counts.KNOWN_GAP || 0);
  ok("reclassify_total_142", s.total === 142 && sum === 142, JSON.stringify(s.counts));
  console.log("142 reconciliation:", s.counts);
}

// 6) Matrix totals == run-all totals (parse both)
{
  const matrixPath = path.join(ROOT, "scripts/phx-salvage/_lib/salvage-matrix.csv");
  ok("matrix_exists", fs.existsSync(matrixPath));
  const matrix = fs.readFileSync(matrixPath, "utf8").trim().split(/\r?\n/);
  const header = matrix[0].split(",");
  const totalRow = matrix.find((l) => l.startsWith("TOTAL,"));
  ok("matrix_has_total_row", !!totalRow, totalRow || "missing");

  const run = spawnSync(NODE, [path.join(ROOT, "scripts/phx-salvage/run-all.js")], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 40 * 1024 * 1024,
  });
  const out = (run.stdout || "") + (run.stderr || "");
  const m = out.match(
    /TOTALS\s+suites=(\d+)\s+passed=(\d+)\s+failed=(\d+)\s+gaps=(\d+)/
  );
  ok("run_all_parseable", !!m && run.status === 0, `exit=${run.status}`);
  if (m && totalRow) {
    const cols = totalRow.split(",");
    const passIdx = header.indexOf("pass");
    const matrixPass = Number(cols[passIdx]);
    ok(
      "matrix_pass_equals_run_all",
      matrixPass === Number(m[2]),
      `matrix=${matrixPass} run=${m[2]}`
    );
    ok("run_all_zero_fail_gap", Number(m[3]) === 0 && Number(m[4]) === 0, m[0]);
  }
}

// 7) No changes outside allowed paths; legacy byte-identical; tools not referenced by gates
{
  const r = spawnSync("git", ["diff", "--quiet", "HEAD", "--", "scripts/legacy-f4uk"], {
    cwd: ROOT,
  });
  ok("legacy_f4uk_byte_identical", r.status === 0);

  const names = spawnSync("git", ["diff", "--name-only", "HEAD"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const untracked = spawnSync("git", ["ls-files", "--others", "--exclude-standard"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const all = [...(names.stdout || "").split(/\r?\n/), ...(untracked.stdout || "").split(/\r?\n/)]
    .map((s) => s.trim().replace(/\\/g, "/"))
    .filter(Boolean);
  const allowed = (n) =>
    n.startsWith("scripts/phx-salvage/") ||
    n === "scripts/phx-014-tests.js" ||
    n === "scripts/phx-016-tests.js" ||
    n === "scripts/phx-017-tests.js" ||
    n === "scripts/phx-018-tests.js" ||
    n === "scripts/README-gates.md" ||
    n === "package.json" ||
    n === "package-lock.json" ||
    n.startsWith("tools/phx-salvage-gen/");
  const bad = all.filter((n) => !allowed(n));
  ok("only_allowed_paths_dirty_or_new", bad.length === 0, bad.slice(0, 20).join(",") || "ok");

  const gates = fs.readFileSync(path.join(ROOT, "scripts/README-gates.md"), "utf8");
  const runAll = fs.readFileSync(path.join(ROOT, "scripts/phx-salvage/run-all.js"), "utf8");
  ok(
    "tools_gen_not_referenced_by_gates",
    !/phx-salvage-gen|tools\/phx-salvage-gen/.test(gates) &&
      !/phx-salvage-gen|tools\/phx-salvage-gen/.test(runAll)
  );
}

console.log(`\nPHX-017: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
