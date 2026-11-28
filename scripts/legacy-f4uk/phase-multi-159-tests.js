/**
 * F4UK-MULTI-159 — speed fix 1 (source assertions; no network).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const BASE = "90766f043dacd2126ab1adf33062496fc3084baf";

let passed = 0;
let failed = 0;

function ok(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`PASS  ${name}${detail ? " — " + detail : ""}`);
  } else {
    failed++;
    console.log(`FAIL  ${name}${detail ? " — " + detail : ""}`);
  }
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function gitShow(sha, rel) {
  const r = spawnSync("git", ["show", `${sha}:${rel}`], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
  return r.status === 0 ? r.stdout : "";
}

function extractTKeys(src) {
  const keys = [];
  const re = /\bt\(\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(src))) keys.push(m[1]);
  return keys.sort();
}

function extractHrefs(src) {
  const keys = [];
  const re = /\bhref\s*=\s*(?:\{([^}]*)\}|"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(src))) {
    keys.push((m[1] || m[2] || m[3] || "").replace(/\s+/g, " ").trim());
  }
  return keys.sort();
}

function sameMultiset(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Load cloudinaryDelivery.ts by stripping types (same approach as older suites). */
function loadCloudinary() {
  const src = read("lib/cloudinaryDelivery.ts");
  const js = src
    .replace(/^export type[\s\S]*?;\s*$/gm, "")
    .replace(/: CloudinaryDeliveryOpts\b/g, "")
    .replace(/: string\b/g, "")
    .replace(/: number\b/g, "")
    .replace(/: boolean\b/g, "")
    .replace(/\|\s*null\s*\|\s*undefined/g, "")
    .replace(/\s+as const/g, "")
    .replace(/export /g, "")
    .replace(/crop\?:\s*"limit"\s*\|\s*"fill"\s*\|\s*"fit";?/g, "")
    .replace(/quality\?:\s*string;?/g, "")
    .replace(/format\?:\s*string;?/g, "")
    .replace(/\/\*\*[\s\S]*?\*\//g, (m) =>
      m.includes("Max width") || m.includes("Optional height") || m.includes("Cloudinary crop")
        ? ""
        : m
    );
  // Simpler: extract function bodies via regex from source and eval helpers
  const sandbox = { module: { exports: {} }, exports: {} };
  // Convert TS export const/function to CJS by wrapping
  let body = src
    .replace(/export type CloudinaryDeliveryOpts = \{[\s\S]*?\};/m, "")
    .replace(/export /g, "")
    .replace(/ as const/g, "")
    .replace(/: CloudinaryDeliveryOpts = \{\}/g, " = {}")
    .replace(/: string \| null \| undefined/g, "")
    .replace(/: string/g, "")
    .replace(/: number/g, "")
    .replace(/\?: "limit" \| "fill" \| "fit"/g, "")
    .replace(/\?: string/g, "")
    .replace(/crop\?:/g, "crop:")
    .replace(/quality\?:/g, "quality:")
    .replace(/format\?:/g, "format:")
    .replace(/width\?:/g, "width:")
    .replace(/height\?:/g, "height:");
  // Remove remaining TS-only optional type markers in opts type if any left
  body = body.replace(/\/\*\* Max width[\s\S]*?\*\//g, "");
  const wrapped =
    body +
    `\nmodule.exports = { cloudinaryDeliveryUrl, heroSlideSrc, heroSlideSrcSet, HERO_SRCSET_WIDTHS, HERO_SIZES, productCardSrc, productCardSrcSet, CARD_SRCSET_WIDTHS, CARD_IMAGE_SIZES, pdpImageSrcSet, PDP_SRCSET_WIDTHS, PDP_IMAGE_SIZES, logoSrc };\n`;
  try {
    vm.runInNewContext(wrapped, sandbox, { filename: "cloudinaryDelivery.js" });
    return sandbox.module.exports;
  } catch (e) {
    // Fallback: regex-extract expected behavior without full eval
    return null;
  }
}

function main() {
  console.log("phase-multi-159-tests");
  console.log(`BASE=${BASE}`);

  const cld = read("lib/cloudinaryDelivery.ts");
  const cldBase = gitShow(BASE, "lib/cloudinaryDelivery.ts");

  // Existing exports byte-identical to BASE (extract each function/const block)
  function extractExport(src, name) {
    const reFn = new RegExp(
      `export function ${name}\\([\\s\\S]*?\\n\\}`,
      "m"
    );
    const reConst = new RegExp(
      `export const ${name}\\s*=\\s*[^;]+;`,
      "m"
    );
    const m = src.match(reFn) || src.match(reConst);
    return m ? m[0] : null;
  }
  for (const name of [
    "heroSlideSrc",
    "heroSlideSrcSet",
    "productCardSrc",
    "logoSrc",
  ]) {
    const a = extractExport(cld, name);
    const b = extractExport(cldBase, name);
    ok(`cld_${name}_byte_identical`, !!a && a === b, a === b ? "ok" : "mismatch");
  }
  for (const name of ["HERO_SRCSET_WIDTHS", "HERO_SIZES"]) {
    const a = extractExport(cld, name);
    const b = extractExport(cldBase, name);
    ok(`cld_${name}_byte_identical`, !!a && a === b);
  }

  ok(
    "cld_pdp_widths",
    /export const PDP_SRCSET_WIDTHS = \[400, 600, 800, 1200\] as const;/.test(cld)
  );
  ok(
    "cld_card_widths",
    /export const CARD_SRCSET_WIDTHS = \[300, 450, 600\] as const;/.test(cld)
  );
  ok("cld_pdpImageSrcSet_fn", /export function pdpImageSrcSet\(src: string\): string/.test(cld));
  ok(
    "cld_productCardSrcSet_fn",
    /export function productCardSrcSet\(src: string\): string/.test(cld)
  );
  ok(
    "cld_pdp_sizes_measured",
    /export const PDP_IMAGE_SIZES[\s\S]*?458px/.test(cld)
  );
  ok(
    "cld_card_sizes_measured",
    /export const CARD_IMAGE_SIZES = "\(max-width: 768px\) 45vw, 277px";/.test(cld)
  );

  const mod = loadCloudinary();
  const sample =
    "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg";
  const non = "https://example.com/x.png";
  if (mod && typeof mod.pdpImageSrcSet === "function") {
    const pdp = mod.pdpImageSrcSet(sample);
    ok(
      "pdpImageSrcSet_widths",
      /w_400/.test(pdp) &&
        /w_600/.test(pdp) &&
        /w_800/.test(pdp) &&
        /w_1200/.test(pdp) &&
        /400w/.test(pdp) &&
        /1200w/.test(pdp)
    );
    ok("pdpImageSrcSet_non_cld", mod.pdpImageSrcSet(non) === "");
    const card = mod.productCardSrcSet(sample);
    ok(
      "productCardSrcSet_widths",
      /w_300/.test(card) && /w_450/.test(card) && /w_600/.test(card)
    );
    ok("productCardSrcSet_non_cld", mod.productCardSrcSet(non) === "");
    ok(
      "logoSrc_non_cld_unchanged",
      mod.logoSrc(non) === non && mod.cloudinaryDeliveryUrl(non) === non
    );
  } else {
    // Regex fallback if vm load fails
    ok(
      "pdpImageSrcSet_widths",
      /PDP_SRCSET_WIDTHS\.map[\s\S]*?cloudinaryDeliveryUrl\(raw, \{ width: w \}\)/.test(
        cld
      )
    );
    ok(
      "pdpImageSrcSet_non_cld",
      /function pdpImageSrcSet[\s\S]*?CLOUDINARY_UPLOAD\.test\(raw\)\) return "";/.test(
        cld
      )
    );
    ok(
      "productCardSrcSet_widths",
      /CARD_SRCSET_WIDTHS\.map[\s\S]*?cloudinaryDeliveryUrl\(raw, \{ width: w \}\)/.test(
        cld
      )
    );
    ok(
      "productCardSrcSet_non_cld",
      /function productCardSrcSet[\s\S]*?CLOUDINARY_UPLOAD\.test\(raw\)\) return "";/.test(
        cld
      )
    );
    ok(
      "logoSrc_non_cld_unchanged",
      /if \(!m\) return raw;/.test(cld)
    );
  }

  // PDP
  const pdp = read("app/products/[slug]/ProductDetail.tsx");
  ok(
    "pdp_src_unchanged",
    /src=\{displayProduct\.image\}/.test(pdp) &&
      !/src=\{pdpImageSrcSet/.test(pdp) &&
      !/src=\{cloudinaryDeliveryUrl\(displayProduct\.image/.test(pdp)
  );
  ok("pdp_loading_eager", /loading="eager"/.test(pdp));
  ok(
    "pdp_srcSet_sizes_priority",
    /srcSet=\{pdpImageSrcSet\(displayProduct\.image\) \|\| undefined\}/.test(pdp) &&
      /sizes=\{PDP_IMAGE_SIZES\}/.test(pdp) &&
      /fetchPriority="high"/.test(pdp) &&
      /decoding="async"/.test(pdp) &&
      /width=\{800\}/.test(pdp) &&
      /height=\{800\}/.test(pdp)
  );
  const pdpBase = gitShow(BASE, "app/products/[slug]/ProductDetail.tsx");
  const altBase = (pdpBase.match(
    /<img src=\{displayProduct\.image\} alt=\{displayProduct\.name\}/
  ) || [])[0];
  ok(
    "pdp_alt_unchanged",
    /alt=\{displayProduct\.name\}/.test(pdp) && !!altBase
  );

  // Cards
  const home = read("app/HomeClient.tsx");
  const products = read("app/products/ProductsClient.tsx");
  for (const [label, src] of [
    ["HomeClient", home],
    ["ProductsClient", products],
  ]) {
    ok(
      `card_src_${label}`,
      /src=\{productCardSrc\(p\.image\)\}/.test(src)
    );
    ok(
      `card_srcSet_${label}`,
      /srcSet=\{productCardSrcSet\(p\.image\) \|\| undefined\}/.test(src) &&
        /sizes=\{CARD_IMAGE_SIZES\}/.test(src)
    );
  }

  // Blog featured
  const blog = read("app/blog/BlogClient.tsx");
  const blogBase = gitShow(BASE, "app/blog/BlogClient.tsx");
  const featuredBlock = blog.match(
    /featuredPost\.featured_image[\s\S]*?<img[\s\S]*?\/>/
  );
  ok(
    "blog_featured_eager_high",
    !!featuredBlock &&
      /loading="eager"/.test(featuredBlock[0]) &&
      /fetchPriority="high"/.test(featuredBlock[0]) &&
      /decoding="async"/.test(featuredBlock[0])
  );
  const lazyNow = (blog.match(/loading="lazy"/g) || []).length;
  const lazyBase = (blogBase.match(/loading="lazy"/g) || []).length;
  ok(
    "blog_other_imgs_still_lazy",
    lazyNow === lazyBase - 1,
    `now=${lazyNow} base=${lazyBase}`
  );
  ok(
    "blog_mobile_cls_css",
    /\/\* F4UK-MULTI-159: lock featured image box to measured final mobile size \(CLS\) \*\//.test(
      blog
    ) &&
      /\.featured-image\{height:189px;min-height:189px;overflow:hidden;\}/.test(
        blog
      ) &&
      /a\.featured-image-link\{height:189px;min-height:189px;\}/.test(blog)
  );

  // Navbar
  const nav = read("components/Navbar.tsx");
  const navBase = gitShow(BASE, "components/Navbar.tsx");
  ok("navbar_logoSrc", /src=\{logoSrc\(logo\)\}/.test(nav));
  ok(
    "navbar_dims_alt_unchanged",
    /width=\{180\}/.test(nav) &&
      /height=\{36\}/.test(nav) &&
      /alt=\{labels\.alt\}/.test(nav) &&
      /height: 36/.test(nav)
  );
  ok(
    "navbar_import_logoSrc",
    /import \{ logoSrc \} from "@\/lib\/cloudinaryDelivery";/.test(nav)
  );

  // No t()/href change in approved app files vs BASE
  const appFiles = [
    "app/products/[slug]/ProductDetail.tsx",
    "app/HomeClient.tsx",
    "app/products/ProductsClient.tsx",
    "app/blog/BlogClient.tsx",
    "components/Navbar.tsx",
  ];
  for (const rel of appFiles) {
    const now = read(rel);
    const was = gitShow(BASE, rel);
    ok(
      `tkeys_${path.basename(rel)}`,
      sameMultiset(extractTKeys(now), extractTKeys(was))
    );
    ok(
      `hrefs_${path.basename(rel)}`,
      sameMultiset(extractHrefs(now), extractHrefs(was))
    );
  }

  // Scope guard
  const allowed = new Set([
    "lib/cloudinaryDelivery.ts",
    "app/products/[slug]/ProductDetail.tsx",
    "app/HomeClient.tsx",
    "app/products/ProductsClient.tsx",
    "app/blog/BlogClient.tsx",
    "components/Navbar.tsx",
    "scripts/phase-multi-159-tests.js",
    // F4UK-MULTI-160: speed fix 2
    "components/TrackingConsent.tsx",
    "app/layout.tsx",
    "app/faq/FAQClient.tsx",
    "app/contact/page.tsx",
    "app/about/page.tsx",
    "app/blog/[slug]/BlogPostClient.tsx",
    "app/order-tracking/page.tsx",
    "app/cart/page.tsx",
    "app/terms/TermsClient.tsx",
    "app/privacy-policy/PrivacyPolicyClient.tsx",
    "app/refund-policy/RefundPolicyClient.tsx",
    "scripts/phase-multi-160-tests.js",
  ]);
  // old-suite allowlist/strip plumbing may also appear
  const phaseTestRe = /^scripts\/phase-[a-z0-9-]+-tests\.js$/;

  const names = new Set();
  for (const args of [
    ["diff", "--name-only", `${BASE}..HEAD`],
    ["diff", "--name-only"],
    ["diff", "--name-only", "--cached"],
    ["ls-files", "--others", "--exclude-standard"],
  ]) {
    const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
    for (const n of (r.stdout || "")
      .split(/\r?\n/)
      .map((s) => s.trim().replace(/\\/g, "/"))
      .filter(Boolean))
      names.add(n);
  }
  const bad = [...names].filter((n) => !allowed.has(n) && !phaseTestRe.test(n));
  ok("scope_guard", bad.length === 0, bad.join(",") || "ok");

  console.log(`\nMULTI-159 results: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main();
