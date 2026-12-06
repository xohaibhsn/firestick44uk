/**
 * PHX-014 salvage of F4UK-MULTI-155 — CMS promo bar styles (KEEP only).
 */
"use strict";

const { createCounters, makeOk, makeGap, read, loadTs, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-multi-155-tests.js";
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

console.log("phx-salv-multi-155-tests");

const styleSrc = read("lib/seasonalPromoStyle.ts");
runOrGap(
  "default_is_red_alert",
  /DEFAULT_SEASONAL_PROMO_STYLE:\s*SeasonalPromoStyle\s*=\s*"red-alert"/.test(
    styleSrc
  )
);

const {
  normalizeSeasonalPromoStyle,
  DEFAULT_SEASONAL_PROMO_STYLE,
  SEASONAL_PROMO_STYLE_OPTIONS,
} = loadTs("lib/seasonalPromoStyle.ts");

runOrGap("default_const", DEFAULT_SEASONAL_PROMO_STYLE === "red-alert");
const cases = [
  ["", "red-alert"],
  [undefined, "red-alert"],
  [null, "red-alert"],
  ["RED-ALERT ", "red-alert"],
  ["Classic", "classic"],
  ["black-friday", "black-friday"],
  ["timer-pulse", "timer-pulse"],
  ["neon", "red-alert"],
  [5, "red-alert"],
];
for (const [raw, expected] of cases) {
  runOrGap(
    `normalize_${String(raw)}`,
    normalizeSeasonalPromoStyle(raw) === expected,
    `${JSON.stringify(raw)} → ${normalizeSeasonalPromoStyle(raw)}`
  );
}

runOrGap("options_length_4", SEASONAL_PROMO_STYLE_OPTIONS.length === 4);
runOrGap(
  "options_order_labels",
  SEASONAL_PROMO_STYLE_OPTIONS[0].value === "classic" &&
    SEASONAL_PROMO_STYLE_OPTIONS[0].label === "Brand Purple (Classic)" &&
    SEASONAL_PROMO_STYLE_OPTIONS[1].value === "red-alert" &&
    SEASONAL_PROMO_STYLE_OPTIONS[1].label === "Red Alert (Blinking)" &&
    SEASONAL_PROMO_STYLE_OPTIONS[2].value === "black-friday" &&
    SEASONAL_PROMO_STYLE_OPTIONS[2].label ===
      "Black Friday (Black + Amber)" &&
    SEASONAL_PROMO_STYLE_OPTIONS[3].value === "timer-pulse" &&
    SEASONAL_PROMO_STYLE_OPTIONS[3].label === "Purple + Red Timer (Pulse)"
);

const strip = read("components/home/SeasonalHomePromoStrip.tsx");
runOrGap("token_classic_bar", /classic:[\s\S]*?barBg:\s*"#4C1D95"/.test(strip));
runOrGap(
  "token_classic_pill",
  /classic:[\s\S]*?pillBg:\s*"rgba\(255,255,255,0\.22\)"/.test(strip)
);
runOrGap(
  "token_red_alert_bar",
  /"red-alert":[\s\S]*?barBg:\s*"#C81E1E"/.test(strip)
);
runOrGap(
  "token_red_alert_pill",
  /"red-alert":[\s\S]*?pillBg:\s*"#FFFFFF"[\s\S]*?pillColor:\s*"#B91C1C"/.test(
    strip
  )
);
runOrGap(
  "token_bf_bar",
  /"black-friday":[\s\S]*?barBg:\s*"#111111"/.test(strip)
);
runOrGap(
  "token_bf_pill",
  /"black-friday":[\s\S]*?pillBg:\s*"#FBBF24"[\s\S]*?pillColor:\s*"#111111"/.test(
    strip
  )
);
runOrGap(
  "token_bf_cta",
  /"black-friday":[\s\S]*?ctaColor:\s*"#FBBF24"/.test(strip)
);
runOrGap(
  "token_timer_bar",
  /"timer-pulse":[\s\S]*?barBg:\s*"#4C1D95"/.test(strip)
);
runOrGap(
  "token_timer_pill",
  /"timer-pulse":[\s\S]*?pillBg:\s*"#DC2626"/.test(strip)
);
runOrGap("hex_4C1D95_present", /#4C1D95/.test(strip));
runOrGap("hex_FFFFFF_present", /#FFFFFF/.test(strip));
runOrGap(
  "blink_keyframes",
  /@keyframes f4ukPromoBlink/.test(strip) && /1s steps\(1,end\) 0s 5/.test(strip)
);
runOrGap(
  "reduced_motion_both",
  /@media \(prefers-reduced-motion: reduce\)/.test(strip) &&
    /seasonal-home-promo-bar--red-alert/.test(strip) &&
    /seasonal-home-promo-bar--timer-pulse \[data-testid="seasonal-home-promo-countdown"\]/.test(
      strip
    )
);
const keyframesBlocks = strip.match(/@keyframes[\s\S]*?\}[\s\S]*?\}/g) || [];
runOrGap(
  "no_opacity_in_keyframes",
  keyframesBlocks.every((b) => !/opacity/i.test(b))
);
runOrGap(
  "testids_role_aria_live",
  /data-testid="seasonal-home-promo-countdown"/.test(strip) &&
    /role="timer"/.test(strip) &&
    /aria-live="off"/.test(strip) &&
    /data-testid="seasonal-home-promo-cta"/.test(strip)
);
runOrGap("height_44", /HOME_PROMO_BAR_HEIGHT_PX\s*=\s*44/.test(strip));
runOrGap("nav_offset_80", /HOME_NAV_OFFSET_PX\s*=\s*80/.test(strip));

const page = read("app/page.tsx");
runOrGap("page_in_list", /'seasonal_promo_style'/.test(page));
runOrGap(
  "page_normalize_used",
  /normalizeSeasonalPromoStyle\(content\.seasonal_promo_style\)/.test(page)
);

const fields = read("lib/adminContentFields.ts");
runOrGap(
  "admin_field_select",
  /key:\s*"seasonal_promo_style"/.test(fields) &&
    /type:\s*"select"/.test(fields) &&
    /options:\s*SEASONAL_PROMO_STYLE_OPTIONS/.test(fields)
);
const ctaIdx = fields.indexOf('key: "seasonal_promo_cta"');
const styleIdx = fields.indexOf('key: "seasonal_promo_style"');
runOrGap("field_after_cta", ctaIdx >= 0 && styleIdx > ctaIdx);

const panel = read("components/admin/AdminContentPanel.tsx");
runOrGap(
  "panel_select_branch",
  /field\.type === "select"/.test(panel) &&
    /Default \(Red Alert \(Blinking\)\)/.test(panel)
);

finish("MULTI-155 salvage", counters);
