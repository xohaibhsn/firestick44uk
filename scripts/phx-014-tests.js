/**
 * PHX-014 self-checks — salvage gate integrity (no runtime changes).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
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

function listSalvage() {
  return fs
    .readdirSync(path.join(ROOT, "scripts/phx-salvage"))
    .filter((f) => f.startsWith("phx-salv-") && f.endsWith("-tests.js"))
    .sort();
}

const TIER_A = [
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
];

console.log("phx-014-tests");

// 1) legacy-f4uk byte-identical to HEAD (and expected base when clean)
{
  const r = spawnSync(
    "git",
    ["diff", "--quiet", "HEAD", "--", "scripts/legacy-f4uk"],
    { cwd: ROOT }
  );
  ok(
    "legacy_f4uk_byte_identical_to_HEAD",
    r.status === 0,
    "git diff --quiet scripts/legacy-f4uk"
  );
}

// 2) No changes outside allowed paths (working tree vs HEAD for non-allowed)
{
  const r = spawnSync("git", ["diff", "--name-only", "HEAD"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const untracked = spawnSync(
    "git",
    ["ls-files", "--others", "--exclude-standard"],
    { cwd: ROOT, encoding: "utf8" }
  );
  const names = [...(r.stdout || "").split(/\r?\n/), ...(untracked.stdout || "").split(/\r?\n/)]
    .map((s) => s.trim().replace(/\\/g, "/"))
    .filter(Boolean);
  const allowed = (n) =>
    n.startsWith("scripts/phx-salvage/") ||
    n === "scripts/phx-014-tests.js" ||
    n === "scripts/phx-017-tests.js" ||
    n === "scripts/phx-018-tests.js" ||
    n === "scripts/phx-019-tests.js" ||
    n === "scripts/phx-020-tests.js" ||
    n === "scripts/phx-021-tests.js" ||
    n === "scripts/phx-env-check.js" ||
    n === "scripts/phx-smoke.js" ||
    n === "scripts/phx-010-tests.js" ||
    n === "scripts/README-gates.md" ||
    n === "scripts/phx-016-tests.js" ||
    n === "config/phx-env-manifest.json" ||
    n === "lib/envManifest.ts" ||
    n === "pages/api/admin-env-health.ts" ||
    n === "docs/PHX-DEPLOY-RUNBOOK.md" ||
    n === ".gitattributes" ||
    n === "package.json" ||
    n === "package-lock.json" ||
    n.startsWith("tools/phx-salvage-gen/") ||
    n.startsWith("tools/admin-hash/") ||
    n.startsWith("tools/evidence/");
  const bad = names.filter((n) => !allowed(n));
  ok(
    "only_allowed_paths_dirty_or_new",
    bad.length === 0,
    bad.length ? bad.slice(0, 20).join(",") : "ok"
  );
}

// 3) Salvage files: no network / mysql2 connect / BASE_SHA git-show of old commits / old brand positives
{
  const brandRe =
    /firestick4uk|Firestick4UK|447518787653|G-055GHH06KD|AW-18404353244|firestick_/;
  const salv = listSalvage();
  let brandHits = [];
  let netHits = [];
  let histHits = [];
  for (const f of salv) {
    const src = fs.readFileSync(path.join(ROOT, "scripts/phx-salvage", f), "utf8");
    // Strip negative assertion lines / comments for brand scan roughly
    const lines = src.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (brandRe.test(line)) {
        const neg =
          /!\s*\/|!\s*\.|no_|absent|must not|negative|ssr_no_gtag|old_gone|not.*firestick|except|GAP|SKIP_HISTORY|KNOWN_GAPS|legacy:|PHX-014|superseded|brand rebase|negative assertion/i.test(
            line
          ) ||
          /!\//.test(line) ||
          /test\(html\)/.test(line);
        // Allow inside clearly negative regex asserts (line contains !/ ... brand)
        const negRegex = /!\s*\/[^/]*firestick|!\s*\/[^/]*G-055|!\s*\/[^/]*AW-184|!\s*\/[^/]*447518/i.test(
          line
        );
        if (!neg && !negRegex) {
          brandHits.push(`${f}:${i + 1}`);
        }
      }
    }
    if (
      /require\(["']mysql2["']\)[\s\S]{0,200}createConnection|createPool\(/.test(src) &&
      /createConnection|createPool/.test(src) &&
      !/mock|stub|fake/i.test(src)
    ) {
      // mysql2 module load alone OK for unit parsing; real connect is ENV
      if (/\.connect\(|createConnection\(/.test(src)) netHits.push(f + ":mysql");
    }
    if (
      /https\.request|http\.request|net\.connect|fetch\(\s*["']https?:\/\//.test(src)
    ) {
      netHits.push(f + ":http");
    }
    // PHX-017: any history-show / spawn git / 40-hex is forbidden (not throw-only)
    if (
      /git\s+show/i.test(src) ||
      /spawnSync\(\s*["']git["']/i.test(src) ||
      /execSync\(\s*[`'"]git\b/i.test(src) ||
      /execFileSync\(\s*["']git["']/i.test(src) ||
      /[0-9a-f]{40}/i.test(src)
    ) {
      histHits.push(f);
    }
  }
  ok("salvage_no_old_brand_positive", brandHits.length === 0, brandHits.slice(0, 10).join(","));
  ok("salvage_no_live_network", netHits.length === 0, netHits.join(","));
  ok(
    "salvage_no_dead_sha_or_git_show",
    histHits.length === 0,
    histHits.join(",")
  );
}

// 4) Every Tier A legacy suite has matching phx-salv file
{
  const salv = new Set(listSalvage());
  const missing = [];
  for (const id of TIER_A) {
    const name = `phx-salv-${id}-tests.js`;
    if (!salv.has(name)) missing.push(name);
  }
  ok("tier_a_all_salvaged", missing.length === 0, missing.join(",") || `n=${TIER_A.length}`);
}

// 5) Matrix exists (PHX-017 columns); TOTAL pass is validated in phx-017-tests
{
  const matrixPath = path.join(ROOT, "scripts/phx-salvage/_lib/salvage-matrix.csv");
  if (fs.existsSync(matrixPath)) {
    const header = fs.readFileSync(matrixPath, "utf8").trim().split(/\r?\n/)[0];
    ok(
      "matrix_phx017_header",
      /pass,promoted,rebased,skip_history,skip_brand,skip_superseded,known_gap/.test(
        header
      ),
      header
    );
  } else {
    ok("matrix_phx017_header", false, "missing matrix");
  }
}

// 6) run-all exits 0
{
  const r = spawnSync(NODE, [path.join(ROOT, "scripts/phx-salvage/run-all.js")], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 30 * 1024 * 1024,
  });
  ok("run_all_exit_0", r.status === 0, `exit=${r.status}`);
}

console.log(`\nPHX-014: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
