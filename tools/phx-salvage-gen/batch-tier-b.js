/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Transform Tier B legacy suites → phx-salv-* with HISTORY auto-skip.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { transform } = require("./transform-legacy");

const REPO = path.resolve(__dirname, "../../..");

const TIER_B = [
  "phase-ab7b-r3-grounded-research-route-tests.js",
  "phase-ads-conv-70-tests.js",
  "phase-ads-csp-77-tests.js",
  "phase-cart-visibility-47-tests.js",
  "phase-city-cleanup-64-tests.js",
  "phase-cod-restore-54-tests.js",
  "phase-harden-79-tests.js",
  "phase-hygiene-80-tests.js",
  "phase-insights-live-63-tests.js",
  "phase-insights-slim-67-tests.js",
  "phase-multi-106-tests.js",
  "phase-multi-116-tests.js",
  "phase-multi-124-tests.js",
  "phase-multi-125-tests.js",
  "phase-multi-126-tests.js",
  "phase-multi-128-tests.js",
  "phase-multi-130-tests.js",
  "phase-multi-131-tests.js",
  "phase-multi-132-tests.js",
  "phase-multi-133-tests.js",
  "phase-multi-135-tests.js",
  "phase-multi-136-tests.js",
  "phase-multi-137-tests.js",
  "phase-multi-138-tests.js",
  "phase-multi-139-tests.js",
  "phase-multi-140-tests.js",
  "phase-multi-142-tests.js",
  "phase-multi-143-tests.js",
  "phase-multi-144-tests.js",
  "phase-multi-145-tests.js",
  "phase-multi-146-tests.js",
  "phase-multi-147-tests.js",
  "phase-multi-148-tests.js",
  "phase-multi-149-tests.js",
  "phase-multi-150-tests.js",
  "phase-seasonal-rebase-38-tests.js",
  "phase-seasonal-ux-72-tests.js",
  "phase-windup-59-tests.js",
];

/** Heuristic HISTORY ok-names from source text. */
function detectHistoryNames(src) {
  const names = new Set();
  const okRe = /\bok\s*\(\s*[`'"]([^`'"]+)[`'"]/g;
  let m;
  while ((m = okRe.exec(src))) {
    const n = m[1];
    if (
      /byte_identical|sha256|sha_hex|allowlist|scope_guard|git_commands|diff_allowlist|no_forbidden|BASE|baseline|layout_sha|post_branch_unchanged|non_delete_hash|non_put_hash|_vs_base|unchanged_vs|range_|HYG_|approved_path|forbidden_diff|sql_body_exact_snapshot/.test(
        n
      )
    ) {
      names.add(n);
    }
  }
  // Also skip ok() names that appear only inside git-diff blocks — hard; rely on name patterns.
  return [...names];
}

function outName(legacy) {
  // phase-ab7b-r3-grounded-research-route-tests.js → phx-salv-ab7b-r3-grounded-research-route-tests.js
  return "phx-salv-" + legacy.replace(/^phase-/, "");
}

for (const legacy of TIER_B) {
  const src = fs.readFileSync(
    path.join(REPO, "scripts/legacy-f4uk", legacy),
    "utf8"
  );
  const skip = detectHistoryNames(src);
  // Always skip common names even if regex missed
  for (const extra of [
    "scope_guard",
    "git_commands_ok",
    "allowlist_working_tree",
    "seo_shell_untouched",
    "diff_allowlist",
    "no_forbidden_diff",
  ]) {
    if (src.includes(`"${extra}"`) || src.includes(`'${extra}'`)) skip.push(extra);
  }
  const uniq = [...new Set(skip)];
  transform(legacy, outName(legacy), uniq);
  console.log("  skip", uniq.length, uniq.slice(0, 8).join(","));
}
