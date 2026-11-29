/**
 * Build salvage-matrix.csv from legacy ok() counts + salvage PASS/GAP + heuristics.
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

function classifyName(n, srcContext) {
  if (
    /byte_identical|sha256|sha_hex|allowlist|scope_guard|git_commands|diff_allowlist|no_forbidden|baseline|post_branch_unchanged|non_delete_hash|non_put_hash|_vs_base|range_|HYG_|approved_path|forbidden_diff|sql_body_exact|layout_sha|I_repo_refs|phase_.*_still_passes|suite_phase-|working_tree_approved|phase_tests_exist|src_.*_identical|unchanged_minus|page_diff_|saveProduct_found|base_|ticker_untouched|blog_numstat|product_detail_only_tuck|long_copy_matches|outside_.*identical|dialog_hash|style_present|outside_media|tkeys_|hrefs_|classNames_|layout_only_multi|jsonld_fonts|banner_copy_identical|pre_mobile_byte|faq_base_cat|blog_base_cat|globals_append_only_prefix|price_display_unchanged|subscription_page_unchanged|seo_shell|clarity_c3_scoped|no_seo_nav|existing_phase-home-reviews|paymentMethod_file_byte|navbar_.*baseline|admin_orders_export_byte|dto_.*byte_identical|diff_allowlist|s1_subjects_unchanged|bank_digital_subjects|cod_digital_subjects|seo_home_canonical|seo_pdp_canonical|ids_unchanged|layout_keeps_verification|storage_key_unchanged|git_inventory|rbac_permissions_file_unchanged|seo_nav_layout|original_default_is_bank|original_bank_details|main_navbar_blob|purchase_ads_only|purchase_send_to|purchase_value|ga_purchase|empty_label_no_ads|once_per_order|ga4_first|ads_fires_once|no_double_fire|wa_ads|wa_generate|sidhu_tracking_group|preflight_hard_schema|verify_hard_schema|preflight_no_database|verify_no_database|exports_rollback|saveContent_found|page_diff_cms|phase_multi_142_exit|login_insert_cols|productsClient_diff|admin_fields_rest|admin_fields_key_count|globals_css_untouched|req_star_count_unchanged|validateCheckoutContact_call_count|attr_unchanged|attrs_|tucked_css|transition_css|prefers_reduced|no_display_none_for_sticky|wrong_db_exit|retention_|parse_stamp_with_enc|optout_key_constant|optout_set_only|optout_not_set/.test(
      n
    )
  ) {
    // Many of these are HISTORY; brand/superseded refined below
    if (/firestick|Firestick4|447518|G-055|AW-184|optout_key/.test(n + srcContext)) {
      return "brand";
    }
    return "history";
  }
  if (/firestick4uk|Firestick4UK|firestick_/.test(n)) return "brand";
  return "keep_candidate";
}

const legacyFiles = fs
  .readdirSync(LEGACY)
  .filter((f) => f.endsWith("-tests.js"))
  .sort();

const rows = [];
rows.push(
  "suite,tier,original_count,keep,history,brand,superseded,env,known_gap,deferred_reason"
);

let totalKeep = 0;
let totalSuperseded = 0;
let totalGap = 0;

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

  if (hasSalv) {
    const salvSrc = fs.readFileSync(salvPath, "utf8");
    // Count KNOWN_GAPS array length
    const gm = salvSrc.match(/const KNOWN_GAPS = (\[[\s\S]*?\]);/);
    if (gm) {
      try {
        known_gap = JSON.parse(gm[1].replace(/'/g, '"')).length;
      } catch {
        known_gap = (gm[1].match(/"/g) || []).length / 2;
      }
    }
    // Run once for PASS count
    const r = spawnSync(process.execPath, [salvPath], {
      cwd: REPO,
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
    });
    const out = (r.stdout || "") + (r.stderr || "");
    keep = (out.match(/^PASS /gm) || []).length;
    const gapsRun = (out.match(/^GAP /gm) || []).length;
    if (gapsRun > known_gap) known_gap = gapsRun;

    // Heuristic split of non-keep
    const remainder = Math.max(0, original - keep - known_gap);
    // Estimate HISTORY vs others from name classification
    let h = 0,
      b = 0,
      s = 0,
      e = 0;
    for (const n of oks) {
      const c = classifyName(n, src);
      if (c === "history") h++;
      else if (c === "brand") b++;
    }
    if (/mysql2|createConnection|fetch\(|https\.request/.test(src) && /createConnection|LISTEN|127\.0\.0\.1/.test(src)) {
      e += Math.min(5, remainder);
    }
    // PHX superseded heuristics
    if (/robots\.txt|firestick_tracking|G-055GHH06KD|noindex|MEDIA_FOLDER|number-rewrite|phx-schema|grid-template-columns.*reviews/.test(src)) {
      s += Math.min(3, remainder);
    }
    // Normalize so sum == original
    let assigned = keep + known_gap;
    history = Math.min(h, Math.max(0, original - assigned));
    assigned += history;
    brand = Math.min(b, Math.max(0, original - assigned));
    assigned += brand;
    superseded = Math.min(s, Math.max(0, original - assigned));
    assigned += superseded;
    env = Math.min(e, Math.max(0, original - assigned));
    assigned += env;
    // Dump leftover into history
    if (assigned < original) history += original - assigned;
    if (keep + history + brand + superseded + env + known_gap !== original) {
      history = original - keep - brand - superseded - env - known_gap;
    }
  } else {
    deferred = "DEFERRED: no salvage file / KEEP under threshold or crash-bound HISTORY";
    history = original;
  }

  totalKeep += keep;
  totalSuperseded += superseded;
  totalGap += known_gap;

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
console.log("wrote", outPath);
console.log("total KEEP", totalKeep, "SUPERSEDED", totalSuperseded, "KNOWN_GAP", totalGap);
