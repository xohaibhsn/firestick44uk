/**
 * F4UK-MULTI-160 — speed fix 2 (consent first-paint + <main> landmarks; source/SSR; no network).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { spawnSync } = require("child_process");
const Module = require("module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const ROOT = path.resolve(__dirname, "..");
const BASE = "79be66f2de7e4a5146891ae3278235136b321918";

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

const APPROVED = new Set([
  "components/TrackingConsent.tsx",
  "app/layout.tsx",
  ...MAIN_FILES,
  "scripts/phase-multi-160-tests.js",
]);

let passed = 0;
let failed = 0;

function ok(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`PASS  ${name}${detail ? " — " + detail : ""}`);
  } else {
    failed++;
    console.log(`FAIL  ${name}${detail ? " — " + detail : ""}`);
  }
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function gitShow(sha, rel) {
  const r = spawnSync("git", ["show", `${sha}:${rel}`], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
  return r.status === 0 ? r.stdout : "";
}

function extractTKeys(src) {
  const keys = [];
  const re = /\bt\(\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(src))) keys.push(m[1]);
  return keys.sort();
}

function extractHrefs(src) {
  const keys = [];
  const re = /\bhref\s*=\s*(?:\{([^}]*)\}|"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(src))) {
    keys.push((m[1] || m[2] || m[3] || "").replace(/\s+/g, " ").trim());
  }
  return keys.sort();
}

function extractClassNames(src) {
  const keys = [];
  const re = /className=(?:\{`([^`]*)`\}|\{([^}]*)\}|"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(src))) {
    keys.push((m[1] || m[2] || m[3] || m[4] || "").replace(/\s+/g, " ").trim());
  }
  return keys.sort();
}

function sameMultiset(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function extractBannerCopy(src) {
  const m = src.match(/<p className="tc-banner-copy">([\s\S]*?)<\/p>/);
  return m ? m[1] : "";
}

function extractInlineConsentScript(layoutSrc) {
  const m = layoutSrc.match(
    /dangerouslySetInnerHTML=\{\{\s*__html:\s*"(\(function\(\)\{try\{var k='firestick_tracking_consent_v1'[\s\S]*?\}\)\(\);)"/
  );
  if (m) return m[1].replace(/\\"/g, '"');
  // fallback: find the __html string containing the key
  const i = layoutSrc.indexOf("firestick_tracking_consent_v1");
  if (i < 0) return "";
  const start = layoutSrc.lastIndexOf('"(function()', i);
  const end = layoutSrc.indexOf('")()', i);
  if (start < 0 || end < 0) return "";
  return layoutSrc.slice(start + 1, end + 3).replace(/\\"/g, '"');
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
    if (id === "react" || id === "react/jsx-runtime" || id === "react/jsx-dev-runtime") {
      return require(id);
    }
    let abs;
    if (id.startsWith("@/")) abs = path.join(ROOT, id.slice(2));
    else if (id.startsWith(".")) abs = path.resolve(path.dirname(fromFile), id);
    else return require(id);
    for (const ext of ["", ".ts", ".tsx", ".js", ".json"]) {
      const cand = abs + ext;
      if (fs.existsSync(cand) && !fs.statSync(cand).isDirectory()) {
        if (cand.endsWith(".json")) return JSON.parse(fs.readFileSync(cand, "utf8"));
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

function main() {
  console.log("phase-multi-160-tests");
  console.log(`BASE=${BASE}`);

  const tc = read("components/TrackingConsent.tsx");
  const tcBase = gitShow(BASE, "components/TrackingConsent.tsx");
  const layout = read("app/layout.tsx");
  const layoutBase = gitShow(BASE, "app/layout.tsx");
  const consentLib = read("lib/trackingConsent.ts");
  const versionM = consentLib.match(/TRACKING_CONSENT_VERSION\s*=\s*(\d+)/);
  const TRACKING_CONSENT_VERSION = versionM ? Number(versionM[1]) : null;

  // TrackingConsent contracts
  ok("no_hydrated_return_null", !/if\s*\(\s*!hydrated\s*\)\s*return\s+null\s*;/.test(tc));
  ok(
    "pre_hydration_ssr_root",
    /if\s*\(\s*!hydrated\s*\)\s*\{/.test(tc) &&
      /className="tc-banner tc-banner--ssr"/.test(tc) &&
      /data-nosnippet/.test(tc)
  );
  ok(
    "banner_copy_identical_vs_base",
    extractBannerCopy(tc) === extractBannerCopy(tcBase) &&
      extractBannerCopy(tc).length > 40
  );
  ok(
    "dialog_not_in_pre_hydration_branch",
    (() => {
      const i = tc.indexOf("if (!hydrated)");
      const j = tc.indexOf("return (", i);
      const k = tc.indexOf(");\n  }", j);
      const branch = tc.slice(i, k > 0 ? k : i + 800);
      return !/dialogOpen/.test(branch) && !/tc-dialog/.test(branch);
    })()
  );
  ok(
    "css_rule_data_consent_known",
    /html\[data-consent-known="1"\]\s*\.tc-banner--ssr\s*\{\s*display\s*:\s*none\s*!important\s*;\s*\}/.test(
      tc
    )
  );

  // SSR render
  try {
    const Comp = loadTrackingConsentComponent();
    const html = renderToStaticMarkup(React.createElement(Comp));
    ok("ssr_has_tc_banner_ssr", /tc-banner--ssr/.test(html));
    ok("ssr_has_copy", /Privacy choices/.test(html));
    ok("ssr_no_gtag", !/googletagmanager|gtag\/js|G-055GHH06KD/.test(html));
  } catch (e) {
    ok("ssr_has_tc_banner_ssr", false, String(e && e.message ? e.message : e));
    ok("ssr_has_copy", false);
    ok("ssr_no_gtag", false);
  }

  // layout.tsx: only MULTI-160 script + noscript vs BASE
  const LAYOUT_BLOCK = `
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var k='firestick_tracking_consent_v1';var raw=localStorage.getItem(k);var known=false;if(raw&&String(raw).trim()){try{var p=JSON.parse(raw);if(p&&typeof p==='object'&&p.version===2&&typeof p.analytics==='boolean'&&typeof p.advertising==='boolean')known=true;}catch(e2){known=false;}}var d=document.documentElement;if(known){d.setAttribute('data-consent-known','1');}else{d.setAttribute('data-consent-known','0');d.setAttribute('data-consent-banner','1');}}catch(e){}})();",
          }}
        />
        <noscript>
          <style>{".tc-banner--ssr{display:none!important}"}</style>
        </noscript>`;
  const layoutNorm = layout.replace(/\r\n/g, "\n");
  const layoutBaseNorm = layoutBase.replace(/\r\n/g, "\n");
  const strippedLayout = layoutNorm.replace(LAYOUT_BLOCK.replace(/\r\n/g, "\n"), "");
  ok("layout_only_multi160_head_diff", strippedLayout === layoutBaseNorm);
  ok("layout_has_consent_key", /firestick_tracking_consent_v1/.test(layout));
  ok(
    "layout_version_literal_matches_lib",
    TRACKING_CONSENT_VERSION != null &&
      new RegExp(`p\\.version===${TRACKING_CONSENT_VERSION}`).test(layout)
  );
  ok(
    "layout_sets_consent_attrs",
    /data-consent-known/.test(layout) && /data-consent-banner/.test(layout)
  );
  ok(
    "layout_jsonld_fonts_meta_byte_identical",
    (() => {
      // Compare organization JSON-LD region + fonts link + verification meta via stripped equality
      return strippedLayout === layoutBaseNorm;
    })()
  );

  // Inline script behaviour in vm
  const scriptSrc = extractInlineConsentScript(layout);
  ok("inline_script_extracted", scriptSrc.includes("firestick_tracking_consent_v1"));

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
            return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
          },
        },
      },
    };
    vm.runInNewContext(scriptSrc, sandbox, { timeout: 1000 });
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
    ok(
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
    ok(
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
    ok(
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
    ok(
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
    } catch (e) {
      threw = true;
    }
    ok(
      "vm_localStorage_throw_no_attrs",
      !threw &&
        !attrs["data-consent-known"] &&
        !attrs["data-consent-banner"]
    );
  }

  // <main> landmarks
  for (const rel of MAIN_FILES) {
    const cur = read(rel);
    const base = gitShow(BASE, rel);
    const mainOpens = (cur.match(/<main/g) || []).length;
    ok(`main_one_${path.basename(rel)}`, mainOpens === 1, `count=${mainOpens}`);
    ok(
      `tkeys_${path.basename(rel)}`,
      sameMultiset(extractTKeys(cur), extractTKeys(base))
    );
    ok(
      `hrefs_${path.basename(rel)}`,
      sameMultiset(extractHrefs(cur), extractHrefs(base))
    );
    ok(
      `classNames_${path.basename(rel)}`,
      sameMultiset(extractClassNames(cur), extractClassNames(base))
    );
  }

  // Scope guard
  const phaseTestRe = /^scripts\/phase-[a-z0-9-]+-tests\.js$/;
  const names = new Set();
  for (const args of [
    ["diff", "--name-only", `${BASE}..HEAD`],
    ["diff", "--name-only"],
    ["diff", "--name-only", "--cached"],
    ["ls-files", "--others", "--exclude-standard"],
  ]) {
    const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
    for (const n of (r.stdout || "")
      .split(/\r?\n/)
      .map((s) => s.trim().replace(/\\/g, "/"))
      .filter(Boolean))
      names.add(n);
  }
  const bad = [...names].filter((n) => !APPROVED.has(n) && !phaseTestRe.test(n));
  ok("scope_guard", bad.length === 0, bad.join(",") || "ok");

  console.log(`\nMULTI-160 results: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main();
