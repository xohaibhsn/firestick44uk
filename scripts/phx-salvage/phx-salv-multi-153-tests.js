/**
 * PHX-014 salvage of F4UK-MULTI-153 — UX batch B (KEEP source asserts only).
 */
"use strict";

const { createCounters, makeOk, makeGap, read, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-multi-153-tests.js";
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

console.log("phx-salv-multi-153-tests");

const cart = read("app/cart/page.tsx");
const offers = read("components/product/CurrentSeasonalOffers.tsx");
const hero = read("components/HeroSlider.tsx");
const faq = read("app/faq/FAQClient.tsx");
const blog = read("app/blog/BlogClient.tsx");

runOrGap(
  "cart_no_inline_1fr_1fr",
  !/gridTemplateColumns\s*:\s*["']1fr 1fr["']/.test(cart)
);
runOrGap(
  "cart_has_checkout_city_row_class",
  /className\s*=\s*["']checkout-city-row["']/.test(cart)
);
runOrGap(
  "cart_city_row_minmax_rules",
  /\.checkout-city-row\s*\{\s*display\s*:\s*grid\s*;\s*grid-template-columns\s*:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)\s*;\s*gap\s*:\s*14px\s*;\s*\}/.test(
    cart
  ) && /\.checkout-city-row input\s*\{\s*min-width\s*:\s*0\s*;\s*\}/.test(cart)
);
runOrGap(
  "cart_mobile_checkout_grid_minmax",
  /@media\s*\(\s*max-width\s*:\s*900px\s*\)\s*\{[\s\S]*?\.checkout-grid\s*\{\s*grid-template-columns\s*:\s*minmax\(0,\s*1fr\)\s*;\s*\}/.test(
    cart
  )
);
runOrGap(
  "cart_mobile_cart_layout_minmax",
  /@media\s*\(\s*max-width\s*:\s*900px\s*\)\s*\{[\s\S]*?\.cart-layout\s*\{\s*grid-template-columns\s*:\s*minmax\(0,\s*1fr\)\s*;\s*padding\s*:\s*0 24px 60px\s*;\s*\}/.test(
    cart
  )
);
runOrGap(
  "cart_desktop_checkout_grid_unchanged",
  /\.checkout-grid\s*\{\s*display\s*:\s*grid\s*;\s*grid-template-columns\s*:\s*1fr 1fr\s*;\s*gap\s*:\s*28px\s*;\s*\}/.test(
    cart
  )
);
runOrGap(
  "cart_desktop_cart_layout_unchanged",
  /\.cart-layout\s*\{[^}]*grid-template-columns\s*:\s*1fr 380px\s*;/.test(cart)
);
runOrGap(
  "cart_min_width_0_children",
  /\.checkout-grid\s*>\s*\*\s*,\s*\.cart-layout\s*>\s*\*\s*\{\s*min-width\s*:\s*0\s*;\s*\}/.test(
    cart
  )
);
runOrGap(
  "cart_city_id_autocomplete",
  /id\s*=\s*["']checkout-city["']/.test(cart) &&
    /autoComplete\s*=\s*["']address-level2["']/.test(cart)
);
runOrGap(
  "cart_postcode_id_autocomplete",
  /id\s*=\s*["']checkout-postcode["']/.test(cart) &&
    /autoComplete\s*=\s*["']postal-code["']/.test(cart)
);
runOrGap(
  "cart_city_row_360_stack",
  /@media\s*\(\s*max-width\s*:\s*360px\s*\)\s*\{\s*\.checkout-city-row\s*\{\s*grid-template-columns\s*:\s*minmax\(0,\s*1fr\)\s*;\s*gap\s*:\s*0\s*;\s*\}\s*\}/.test(
    cart
  )
);

runOrGap(
  "offers_thumb_aria_hidden_tabindex",
  /<a\s+href=\{href\}\s+style=\{\{\s*flexShrink:\s*0\s*\}\}\s+aria-hidden=["']true["']\s+tabIndex=\{-1\}/.test(
    offers
  )
);
runOrGap("offers_alt_empty_present", /alt\s*=\s*["']["']/.test(offers));
runOrGap("offers_href_expression_unchanged", /href=\{href\}/.test(offers));

const mobileStart = hero.search(/@media\s*\(\s*max-width\s*:\s*640px\s*\)/);
const styleEnd = hero.indexOf("</style>");
const mobile =
  mobileStart >= 0 && styleEnd > mobileStart
    ? hero.slice(mobileStart, styleEnd)
    : "";
runOrGap("hero_mobile_block_present", mobile.includes("@media (max-width: 640px)"));
runOrGap(
  "hero_mobile_dot_44",
  /\.hero-slider-dot\s*\{[\s\S]*?width\s*:\s*44px\s*;[\s\S]*?height\s*:\s*44px\s*;/.test(
    mobile
  )
);
runOrGap(
  "hero_mobile_before_14",
  /\.hero-slider-dot::before\s*\{[\s\S]*?width\s*:\s*14px\s*;[\s\S]*?height\s*:\s*14px\s*;/.test(
    mobile
  )
);
runOrGap(
  "hero_mobile_active_before",
  /\.hero-slider-dot\.active::before\s*\{[\s\S]*?background\s*:\s*#FFFFFF\s*;/.test(
    mobile
  )
);
runOrGap(
  "hero_desktop_dot_10px_unchanged",
  /\.hero-slider-dot\s*\{\s*width\s*:\s*10px\s*;\s*height\s*:\s*10px\s*;/.test(
    hero
  )
);
runOrGap(
  "hero_aria_go_to_slide",
  /aria-label=\{`Go to slide \$\{i \+ 1\}`\}/.test(hero)
);

runOrGap(
  "faq_cat_btn_min_height_44",
  /@media\s*\(\s*max-width\s*:\s*640px\s*\)\s*\{\s*\.cat-btn\s*\{\s*min-height\s*:\s*44px\s*;\s*\}\s*\}/.test(
    faq
  )
);
runOrGap(
  "blog_cat_btn_min_height_44",
  /@media\s*\(\s*max-width\s*:\s*640px\s*\)\s*\{\s*\.cat-btn\s*\{\s*min-height\s*:\s*44px\s*;\s*\}\s*\}/.test(
    blog
  )
);

finish("MULTI-153 salvage", counters);
