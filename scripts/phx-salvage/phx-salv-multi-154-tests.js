/**
 * PHX-014 salvage of F4UK-MULTI-154 — mobile hero active dot (KEEP only).
 */
"use strict";

const { createCounters, makeOk, makeGap, read, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-multi-154-tests.js";
const counters = createCounters();
const ok = makeOk(counters, LEGACY);
const gap = makeGap(counters, LEGACY);

/** Assertions held as KNOWN_GAP (not FAIL). Berlin decides fixes. */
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

console.log("phx-salv-multi-154-tests");

const hero = read("components/HeroSlider.tsx");
const mediaIdx = hero.indexOf("@media (max-width: 640px)");
runOrGap("has_mobile_640_media", mediaIdx >= 0);

const mobile = mediaIdx >= 0 ? hero.slice(mediaIdx) : "";
const mobileDotIdx = mobile.indexOf(".hero-slider-dot {");
const mobileActiveIdx = mobile.indexOf(".hero-slider-dot.active {");
runOrGap(
  "mobile_active_transparent_after_dot_rule",
  mobileDotIdx >= 0 &&
    mobileActiveIdx > mobileDotIdx &&
    /\.hero-slider-dot\.active\s*\{\s*background\s*:\s*transparent\s*;\s*\}/.test(
      mobile
    )
);
runOrGap(
  "mobile_dot_44px",
  /\.hero-slider-dot\s*\{[\s\S]*?width\s*:\s*44px\s*;[\s\S]*?height\s*:\s*44px\s*;/.test(
    mobile
  )
);
runOrGap(
  "mobile_before_14px",
  /\.hero-slider-dot::before\s*\{[\s\S]*?width\s*:\s*14px\s*;[\s\S]*?height\s*:\s*14px\s*;/.test(
    mobile
  )
);
runOrGap(
  "mobile_active_before_white",
  /\.hero-slider-dot\.active::before\s*\{\s*background\s*:\s*#FFFFFF\s*;\s*\}/.test(
    mobile
  )
);
runOrGap(
  "markup_role_tab_unchanged",
  /role="tab"/.test(hero) &&
    /aria-label=\{`Go to slide \$\{i \+ 1\}`\}/.test(hero) &&
    /aria-selected=\{i === index\}/.test(hero) &&
    /tabIndex=\{i === index \? 0 : -1\}/.test(hero)
);

finish("MULTI-154 salvage", counters);
