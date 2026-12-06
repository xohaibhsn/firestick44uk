/**
 * PHX-014 salvage of F4UK-HOME-REVIEWS-61 — KEEP helper + source contracts.
 * HISTORY allowlists / git ranges dropped. Brand fixture "Firestick" in mock
 * data kept only as a service label string inside publishable-item shape test
 * (not site brand). seo_page_h1_path brand literal dropped as BRAND.
 */
"use strict";

const path = require("path");
const ts = require("typescript");
const { ROOT, createCounters, makeOk, makeGap, read, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-home-reviews-61-tests.js";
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

function loadTsModule(rel) {
  const src = read(rel);
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: rel,
  });
  const fakeModule = { exports: {} };
  const dirname = path.join(ROOT, path.dirname(rel));
  const filename = path.join(ROOT, rel);
  const fn = new Function(
    "require",
    "module",
    "exports",
    "__dirname",
    "__filename",
    outputText
  );
  fn(require, fakeModule, fakeModule.exports, dirname, filename);
  return fakeModule.exports;
}

console.log("phx-salv-home-reviews-61-tests");

const home = read("app/HomeClient.tsx");
const helperSrc = read("lib/homeTestimonials.ts");
const sidhu = read("app/sidhu/page.tsx");
const seed = read("lib/siteContentSeed.ts");
const layout = read("app/layout.tsx");
const page = read("app/page.tsx");

runOrGap(
  "src_no_trustpilot",
  !/Trustpilot/i.test(home + helperSrc + sidhu),
  "no Trustpilot string"
);
runOrGap(
  "src_no_jsonld_review",
  !/AggregateRating/.test(home + helperSrc) &&
    !/"@type"\s*:\s*"Review"/.test(home + helperSrc) &&
    !/application\/ld\+json/.test(home)
);
runOrGap(
  "src_no_dangerously_set",
  !/dangerouslySetInnerHTML/.test(
    home.match(
      /aria-labelledby="home-reviews-heading"[\s\S]*?Share Your Experience[\s\S]*?<\/section>/
    )?.[0] || "dangerouslySetInnerHTML"
  )
);
runOrGap(
  "src_empty_invite",
  /Genuine customer reviews will be featured here with permission/.test(home)
);
runOrGap(
  "src_empty_cta",
  /Share Your Experience/.test(home) && /href="\/contact"/.test(home)
);
runOrGap(
  "src_default_empty_items",
  /home_testimonials:\s*\{\s*title:\s*"What Our Customers Say",\s*items:\s*\[\s*\]\s*\}/.test(
    home
  )
);
runOrGap(
  "src_seed_empty",
  /"home_testimonials",\s*\n\s*'\{"title":"What Our Customers Say","items":\[\]\}'/.test(
    seed
  )
);
runOrGap(
  "src_no_demo_names",
  !/John Smith/.test(home + seed) && !/Sarah Jones/.test(home + seed)
);
runOrGap("src_verified_order_label", /Verified order/.test(home));
runOrGap("src_no_verified_purchase", !/Verified Purchase/.test(home));
runOrGap(
  "src_carousel_a11y",
  /aria-label="Customer reviews"/.test(home) &&
    /aria-roledescription="carousel"/.test(home)
);
runOrGap(
  "src_keyboard",
  /ArrowRight/.test(home) && /ArrowLeft/.test(home)
);
runOrGap(
  "src_read_more",
  /Read more/.test(home) && /aria-expanded/.test(home)
);
runOrGap(
  "src_initials_avatar",
  /homeTestimonialInitials/.test(home) && /review-avatar/.test(home)
);
runOrGap(
  "src_scroll_snap",
  /scroll-snap-type:\s*x\s+mandatory/.test(home)
);
runOrGap(
  "src_summary_copy",
  /Based on \{reviewsSummary\.ratedCount\} reviews shown here/.test(home)
);
runOrGap(
  "src_cms_fields",
  /showSummary/.test(sidhu) &&
    /minReviewsForSummary/.test(sidhu) &&
    /verifiedOrderId/.test(sidhu) &&
    /sourceLabel/.test(sidhu) &&
    /pinned/.test(sidhu) &&
    /hidden/.test(sidhu)
);
runOrGap(
  "src_cms_approval",
  /Customer permission granted — publish on homepage/.test(sidhu) &&
    /approved:false/.test(sidhu)
);
runOrGap(
  "src_helper_exports",
  /shouldShowHomeTestimonialsSummary/.test(helperSrc) &&
    /computeHomeTestimonialsSummary/.test(helperSrc)
);
runOrGap(
  "seo_layout_present",
  /export default async function RootLayout/.test(layout)
);
runOrGap(
  "seo_page_h1_path",
  /home_top_hero_title/.test(page)
);
runOrGap(
  "seo_home_h1_client",
  /home-seo-hero|topHeroTitle/.test(home)
);

let h;
try {
  const {
    parseHomeTestimonialRating,
    isHomeTestimonialApproved,
    isHomeTestimonialHidden,
    getPublishableHomeTestimonials,
    computeHomeTestimonialsSummary,
    shouldShowHomeTestimonialsSummary,
    parseShowSummaryToggle,
    parseMinReviewsForSummary,
    getHomeTestimonialsTitle,
    getHomeTestimonialsSubtitle,
    homeTestimonialInitials,
    HOME_TESTIMONIALS_DEFAULTS,
  } = loadTsModule("lib/homeTestimonials.ts");

  const xssPayload =
    '<img src=x onerror=alert(1)><script>alert(1)</script>';
  const oldShape = getPublishableHomeTestimonials([
    {
      name: "Alex",
      text: "Great service",
      approved: true,
      rating: 5,
      date: "2024-01-02",
      service: "Store",
    },
  ]);
  const mixed = getPublishableHomeTestimonials([
    { name: "Hidden", text: "Nope", approved: true, hidden: true, rating: 5 },
    { name: "", text: "blank name", approved: true, rating: 4 },
    { name: "Blank text", text: "  ", approved: true, rating: 4 },
    { name: "Unapproved", text: "Skip", approved: false, rating: 5 },
    {
      name: "Perm",
      text: "Via permission",
      permission: true,
      rating: 3,
      date: "2024-06-01",
    },
    {
      name: "Pinned",
      text: "First",
      approved: true,
      pinned: true,
      rating: 5,
      date: "2023-01-01",
      order: 9,
    },
    {
      name: "Ordered",
      text: "Second",
      approved: true,
      order: 1,
      rating: 4,
      date: "2024-01-01",
    },
    {
      name: "Dated",
      text: "Third",
      approved: true,
      rating: 2,
      date: "2024-12-01",
    },
    {
      name: "XSS",
      text: xssPayload,
      approved: true,
      rating: 1,
      verifiedOrderId: "ORD-1",
      sourceLabel: "Email",
    },
    { name: "NoStars", text: "No rating shown", approved: true },
    {
      name: "NoBadge",
      text: "No verified id",
      approved: true,
      rating: 5,
      verifiedOrderId: "",
    },
  ]);

  h = {
    ratingNulls: [
      parseHomeTestimonialRating(undefined),
      parseHomeTestimonialRating(null),
      parseHomeTestimonialRating(""),
      parseHomeTestimonialRating(0),
      parseHomeTestimonialRating(6),
      parseHomeTestimonialRating("nope"),
    ],
    ratingOk: [
      parseHomeTestimonialRating(5),
      parseHomeTestimonialRating("4"),
      parseHomeTestimonialRating(3.9),
    ],
    approved: [
      isHomeTestimonialApproved({ approved: true }),
      isHomeTestimonialApproved({ permission: true }),
      isHomeTestimonialApproved({ approved: false }),
    ],
    hidden: isHomeTestimonialHidden({ hidden: true }),
    oldLen: oldShape.length,
    oldName: oldShape[0]?.name,
    mixedNames: mixed.map((m) => m.name),
    verified: mixed.filter((m) => m.verifiedOrderId).map((m) => m.name),
    xssText: mixed.find((m) => m.name === "XSS")?.text,
    summaryOn: shouldShowHomeTestimonialsSummary(
      { showSummary: true, minReviewsForSummary: 3 },
      mixed
    ),
    summaryOff: shouldShowHomeTestimonialsSummary(
      { showSummary: false, minReviewsForSummary: 3 },
      mixed
    ),
    summaryLow: shouldShowHomeTestimonialsSummary(
      { showSummary: true, minReviewsForSummary: 99 },
      mixed
    ),
    summaryDefault: shouldShowHomeTestimonialsSummary({}, mixed),
    stats: computeHomeTestimonialsSummary(mixed),
    showToggleDefault: parseShowSummaryToggle({}),
    minDefault: parseMinReviewsForSummary({}),
    titleDefault: getHomeTestimonialsTitle({}),
    subtitleDefault: getHomeTestimonialsSubtitle({}),
    initials: homeTestimonialInitials("Jane Doe"),
    defaults: HOME_TESTIMONIALS_DEFAULTS,
    longClamp: getPublishableHomeTestimonials([
      { name: "A".repeat(200), text: "B".repeat(3000), approved: true },
    ])[0],
  };
  runOrGap("helper_load", true);
} catch (e) {
  runOrGap("helper_load", false, String(e.message || e));
  finish("HOME-REVIEWS-61 salvage", counters);
}

runOrGap(
  "rating_validation",
  h.ratingNulls.every((v) => v === null) &&
    h.ratingOk[0] === 5 &&
    h.ratingOk[1] === 4 &&
    h.ratingOk[2] === 3
);
runOrGap(
  "approval_gate",
  h.approved[0] === true &&
    h.approved[1] === true &&
    h.approved[2] === false
);
runOrGap("hidden_flag", h.hidden === true);
runOrGap(
  "compat_old_shape",
  h.oldLen === 1 && h.oldName === "Alex"
);
runOrGap(
  "filter_publishable",
  JSON.stringify(h.mixedNames) ===
    JSON.stringify([
      "Pinned",
      "Ordered",
      "Dated",
      "Perm",
      "XSS",
      "NoStars",
      "NoBadge",
    ]),
  h.mixedNames.join(",")
);
runOrGap(
  "sort_pinned_order_date",
  h.mixedNames[0] === "Pinned" && h.mixedNames[1] === "Ordered"
);
runOrGap(
  "verified_only_with_id",
  JSON.stringify(h.verified) === JSON.stringify(["XSS"])
);
runOrGap(
  "xss_inert_text",
  h.xssText ===
    '<img src=x onerror=alert(1)><script>alert(1)</script>'
);
runOrGap(
  "summary_toggle_default_off",
  h.showToggleDefault === false && h.summaryDefault === false
);
runOrGap("summary_threshold_default_3", h.minDefault === 3);
runOrGap("summary_on_when_enough", h.summaryOn === true);
runOrGap("summary_off_toggle", h.summaryOff === false);
runOrGap("summary_below_threshold", h.summaryLow === false);
runOrGap(
  "summary_maths",
  h.stats &&
    h.stats.ratedCount === 6 &&
    Math.abs(h.stats.average - (5 + 4 + 2 + 1 + 5 + 3) / 6) < 0.05
);
runOrGap("title_default", h.titleDefault === "What Our Customers Say");
runOrGap(
  "subtitle_default",
  h.subtitleDefault === "Your feedback helps us improve our service."
);
runOrGap("initials", h.initials === "JD");
runOrGap(
  "clamp_lengths",
  h.longClamp &&
    h.longClamp.name.length === h.defaults.maxName &&
    h.longClamp.text.length === h.defaults.maxText
);

finish("HOME-REVIEWS-61 salvage", counters);
