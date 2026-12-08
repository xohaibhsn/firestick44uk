#!/usr/bin/env node
/**
 * PHX-021 — post-deploy smoke (NON-mutating GETs only).
 * Usage:
 *   node scripts/phx-smoke.js --base <https-url> [--out <file.json>] [--media-url <path>]
 * Exit 1 on any failure. Writes BOM-free JSON when --out is set.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");

const ROOT = path.resolve(__dirname, "..");

const EXPECTED_HEADERS = [
  "x-content-type-options",
  "referrer-policy",
  "content-security-policy",
];

const BRAND_DENY = [
  ["fire", "stick", "4uk"].join(""),
  ["Firestick", "4UK"].join(""),
  ["44751", "8787653"].join(""),
];

function parseArgs(argv) {
  const out = { base: null, outFile: null, mediaUrl: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--base") out.base = argv[++i];
    else if (argv[i] === "--out") out.outFile = argv[++i];
    else if (argv[i] === "--media-url") out.mediaUrl = argv[++i];
  }
  return out;
}

function writeJsonBomFree(file, obj) {
  const abs = path.resolve(file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, Buffer.from(JSON.stringify(obj, null, 2) + "\n", "utf8"));
}

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https:") ? https : http;
    const req = lib.get(url, { timeout: 15000 }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        resolve({
          status: res.statusCode || 0,
          headers: res.headers || {},
          body: Buffer.concat(chunks).toString("utf8"),
        });
      });
    });
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("timeout " + url));
    });
  });
}

async function runSmoke(options) {
  const base = String(options.base || "")
    .trim()
    .replace(/\/+$/, "");
  if (!base) {
    throw new Error("--base <url> is required");
  }

  const failures = [];
  const checks = [];

  function record(name, ok, detail) {
    checks.push({ name, ok: !!ok, detail: detail || "" });
    if (!ok) failures.push({ name, detail: detail || "" });
  }

  // GET /
  {
    const r = await fetchUrl(base + "/");
    record("home_status_200", r.status === 200, "status=" + r.status);
    const robots = /<meta\s+name=["']robots["'][^>]*>/i.test(r.body);
    const noindex = /noindex/i.test(r.body) && robots;
    record("home_meta_robots_noindex", noindex, robots ? "robots meta present" : "missing robots meta");
    for (const bad of BRAND_DENY) {
      record(
        "home_no_legacy_brand_" + bad.replace(/[^A-Za-z0-9]/g, "_"),
        !r.body.includes(bad),
        bad
      );
    }
    const hdrs = r.headers || {};
    for (const h of EXPECTED_HEADERS) {
      const present = Object.keys(hdrs).some((k) => k.toLowerCase() === h);
      record("header_" + h, present, present ? "present" : "missing");
    }
    const xcto = String(hdrs["x-content-type-options"] || "").toLowerCase();
    record("header_xcto_nosniff", xcto.includes("nosniff"), xcto);
  }

  // robots.txt
  {
    const r = await fetchUrl(base + "/robots.txt");
    record(
      "robots_disallow_all",
      r.status === 200 && /Disallow:\s*\//i.test(r.body),
      "status=" + r.status
    );
  }

  // missing media
  {
    const r = await fetchUrl(
      base + "/media/general/doesnotexist0000000000000000000000.png"
    );
    record("media_missing_404", r.status === 404, "status=" + r.status);
  }

  // traversal attempts
  for (const p of [
    "/media/..%2f..%2fpackage.json",
    "/media/%2e%2e/%2e%2e/.env",
  ]) {
    const r = await fetchUrl(base + p);
    record(
      "media_traversal_" + p.replace(/[^A-Za-z0-9]/g, "_").slice(0, 40),
      r.status === 404 || r.status === 400,
      "status=" + r.status
    );
  }

  // private receipt without session
  {
    const r = await fetchUrl(
      base + "/media-private/receipts/abcdefabcdefabcdefabcdefabcdefab.png"
    );
    record(
      "receipt_unauthorized",
      r.status === 401 || r.status === 403,
      "status=" + r.status
    );
  }

  // admin-env-health without session
  {
    const r = await fetchUrl(base + "/api/admin-env-health");
    record(
      "admin_env_health_unauthorized",
      r.status === 401 || r.status === 403,
      "status=" + r.status
    );
  }

  // optional known media
  if (options.mediaUrl) {
    const mediaPath = String(options.mediaUrl).startsWith("/")
      ? String(options.mediaUrl)
      : "/" + String(options.mediaUrl);
    const r = await fetchUrl(base + mediaPath);
    record("media_known_200", r.status === 200, "status=" + r.status);
    const xcto = String(r.headers["x-content-type-options"] || "").toLowerCase();
    record("media_known_nosniff", xcto.includes("nosniff"), xcto);
    const cc = String(r.headers["cache-control"] || "").toLowerCase();
    record("media_known_immutable", /immutable/.test(cc), cc);
  }

  const result = {
    ok: failures.length === 0,
    base,
    checkedAt: new Date().toISOString(),
    failures,
    checks,
  };

  if (options.outFile) {
    writeJsonBomFree(options.outFile, result);
  }

  return result;
}

async function main() {
  const args = parseArgs(process.argv);
  const result = await runSmoke(args);
  if (!result.ok) {
    console.error(
      "SMOKE FAIL (" +
        result.failures.length +
        "): " +
        result.failures.map((f) => f.name).join(", ")
    );
    process.exit(1);
  }
  console.log("SMOKE OK (" + result.checks.length + " checks)");
  process.exit(0);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(String(err && err.message ? err.message : err));
    process.exit(1);
  });
}

module.exports = {
  runSmoke,
  parseArgs,
  writeJsonBomFree,
  EXPECTED_HEADERS,
  BRAND_DENY,
};
