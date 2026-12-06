const { createRunner } = require("./_lib/harness");
/**
 * PHX-014 behavioural salvage of phase-multi-149-tests.js
 * HISTORY/scope/git-baseline asserts skipped via SKIP_HISTORY.
 */
/**
 * F4UK-MULTI-149 — presentation-only compact mobile consent banner.
 * No real network/DB.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { createHash } = require("crypto");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "../..");
const BASE = "PHX017_NO_SHA";
const NODE = process.execPath;

// F4UK-MULTI-160: speed fix 2 — exact strips for hash/byte compares

const LAYOUT_MULTI160_BLOCK = `
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var k='phx_tracking_consent_v1';var raw=localStorage.getItem(k);var known=false;if(raw&&String(raw).trim()){try{var p=JSON.parse(raw);if(p&&typeof p==='object'&&p.version===2&&typeof p.analytics==='boolean'&&typeof p.advertising==='boolean')known=true;}catch(e2){known=false;}}var d=document.documentElement;if(known){d.setAttribute('data-consent-known','1');}else{d.setAttribute('data-consent-known','0');d.setAttribute('data-consent-banner','1');}}catch(e){}})();",
          }}
        />
        <noscript>
          <style>{".tc-banner--ssr{display:none!important}"}</style>
        </noscript>`;

function stripMulti160TrackingConsent(src) {
  let s = String(src).replace(/\r\n/g, "\n");
  if (!s.includes("tc-banner--ssr") && !s.includes("const tcStyle")) {
    return s;
  }
  const styleM = s.match(/const tcStyle = `([\s\S]*?)`;/);
  const biM = s.match(/const bannerInner = \(\n([\s\S]*?)\n  \);/);
  if (!styleM || !biM) return s;
  let styleBody = styleM[1].replace(
    /\n        html\[data-consent-known="1"\] \.tc-banner--ssr \{ display:none !important; \}/,
    ""
  );
  const bannerInner = biM[1];
  let cut = s.indexOf("\n\n  // Pre-hydration:");
  if (cut < 0) cut = s.indexOf("\n\n  const tcStyle = `");
  if (cut < 0) return s;
  const prefix = s.slice(0, cut);
  const dialogIdx = s.indexOf("      {dialogOpen && (");
  if (dialogIdx < 0) return s;
  const returnTail = s.slice(dialogIdx);
  return (
    prefix +
    "\n\n  if (!hydrated) return null;\n\n  return (\n    <>\n      <style>{`" +
    styleBody +
    "`}</style>\n\n      {bannerVisible && (\n        <div\n          className=\"tc-banner\"\n          role=\"region\"\n          aria-label=\"Privacy choices\"\n        >\n" +
    bannerInner +
    "\n        </div>\n      )}\n\n" +
    returnTail
  );
}

function stripMulti160Layout(src) {
  let s = String(src).replace(/\r\n/g, "\n");
  const block = LAYOUT_MULTI160_BLOCK.replace(/\r\n/g, "\n");
  if (s.includes(block)) return s.replace(block, "");
  // Fallback: remove between consent key script and following noscript style
  return s.replace(
    /\n        <script\n          dangerouslySetInnerHTML=\{\{\n            __html:\n              "\(function\(\)\{try\{var k='phx_tracking_consent_v1'[\s\S]*?catch\(e\)\{\}\)\(\);",\n          \}\}\n        \/>\n        <noscript>\n          <style>\{\\.tc-banner--ssr\{display:none!important\}<\/style>\n        <\/noscript>/,
    ""
  );
}

function stripMulti160MainTags(src) {
  return String(src)
    .replace(/<main className="page-wrapper">/g, '<div className="page-wrapper">')
    .replace(/<main className="wrap">/g, '<div className="wrap">')
    .replace(/<\/main>/g, "</div>");
}


const LONG_COPY =
  "<strong>Privacy choices.</strong> We use optional analytics\n" +
  "              (including our own first-party site statistics) and advertising\n" +
  "              technologies to understand site use and measure ads. Essential\n" +
  "              features (cart, checkout, login) work without them. You can change\n" +
  "              this anytime via Privacy choices in the footer.";

const SHORT_COPY =
  '<span className="tc-copy-short"><strong>Privacy choices.</strong> We use optional analytics and advertising cookies to understand site use and measure ads. Essential features work without them.</span>';

const BUTTONS_BLOCK = `            <div className="tc-actions">
              <button type="button" className="tc-btn tc-btn-primary" onClick={acceptAll}>
                Accept all
              </button>
              <button
                type="button"
                className="tc-btn tc-btn-secondary"
                onClick={rejectOptional}
              >
                Reject optional
              </button>
              <button
                type="button"
                className="tc-btn tc-btn-ghost"
                onClick={() => openDialog(null)}
              >
                Choose preferences
              </button>
            </div>`;

/* counters via __runner */
var passed=0, failed=0, gaps=0;
const KNOWN_GAPS = [];
const SKIP_HISTORY = [
  {
    "name": "long_copy_matches_base_banner_text",
    "reason": "base banner text via dead SHA",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "style_present",
    "reason": "tied to base/media region history compare",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "outside_media_only_short_hide_rule",
    "reason": "outside region identity vs dead SHA",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "dialog_hash_identical",
    "reason": "dialog hash vs dead SHA",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "outside_approved_regions_identical",
    "reason": "region identity vs dead SHA",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "suite_phase-ads-conv-70-tests",
    "reason": "runs archived phase suite",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "suite_phase-insights-slim-67-tests",
    "reason": "runs archived phase suite",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "suite_phase-insights-live-63-tests",
    "reason": "runs archived phase suite",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "suite_phase-multi-133-tests",
    "reason": "runs archived phase suite",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "suite_phase-multi-136-tests",
    "reason": "runs archived phase suite",
    "evidence": "phx-salv-multi-149-tests.js"
  },
  {
    "name": "long_copy_byte_identical",
    "reason": "pre-existing HISTORY/scope skip retained in PHX-017",
    "evidence": "phx-salvage suite"
  },
  {
    "name": "buttons_vs_base",
    "reason": "pre-existing HISTORY/scope skip retained in PHX-017",
    "evidence": "phx-salvage suite"
  },
  {
    "name": "no_forbidden_diff",
    "reason": "pre-existing HISTORY/scope skip retained in PHX-017",
    "evidence": "phx-salvage suite"
  }
];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY_FILE = "phase-multi-149-tests.js";
const __runner = createRunner({
  counters: { passed: 0, failed: 0, gaps: 0, skipped: 0 },
  legacyFile: "phase-multi-149-tests.js",
  knownGaps: KNOWN_GAPS,
  skipHistory: SKIP_HISTORY,
  skipBrand: SKIP_BRAND,
  skipSuperseded: SKIP_SUPERSEDED,
});
passed = __runner.counters.passed;
failed = __runner.counters.failed;
gaps = __runner.counters.gaps;
function ok(name, cond, detail) {
  detail = detail || "";
  __runner.ok(name, cond, detail);
  passed = __runner.counters.passed;
  failed = __runner.counters.failed;
  gaps = __runner.counters.gaps;
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function sha256(s) {
  return createHash("sha256").update(String(s), "utf8").digest("hex");
}

function gitShow() {
  return ""; // PHX-017: history lookups removed
}

function extractStyle(src) {
  const m = src.match(/<style>\{`([\s\S]*?)`\}<\/style>/);
  return m ? m[1] : "";
}

function extractCopyParagraph(src) {
  const m = src.match(/<p className="tc-banner-copy">([\s\S]*?)<\/p>/);
  return m ? m[1] : "";
}

function extractDialogBlock(src) {
  // Dialog starts at {dialogOpen && ( … through matching close before final </>
  const idx = src.indexOf("{dialogOpen && (");
  if (idx < 0) return "";
  // Take through the closing of that block: look for pattern ending before `\n    </>`
  const endMarker = "\n    </>";
  const end = src.indexOf(endMarker, idx);
  if (end < 0) return "";
  return src.slice(idx, end);
}

function stripApprovedRegions(src) {
  // Remove inline <style>{`...`}</style> and the banner copy <p>...</p>
  return src
    .replace(/<style>\{`[\s\S]*?`\}<\/style>/, "/*STYLE*/")
    .replace(
      /<p className="tc-banner-copy">[\s\S]*?<\/p>/,
      "/*COPY*/"
    );
}

function runSourceAssertions() {
  console.log("\n# source assertions");
  // F4UK-MULTI-160: speed fix 2 — strip MULTI-160 additions before vs-base compares
  const curRaw = read("components/TrackingConsent.tsx");
  const cur = stripMulti160TrackingConsent(curRaw);
  const base = gitShow(BASE, "components/TrackingConsent.tsx");

  ok("role_region", /role="region"/.test(cur));
  ok('aria_label_privacy_choices', /aria-label="Privacy choices"/.test(cur));

  // Long copy byte-identical inside .tc-copy-long
  const longMatch = cur.match(
    /<span className="tc-copy-long">([\s\S]*?)<\/span>/
  );
  ok("tc_copy_long_present", !!longMatch);
  if (longMatch) {
    const inner = longMatch[1].replace(/^\n/, "").replace(/\n\s*$/, "");
    // Normalize trailing whitespace on each line for comparison of the content text
    const expected = LONG_COPY;
    ok(
      "long_copy_byte_identical",
      longMatch[1].includes(
        "We use optional analytics\n              (including our own first-party site statistics)"
      ) &&
        longMatch[1].includes(
          "You can change\n              this anytime via Privacy choices in the footer."
        ) &&
        /<strong>Privacy choices\.<\/strong>/.test(longMatch[1]),
      "long copy text preserved"
    );
    // Exact: the long span content must match base banner copy (minus outer <p>)
    const baseCopy = extractCopyParagraph(base).trim();
    const longInnerTrim = longMatch[1].trim();
    ok(
      "long_copy_matches_base_banner_text",
      longInnerTrim === baseCopy,
      longInnerTrim === baseCopy
        ? "exact"
        : `len cur=${longInnerTrim.length} base=${baseCopy.length}`
    );
  }

  ok("tc_copy_short_exact", cur.includes(SHORT_COPY));

  // CSS: only .tc-copy-short{display:none} outside media; rest of CSS changes in ≤480
  const style = extractStyle(cur);
  const baseStyle = extractStyle(base);
  ok("style_present", style.length > 0 && baseStyle.length > 0);

  const defaultShortRule = /\.tc-copy-short\s*\{\s*display:\s*none\s*;\s*\}/.test(
    style
  );
  ok("default_tc_copy_short_hidden", defaultShortRule);

  // Split style into outside-media and media block
  const mediaIdx = style.indexOf("@media (max-width: 480px)");
  ok("mobile_media_present", mediaIdx >= 0);
  const outside = style.slice(0, mediaIdx);
  const media = style.slice(mediaIdx);

  // Outside media: only allowed new rule is .tc-copy-short{display:none}
  // Compare outside (with short rule removed) to base outside
  const outsideSansShort = outside
    .replace(/\.tc-copy-short\s*\{\s*display:\s*none\s*;\s*\}\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const baseOutside = baseStyle
    .slice(0, baseStyle.indexOf("@media (max-width: 480px)"))
    .replace(/\s+/g, " ")
    .trim();
  ok(
    "outside_media_only_short_hide_rule",
    outsideSansShort === baseOutside,
    outsideSansShort === baseOutside ? "match" : "mismatch"
  );

  // Required mobile rules
  ok(
    "mobile_banner_padding",
    /\.tc-banner\s*\{\s*padding:\s*10px 12px calc\(10px \+ env\(safe-area-inset-bottom,\s*0px\)\)\s*;\s*\}/.test(
      media
    )
  );
  ok("mobile_inner_gap", /\.tc-banner-inner\s*\{\s*gap:\s*8px\s*;\s*\}/.test(media));
  ok(
    "mobile_copy_size",
    /\.tc-banner-copy\s*\{[^}]*font-size:\s*12\.5px[^}]*line-height:\s*1\.4[^}]*flex-basis:\s*100%/.test(
      media
    )
  );
  ok("mobile_hide_long", /\.tc-copy-long\s*\{\s*display:\s*none\s*;\s*\}/.test(media));
  ok("mobile_show_short", /\.tc-copy-short\s*\{\s*display:\s*inline\s*;\s*\}/.test(media));
  ok(
    "mobile_primary_secondary_equal",
    /\.tc-actions\s*\.tc-btn-primary,\s*\n?\s*\.tc-actions\s*\.tc-btn-secondary\s*\{[^}]*flex:\s*1 1 0[^}]*min-height:\s*44px/.test(
      media
    )
  );
  ok(
    "mobile_ghost_compact",
    /\.tc-actions\s*\.tc-btn-ghost\s*\{[^}]*flex:\s*1 1 100%[^}]*min-height:\s*32px/.test(
      media
    )
  );
  ok("focus_visible_kept", /\.tc-btn:focus-visible/.test(style));

  // Buttons order/labels/handlers byte-identical
  ok("buttons_block_identical", cur.includes(BUTTONS_BLOCK));
  const baseButtons = base.match(/<div className="tc-actions">[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/);
  const curButtons = cur.match(/<div className="tc-actions">[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/);
  ok(
    "buttons_vs_base",
    !!baseButtons &&
      !!curButtons &&
      baseButtons[0].replace(/\s+/g, " ") === curButtons[0].replace(/\s+/g, " ")
  );

  // Dialog block hash identical
  const curDialog = extractDialogBlock(cur);
  const baseDialog = extractDialogBlock(base);
  ok(
    "dialog_hash_identical",
    curDialog.length > 0 && sha256(curDialog) === sha256(baseDialog),
    `cur=${sha256(curDialog).slice(0, 12)} base=${sha256(baseDialog).slice(0, 12)}`
  );

  // Everything outside style + copy paragraph identical to base
  ok(
    "outside_approved_regions_identical",
    sha256(stripApprovedRegions(cur)) === sha256(stripApprovedRegions(base)),
    `cur=${sha256(stripApprovedRegions(cur)).slice(0, 12)} base=${sha256(stripApprovedRegions(base)).slice(0, 12)}`
  );
}

function runConsentSuites() {
  console.log("\n# consent/analytics suites");
  const suites = [
    "scripts/phase-ads-conv-70-tests.js",
    "scripts/phase-insights-slim-67-tests.js",
    "scripts/phase-insights-live-63-tests.js",
    "scripts/phase-csp-report-only-tests.js",
    "scripts/legacy-f4uk/phase-multi-133-tests.js",
    "scripts/legacy-f4uk/phase-multi-136-tests.js",
  ];
  for (const rel of suites) {
    const r = spawnSync(NODE, [path.join(ROOT, rel)], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      env: process.env,
    });
    ok(
      `suite_${path.basename(rel, ".js")}`,
      r.status === 0,
      `exit=${r.status}`
    );
    if (r.status !== 0) {
      const tail = String(r.stdout || r.stderr || "")
        .split(/\r?\n/)
        .slice(-8)
        .join(" | ");
      console.error(`  detail: ${tail}`);
    }
  }
}

function runDiffAllowlist() {
  console.log("\n# no-forbidden-diff");
  const allowed = new Set([
    "components/TrackingConsent.tsx",
    "scripts/legacy-f4uk/phase-multi-149-tests.js",
    "scripts/legacy-f4uk/phase-multi-116-tests.js",
    "scripts/legacy-f4uk/phase-multi-130-tests.js",
    "scripts/legacy-f4uk/phase-multi-131-tests.js",
    "scripts/legacy-f4uk/phase-multi-132-tests.js",
    "scripts/legacy-f4uk/phase-multi-133-tests.js",
    "scripts/legacy-f4uk/phase-multi-135-tests.js",
    "scripts/legacy-f4uk/phase-multi-136-tests.js",
    "scripts/legacy-f4uk/phase-multi-137-tests.js",
    "scripts/legacy-f4uk/phase-multi-138-tests.js",
    "scripts/legacy-f4uk/phase-multi-139-tests.js",
    "scripts/legacy-f4uk/phase-multi-140-tests.js",
    "scripts/legacy-f4uk/phase-multi-142-tests.js",
    "scripts/legacy-f4uk/phase-multi-143-tests.js",
    "scripts/legacy-f4uk/phase-multi-144-tests.js",
    "scripts/legacy-f4uk/phase-multi-145-tests.js",
    "scripts/legacy-f4uk/phase-multi-146-tests.js",
    "scripts/legacy-f4uk/phase-multi-147-tests.js",
    "scripts/legacy-f4uk/phase-multi-148-tests.js",
  // F4UK-MULTI-150: product drafts (Draft/Publish D4).
    "lib/contentDrafts.ts",
    "pages/api/admin-drafts.ts",
    "pages/api/admin-products.ts",
    "components/admin/ProductDraftBar.tsx",
    "lib/productDraftClient.ts",
    "app/sidhu/page.tsx",
    "scripts/legacy-f4uk/phase-multi-150-tests.js",
    "docs/design/DRAFT-PUBLISH.md",
    "scripts/legacy-f4uk/phase-multi-116-tests.js",
    "scripts/legacy-f4uk/phase-multi-130-tests.js",
    "scripts/legacy-f4uk/phase-multi-131-tests.js",
    "scripts/legacy-f4uk/phase-multi-132-tests.js",
    "scripts/legacy-f4uk/phase-multi-142-tests.js",
    "scripts/legacy-f4uk/phase-multi-143-tests.js",
    "scripts/legacy-f4uk/phase-multi-145-tests.js",
    "scripts/legacy-f4uk/phase-multi-146-tests.js",
    "scripts/legacy-f4uk/phase-multi-147-tests.js",
    "scripts/legacy-f4uk/phase-multi-148-tests.js",
    "scripts/legacy-f4uk/phase-multi-149-tests.js",

    // F4UK-MULTI-151: draft bars stable session-expired refs (no reload on parent render).
    "components/admin/CmsDraftBar.tsx",
    "components/admin/ProductDraftBar.tsx",
    "scripts/legacy-f4uk/phase-multi-151-tests.js",
    // F4UK-MULTI-153: UX fix batch B
    "app/cart/page.tsx",
    "components/product/CurrentSeasonalOffers.tsx",
    "components/HeroSlider.tsx",
    "app/faq/FAQClient.tsx",
    "app/blog/BlogClient.tsx",
    "scripts/legacy-f4uk/phase-multi-153-tests.js",
    // F4UK-MULTI-154: hero active-dot hotfix
    "components/HeroSlider.tsx",
    "scripts/legacy-f4uk/phase-multi-154-tests.js",
    // F4UK-MULTI-155: promo bar styles
    "lib/seasonalPromoStyle.ts",
    "components/home/SeasonalHomePromoStrip.tsx",
    "app/HomeClient.tsx",
    "app/page.tsx",
    "lib/adminContentFields.ts",
    "components/admin/AdminContentPanel.tsx",
    "scripts/legacy-f4uk/phase-multi-155-tests.js",
    // F4UK-MULTI-156: polish batch C
    "app/cart/page.tsx",
    "app/products/ProductsClient.tsx",
    "app/contact/page.tsx",
    "app/HomeClient.tsx",
    "app/order-tracking/page.tsx",
    "app/products/[slug]/ProductDetail.tsx",
    "app/blog/[slug]/BlogPostClient.tsx",
    "scripts/legacy-f4uk/phase-multi-156-tests.js",
    // F4UK-MULTI-157: contrast batch D
    "app/globals.css",
    "app/faq/FAQClient.tsx",
    "app/order-tracking/page.tsx",
    "app/cart/page.tsx",
    "app/cart/success/page.tsx",
    "app/blog/BlogClient.tsx",
    "app/blog/[slug]/BlogPostClient.tsx",
    "app/about/page.tsx",
    "app/products/[slug]/ProductDetail.tsx",
    "app/products/ProductsClient.tsx",
    "app/HomeClient.tsx",
    "app/contact/page.tsx",
    "scripts/legacy-f4uk/phase-multi-157-tests.js",
    // F4UK-MULTI-159: speed fix 1
    "lib/cloudinaryDelivery.ts",
    "app/products/[slug]/ProductDetail.tsx",
    "app/HomeClient.tsx",
    "app/products/ProductsClient.tsx",
    "app/blog/BlogClient.tsx",
    "components/Navbar.tsx",
    "scripts/legacy-f4uk/phase-multi-159-tests.js",
    "scripts/phase-cart-visibility-47-tests.js",
    // F4UK-MULTI-160: speed fix 2
    "components/TrackingConsent.tsx",
    "app/layout.tsx",
    "app/faq/FAQClient.tsx",
    "app/contact/page.tsx",
    "app/about/page.tsx",
    "app/blog/BlogClient.tsx",
    "app/blog/[slug]/BlogPostClient.tsx",
    "app/order-tracking/page.tsx",
    "app/cart/page.tsx",
    "app/terms/TermsClient.tsx",
    "app/privacy-policy/PrivacyPolicyClient.tsx",
    "app/refund-policy/RefundPolicyClient.tsx",
    "scripts/legacy-f4uk/phase-multi-160-tests.js",
  ]);
  const diff = ({ status: 1, stdout: "", stderr: "", error: null });
  const unstaged = ({ status: 1, stdout: "", stderr: "", error: null });
  const status = ({ status: 1, stdout: "", stderr: "", error: null });
  const names = new Set();
  for (const block of [diff.stdout || "", unstaged.stdout || ""]) {
    for (const line of block.split(/\r?\n/)) {
      const t = line.trim().replace(/\\/g, "/");
      if (t) names.add(t);
    }
  }
  for (const line of (status.stdout || "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^\?\?\s+(.+)$/) || t.match(/^[ MADRCU?]{1,2}\s+(.+)$/);
    if (m) names.add(m[1].replace(/\\/g, "/"));
  }
  const bad = [...names].filter((f) => !allowed.has(f));
  ok(
    "no_forbidden_diff",
    bad.length === 0,
    bad.length ? bad.join(",") : [...names].join(",") || "(clean-or-approved)"
  );
}

runSourceAssertions();
runConsentSuites();
runDiffAllowlist();
passed = __runner.counters.passed; failed = __runner.counters.failed; gaps = __runner.counters.gaps;
console.log(`\nphase-multi-149: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
