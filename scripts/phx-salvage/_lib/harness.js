/**
 * Shared helpers for PHX-014 behavioural salvage suites.
 * Static / mocked only — no network, no real DB, no git history lookups.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const Module = require("module");

const ROOT = path.resolve(__dirname, "../../..");

function createCounters() {
  return { passed: 0, failed: 0, gaps: 0 };
}

function makeOk(counters, legacyFile) {
  return function ok(name, cond, detail = "") {
    const tag = `[legacy:${legacyFile}#${name}]`;
    if (cond) {
      counters.passed++;
      console.log(`PASS  ${name} ${tag}${detail ? " — " + detail : ""}`);
    } else {
      counters.failed++;
      console.error(`FAIL  ${name} ${tag}${detail ? " — " + detail : ""}`);
    }
  };
}

function makeGap(counters, legacyFile) {
  return function gap(name, detail = "") {
    const tag = `[legacy:${legacyFile}#${name}]`;
    counters.gaps++;
    console.log(`GAP   ${name} ${tag}${detail ? " — " + detail : ""}`);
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

module.exports = {
  ROOT,
  createCounters,
  makeOk,
  makeGap,
  read,
  exists,
  loadTs,
  makeRes,
  neutralOriginHeaders,
  finish,
};
