/**
 * PHX-010 — HYDRATION-HOME-418: SeasonalHomePromoStrip mounted gate.
 * Static + SSR parity via react-dom/server; post-mount via manual effect harness.
 * No new packages (no react-test-renderer / jsdom).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const Module = require("module");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const React = require("react");
const { renderToString } = require("react-dom/server");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..");
const BASE = "b630725bc86b2380d4d6e9bd06200c0227960cac";
const PROMO = "components/home/SeasonalHomePromoStrip.tsx";
const CARD = "components/product/SeasonalCardCountdown.tsx";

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

function sha256(s) {
  return crypto.createHash("sha256").update(s).digest("hex");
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

console.log("phx-010-tests");

// ── Static source checks ───────────────────────────────────────────────────
{
  console.log("\n# static SeasonalHomePromoStrip");
  const src = read(PROMO);

  ok(
    "mounted_gate_useState",
    /const \[mounted,\s*setMounted\]\s*=\s*useState\(false\)/.test(src)
  );
  ok(
    "mounted_gate_effect",
    /useEffect\(\s*\(\)\s*=>\s*setMounted\(true\)\s*,\s*\[\s*\]\s*\)/.test(src)
  );
  ok(
    "remaining_gated_by_mounted",
    /mounted\s*&&\s*ticking\s*&&\s*endMs\s*!=\s*null/.test(src)
  );
  ok(
    "ended_gated_by_mounted",
    /const ended\s*=\s*mounted\s*&&\s*remainingSec\s*!=\s*null\s*&&\s*remainingSec\s*<=\s*0/.test(
      src
    )
  );
  ok(
    "compact_gated_by_mounted",
    /const compact\s*=\s*\n?\s*mounted\s*&&\s*remainingSec\s*!=\s*null/.test(src) ||
      /mounted\s*&&\s*remainingSec\s*!=\s*null\s*\n?\s*\?\s*formatSeasonalCompactHms/.test(src)
  );
  ok(
    "hide_only_after_mount",
    /if\s*\(\s*mounted\s*&&\s*\(\s*hidden\s*\|\|\s*ended\s*\)\s*\)\s*return\s*null/.test(src)
  );
  ok(
    "onEnded_gated_by_mounted",
    /if\s*\(\s*!mounted\s*\|\|\s*!ended\s*\|\|\s*endedNotified\.current\s*\)\s*return/.test(src)
  );
  ok(
    "placeholder_constant",
    /COUNTDOWN_PLACEHOLDER\s*=\s*["']--:--:--["']/.test(src)
  );
  ok(
    "pill_tabular_nums",
    /fontVariantNumeric:\s*["']tabular-nums["']/.test(src)
  );
  ok(
    "pill_min_width",
    /minWidth:\s*COUNTDOWN_PILL_MIN_CH/.test(src) &&
      /COUNTDOWN_PILL_MIN_CH\s*=\s*["']11ch["']/.test(src)
  );
  ok(
    "testid_unchanged",
    /data-testid="seasonal-home-promo"/.test(src) &&
      /data-testid="seasonal-home-promo-countdown"/.test(src) &&
      /data-testid="seasonal-home-promo-cta"/.test(src)
  );
  ok(
    "aria_label_shape_unchanged",
    /\$\{text\} — opens offer/.test(src)
  );

  // SeasonalCardCountdown byte-identical vs BASE (git object hashes; avoids CRLF decode skew)
  const hashNow = spawnSync("git", ["hash-object", CARD], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const hashBase = spawnSync("git", ["rev-parse", `${BASE}:${CARD}`], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const nowOid = String(hashNow.stdout || "").trim();
  const baseOid = String(hashBase.stdout || "").trim();
  ok(
    "SeasonalCardCountdown_byte_identical",
    nowOid === baseOid && nowOid.length === 40,
    `${nowOid.slice(0, 12)} vs ${baseOid.slice(0, 12)}`
  );
  void gitShow;
  void sha256;
}

// ── Load component with controllable clock / ticker ────────────────────────
const compileCache = new Map();

function loadPromoModule(opts = {}) {
  const clockMs = opts.clockMs != null ? opts.clockMs : Date.now();
  const effects = [];
  const states = [];
  const refs = [];
  let stateIdx = 0;
  let effectIdx = 0;
  let refIdx = 0;

  const reactStub = {
    ...React,
    useState(init) {
      const i = stateIdx++;
      if (states[i] === undefined) {
        states[i] = typeof init === "function" ? init() : init;
      }
      const set = (v) => {
        states[i] = typeof v === "function" ? v(states[i]) : v;
      };
      return [states[i], set];
    },
    useEffect(fn) {
      const i = effectIdx++;
      effects[i] = fn;
    },
    useRef(init) {
      const i = refIdx++;
      if (refs[i] === undefined) refs[i] = { current: init };
      return refs[i];
    },
  };

  function compileTs(absPath, stubs) {
    const key = absPath;
    const src = fs.readFileSync(absPath, "utf8");
    let out = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2019,
        jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
      fileName: absPath,
    }).outputText;
    if (absPath.endsWith(".tsx") || /React\.createElement|_jsx/.test(out)) {
      out = 'var React = require("react");\n' + out;
    }
    const child = new Module(absPath, module);
    child.filename = absPath;
    child.paths = Module._nodeModulePaths(path.dirname(absPath));
    const orig = child.require.bind(child);
    child.require = (id) => {
      if (Object.prototype.hasOwnProperty.call(stubs, id)) return stubs[id];
      if (id === "react" || id === "react/jsx-runtime" || id === "react/jsx-dev-runtime") {
        return id === "react" ? stubs.react || React : require(id);
      }
      if (id.startsWith("@/")) {
        const mapped = id.slice(2);
        for (const c of [
          path.join(ROOT, mapped + ".ts"),
          path.join(ROOT, mapped + ".tsx"),
          path.join(ROOT, mapped + ".js"),
        ]) {
          if (fs.existsSync(c)) return compileTs(c, stubs);
        }
      }
      if (id.startsWith("./") || id.startsWith("../")) {
        const resolved = path.normalize(path.join(path.dirname(absPath), id));
        for (const c of [resolved + ".ts", resolved + ".tsx", resolved + ".js"]) {
          if (fs.existsSync(c)) return compileTs(c, stubs);
        }
      }
      return orig(id);
    };
    child._compile(out, absPath);
    return child.exports;
  }

  const stubs = {
    react: reactStub,
    "@/hooks/useSharedSecondTicker": {
      useSharedSecondTicker() {
        return clockMs;
      },
    },
  };

  const mod = compileTs(path.join(ROOT, PROMO), stubs);
  void compileCache;

  return {
    Component: mod.default || mod,
    runEffects() {
      const pending = effects.slice();
      effects.length = 0;
      effectIdx = 0;
      for (const fn of pending) {
        if (typeof fn === "function") fn();
      }
    },
    resetHooks() {
      stateIdx = 0;
      effectIdx = 0;
      refIdx = 0;
    },
    getStates: () => states,
    reactStub,
    effects,
    states,
  };
}

function utcSqlFromMs(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
  );
}

// ── SSR parity: clock must not affect pre-mount markup ─────────────────────
{
  console.log("\n# SSR parity (pre-effect)");
  const T1 = Date.UTC(2026, 5, 15, 12, 0, 0);
  const endsAt = utcSqlFromMs(T1 + 3600_000); // 1h ahead of T1

  const origNow = Date.now;
  try {
    Date.now = () => T1;
    const a = loadPromoModule({ clockMs: T1 });
    a.resetHooks();
    const htmlServer = renderToString(
      React.createElement(a.Component, {
        text: "Summer deal is live",
        cta: "Shop now",
        href: "/products",
        endsAt,
        promoStyle: "classic",
      })
    );

    Date.now = () => T1 + 7000;
    const b = loadPromoModule({ clockMs: T1 + 7000 });
    b.resetHooks();
    const htmlClientPreEffect = renderToString(
      React.createElement(b.Component, {
        text: "Summer deal is live",
        cta: "Shop now",
        href: "/products",
        endsAt,
        promoStyle: "classic",
      })
    );

    ok(
      "ssr_parity_clock_independent",
      htmlServer === htmlClientPreEffect,
      htmlServer === htmlClientPreEffect
        ? "identical"
        : `len ${htmlServer.length} vs ${htmlClientPreEffect.length}`
    );
    ok(
      "ssr_shows_placeholder",
      htmlServer.includes("--:--:--") &&
        htmlServer.includes("seasonal-home-promo-countdown") &&
        htmlServer.includes(" · ends in "),
      "placeholder + pill present"
    );
    ok(
      "ssr_shows_bar_not_null",
      htmlServer.includes('data-testid="seasonal-home-promo"'),
      "bar rendered"
    );
  } finally {
    Date.now = origNow;
  }
}

// ── Ended-on-server: still renders bar pre-mount; after mount hides + onEnded
{
  console.log("\n# ended-on-server + mount harness");
  // Limitation: no react-test-renderer/jsdom — manual useState/useEffect harness.
  const T1 = Date.UTC(2026, 5, 15, 12, 0, 0);
  const endsAtPast = utcSqlFromMs(T1 - 60_000);
  const origNow = Date.now;
  try {
    Date.now = () => T1;
    const harness = loadPromoModule({ clockMs: T1 });
    harness.resetHooks();
    let onEndedCount = 0;
    const props = {
      text: "Summer deal is live",
      cta: "Shop now",
      href: "/products",
      endsAt: endsAtPast,
      promoStyle: "classic",
      onEnded: () => {
        onEndedCount++;
      },
    };

    const htmlPre = renderToString(React.createElement(harness.Component, props));
    ok(
      "ended_server_still_renders_placeholder_bar",
      htmlPre.includes('data-testid="seasonal-home-promo"') &&
        htmlPre.includes("--:--:--"),
      "bar+placeholder pre-mount"
    );

    // Simulate mount: re-render with same hook state store after effects set mounted=true
    // First render registered effects; run them to setMounted(true), then re-render.
    harness.runEffects();
    harness.resetHooks();
    // After setMounted(true), next render should compute ended and return null;
    // then the ended effect fires onEnded.
    const htmlPost = renderToString(React.createElement(harness.Component, props));
    harness.runEffects();

    ok(
      "ended_after_mount_hides",
      htmlPost === "" || htmlPost === "<!-- -->" || !htmlPost.includes("seasonal-home-promo"),
      `post=${JSON.stringify(htmlPost).slice(0, 80)}`
    );
    ok(
      "onEnded_once_after_mount",
      onEndedCount === 1,
      `onEndedCount=${onEndedCount}`
    );

    // endsAt change resets — new future endsAt should show bar again after reset effect
    harness.resetHooks();
    const future = utcSqlFromMs(T1 + 7200_000);
    const props2 = { ...props, endsAt: future, onEnded: () => { onEndedCount++; } };
    // New harness for clean state (endsAt change on same instance is better with fresh module)
    const h2 = loadPromoModule({ clockMs: T1 });
    h2.resetHooks();
    let ended2 = 0;
    const htmlFuturePre = renderToString(
      React.createElement(h2.Component, {
        text: "Summer deal is live",
        cta: "Shop now",
        href: "/products",
        endsAt: future,
        promoStyle: "classic",
        onEnded: () => {
          ended2++;
        },
      })
    );
    ok(
      "future_endsAt_premount_shows_bar",
      htmlFuturePre.includes("--:--:--") && htmlFuturePre.includes("seasonal-home-promo"),
      "future placeholder"
    );
    void ended2;
    void props2;
  } finally {
    Date.now = origNow;
  }
}

// ── Placeholder width proof (static + rendered style) ──────────────────────
{
  console.log("\n# placeholder width proof");
  const src = read(PROMO);
  ok(
    "min_width_fits_9d_235959",
    /COUNTDOWN_PILL_MIN_CH\s*=\s*["']11ch["']/.test(src) &&
      "9d 23:59:59".length === 11,
    '11ch === length of "9d 23:59:59"'
  );
  const T1 = Date.UTC(2026, 5, 15, 12, 0, 0);
  const harness = loadPromoModule({ clockMs: T1 });
  harness.resetHooks();
  const html = renderToString(
    React.createElement(harness.Component, {
      text: "X",
      cta: "Y",
      href: "/",
      endsAt: utcSqlFromMs(T1 + 86400_000),
      promoStyle: "classic",
    })
  );
  ok(
    "rendered_pill_has_minWidth_11ch",
    /min-width:\s*11ch/.test(html) || /minWidth:\s*["']?11ch["']?/.test(html),
    "style present in SSR HTML"
  );
  ok(
    "rendered_pill_has_tabular_nums",
    /tabular-nums/.test(html),
    "tabular-nums in SSR HTML"
  );
}

console.log(`\nphx-010-tests: ${passed} passed, ${failed} failed`);
console.log(
  "NOTE: post-mount assertions use a manual useState/useEffect harness (no react-test-renderer/jsdom in deps)."
);
process.exit(failed ? 1 : 0);
