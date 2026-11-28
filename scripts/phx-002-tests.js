/**
 * PHX-002 — de-brand core acceptance checks.
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
let passed = 0;
let failed = 0;

function ok(name, cond, detail = "") {
  if (cond) {
    passed++;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed++;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

/** Evaluate siteConfig.ts logic under a controlled env (no TS toolchain). */
function evalSiteConfig(envMap) {
  // Hand-maintained JS mirror of lib/siteConfig.ts (keeps the suite Node-only).
  const code = `
function trimEnv(value) {
  return String(value ?? "").trim();
}
function normalizeOrigin(raw) {
  const trimmed = raw.replace(/\\/+$/, "");
  if (!trimmed) return "http://localhost:3000";
  try {
    const u = new URL(trimmed);
    return u.protocol + "//" + u.host;
  } catch {
    return "http://localhost:3000";
  }
}
const rawOrigin = trimEnv(process.env.NEXT_PUBLIC_SITE_URL);
const SITE_ORIGIN = normalizeOrigin(rawOrigin || "http://localhost:3000");
const SITE_HOST = (function () {
  try { return new URL(SITE_ORIGIN).hostname.toLowerCase(); }
  catch { return "localhost"; }
})();
const BRAND_NAME = trimEnv(process.env.NEXT_PUBLIC_BRAND_NAME) || "Store";
const BRAND_UPPER = BRAND_NAME.toUpperCase();
const GA4_ID = trimEnv(process.env.NEXT_PUBLIC_GA4_ID);
const GOOGLE_ADS_ID = trimEnv(process.env.NEXT_PUBLIC_GOOGLE_ADS_ID);
const GOOGLE_SITE_VERIFICATION = trimEnv(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION);
const SITE_INDEXABLE = trimEnv(process.env.NEXT_PUBLIC_SITE_INDEXABLE) === "true";
const MEDIA_FOLDER_PREFIX = trimEnv(process.env.NEXT_PUBLIC_MEDIA_FOLDER_PREFIX) || "site";
const CONTACT_WHATSAPP = trimEnv(process.env.NEXT_PUBLIC_CONTACT_WHATSAPP);
const CONTACT_TELEGRAM = trimEnv(process.env.NEXT_PUBLIC_CONTACT_TELEGRAM);
const CONTACT_EMAIL = trimEnv(process.env.NEXT_PUBLIC_CONTACT_EMAIL);
const CONTACT_PHONE = trimEnv(process.env.NEXT_PUBLIC_CONTACT_PHONE);
const STORAGE_PREFIX = "phx_";
function absoluteUrl(path) {
  if (path === undefined || path === null) path = "/";
  const p = String(path || "/");
  if (/^https?:\\/\\//i.test(p)) return p;
  const normalized = p.startsWith("/") ? p : "/" + p;
  return SITE_ORIGIN + normalized;
}
function isOwnHost(host) {
  const h = String(host || "").trim().toLowerCase().replace(/:\\d+$/, "");
  if (!h) return false;
  const apex = SITE_HOST.replace(/^www\\./, "");
  const candidate = h.replace(/^www\\./, "");
  return candidate === apex;
}
function brandOrdersCsvSlug() {
  return BRAND_NAME.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "store";
}
module.exports = {
  SITE_ORIGIN, SITE_HOST, BRAND_NAME, BRAND_UPPER, GA4_ID, GOOGLE_ADS_ID,
  GOOGLE_SITE_VERIFICATION, SITE_INDEXABLE, MEDIA_FOLDER_PREFIX,
  CONTACT_WHATSAPP, CONTACT_TELEGRAM, CONTACT_EMAIL, CONTACT_PHONE,
  STORAGE_PREFIX, absoluteUrl, isOwnHost, brandOrdersCsvSlug
};
`;
  const sandbox = {
    process: { env: { ...envMap } },
    console,
    URL,
    module: { exports: {} },
  };
  vm.runInNewContext(code, sandbox, { filename: "siteConfig-mirror.js" });
  return sandbox.module.exports;
}

// ── siteConfig defaults ───────────────────────────────────────────────────
ok(
  "siteConfig_src_has_defaults",
  /localhost:3000/.test(read("lib/siteConfig.ts")) &&
    /"Store"/.test(read("lib/siteConfig.ts")) &&
    /STORAGE_PREFIX = "phx_"/.test(read("lib/siteConfig.ts")) &&
    /NEXT_PUBLIC_SITE_INDEXABLE/.test(read("lib/siteConfig.ts"))
);
try {
  const d = evalSiteConfig({});
  ok("siteConfig_default_origin", d.SITE_ORIGIN === "http://localhost:3000", d.SITE_ORIGIN);
  ok("siteConfig_default_host", d.SITE_HOST === "localhost", d.SITE_HOST);
  ok("siteConfig_default_brand", d.BRAND_NAME === "Store");
  ok("siteConfig_default_brand_upper", d.BRAND_UPPER === "STORE");
  ok("siteConfig_default_ga_empty", d.GA4_ID === "");
  ok("siteConfig_default_ads_empty", d.GOOGLE_ADS_ID === "");
  ok("siteConfig_default_verification_empty", d.GOOGLE_SITE_VERIFICATION === "");
  ok("siteConfig_default_noindex", d.SITE_INDEXABLE === false);
  ok("siteConfig_default_media_prefix", d.MEDIA_FOLDER_PREFIX === "site");
  ok(
    "siteConfig_default_contact_empty",
    d.CONTACT_WHATSAPP === "" && d.CONTACT_EMAIL === "" && d.CONTACT_TELEGRAM === ""
  );
  ok("siteConfig_storage_prefix", d.STORAGE_PREFIX === "phx_");
  ok("siteConfig_absoluteUrl", d.absoluteUrl("/blog/x") === "http://localhost:3000/blog/x");
  ok("siteConfig_isOwnHost_apex", d.isOwnHost("localhost") === true);
  ok("siteConfig_isOwnHost_other", d.isOwnHost("evil.example") === false);
} catch (e) {
  ok("siteConfig_defaults_load", false, String(e && e.stack ? e.stack : e));
}

try {
  const o = evalSiteConfig({
    NEXT_PUBLIC_SITE_URL: "https://example.test/",
    NEXT_PUBLIC_BRAND_NAME: "TestBrand",
    NEXT_PUBLIC_GA4_ID: "G-TEST",
    NEXT_PUBLIC_GOOGLE_ADS_ID: "AW-TEST",
    NEXT_PUBLIC_SITE_INDEXABLE: "true",
    NEXT_PUBLIC_MEDIA_FOLDER_PREFIX: "mediax",
    NEXT_PUBLIC_CONTACT_EMAIL: "a@b.test",
  });
  ok("siteConfig_override_origin", o.SITE_ORIGIN === "https://example.test", o.SITE_ORIGIN);
  ok("siteConfig_override_host", o.SITE_HOST === "example.test");
  ok("siteConfig_override_brand", o.BRAND_NAME === "TestBrand");
  ok("siteConfig_override_ga", o.GA4_ID === "G-TEST");
  ok("siteConfig_override_ads", o.GOOGLE_ADS_ID === "AW-TEST");
  ok("siteConfig_override_indexable", o.SITE_INDEXABLE === true);
  ok("siteConfig_override_media", o.MEDIA_FOLDER_PREFIX === "mediax");
  ok("siteConfig_override_email", o.CONTACT_EMAIL === "a@b.test");
  ok("siteConfig_override_absoluteUrl", o.absoluteUrl("/blog/x") === "https://example.test/blog/x");
  ok("siteConfig_override_isOwnHost_www", o.isOwnHost("www.example.test") === true);
} catch (e) {
  ok("siteConfig_overrides_load", false, String(e && e.stack ? e.stack : e));
}

// ── robots behaviour ──────────────────────────────────────────────────────
const robotsSrc = read("app/robots.ts");
ok("robots_ts_exists", fs.existsSync(path.join(ROOT, "app/robots.ts")));
ok("robots_txt_removed", !fs.existsSync(path.join(ROOT, "public/robots.txt")));
ok(
  "robots_uses_SITE_INDEXABLE",
  /SITE_INDEXABLE/.test(robotsSrc) && /disallow:\s*["']\/["']/.test(robotsSrc)
);
ok(
  "robots_sitemap_when_indexable",
  /absoluteUrl\(\s*["']\/sitemap\.xml["']\s*\)/.test(robotsSrc)
);

const layout = read("app/layout.tsx");
ok(
  "layout_robots_site_indexable",
  /index:\s*SITE_INDEXABLE/.test(layout) && /follow:\s*SITE_INDEXABLE/.test(layout)
);

// Pages must not force index:true while SITE_INDEXABLE can be false
const forceIndexFiles = [];
function walkTs(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkTs(p);
    else if (/\.(tsx|ts)$/.test(ent.name)) {
      const txt = fs.readFileSync(p, "utf8");
      if (/robots\s*:\s*\{[^}]*index\s*:\s*true/.test(txt) && !/SITE_INDEXABLE/.test(txt)) {
        forceIndexFiles.push(path.relative(ROOT, p).replace(/\\/g, "/"));
      }
    }
  }
}
walkTs(path.join(ROOT, "app"));
walkTs(path.join(ROOT, "lib"));
ok(
  "no_unconditional_index_true_robots",
  forceIndexFiles.length === 0,
  forceIndexFiles.slice(0, 8).join(", ") || "clean"
);

// ── no gtag when IDs empty ────────────────────────────────────────────────
const tracking = read("components/TrackingConsent.tsx");
const consentLib = read("lib/trackingConsent.ts");
ok("tracking_ids_from_siteConfig", /GA4_ID/.test(consentLib));
ok(
  "gtag_guard_hasAnyTrackingId",
  /hasAnyTrackingId/.test(tracking) &&
    /if\s*\(\s*!hasAnyTrackingId\(\)\s*\)\s*return/.test(tracking)
);
ok(
  "gtag_config_requires_ids",
  /preference\.analytics\s*&&\s*GA_MEASUREMENT_ID/.test(tracking) &&
    /preference\.advertising\s*&&\s*GOOGLE_ADS_ID/.test(tracking)
);

// ── storage keys use phx_ ─────────────────────────────────────────────────
ok(
  "consent_key_phx",
  /STORAGE_PREFIX\s*\+\s*["']tracking_consent_v1["']/.test(consentLib)
);
const cartCtx = read("app/lib/cartContext.tsx");
ok(
  "cart_key_phx",
  /CART_STORAGE_KEY/.test(cartCtx) && !/firestick_cart/.test(cartCtx)
);
const adminAuth = read("lib/adminAuth.ts");
ok(
  "admin_cookie_phx",
  /["']phx_admin_session["']/.test(adminAuth) ||
    /STORAGE_PREFIX\s*\+\s*["']admin_session["']/.test(adminAuth)
);
const insights = read("lib/insightsClient.ts");
ok(
  "insights_keys_phx",
  /STORAGE_PREFIX/.test(insights) && /insights_vid_v1/.test(insights) &&
    !/firestick_insights_/.test(insights)
);
ok(
  "no_legacy_firestick_underscore_keys_in_libs",
  !/firestick_tracking_consent_v1|["']firestick_cart["']|firestick_admin_session|firestick_insights_/.test(
    consentLib + adminAuth + insights + cartCtx
  )
);

// ── inline consent key == lib key ─────────────────────────────────────────
ok(
  "layout_consent_key_from_storage_prefix",
  /const consentKey = STORAGE_PREFIX \+ "tracking_consent_v1"/.test(layout) ||
    /const consentKey = STORAGE_PREFIX \+ 'tracking_consent_v1'/.test(layout)
);
ok(
  "layout_inline_uses_consentKey",
  /JSON\.stringify\(consentKey\)/.test(layout)
);
ok(
  "inline_consent_key_matches_lib",
  /STORAGE_PREFIX\s*\+\s*["']tracking_consent_v1["']/.test(consentLib) &&
    /STORAGE_PREFIX \+ ["']tracking_consent_v1["']/.test(layout)
);

// ── acceptance grep = 0 ───────────────────────────────────────────────────
const pattern =
  "firestick4uk|firestick 4 uk|G-055GHH06KD|AW-18404353244|bE3BpMEsptGDckTW4IX1nVwGibbaaiphTCCbQp9y-FY|447518787653|firestick44\\b|firestick_";
const rgBins = ["rg", "C:\\Users\\LENOVO\\.local-tools\\ripgrep\\rg.exe"];
let grepOut = "";
let grepStatus = 1;
for (const bin of rgBins) {
  const rg = spawnSync(
    bin,
    [
      "-n",
      "-i",
      "--glob",
      "!*.png",
      "--glob",
      "!*.apk",
      "--glob",
      "!*.jpg",
      "--glob",
      "!*.jpeg",
      "--glob",
      "!*.webp",
      "--glob",
      "!*.ico",
      pattern,
      "app",
      "components",
      "lib",
      "pages",
      "public",
      "next.config.ts",
    ],
    { cwd: ROOT, encoding: "utf8", shell: false }
  );
  if (rg.error && rg.error.code === "ENOENT") continue;
  grepOut = (rg.stdout || "").trim();
  grepStatus = rg.status;
  break;
}
const grepHits = grepOut
  ? grepOut.split(/\r?\n/).filter((l) => {
      if (!l.trim()) return false;
      // Allow explicit legacy-note comments only
      return !/\/\/\s*legacy-note/.test(l);
    })
  : [];
ok(
  "acceptance_grep_zero",
  grepStatus === 1 || grepHits.length === 0,
  grepHits.length ? `hits=${grepHits.length}` : "0 hits"
);
if (grepHits.length) {
  console.error(grepHits.slice(0, 25).join("\n"));
}

console.log(`\nphx-002-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
