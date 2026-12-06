/**
 * PHX-014 salvage of F4UK-MULTI-157 — contrast batch D (KEEP source asserts).
 */
"use strict";

const { createCounters, makeOk, makeGap, read, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-multi-157-tests.js";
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

console.log("phx-salv-multi-157-tests");

const globals = read("app/globals.css");
runOrGap(
  "globals_append_block_selectors",
  /\/\* F4UK-MULTI-157: headings on dark surfaces \*\//.test(globals) &&
    /html body \.help-box \.help-title/.test(globals) &&
    /html body \.help-card \.help-text h4/.test(globals) &&
    /html body \.cta-band \.cta-box h2/.test(globals) &&
    (globals.match(/#FFFFFF !important/g) || []).length >= 2
);

const faq = read("app/faq/FAQClient.tsx");
runOrGap(
  "faq_help_sub_b3",
  /html body \.help-box \.help-sub\s*\{\s*color:#B3B3B3 !important/.test(faq)
);
runOrGap(
  "faq_help_sub_old_gone",
  !/\.help-sub\s*\{\s*color:rgba\(255,255,255,0\.7\)/.test(faq)
);
runOrGap("faq_telegram_bg", /\.btn-telegram\s*\{\s*background:#0A6FA6/.test(faq));
runOrGap(
  "faq_telegram_old_gone",
  !/\.btn-telegram\s*\{\s*background:#229ED9/.test(faq)
);
runOrGap(
  "faq_telegram_hover",
  /\.btn-telegram:hover\s*\{\s*background:#085A87/.test(faq)
);

const cart = read("app/cart/page.tsx");
runOrGap(
  "cart_remove_737373",
  /\.remove-btn\s*\{\s*background:none;\s*border:none;\s*color:#737373/.test(cart)
);
runOrGap(
  "cart_remove_old_gone",
  !/\.remove-btn\s*\{\s*background:none;\s*border:none;\s*color:#CCCCCC/.test(
    cart
  )
);
runOrGap(
  "cart_remove_hover_kept",
  /\.remove-btn:hover\s*\{\s*color:#DC2626/.test(cart)
);
runOrGap(
  "cart_help_wa_15803d",
  /\.cart-help-wa\s*\{[^}]*color:#15803D/.test(cart)
);
runOrGap(
  "cart_help_wa_old_gone",
  !/\.cart-help-wa\s*\{[^}]*color:#25d366/.test(cart)
);
runOrGap(
  "cart_payment_sub",
  /\.payment-option-sub\s*\{\s*font-size:12px;\s*color:#5B5B5B/.test(cart)
);
runOrGap(
  "cart_payment_sub_old_gone",
  !/\.payment-option-sub\s*\{\s*font-size:12px;\s*color:#888888/.test(cart)
);
runOrGap(
  "cart_steps_span",
  /\.checkout-steps span\s*\{\s*color:#737373/.test(cart)
);
runOrGap(
  "cart_step_done",
  /\.checkout-steps \.step-done\s*\{\s*color:#15803D/.test(cart)
);
runOrGap(
  "cart_step_done_old_gone",
  !/\.checkout-steps \.step-done\s*\{\s*color:#16A34A/.test(cart)
);

const blogPost = read("app/blog/[slug]/BlogPostClient.tsx");
runOrGap(
  "blog_post_meta_737373",
  /html body \.post-meta,html body \.post-meta span\{color:#737373 !important/.test(
    blogPost
  )
);
runOrGap(
  "blog_post_meta_old_888_rule_gone",
  !/\.post-meta\{color:#888888/.test(blogPost)
);

const blog = read("app/blog/BlogClient.tsx");
runOrGap(
  "blog_badge_guide",
  /\.post-badge\.guide\s*\{\s*background:#15803D/.test(blog)
);
runOrGap(
  "blog_badge_guide_old_gone",
  !/\.post-badge\.guide\s*\{\s*background:#16A34A/.test(blog)
);

const about = read("app/about/page.tsx");
runOrGap(
  "about_tl_dot_white",
  /\.tl-dot\s*\{[^}]*color:#FFFFFF !important/.test(about)
);

const tracking = read("app/order-tracking/page.tsx");
runOrGap(
  "track_field_help",
  /\.field-help\s*\{\s*font-size:12px;\s*color:#666666/.test(tracking)
);
runOrGap(
  "track_field_help_old_gone",
  !/\.field-help\s*\{\s*font-size:12px;\s*color:#777777/.test(tracking)
);
runOrGap("track_telegram_bg", /background:"#0A6FA6"/.test(tracking));
runOrGap("track_telegram_old_gone", !/background:"#229ED9"/.test(tracking));
runOrGap(
  "track_telegram_hover",
  /a\.wa-btn\[style\*="#0A6FA6"\]:hover\s*\{\s*background:#085A87 !important/.test(
    tracking
  )
);

const success = read("app/cart/success/page.tsx");
runOrGap(
  "success_telegram_bg",
  /\.telegram-btn\s*\{[^}]*background:#0A6FA6/.test(success)
);
runOrGap(
  "success_telegram_old_gone",
  !/\.telegram-btn\s*\{[^}]*background:#229ED9/.test(success)
);
runOrGap(
  "success_telegram_hover",
  /\.telegram-btn:hover\s*\{[^}]*background:#085A87/.test(success)
);

const home = read("app/HomeClient.tsx");
runOrGap(
  "home_reviews_subtitle",
  /\.reviews-subtitle\s*\{[^}]*color:#475569/.test(home)
);
runOrGap(
  "home_reviews_helper",
  /\.reviews-write-helper\s*\{[^}]*color:#475569/.test(home)
);
runOrGap(
  "home_hero_subtitle",
  /\.hero-subtitle\s*\{[^}]*color:#475569/.test(home)
);
runOrGap(
  "home_slate_old_gone",
  !/\.reviews-subtitle\s*\{[^}]*color:#64748b/.test(home) &&
    !/\.reviews-write-helper\s*\{[^}]*color:#64748b/.test(home) &&
    !/\.hero-subtitle\s*\{[^}]*color:#64748b/.test(home)
);

const pdp = read("app/products/[slug]/ProductDetail.tsx");
runOrGap(
  "pdp_sticky_vat_suffix",
  /\.pdp-sticky-atc \.price-incl-vat-suffix\{color:#D1D5DB !important;\}/.test(
    pdp
  )
);
runOrGap(
  "pdp_sticky_disabled_bg",
  /\.pdp-sticky-atc__btn:disabled\{background:#6B7280/.test(pdp)
);
runOrGap(
  "pdp_sticky_disabled_old_gone",
  !/\.pdp-sticky-atc__btn:disabled\{background:#9CA3AF/.test(pdp)
);
runOrGap("pdp_add_btn_disabled_inline", /background:\s*"#6B7280"/.test(pdp));
runOrGap(
  "pdp_add_btn_disabled_old_gone",
  !/background:\s*"#9CA3AF"/.test(pdp)
);

const contact = read("app/contact/page.tsx");
runOrGap(
  "contact_submit_disabled",
  /\.submit-btn:disabled\s*\{\s*opacity:1;\s*background:#6B7280;\s*color:#FFFFFF/.test(
    contact
  )
);
runOrGap(
  "contact_submit_old_opacity_gone",
  !/\.submit-btn:disabled\s*\{\s*opacity:0\.5/.test(contact)
);

finish("MULTI-157 salvage", counters);
