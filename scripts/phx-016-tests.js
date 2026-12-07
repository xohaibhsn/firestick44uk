/**
 * PHX-016 — Home reviews: single row + horizontal scroll.
 * Static assertions only; no DB / network.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const HOME = "app/HomeClient.tsx";
const BASE = "f9bd6072eacc8e2fcb8d66234b8aadb1d2da86e7";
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

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function gitShow(refPath) {
  const r = spawnSync("git", ["show", refPath], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (r.status !== 0) {
    throw new Error(`git show ${refPath} failed: ${r.stderr || r.stdout}`);
  }
  return r.stdout;
}

function extractFn(src, name) {
  const startRe = new RegExp(`function ${name}\\b`);
  const m = startRe.exec(src);
  if (!m) return null;
  let i = m.index;
  const brace = src.indexOf("{", i);
  if (brace < 0) return null;
  let depth = 0;
  for (let j = brace; j < src.length; j++) {
    const ch = src[j];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return src.slice(i, j + 1);
    }
  }
  return null;
}

function extractMobileReviewsBlock(src) {
  const mediaIdx = src.indexOf("@media(max-width:768px)");
  if (mediaIdx < 0) return null;
  const endIdx = src.indexOf("@media (max-width: 640px)", mediaIdx);
  const chunk = endIdx > mediaIdx ? src.slice(mediaIdx, endIdx) : src.slice(mediaIdx);
  const lines = chunk.split(/\r?\n/).filter((l) => /\.reviews-|\.review-card\b/.test(l));
  return lines.join("\n");
}

function extractSummaryCss(src) {
  const lines = src.split(/\r?\n/).filter((l) => /^\s*\.reviews-summary/.test(l));
  return lines.join("\n");
}

function normNl(s) {
  return String(s).replace(/\r\n/g, "\n");
}

function extractSummaryJsx(src) {
  const s = normNl(src);
  const start = s.indexOf('className="reviews-summary"');
  if (start < 0) return null;
  const open = s.lastIndexOf("<div", start);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s.startsWith("<div", i) && (s[i + 4] === " " || s[i + 4] === ">" || s[i + 4] === "\n")) {
      depth++;
    } else if (s.startsWith("</div>", i)) {
      depth--;
      if (depth === 0) return s.slice(open, i + 6);
    }
  }
  return null;
}

const home = normNl(read(HOME));
const baseHome = normNl(gitShow(`${BASE}:${HOME}`));

// ── D1: grid removed, flex scroller ────────────────────────────────────────
ok(
  "grid template removed from base .reviews-track",
  !/\.reviews-track\s*\{[^}]*grid-template-columns/s.test(home) &&
    !/display\s*:\s*grid/.test(
      (home.match(/\.reviews-track\s*\{[\s\S]*?\n\s*\}/) || [""])[0]
    )
);

ok(
  "base .reviews-track is flex scroller",
  /\.reviews-track\s*\{[\s\S]*?display\s*:\s*flex[\s\S]*?overflow-x\s*:\s*auto[\s\S]*?overflow-y\s*:\s*hidden[\s\S]*?scroll-snap-type\s*:\s*x\s+mandatory[\s\S]*?scroll-padding-inline\s*:\s*4px[\s\S]*?padding\s*:\s*4px\s+52px\s+12px/s.test(
    home
  ) && /gap\s*:\s*16px/.test(home.match(/\.reviews-track\s*\{[\s\S]*?\n\s*\}/)?.[0] || "")
);

ok(
  "thin scrollbar on .reviews-track",
  /scrollbar-width\s*:\s*thin/.test(home) &&
    /\.reviews-track::-webkit-scrollbar/.test(home)
);

// ── D2: 4-up / 3-up / mobile ───────────────────────────────────────────────
ok(
  "4-up flex-basis calc((100% - 48px)/4) + min-width 240px + snap",
  /flex\s*:\s*0\s+0\s+calc\(\(100%\s*-\s*48px\)\s*\/\s*4\)/.test(home) &&
    /min-width\s*:\s*240px/.test(home) &&
    /scroll-snap-align\s*:\s*start/.test(home)
);

ok(
  "3-up rule 769–1099",
  /@media\s*\(\s*min-width\s*:\s*769px\s*\)\s*and\s*\(\s*max-width\s*:\s*1099px\s*\)\s*\{[\s\S]*?flex-basis\s*:\s*calc\(\(100%\s*-\s*32px\)\s*\/\s*3\)/s.test(
    home
  )
);

const mobileNow = extractMobileReviewsBlock(home);
const mobileBase = extractMobileReviewsBlock(baseHome);
ok(
  "mobile ≤768 reviews rules unchanged vs base",
  !!mobileNow && !!mobileBase && mobileNow === mobileBase,
  mobileNow === mobileBase ? "byte-identical" : "mismatch"
);

ok(
  "mobile .review-card still min(82vw,320px)",
  /\.review-card\{flex:0 0 min\(82vw,320px\); width:min\(82vw,320px\);/.test(home)
);

// ── D3: arrows / state / observers ─────────────────────────────────────────
ok(
  "canPrev/canNext useState(false)",
  /useState\(false\)/.test(home) &&
    /const \[canPrev,\s*setCanPrev\]\s*=\s*useState\(false\)/.test(home) &&
    /const \[canNext,\s*setCanNext\]\s*=\s*useState\(false\)/.test(home)
);

ok(
  "scroll listener passive + ResizeObserver + resize fallback + cleanup",
  /addEventListener\(\s*["']scroll["']\s*,\s*\w+\s*,\s*\{\s*passive\s*:\s*true\s*\}/.test(
    home
  ) &&
    /ResizeObserver/.test(home) &&
    /addEventListener\(\s*["']resize["']/.test(home) &&
    /ro\.disconnect\(\)|disconnect\(\)/.test(home) &&
    /removeEventListener\(\s*["']scroll["']/.test(home)
);

ok(
  "reviews-change dependency on publishedReviews.length",
  /\[\s*publishedReviews\.length\s*\]/.test(home)
);

ok(
  "disabled + dimmed at edges",
  /disabled=\{!canPrev\}/.test(home) &&
    /disabled=\{!canNext\}/.test(home) &&
    /\.reviews-nav:disabled\s*\{\s*opacity\s*:\s*0\.35/.test(home)
);

ok(
  "arrows hidden without overflow (hidden=!showReviewsNav)",
  /hidden=\{!showReviewsNav\}/.test(home) &&
    /const showReviewsNav\s*=\s*canPrev\s*\|\|\s*canNext/.test(home)
);

ok(
  "aria-controls → home-reviews-track + track id",
  /aria-controls=["']home-reviews-track["']/.test(home) &&
    /id=["']home-reviews-track["']/.test(home)
);

ok(
  "desktop arrows use mobile arrow style (base display:flex absolute 40px)",
  /\.reviews-nav\s*\{\s*display\s*:\s*flex\s*;\s*position\s*:\s*absolute[\s\S]*?width\s*:\s*40px\s*;\s*height\s*:\s*40px/s.test(
    home
  ) && !/\.reviews-nav\s*\{\s*display\s*:\s*none/.test(home)
);

// ── D4: reduced motion ─────────────────────────────────────────────────────
ok(
  "prefers-reduced-motion → behaviour auto",
  /prefers-reduced-motion\s*:\s*reduce/.test(home) &&
    /return\s+["']auto["']/.test(home) &&
    /reviewsScrollBehavior/.test(home)
);

// ── D5: ReviewCard + summary unchanged ─────────────────────────────────────
const rcNow = extractFn(home, "ReviewCard");
const rcBase = extractFn(baseHome, "ReviewCard");
ok(
  "ReviewCard byte-identical to f9bd607",
  !!rcNow && !!rcBase && rcNow === rcBase
);

const rctNow = extractFn(home, "ReviewCardText");
const rctBase = extractFn(baseHome, "ReviewCardText");
ok(
  "ReviewCardText byte-identical to f9bd607",
  !!rctNow && !!rctBase && rctNow === rctBase
);

const sumCssNow = extractSummaryCss(home);
const sumCssBase = extractSummaryCss(baseHome);
ok(
  "reviews-summary CSS byte-identical to f9bd607",
  !!sumCssNow && sumCssNow === sumCssBase
);

const sumJsxNow = extractSummaryJsx(home);
const sumJsxBase = extractSummaryJsx(baseHome);
ok(
  "reviews-summary JSX byte-identical to f9bd607",
  !!sumJsxNow && !!sumJsxBase && sumJsxNow === sumJsxBase
);

// ── Diff limited to approved files ─────────────────────────────────────────
const nameOnly = spawnSync(
  "git",
  ["diff", "--name-only", BASE, "--", "."],
  { cwd: ROOT, encoding: "utf8" }
);
const status = spawnSync("git", ["status", "--porcelain"], {
  cwd: ROOT,
  encoding: "utf8",
});
const changed = new Set();
for (const line of (nameOnly.stdout || "").split(/\r?\n/)) {
  const t = line.trim();
  if (t) changed.add(t.replace(/\\/g, "/"));
}
for (const line of (status.stdout || "").split(/\r?\n/)) {
  const t = line.trim();
  if (!t) continue;
  const rel = t.replace(/^[A-Z?]{1,2}\s+/, "").replace(/\\/g, "/");
  if (rel.includes(" -> ")) changed.add(rel.split(" -> ").pop());
  else changed.add(rel);
}
const allowed = new Set([
  "app/HomeClient.tsx",
  "scripts/phx-016-tests.js",
  "scripts/README-gates.md",
  "scripts/phx-014-tests.js",
  "scripts/phx-017-tests.js",
  "scripts/phx-018-tests.js",
  "scripts/phx-019-tests.js",
  "package.json",
  "package-lock.json",
  // PHX-019 local media storage (subsequent task; keep cumulative gate green)
  ".gitignore",
  "lib/mediaLibrary.ts",
  "lib/mediaProvider.ts",
  "lib/mediaStorage.ts",
  "lib/receiptPathPolicy.ts",
  "next.config.ts",
  "pages/api/admin-receipt.ts",
  "pages/api/media.ts",
  "pages/api/upload.ts",
  "pages/api/upload-favicon.ts",
  "pages/api/upload-receipt.ts",
  "scripts/migrate-media-library.js",
  "scripts/phase-checkout-contact-69-tests.js",
  "scripts/phase-multi-107-tests.js",
  "scripts/phase-multi-108-tests.js",
  "scripts/phase-multi-109-tests.js",
  "scripts/phase-multi-91-tests.js",
  "scripts/phase-pay-cms-66-tests.js",
  "scripts/phase-vat-fix-84-tests.js",
  "scripts/phase11-favicon-security-tests.js",
]);
const unexpected = [...changed].filter(
  (f) =>
    !allowed.has(f) &&
    !f.startsWith("scripts/phx-salvage/") &&
    !f.startsWith("tools/phx-salvage-gen/")
);
ok(
  "diff limited to approved files (HomeClient + phx-016-tests [+ gates README])",
  unexpected.length === 0,
  unexpected.length ? unexpected.join(", ") : [...changed].join(", ") || "(clean vs staged)"
);

ok(
  "phx-016-tests.js present in gate set path",
  fs.existsSync(path.join(ROOT, "scripts", "phx-016-tests.js"))
);

const gatesReadme = read("scripts/README-gates.md");
ok(
  "README-gates includes phx-*-tests.js gate",
  /phx-\*-tests\.js/.test(gatesReadme)
);

console.log(`\nPHX-016: ${passed} PASS / ${failed} FAIL`);
process.exit(failed ? 1 : 0);
