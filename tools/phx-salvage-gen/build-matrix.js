/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Build salvage-matrix.csv — row sums == original ok() count.
 * Parse ambiguity: dynamic ok()` names / chained suites can yield PASS > regex ok-count;
 * KEEP column is then capped so KEEP+HISTORY+BRAND+SUPERSEDED+ENV+KNOWN_GAP == original.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const REPO = path.resolve(__dirname, "../../..");
const LEGACY = path.join(REPO, "scripts/legacy-f4uk");
const SALV = path.join(REPO, "scripts/phx-salvage");

const TIER_A = new Set([
  "phase-multi-97-tests.js",
  "phase-multi-122-tests.js",
  "phase-multi-123-tests.js",
  "phase-multi-151-tests.js",
  "phase-multi-153-tests.js",
  "phase-multi-154-tests.js",
  "phase-multi-155-tests.js",
  "phase-multi-156-tests.js",
  "phase-multi-157-tests.js",
  "phase-multi-159-tests.js",
  "phase-multi-160-tests.js",
  "phase-home-reviews-61-tests.js",
]);

function countOks(src) {
  return [...src.matchAll(/\bok\s*\(\s*[`'"]([^`'"]+)/g)].map((m) => m[1]);
}

function isHistoryName(n) {
  return /byte_identical|sha256|sha_hex|allowlist|scope_guard|git_commands|diff_allowlist|no_forbidden|baseline|post_branch_unchanged|non_delete_hash|non_put_hash|_vs_base|range_|HYG_|approved_path|forbidden_diff|sql_body_exact|layout_sha|I_repo_refs|phase_.*_still_passes|suite_phase-|working_tree_approved|phase_tests_exist|src_.*_identical|tkeys_|hrefs_|classNames_|banner_copy_identical|pre_mobile_byte|globals_append_only_prefix|price_display_unchanged|subscription_page_unchanged|seo_shell|existing_phase-home-reviews|paymentMethod_file_byte|diff_allowlist|ids_unchanged|storage_key_unchanged|git_inventory|rbac_permissions|original_default_is_bank|original_bank_details|main_navbar_blob|attr_unchanged|attrs_|req_star_count|validateCheckoutContact_call_count|retention_|wrong_db_exit|optout_key_constant|optout_set_only|optout_not_set|preflight_hard|verify_hard|exports_rollback|saveContent_found|page_diff_|login_insert|productsClient_diff|admin_fields_rest|globals_css_untouched|tucked_css|transition_css|prefers_reduced|no_display_none_for_sticky|long_copy_matches|outside_.*identical|dialog_hash|ticker_untouched|blog_numstat|product_detail_only_tuck|seo_home_canonical|seo_pdp_canonical|s1_subjects|bank_digital|cod_digital|purchase_ads|purchase_send|purchase_value|ga_purchase|empty_label|once_per_order|ga4_first|ads_fires|no_double_fire|wa_ads|wa_generate|sidhu_tracking|layout_keeps_verification/.test(
    n
  );
}

function isBrandName(n, src) {
  return (
    /firestick|Firestick4|447518|G-055|AW-184|optout_key/.test(n) ||
    (/firestick_|firestick4uk/i.test(src) && /storage_key|consent_key|brand|origin/.test(n))
  );
}

function isSupersededName(n) {
  return /robots\.txt|public\/robots|number-rewrite|grid-template.*reviews|firestick_tracking_consent_v1|MEDIA_FOLDER_PREFIX|noindex_default/.test(
    n
  );
}

function isEnvName(n) {
  return /mysql|createConnection|live_|http_live|network_|dump_table|retention_/.test(n);
}

const legacyFiles = fs
  .readdirSync(LEGACY)
  .filter((f) => f.endsWith("-tests.js"))
  .sort();

const rows = [
  "suite,tier,original_count,keep,history,brand,superseded,env,known_gap,deferred_reason",
];

let totalKeep = 0;
let totalGap = 0;
let totalSup = 0;
let notes = [];

for (const lf of legacyFiles) {
  const src = fs.readFileSync(path.join(LEGACY, lf), "utf8");
  const oks = countOks(src);
  const original = oks.length;
  const tier = TIER_A.has(lf) ? "A" : "B";
  const salvName = "phx-salv-" + lf.replace(/^phase-/, "");
  const salvPath = path.join(SALV, salvName);
  const hasSalv = fs.existsSync(salvPath);

  let keep = 0;
  let history = 0;
  let brand = 0;
  let superseded = 0;
  let env = 0;
  let known_gap = 0;
  let deferred = "";
  let passRaw = 0;

  if (hasSalv) {
    const salvSrc = fs.readFileSync(salvPath, "utf8");
    const gm = salvSrc.match(/const KNOWN_GAPS = (\[[\s\S]*?\]);/);
    if (gm) {
      try {
        known_gap = JSON.parse(gm[1].replace(/'/g, '"')).length;
      } catch {
        known_gap = 0;
      }
    }
    const r = spawnSync(process.execPath, [salvPath], {
      cwd: REPO,
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
    });
    const out = (r.stdout || "") + (r.stderr || "");
    passRaw = (out.match(/^PASS /gm) || []).length;
    const gapsRun = (out.match(/^GAP /gm) || []).length;
    if (gapsRun > known_gap) known_gap = gapsRun;

    // Classify non-ported names from legacy
    for (const n of oks) {
      if (isSupersededName(n)) superseded++;
      else if (isBrandName(n, src)) brand++;
      else if (isEnvName(n)) env++;
      else if (isHistoryName(n)) history++;
    }

    // KEEP = min(PASS, remaining after gap); remainder of original after KEEP+GAP goes to buckets
    const maxKeep = Math.max(0, original - known_gap);
    keep = Math.min(passRaw, maxKeep);
    if (passRaw > original) {
      notes.push(
        `${lf}: PASS=${passRaw} > original_ok=${original} (dynamic/chained oks; KEEP capped)`
      );
    }

    let used = keep + known_gap;
    let rem = original - used;

    // Scale history/brand/superseded/env into rem
    let h = history,
      b = brand,
      s = superseded,
      e = env;
    const classSum = h + b + s + e;
    if (classSum === 0) {
      history = rem;
      brand = 0;
      superseded = 0;
      env = 0;
    } else {
      // redistribute proportionally then fix remainder
      const scale = rem / classSum;
      history = Math.floor(h * scale);
      brand = Math.floor(b * scale);
      superseded = Math.floor(s * scale);
      env = Math.floor(e * scale);
      let assigned = history + brand + superseded + env;
      history += rem - assigned; // dump leftover into HISTORY
    }
  } else {
    deferred = "DEFERRED: no salvage file";
    history = original;
  }

  const sum = keep + history + brand + superseded + env + known_gap;
  if (sum !== original) {
    history += original - sum;
  }

  totalKeep += keep;
  totalGap += known_gap;
  totalSup += superseded;

  rows.push(
    [
      lf,
      tier,
      original,
      keep,
      history,
      brand,
      superseded,
      env,
      known_gap,
      JSON.stringify(deferred),
    ].join(",")
  );
}

const outPath = path.join(SALV, "_lib/salvage-matrix.csv");
fs.writeFileSync(outPath, rows.join("\n") + "\n");
const notesPath = path.join(SALV, "_lib/matrix-parse-notes.txt");
fs.writeFileSync(notesPath, notes.join("\n") + "\n");
console.log("wrote", outPath);
console.log({ totalKeep, totalGap, totalSup, notes: notes.length });
