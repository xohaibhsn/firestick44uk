/**
 * WWW → apex permanent host redirect (next.config redirects).
 * Asserts next.config derives www→apex from NEXT_PUBLIC_SITE_URL via wwwToApexRedirects().
 */
const fs = require("fs");
const path = require("path");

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

const nextConfig = fs.readFileSync(path.join(ROOT, "next.config.ts"), "utf8");

ok("redirects_fn_present", /async redirects\(\)/.test(nextConfig));
ok(
  "www_to_apex_helper",
  /function wwwToApexRedirects\s*\(/.test(nextConfig) &&
    /NEXT_PUBLIC_SITE_URL/.test(nextConfig)
);
ok(
  "host_condition_www_dynamic",
  /type:\s*["']host["']/.test(nextConfig) &&
    /value:\s*`www\.\$\{apex\}`/.test(nextConfig)
);
ok(
  "destination_apex_path_dynamic",
  /destination:\s*`\$\{protocol\}\/\/\$\{apex\}\/:path\*`/.test(nextConfig)
);
ok("permanent_true", /permanent:\s*true/.test(nextConfig));
ok(
  "source_path_star",
  /source:\s*["']\/:path\*["']/.test(nextConfig)
);
ok(
  "skips_localhost",
  /host === ["']localhost["']/.test(nextConfig) ||
    /endsWith\(["']\.localhost["']\)/.test(nextConfig)
);
ok(
  "empty_site_url_returns_empty",
  /if \(!raw\) return \[\]/.test(nextConfig)
);
ok(
  "headers_rewrites_preserved",
  /async rewrites\(\)/.test(nextConfig) &&
    /async headers\(\)/.test(nextConfig) &&
    /noStoreHeaders/.test(nextConfig) &&
    /securityHeaders/.test(nextConfig)
);
ok(
  "no_middleware_file",
  !fs.existsSync(path.join(ROOT, "middleware.ts")) &&
    !fs.existsSync(path.join(ROOT, "middleware.js"))
);
ok(
  "product_slug_redirects_not_in_next_config",
  !/world-cup-offer-3-years/.test(nextConfig) &&
    !/3-years-season-pass/.test(nextConfig) &&
    !/2-years-subscription/.test(nextConfig)
);
ok(
  "no_hardcoded_legacy_www_host",
  !/www\.firestick4uk\.com/.test(nextConfig)
);

console.log(`\nwww-apex-host-redirect: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
