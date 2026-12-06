/**
 * PHX-014 salvage of F4UK-MULTI-159 — speed fix 1 (KEEP source/behaviour).
 */
"use strict";

const vm = require("vm");
const { createCounters, makeOk, makeGap, read, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-multi-159-tests.js";
const counters = createCounters();
const ok = makeOk(counters, LEGACY);
const gap = makeGap(counters, LEGACY);
const __runner = createRunner({
  counters,
  legacyFile: LEGACY,
  knownGaps: KNOWN_GAPS,
  skipHistory: SKIP_HISTORY,
  skipBrand: SKIP_BRAND,
  skipSuperseded: SKIP_SUPERSEDED,
});
function runOrGap(name, cond, detail = "") {
  __runner.ok(name, cond, detail);
}

function loadCloudinary() {
  const src = read("lib/cloudinaryDelivery.ts");
  const sandbox = { module: { exports: {} }, exports: {} };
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
  body = body.replace(/\/\*\* Max width[\s\S]*?\*\//g, "");
  const wrapped =
    body +
    `\nmodule.exports = { cloudinaryDeliveryUrl, heroSlideSrc, heroSlideSrcSet, HERO_SRCSET_WIDTHS, HERO_SIZES, productCardSrc, productCardSrcSet, CARD_SRCSET_WIDTHS, CARD_IMAGE_SIZES, pdpImageSrcSet, PDP_SRCSET_WIDTHS, PDP_IMAGE_SIZES, logoSrc };\n`;
  try {
    vm.runInNewContext(wrapped, sandbox, { filename: "cloudinaryDelivery.js" });
    return sandbox.module.exports;
  } catch {
    return null;
  }
}

console.log("phx-salv-multi-159-tests");

const cld = read("lib/cloudinaryDelivery.ts");

runOrGap(
  "cld_pdp_widths",
  /export const PDP_SRCSET_WIDTHS = \[400, 600, 800, 1200\] as const;/.test(cld)
);
runOrGap(
  "cld_card_widths",
  /export const CARD_SRCSET_WIDTHS = \[300, 450, 600\] as const;/.test(cld)
);
runOrGap(
  "cld_pdpImageSrcSet_fn",
  /export function pdpImageSrcSet\(src: string\): string/.test(cld)
);
runOrGap(
  "cld_productCardSrcSet_fn",
  /export function productCardSrcSet\(src: string\): string/.test(cld)
);
runOrGap(
  "cld_pdp_sizes_measured",
  /export const PDP_IMAGE_SIZES[\s\S]*?458px/.test(cld)
);
runOrGap(
  "cld_card_sizes_measured",
  /export const CARD_IMAGE_SIZES = "\(max-width: 768px\) 45vw, 277px";/.test(cld)
);

const mod = loadCloudinary();
const sample =
  "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg";
const non = "https://example.com/x.png";
if (mod && typeof mod.pdpImageSrcSet === "function") {
  const pdpSet = mod.pdpImageSrcSet(sample);
  runOrGap(
    "pdpImageSrcSet_widths",
    /w_400/.test(pdpSet) &&
      /w_600/.test(pdpSet) &&
      /w_800/.test(pdpSet) &&
      /w_1200/.test(pdpSet) &&
      /400w/.test(pdpSet) &&
      /1200w/.test(pdpSet)
  );
  runOrGap("pdpImageSrcSet_non_cld", mod.pdpImageSrcSet(non) === "");
  const card = mod.productCardSrcSet(sample);
  runOrGap(
    "productCardSrcSet_widths",
    /w_300/.test(card) && /w_450/.test(card) && /w_600/.test(card)
  );
  runOrGap("productCardSrcSet_non_cld", mod.productCardSrcSet(non) === "");
  runOrGap(
    "logoSrc_non_cld_unchanged",
    mod.logoSrc(non) === non && mod.cloudinaryDeliveryUrl(non) === non
  );
} else {
  runOrGap(
    "pdpImageSrcSet_widths",
    /PDP_SRCSET_WIDTHS\.map[\s\S]*?cloudinaryDeliveryUrl\(raw, \{ width: w \}\)/.test(
      cld
    )
  );
  runOrGap(
    "pdpImageSrcSet_non_cld",
    /function pdpImageSrcSet[\s\S]*?CLOUDINARY_UPLOAD\.test\(raw\)\) return "";/.test(
      cld
    )
  );
  runOrGap(
    "productCardSrcSet_widths",
    /CARD_SRCSET_WIDTHS\.map[\s\S]*?cloudinaryDeliveryUrl\(raw, \{ width: w \}\)/.test(
      cld
    )
  );
  runOrGap(
    "productCardSrcSet_non_cld",
    /function productCardSrcSet[\s\S]*?CLOUDINARY_UPLOAD\.test\(raw\)\) return "";/.test(
      cld
    )
  );
  runOrGap("logoSrc_non_cld_unchanged", /if \(!m\) return raw;/.test(cld));
}

const pdp = read("app/products/[slug]/ProductDetail.tsx");
runOrGap(
  "pdp_src_unchanged",
  /src=\{displayProduct\.image\}/.test(pdp) &&
    !/src=\{pdpImageSrcSet/.test(pdp) &&
    !/src=\{cloudinaryDeliveryUrl\(displayProduct\.image/.test(pdp)
);
runOrGap("pdp_loading_eager", /loading="eager"/.test(pdp));
runOrGap(
  "pdp_srcSet_sizes_priority",
  /srcSet=\{pdpImageSrcSet\(displayProduct\.image\) \|\| undefined\}/.test(pdp) &&
    /sizes=\{PDP_IMAGE_SIZES\}/.test(pdp) &&
    /fetchPriority="high"/.test(pdp) &&
    /decoding="async"/.test(pdp) &&
    /width=\{800\}/.test(pdp) &&
    /height=\{800\}/.test(pdp)
);
runOrGap("pdp_alt_unchanged", /alt=\{displayProduct\.name\}/.test(pdp));

const home = read("app/HomeClient.tsx");
const products = read("app/products/ProductsClient.tsx");
for (const [label, src] of [
  ["HomeClient", home],
  ["ProductsClient", products],
]) {
  runOrGap(`card_src_${label}`, /src=\{productCardSrc\(p\.image\)\}/.test(src));
  runOrGap(
    `card_srcSet_${label}`,
    /srcSet=\{productCardSrcSet\(p\.image\) \|\| undefined\}/.test(src) &&
      /sizes=\{CARD_IMAGE_SIZES\}/.test(src)
  );
}

const blog = read("app/blog/BlogClient.tsx");
const featuredBlock = blog.match(
  /featuredPost\.featured_image[\s\S]*?<img[\s\S]*?\/>/
);
runOrGap(
  "blog_featured_eager_high",
  !!featuredBlock &&
    /loading="eager"/.test(featuredBlock[0]) &&
    /fetchPriority="high"/.test(featuredBlock[0]) &&
    /decoding="async"/.test(featuredBlock[0])
);
runOrGap(
  "blog_mobile_cls_css",
  /\/\* F4UK-MULTI-159: lock featured image box to measured final mobile size \(CLS\) \*\//.test(
    blog
  ) &&
    /\.featured-image\{height:189px;min-height:189px;overflow:hidden;\}/.test(
      blog
    ) &&
    /a\.featured-image-link\{height:189px;min-height:189px;\}/.test(blog)
);

const nav = read("components/Navbar.tsx");
runOrGap("navbar_logoSrc", /src=\{logoSrc\(logo\)\}/.test(nav));
runOrGap(
  "navbar_dims_alt_unchanged",
  /width=\{180\}/.test(nav) &&
    /height=\{36\}/.test(nav) &&
    /alt=\{labels\.alt\}/.test(nav) &&
    /height: 36/.test(nav)
);
runOrGap(
  "navbar_import_logoSrc",
  /import \{ logoSrc \} from "@\/lib\/cloudinaryDelivery";/.test(nav)
);

finish("MULTI-159 salvage", counters);
