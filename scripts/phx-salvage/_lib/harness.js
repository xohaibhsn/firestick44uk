/**
 * Shared helpers for PHX salvage suites (PHX-014 / PHX-017).
 * Static / mocked only — no network, no real DB, no git history lookups.
 *
 * Dynamic gap semantics (PHX-017):
 *   - listed in KNOWN_GAPS + cond fails  → GAP (allowed, exit 0 contribution)
 *   - listed in KNOWN_GAPS + cond passes → FAIL stale_gap (suite exits 1)
 * Every KNOWN_GAPS entry must be { name, reason, evidence }.
 * Skip maps (HISTORY / BRAND / SUPERSEDED) are silent skips with required metadata.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const Module = require("module");

const ROOT = path.resolve(__dirname, "../../..");

function createCounters() {
  return { passed: 0, failed: 0, gaps: 0, skipped: 0 };
}

function indexByName(entries) {
  const map = new Map();
  if (!entries) return map;
  for (const e of entries) {
    if (!e || typeof e !== "object" || !e.name) {
      throw new Error("salvage entry must be {name, reason, ...}; got " + JSON.stringify(e));
    }
    if (!e.reason || typeof e.reason !== "string") {
      throw new Error(`salvage entry ${e.name} missing reason`);
    }
    map.set(e.name, e);
  }
  return map;
}

/**
 * Create ok()/gap helpers with dynamic-gap + skip-map semantics.
 * @param {object} opts
 * @param {object} opts.counters
 * @param {string} opts.legacyFile
 * @param {Array<{name,reason,evidence}>} [opts.knownGaps]
 * @param {Array<{name,reason,evidence?}>} [opts.skipHistory]
 * @param {Array<{name,reason,evidence?}>} [opts.skipBrand]
 * @param {Array<{name,reason,evidence?,phx}>} [opts.skipSuperseded]
 */
function createRunner(opts) {
  const counters = opts.counters || createCounters();
  const legacyFile = opts.legacyFile;
  const knownGaps = indexByName(opts.knownGaps || []);
  const skipHistory = indexByName(opts.skipHistory || []);
  const skipBrand = indexByName(opts.skipBrand || []);
  const skipSuperseded = indexByName(opts.skipSuperseded || []);

  for (const [name, e] of knownGaps) {
    if (!e.evidence || typeof e.evidence !== "string") {
      throw new Error(`KNOWN_GAP ${name} missing evidence:"file:line"`);
    }
  }
  for (const [name, e] of skipSuperseded) {
    if (!e.phx || typeof e.phx !== "string") {
      throw new Error(`SKIP_SUPERSEDED ${name} missing phx task id`);
    }
  }

  function tag(name) {
    return `[legacy:${legacyFile}#${name}]`;
  }

  function ok(name, cond, detail = "") {
    if (skipHistory.has(name) || skipBrand.has(name) || skipSuperseded.has(name)) {
      counters.skipped++;
      return;
    }
    if (knownGaps.has(name)) {
      if (cond) {
        counters.failed++;
        console.error(
          `FAIL  stale_gap ${name} ${tag(name)}${detail ? " — " + detail : ""}`
        );
      } else {
        counters.gaps++;
        const g = knownGaps.get(name);
        console.log(
          `GAP   ${name} ${tag(name)} — ${g.reason} (${g.evidence})${detail ? " — " + detail : ""}`
        );
      }
      return;
    }
    if (cond) {
      counters.passed++;
      console.log(`PASS  ${name} ${tag(name)}${detail ? " — " + detail : ""}`);
    } else {
      counters.failed++;
      console.error(`FAIL  ${name} ${tag(name)}${detail ? " — " + detail : ""}`);
    }
  }

  /** Lazy form: skip maps avoid evaluating fn (no dead gitShow side effects). */
  function check(name, fn, detail = "") {
    if (skipHistory.has(name) || skipBrand.has(name) || skipSuperseded.has(name)) {
      counters.skipped++;
      return;
    }
    let cond = false;
    try {
      cond = !!fn();
    } catch (e) {
      cond = false;
      detail = detail || String(e && e.message ? e.message : e);
    }
    ok(name, cond, detail);
  }

  function gap(name, detail = "") {
    counters.gaps++;
    console.log(`GAP   ${name} ${tag(name)}${detail ? " — " + detail : ""}`);
  }

  return { ok, check, gap, counters, knownGaps, skipHistory, skipBrand, skipSuperseded };
}

function makeOk(counters, legacyFile) {
  return function ok(name, cond, detail = "") {
    const t = `[legacy:${legacyFile}#${name}]`;
    if (cond) {
      counters.passed++;
      console.log(`PASS  ${name} ${t}${detail ? " — " + detail : ""}`);
    } else {
      counters.failed++;
      console.error(`FAIL  ${name} ${t}${detail ? " — " + detail : ""}`);
    }
  };
}

function makeGap(counters, legacyFile) {
  return function gap(name, detail = "") {
    const t = `[legacy:${legacyFile}#${name}]`;
    counters.gaps++;
    console.log(`GAP   ${name} ${t}${detail ? " — " + detail : ""}`);
  };
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

function loadTs(rel, stubs = {}, cache = new Map()) {
  const abs = path.join(ROOT, rel);
  const key = abs + "::" + Object.keys(stubs).sort().join(",");
  if (cache.has(key)) return cache.get(key);
  const ts = require("typescript");
  const src = fs.readFileSync(abs, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
    },
    fileName: abs,
  }).outputText;
  const m = new Module(abs, module);
  m.filename = abs;
  m.paths = Module._nodeModulePaths(path.dirname(abs));
  const orig = m.require.bind(m);
  m.require = (id) => {
    if (Object.prototype.hasOwnProperty.call(stubs, id)) return stubs[id];
    if (id.startsWith("@/")) {
      const mapped = id.slice(2);
      for (const candidate of [
        path.join(ROOT, mapped + ".ts"),
        path.join(ROOT, mapped + ".tsx"),
        path.join(ROOT, mapped + ".js"),
      ]) {
        if (fs.existsSync(candidate)) {
          return loadTs(
            path.relative(ROOT, candidate).replace(/\\/g, "/"),
            stubs,
            cache
          );
        }
      }
    }
    if (id.startsWith("./") || id.startsWith("../")) {
      const base = path.normalize(path.join(path.dirname(abs), id));
      for (const candidate of [base + ".ts", base + ".tsx", base + ".js"]) {
        if (fs.existsSync(candidate)) {
          return loadTs(
            path.relative(ROOT, candidate).replace(/\\/g, "/"),
            stubs,
            cache
          );
        }
      }
    }
    return orig(id);
  };
  m._compile(out, abs);
  cache.set(key, m.exports);
  return m.exports;
}

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(k, v) {
      this.headers[String(k).toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

/** Neutral request origin fixtures (brand-independent). */
function neutralOriginHeaders(extra = {}) {
  return {
    origin: "http://localhost:3000",
    host: "localhost:3000",
    "x-forwarded-host": "localhost:3000",
    "sec-fetch-site": "same-origin",
    ...extra,
  };
}

function finish(label, counters) {
  console.log(
    `\n${label}: ${counters.passed} passed, ${counters.failed} failed, ${counters.gaps} gaps`
  );
  process.exit(counters.failed ? 1 : 0);
}

/**
 * Synthetic self-test helper used by phx-017-tests.js.
 * Returns exit code that a mini suite would produce for one listed assert.
 */
function evaluateDynamicGap(listed, cond) {
  if (!listed) {
    return cond ? { status: "PASS", exit: 0 } : { status: "FAIL", exit: 1 };
  }
  if (cond) return { status: "FAIL_stale_gap", exit: 1 };
  return { status: "GAP", exit: 0 };
}

module.exports = {
  ROOT,
  createCounters,
  createRunner,
  makeOk,
  makeGap,
  read,
  exists,
  loadTs,
  makeRes,
  neutralOriginHeaders,
  finish,
  evaluateDynamicGap,
  indexByName,
};
