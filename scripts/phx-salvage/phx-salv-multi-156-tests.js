/**
 * PHX-014 salvage of F4UK-MULTI-156 — polish batch C (KEEP source asserts).
 */
"use strict";

const { createCounters, makeOk, makeGap, read, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-multi-156-tests.js";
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

function extractOptions(src) {
  const m = src.match(
    /SEASONAL_PROMO_STYLE_OPTIONS\s*=\s*\[([\s\S]*?)\]\s*as const/
  );
  if (!m) return null;
  const pairs = [];
  const re = /\{\s*value:\s*"([^"]+)"\s*,\s*label:\s*"([^"]+)"\s*\}/g;
  let hit;
  while ((hit = re.exec(m[1]))) pairs.push({ value: hit[1], label: hit[2] });
  return pairs;
}

console.log("phx-salv-multi-156-tests");

const cart = read("app/cart/page.tsx");
const products = read("app/products/ProductsClient.tsx");
const contact = read("app/contact/page.tsx");
const home = read("app/HomeClient.tsx");
const tracking = read("app/order-tracking/page.tsx");
const pdp = read("app/products/[slug]/ProductDetail.tsx");
const blog = read("app/blog/[slug]/BlogPostClient.tsx");

runOrGap(
  "f1_back_color_minheight",
  /setStep\("cart"\)[\s\S]{0,200}?color:"#5B21B6"[\s\S]{0,120}?minHeight:44/.test(
    cart
  ) ||
    /color:"#5B21B6"[\s\S]{0,200}?minHeight:44[\s\S]{0,120}?setStep\("cart"\)/.test(
      cart
    ) ||
    /onClick=\{\(\)\s*=>\s*setStep\("cart"\)\}\s*style=\{\{[^}]*color:"#5B21B6"[^}]*minHeight:44/.test(
      cart
    )
);
const backStyle = cart.match(
  /onClick=\{\(\)\s*=>\s*setStep\("cart"\)\}\s*style=\{\{([^}]+)\}\}/
);
runOrGap(
  "f1_back_style_block",
  !!backStyle &&
    /color:"#5B21B6"/.test(backStyle[1]) &&
    /minHeight:44/.test(backStyle[1]) &&
    /fontWeight:600/.test(backStyle[1]) &&
    /textDecoration:"underline"/.test(backStyle[1])
);
runOrGap(
  "f1_no_invisible_rgba",
  !/onClick=\{\(\)\s*=>\s*setStep\("cart"\)\}\s*style=\{\{[^}]*rgba\(255,255,255,0\.4\)/.test(
    cart
  )
);
runOrGap("f1_cart_back_key", /t\("cart_back"/.test(cart));
runOrGap("f1_setstep_cart", /setStep\("cart"\)/.test(cart));

runOrGap(
  "f2_cart_error_box",
  /background:"#FEF2F2"/.test(cart) &&
    /border:"1px solid #FECACA"/.test(cart) &&
    /color:"#B91C1C"/.test(cart)
);
runOrGap("f2_no_ff8888", !/#ff8888/i.test(cart));
runOrGap(
  "f2_retry_btn",
  /background:"#FFFFFF"[\s\S]{0,80}?border:"1px solid #FCA5A5"[\s\S]{0,80}?color:"#B91C1C"[\s\S]{0,80}?minHeight:44/.test(
    cart
  )
);
runOrGap(
  "f2_products_error_111",
  /color:"#111111"[\s\S]{0,40}?products_error/.test(products) ||
    /products_error[\s\S]{0,80}?color:"#111111"/.test(products) ||
    /style=\{\{color:"#111111",marginBottom:"8px"\}\}/.test(products)
);
runOrGap(
  "f2_products_error_666",
  /style=\{\{color:"#666666",fontSize:"13px",marginBottom:"20px"\}\}/.test(
    products
  )
);
runOrGap(
  "f2_try_again_bg",
  /background:"#5B21B6",color:"#FFFFFF"/.test(products) &&
    /products_retry/.test(products)
);
runOrGap(
  "f2_t_keys_unchanged",
  /t\("products_error"/.test(products) &&
    /t\("products_error_help"/.test(products) &&
    /t\("products_retry"/.test(products) &&
    /t\("cart_retry"/.test(cart)
);

runOrGap(
  "f3_separator",
  /color:"#999999"[\s\S]{0,20}?—/.test(products) ||
    /style=\{\{color:"#999999",fontSize:13\}\}>—</.test(products)
);
runOrGap("f3_no_rgba_03", !/rgba\(255,255,255,0\.3\)/.test(products));

runOrGap(
  "f4_cart_16px",
  /@media\(max-width:768px\)\{[^}]*\.form-group input,\s*\.form-group textarea,\s*\.phone-row select\s*\{\s*font-size:16px/.test(
    cart
  ) && /\.coupon-input\{\s*font-size:16px\s*!important/.test(cart)
);
runOrGap("f4_coupon_classname", /className="coupon-input"/.test(cart));
runOrGap(
  "f4_contact_16px",
  /@media\(max-width:768px\)\{[\s\S]*?\.form-group input,\s*\.form-group select,\s*\.form-group textarea\s*\{\s*font-size:16px/.test(
    contact
  )
);
runOrGap(
  "f4_home_search_16",
  /\.search-input\{font-size:16px/.test(home) &&
    !/\.search-input\{font-size:14px;\}/.test(home)
);
runOrGap(
  "f4_products_classnames",
  /className="products-search-input"/.test(products) &&
    (products.match(/className="products-price-input"/g) || []).length === 2 &&
    /className="products-sort-select"/.test(products)
);
runOrGap(
  "f4_products_16px",
  /@media\(max-width:768px\)\{[\s\S]*?\.products-search-input,\s*\.products-price-input,\s*\.products-sort-select\s*\{\s*font-size:16px\s*!important/.test(
    products
  )
);
runOrGap(
  "f4_tracking_16px",
  /@media\(max-width:768px\)\{\s*\.search-input\s*\{\s*font-size:16px/.test(
    tracking
  )
);

runOrGap(
  "f5_phone_wrap",
  /@media\(max-width:360px\)\{\s*\.phone-row\s*\{\s*flex-wrap:wrap/.test(cart)
);

runOrGap(
  "f6_back_link",
  /\.back-link\{\s*min-height:44px;\s*margin-bottom:12px;\s*\}/.test(pdp)
);
runOrGap(
  "f6_blog_breadcrumb",
  /\.breadcrumb a\{\s*display:inline-flex;\s*align-items:center;\s*min-height:44px;\s*\}/.test(
    blog
  ) &&
    /\.breadcrumb\{\s*margin-bottom:4px;\s*\}/.test(blog) &&
    /\.back\{\s*min-height:44px;\s*margin-bottom:12px;\s*\}/.test(blog)
);
runOrGap(
  "f6_home_search_tap",
  /\.search-input\{[^}]*min-height:44px/.test(home) &&
    /\.search-btn\{[^}]*min-height:44px/.test(home) &&
    /\.view-all-link\{\s*display:inline-flex;\s*align-items:center;\s*min-height:44px/.test(
      home
    )
);

const desktopBack =
  ".back-link{color:#666666;text-decoration:none;font-size:14px;display:inline-flex;align-items:center;gap:6px;margin-bottom:24px;transition:color 0.2s;}";
const desktopCrumb =
  ".breadcrumb{font-size:12px;color:#888888;margin-bottom:16px;display:flex;gap:8px;align-items:center;}";
const desktopBackBlog =
  ".back{color:#666666;text-decoration:none;font-size:13px;display:inline-flex;align-items:center;gap:5px;margin-bottom:24px;transition:color 0.2s;}";
runOrGap("f6_desktop_back_link_identical", pdp.includes(desktopBack));
runOrGap(
  "f6_desktop_breadcrumb_identical",
  blog.includes(desktopCrumb) && blog.includes(desktopBackBlog)
);
const homeDesktopSearch =
  ".search-input { flex:1; border:none; outline:none; font-size:16px; color:#111111; background:transparent; font-family:var(--font-body); padding:8px 0; }";
runOrGap(
  "f6_desktop_home_search_identical",
  home.includes(homeDesktopSearch)
);

const optsA = extractOptions(read("lib/seasonalPromoStyle.ts"));
const optsB = extractOptions(read("lib/adminContentFields.ts"));
runOrGap("f7_options_extracted", !!optsA && !!optsB && optsA.length > 0);
runOrGap(
  "f7_options_identical",
  JSON.stringify(optsA) === JSON.stringify(optsB),
  JSON.stringify(optsA) === JSON.stringify(optsB)
    ? `${optsA.length} pairs`
    : `A=${JSON.stringify(optsA)} B=${JSON.stringify(optsB)}`
);

finish("MULTI-156 salvage", counters);
