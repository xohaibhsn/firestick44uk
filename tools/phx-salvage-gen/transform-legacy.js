/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * One-shot helper: copy a legacy suite into phx-salvage with ROOT + ok tagging.
 * HISTORY asserts are disabled by name via SKIP_HISTORY set (caller-provided).
 */
"use strict";

const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "../../..");

function transform(legacyName, outName, skipNames = []) {
  let s = fs.readFileSync(
    path.join(REPO, "scripts/legacy-f4uk", legacyName),
    "utf8"
  );

  s = s.replace(
    /const ROOT = path\.resolve\(__dirname,\s*["']\.\.["']\);/g,
    'const ROOT = path.resolve(__dirname, "../..");'
  );
  s = s.replace(
    /function resolveRoot\(\)[\s\S]*?const ROOT = resolveRoot\(\);/,
    'const ROOT = path.resolve(__dirname, "../..");'
  );

  if (!/let gaps = 0/.test(s)) {
    s = s.replace(
      /let passed = 0;\s*\nlet failed = 0;/,
      "let passed = 0;\nlet failed = 0;\nlet gaps = 0;\nconst KNOWN_GAPS = [];\nconst SKIP_HISTORY = new Set(" +
        JSON.stringify(skipNames) +
        ");"
    );
  }

  const okImpl = `const LEGACY_FILE = ${JSON.stringify(legacyName)};
function ok(name, cond, detail) {
  detail = detail || "";
  const tag = "[legacy:" + LEGACY_FILE + "#" + name + "]";
  if (typeof SKIP_HISTORY !== "undefined" && SKIP_HISTORY.has(name)) {
    return; // HISTORY / scope / baseline — not salvaged
  }
  if (KNOWN_GAPS.includes(name)) {
    gaps++;
    console.log("GAP   " + name + " " + tag + (detail ? " — " + detail : ""));
    return;
  }
  if (cond) {
    passed++;
    console.log("PASS  " + name + " " + tag + (detail ? " — " + detail : ""));
  } else {
    failed++;
    console.error("FAIL  " + name + " " + tag + (detail ? " — " + detail : ""));
  }
}`;

  if (/function ok\(name, cond, detail\s*=\s*""\)\s*\{/.test(s)) {
    s = s.replace(
      /function ok\(name, cond, detail\s*=\s*""\)\s*\{[\s\S]*?\n\}/,
      okImpl
    );
  } else {
    s = s.replace(
      /function ok\(name, cond, detail\)\s*\{[\s\S]*?\n\}/,
      okImpl
    );
  }

  // Brand rebase for fixtures (behaviour brand-independent)
  s = s.replace(/https:\/\/firestick4uk\.com/g, "http://localhost:3000");
  s = s.replace(/["']firestick4uk\.com["']/g, '"localhost:3000"');

  // Patch result summary to include gaps
  s = s.replace(
    /console\.log\(`\\n([^`]+) results: \$\{passed\} passed, \$\{failed\} failed`\);/,
    'console.log(`\\n$1 salvage: ${passed} passed, ${failed} failed, ${gaps} gaps`);'
  );
  s = s.replace(
    /console\.log\(\\n`?MULTI-[^`]*results:[^;]*;/,
    (m) => m // leave if complex
  );

  s =
    "/**\n * PHX-014 behavioural salvage of " +
    legacyName +
    "\n * HISTORY/scope/git-baseline asserts skipped via SKIP_HISTORY.\n */\n" +
    s;

  const out = path.join(REPO, "scripts/phx-salvage", outName);
  fs.writeFileSync(out, s);
  console.log("wrote", outName, "bytes", s.length);
}

module.exports = { transform };

if (require.main === module) {
  transform("phase-multi-122-tests.js", "phx-salv-multi-122-tests.js", [
    "post_branch_unchanged_sha256",
  ]);
  transform("phase-multi-123-tests.js", "phx-salv-multi-123-tests.js", [
    "src_admin_orders_non_delete_hash",
    "src_faqs_non_delete_hash",
    "src_coupons_non_put_hash",
  ]);
  transform("phase-multi-97-tests.js", "phx-salv-multi-97-tests.js", []);
  transform("phase-multi-151-tests.js", "phx-salv-multi-151-tests.js", [
    "git_commands_ok",
    "no_forbidden_diff",
  ]);
}
