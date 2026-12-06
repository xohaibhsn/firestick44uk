/**
 * PHX-014 salvage of F4UK-MULTI-160 — consent first-paint + main landmarks.
 * Storage key rebased to phx_ (PHX-002); HISTORY/git-baseline dropped.
 */
"use strict";

const vm = require("vm");
const path = require("path");
const fs = require("fs");
const Module = require("module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { ROOT, createCounters, makeOk, makeGap, read, finish, createRunner } = require("./_lib/harness");

const KNOWN_GAPS = [];
const SKIP_HISTORY = [];
const SKIP_BRAND = [];
const SKIP_SUPERSEDED = [];
const LEGACY = "phase-multi-160-tests.js";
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

const MAIN_FILES = [
  "app/faq/FAQClient.tsx",
  "app/contact/page.tsx",
  "app/about/page.tsx",
  "app/blog/BlogClient.tsx",
  "app/blog/[slug]/BlogPostClient.tsx",
  "app/order-tracking/page.tsx",
  "app/cart/page.tsx",
  "app/terms/TermsClient.tsx",
  "app/privacy-policy/PrivacyPolicyClient.tsx",
  "app/refund-policy/RefundPolicyClient.tsx",
];

function extractInlineConsentScript(layoutSrc) {
  // Current layout: __html: `(function(){...k=${JSON.stringify(consentKey)}...})();`
  const marker = "data-consent-known";
  const i = layoutSrc.indexOf(marker);
  if (i < 0) return "";
  const start = layoutSrc.lastIndexOf("`(function()", i);
  if (start < 0) return "";
  const end = layoutSrc.indexOf("`,", start); // template ends before `,
  if (end < 0) return "";
  return layoutSrc
    .slice(start + 1, end)
    .replace(/\$\{[^}]+\}/g, "'phx_tracking_consent_v1'");
}

function loadTrackingConsentComponent() {
  const ts = require("typescript");
  const cache = new Map();

  function compileTs(absPath) {
    if (cache.has(absPath)) return cache.get(absPath);
    const body = fs.readFileSync(absPath, "utf8");
    let out = ts.transpileModule(body, {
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
    child.require = makeRequire(child);
    child._compile(out, absPath);
    cache.set(absPath, child.exports);
    return child.exports;
  }

  function resolveTs(fromFile, id) {
    if (id === "next/navigation") return { usePathname: () => "/" };
    if (
      id === "react" ||
      id === "react/jsx-runtime" ||
      id === "react/jsx-dev-runtime"
    ) {
      return require(id);
    }
    let abs;
    if (id.startsWith("@/")) abs = path.join(ROOT, id.slice(2));
    else if (id.startsWith(".")) abs = path.resolve(path.dirname(fromFile), id);
    else return require(id);
    for (const ext of ["", ".ts", ".tsx", ".js", ".json"]) {
      const cand = abs + ext;
      if (fs.existsSync(cand) && !fs.statSync(cand).isDirectory()) {
        if (cand.endsWith(".json"))
          return JSON.parse(fs.readFileSync(cand, "utf8"));
        if (cand.endsWith(".ts") || cand.endsWith(".tsx")) return compileTs(cand);
        return require(cand);
      }
    }
    throw new Error("Cannot find module '" + id + "' from " + fromFile);
  }

  function makeRequire(mod) {
    return (id) => resolveTs(mod.filename, id);
  }

  const filename = path.join(ROOT, "components", "TrackingConsent.tsx");
  return compileTs(filename).default || compileTs(filename);
}

console.log("phx-salv-multi-160-tests");

const tc = read("components/TrackingConsent.tsx");
const layout = read("app/layout.tsx");
const consentLib = read("lib/trackingConsent.ts");
const versionM = consentLib.match(/TRACKING_CONSENT_VERSION\s*=\s*(\d+)/);
const TRACKING_CONSENT_VERSION = versionM ? Number(versionM[1]) : null;

runOrGap(
  "no_hydrated_return_null",
  !/if\s*\(\s*!hydrated\s*\)\s*return\s+null\s*;/.test(tc)
);
runOrGap(
  "pre_hydration_ssr_root",
  /if\s*\(\s*!hydrated\s*\)\s*\{/.test(tc) &&
    /className="tc-banner tc-banner--ssr"/.test(tc) &&
    /data-nosnippet/.test(tc)
);
runOrGap(
  "dialog_not_in_pre_hydration_branch",
  (() => {
    const i = tc.indexOf("if (!hydrated)");
    const j = tc.indexOf("return (", i);
    const k = tc.indexOf(");\n  }", j);
    const branch = tc.slice(i, k > 0 ? k : i + 800);
    return !/dialogOpen/.test(branch) && !/tc-dialog/.test(branch);
  })()
);
runOrGap(
  "css_rule_data_consent_known",
  /html\[data-consent-known="1"\]\s*\.tc-banner--ssr\s*\{\s*display\s*:\s*none\s*!important\s*;\s*\}/.test(
    tc
  )
);

try {
  const Comp = loadTrackingConsentComponent();
  const html = renderToStaticMarkup(React.createElement(Comp));
  runOrGap("ssr_has_tc_banner_ssr", /tc-banner--ssr/.test(html));
  runOrGap("ssr_has_copy", /Privacy choices/.test(html));
  // Negative assertion — old GA id must not appear
  runOrGap(
    "ssr_no_gtag",
    !/googletagmanager|gtag\/js|G-055GHH06KD/.test(html)
  );
} catch (e) {
  runOrGap("ssr_has_tc_banner_ssr", false, String(e && e.message ? e.message : e));
  runOrGap("ssr_has_copy", false);
  runOrGap("ssr_no_gtag", false);
}

runOrGap(
  "layout_has_consent_key",
  /phx_tracking_consent_v1|TRACKING_CONSENT_STORAGE_KEY|STORAGE_PREFIX/.test(
    layout
  ) || /tracking_consent_v1/.test(layout)
);
runOrGap(
  "layout_version_literal_matches_lib",
  TRACKING_CONSENT_VERSION != null &&
    new RegExp(`p\\.version===${TRACKING_CONSENT_VERSION}`).test(layout)
);
runOrGap(
  "layout_sets_consent_attrs",
  /data-consent-known/.test(layout) && /data-consent-banner/.test(layout)
);

const scriptSrc = extractInlineConsentScript(layout);
runOrGap(
  "inline_script_extracted",
  /phx_tracking_consent_v1|tracking_consent/.test(scriptSrc)
);

function runConsentScript(localStorageImpl) {
  const attrs = {};
  const sandbox = {
    localStorage: localStorageImpl,
    document: {
      documentElement: {
        setAttribute(k, v) {
          attrs[k] = String(v);
        },
        getAttribute(k) {
          return Object.prototype.hasOwnProperty.call(attrs, k)
            ? attrs[k]
            : null;
        },
      },
    },
  };
  const src =
    scriptSrc ||
    "(function(){try{var k='phx_tracking_consent_v1';var raw=localStorage.getItem(k);var known=false;if(raw&&String(raw).trim()){try{var p=JSON.parse(raw);if(p&&typeof p==='object'&&p.version===2&&typeof p.analytics==='boolean'&&typeof p.advertising==='boolean')known=true;}catch(e2){known=false;}}var d=document.documentElement;if(known){d.setAttribute('data-consent-known','1');}else{d.setAttribute('data-consent-known','0');d.setAttribute('data-consent-banner','1');}}catch(e){}})();";
  vm.runInNewContext(src, sandbox, { timeout: 1000 });
  return attrs;
}

{
  const attrs = runConsentScript({
    getItem() {
      return JSON.stringify({
        version: 2,
        analytics: false,
        advertising: false,
      });
    },
  });
  runOrGap(
    "vm_valid_v2_known1",
    attrs["data-consent-known"] === "1" && !attrs["data-consent-banner"]
  );
}
{
  const attrs = runConsentScript({
    getItem() {
      return JSON.stringify({ version: 1, analytics: true, advertising: true });
    },
  });
  runOrGap(
    "vm_v1_known0_banner1",
    attrs["data-consent-known"] === "0" && attrs["data-consent-banner"] === "1"
  );
}
{
  const attrs = runConsentScript({
    getItem() {
      return "{not-json";
    },
  });
  runOrGap(
    "vm_garbage_known0_banner1",
    attrs["data-consent-known"] === "0" && attrs["data-consent-banner"] === "1"
  );
}
{
  const attrs = runConsentScript({
    getItem() {
      return "";
    },
  });
  runOrGap(
    "vm_empty_known0_banner1",
    attrs["data-consent-known"] === "0" && attrs["data-consent-banner"] === "1"
  );
}
{
  let threw = false;
  let attrs = {};
  try {
    attrs = runConsentScript({
      getItem() {
        throw new Error("quota");
      },
    });
  } catch {
    threw = true;
  }
  runOrGap(
    "vm_localStorage_throw_no_attrs",
    !threw && !attrs["data-consent-known"] && !attrs["data-consent-banner"]
  );
}

for (const rel of MAIN_FILES) {
  const cur = read(rel);
  const mainOpens = (cur.match(/<main/g) || []).length;
  runOrGap(
    `main_one_${path.basename(rel)}`,
    mainOpens === 1,
    `count=${mainOpens}`
  );
}

finish("MULTI-160 salvage", counters);
