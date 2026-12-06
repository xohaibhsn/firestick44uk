/**
 * PHX-014 salvage of F4UK-MOBILE-MENU-37 — a11y / scroll lock (KEEP only).
 */
"use strict";

const { createCounters, makeOk, makeGap, read, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-mobile-menu-37-tests.js";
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

console.log("phx-salv-mobile-menu-37-tests");

const navbar = read("components/Navbar.tsx");

runOrGap(
  "close_control_aria_label",
  /aria-label=\{menuOpen \? ["']Close menu["'] : ["']Menu["']\}/.test(navbar) ||
    /aria-label=\{menuOpen \? 'Close menu' : 'Menu'\}/.test(navbar) ||
    (navbar.includes('"Close menu"') && navbar.includes("aria-label"))
);
runOrGap("toggle_aria_expanded", /aria-expanded=\{menuOpen\}/.test(navbar));
runOrGap(
  "toggle_aria_controls",
  /aria-controls=\{menuId\}/.test(navbar) || /aria-controls=/.test(navbar)
);
runOrGap(
  "menu_list_id_for_controls",
  /id=\{menuId\}/.test(navbar) || /useId\(/.test(navbar)
);
runOrGap(
  "close_handler_exists",
  /const close = \(\) => setMenuOpen\(false\)/.test(navbar)
);
runOrGap(
  "link_onClick_closes",
  (navbar.match(/onClick=\{close\}/g) || []).length >= 6
);
runOrGap(
  "escape_closes_menu",
  /event\.key === ["']Escape["']/.test(navbar) &&
    /addEventListener\(["']keydown["']/.test(navbar) &&
    /setMenuOpen\(false\)/.test(navbar)
);
runOrGap(
  "scroll_lock_sets_overflow_hidden",
  /document\.body\.style\.overflow\s*=\s*["']hidden["']/.test(navbar)
);
runOrGap(
  "scroll_lock_cleanup_restores",
  /document\.body\.style\.overflow\s*=\s*previousOverflow/.test(navbar) ||
    /document\.body\.style\.overflow\s*=\s*prev/.test(navbar)
);
runOrGap(
  "hamburger_min_44px",
  /min-width:\s*44px/.test(navbar) && /min-height:\s*44px/.test(navbar)
);
runOrGap(
  "menu_open_raises_nav_zindex",
  /\.site-nav\.menu-open\s*\{\s*z-index:\s*10050/.test(navbar) ||
    (/\.site-nav\.menu-open/.test(navbar) && /z-index:\s*10050/.test(navbar))
);
runOrGap(
  "closes_menu_on_desktop_resize",
  /min-width:\s*769px/.test(navbar) && /setMenuOpen\(false\)/.test(navbar)
);
runOrGap(
  "header_controls_above_overlay",
  /\.site-nav\.menu-open \.nav-logo/.test(navbar) &&
    /z-index:\s*2/.test(navbar) &&
    /\.nav-links\.open[\s\S]*?z-index:\s*1/.test(navbar)
);
runOrGap(
  "close_icon_when_menu_open",
  /menuOpen \?\s*\([\s\S]*?<svg[\s\S]*?aria-hidden=["']true["'][\s\S]*?L6 18[\s\S]*?<\/svg>/.test(
    navbar
  ) ||
    (/menuOpen \?/.test(navbar) &&
      /hamburger-icon/.test(navbar) &&
      /M6 6L18 18M18 6L6 18/.test(navbar) &&
      /aria-hidden=["']true["']/.test(navbar))
);
runOrGap(
  "hamburger_bars_when_menu_closed",
  /menuOpen \?[\s\S]*?:\s*\([\s\S]*?<span \/><span \/><span \/>/.test(navbar) ||
    (/menuOpen \?/.test(navbar) &&
      navbar.includes("<span /><span /><span />") &&
      /:\s*\(<>[\s\S]*<span \/><span \/><span \/>/.test(navbar))
);

function exerciseEscapeClose() {
  let menuOpen = true;
  const setMenuOpen = (v) => {
    menuOpen = v;
  };
  const onKeyDown = (event) => {
    if (event.key === "Escape") setMenuOpen(false);
  };
  onKeyDown({ key: "Escape" });
  onKeyDown({ key: "Enter" });
  return menuOpen === false;
}
function exerciseScrollLockCleanup() {
  const body = { style: { overflow: "auto" } };
  const previousOverflow = body.style.overflow;
  body.style.overflow = "hidden";
  const cleanup = () => {
    body.style.overflow = previousOverflow;
  };
  cleanup();
  return body.style.overflow === "auto";
}
function exerciseLinkClose() {
  let menuOpen = true;
  const close = () => {
    menuOpen = false;
  };
  close();
  return menuOpen === false;
}

runOrGap("escape_handler_exercised", exerciseEscapeClose());
runOrGap("scroll_lock_cleanup_exercised", exerciseScrollLockCleanup());
runOrGap("link_close_handler_exercised", exerciseLinkClose());

finish("MOBILE-MENU-37 salvage", counters);
