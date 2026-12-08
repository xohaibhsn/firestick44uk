/**
 * PHX-020 — media follow-up: private-segment roots, real atomic failure, IMS 304.
 * Mocked handlers; temp dirs; no network; no DB.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const ts = require("typescript");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");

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

const cache = new Map();
function loadTs(rel, stubs = {}) {
  const abs = path.join(ROOT, rel);
  const hasStubs = Object.keys(stubs).length > 0;
  const key = abs + "::" + Object.keys(stubs).sort().join(",");
  if (!hasStubs && cache.has(key)) return cache.get(key);
  const src = fs.readFileSync(abs, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2019,
      esModuleInterop: true,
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
      const mapped = id.replace("@/", "");
      for (const c of [
        path.join(ROOT, mapped + ".ts"),
        path.join(ROOT, mapped + ".tsx"),
        path.join(ROOT, mapped + ".js"),
      ]) {
        if (fs.existsSync(c)) {
          return loadTs(path.relative(ROOT, c).replace(/\\/g, "/"), stubs);
        }
      }
    }
    if (id.startsWith("./") || id.startsWith("../")) {
      const resolved = path.normalize(path.join(path.dirname(abs), id));
      for (const c of [resolved + ".ts", resolved + ".tsx", resolved + ".js"]) {
        if (fs.existsSync(c)) {
          return loadTs(path.relative(ROOT, c).replace(/\\/g, "/"), stubs);
        }
      }
    }
    return orig(id);
  };
  m._compile(out, abs);
  if (!hasStubs) cache.set(key, m.exports);
  return m.exports;
}

function makeStreamRes() {
  const { Writable } = require("stream");
  const headers = {};
  const chunks = [];
  const res = new Writable({
    write(chunk, enc, cb) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc));
      cb();
    },
  });
  res.statusCode = 200;
  res.body = null;
  res.headers = headers;
  res.headersSent = false;
  res.setHeader = function (k, v) {
    headers[String(k).toLowerCase()] = v;
    this.headersSent = true;
    return this;
  };
  res.getHeader = function (k) {
    return headers[String(k).toLowerCase()];
  };
  res.status = function (c) {
    this.statusCode = c;
    return this;
  };
  res.json = function (b) {
    this.body = b;
    this.statusCode = this.statusCode || 200;
    this.end();
    return this;
  };
  const origEnd = res.end.bind(res);
  res.end = function (buf, enc, cb) {
    if (buf != null && typeof buf !== "function") {
      chunks.push(Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf)));
    }
    return origEnd(typeof buf === "function" ? buf : cb);
  };
  res.__getBody = () => Buffer.concat(chunks);
  return res;
}

function mkTempRoot(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `phx020-${label}-`));
}

function rmTemp(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const savedEnv = { ...process.env };

function restoreEnv() {
  for (const k of Object.keys(process.env)) {
    if (!(k in savedEnv)) delete process.env[k];
  }
  Object.assign(process.env, savedEnv);
  cache.clear();
}

console.log("phx-020-tests");

(async () => {
  // ── Static: no whole-path "private" substring clause ─────────────────────
  {
    const src = read("lib/mediaStorage.ts");
    const resolveBody = src.slice(
      src.indexOf("export function resolvePublicMediaAbsolutePath"),
      src.indexOf("export function resolveReceiptAbsolutePath")
    );
    ok(
      "resolve_no_whole_path_private_includes",
      !/\.includes\(/.test(resolveBody) &&
        !/abs\.toLowerCase\(\)/.test(resolveBody),
      "substring private check removed from resolver"
    );
    ok(
      "resolve_still_checks_isPathInside_privateRoot",
      /isPathInside\(privateRoot,\s*abs\)/.test(src)
    );
    const mediaSrc = read("pages/api/media.ts");
    ok(
      "ims_second_precision",
      /Math\.floor\(\s*stat\.mtimeMs\s*\/\s*1000\s*\)\s*\*\s*1000/.test(mediaSrc)
    );
    ok(
      "ims_not_raw_mtimeMs_floor",
      !/Date\.parse\(String\(ims\)\)\s*>=\s*Math\.floor\(\s*stat\.mtimeMs\s*\)/.test(mediaSrc)
    );
  }

  // ── phx-016 no longer lists PHX-019 runtime paths ────────────────────────
  {
    const phx016 = read("scripts/phx-016-tests.js");
    ok(
      "phx016_scoped_to_landing",
      /9e3c4261c3b6d36f6b298e1baddc638be5156eeb/.test(phx016) ||
        /PHX016\s*=\s*["']9e3c426/.test(phx016)
    );
    const runtimePaths = [
      "lib/mediaStorage.ts",
      "pages/api/media.ts",
      "lib/mediaLibrary.ts",
      "pages/api/upload.ts",
      "scripts/migrate-media-library.js",
    ];
    const allowBlock = phx016.slice(
      phx016.indexOf("const allowed"),
      phx016.indexOf("ok(", phx016.indexOf("const allowed"))
    );
    const hits = runtimePaths.filter((p) => allowBlock.includes(`"${p}"`) || allowBlock.includes(`'${p}'`));
    ok(
      "phx016_no_phx019_runtime_allowlist",
      hits.length === 0,
      hits.join(",") || "clean"
    );
  }

  const privateSegmentRoots = [
    path.join(mkTempRoot("privseg"), "private", "media"),
    path.join(mkTempRoot("nested"), "x", "private", "y"),
  ];
  const plainRoot = mkTempRoot("plain");

  try {
    const storage = loadTs("lib/mediaStorage.ts");

    for (const root of privateSegmentRoots) {
      const label = root.toLowerCase().includes(`${path.sep}private${path.sep}`)
        ? path.basename(path.dirname(root)) + "/" + path.basename(root)
        : path.basename(root);
      fs.mkdirSync(root, { recursive: true });
      storage.ensureMediaStorageRoot(root);
      const saved = storage.savePublicMediaFile({
        bucket: "general",
        ext: "png",
        buffer: TINY_PNG,
        root,
      });
      const rel = saved.publicUrl.replace(/^\/media\//, "");
      const resolved = storage.resolvePublicMediaAbsolutePath(rel, root);
      ok(
        `private_segment_root_resolve_${label}`,
        resolved != null && resolved === saved.absolutePath,
        resolved || "null"
      );

      process.env.MEDIA_STORAGE_DIR = root;
      process.env.NODE_ENV = "development";
      delete process.env.MEDIA_PROVIDER;
      cache.clear();
      const mediaHandler = loadTs("pages/api/media.ts").default;
      const res = makeStreamRes();
      await mediaHandler({ method: "GET", query: { p: rel }, headers: {} }, res);
      await new Promise((r) => setTimeout(r, 40));
      ok(
        `private_segment_root_serve_200_${label}`,
        res.statusCode === 200,
        `status=${res.statusCode}`
      );

      // Private tree still blocked under these roots
      const receipt = storage.saveReceiptFile({
        ext: "png",
        buffer: TINY_PNG,
        root,
      });
      const blockCases = [
        `../private/receipts/${receipt.fileName}`,
        `private/receipts/${receipt.fileName}`,
        encodeURIComponent(`../private/receipts/${receipt.fileName}`),
        `%2e%2e/private/receipts/${receipt.fileName}`,
      ];
      for (const t of blockCases) {
        const r2 = makeStreamRes();
        await mediaHandler({ method: "GET", query: { p: t }, headers: {} }, r2);
        await new Promise((r) => setTimeout(r, 10));
        ok(
          `private_blocked_${label}_${t.slice(0, 24).replace(/[^A-Za-z0-9%._-]/g, "_")}`,
          r2.statusCode === 404 || r2.statusCode === 400,
          `status=${r2.statusCode} p=${t}`
        );
      }
    }

    // Real atomic failure (rename stub) — assert cleanup + propagation
    {
      storage.ensureMediaStorageRoot(plainRoot);
      const dir = path.join(plainRoot, "public", "general");
      const beforeTmp = new Set(
        fs.existsSync(dir)
          ? fs.readdirSync(dir).filter((f) => f.startsWith(".tmp-"))
          : []
      );
      const origRename = fs.renameSync;
      let renameHits = 0;
      fs.renameSync = function () {
        renameHits++;
        throw new Error("phx020_forced_rename_failure");
      };
      let atomicErr = null;
      try {
        storage.savePublicMediaFile({
          bucket: "general",
          ext: "png",
          buffer: TINY_PNG,
          root: plainRoot,
        });
      } catch (e) {
        atomicErr = e;
      } finally {
        fs.renameSync = origRename;
      }
      const afterTmp = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((f) => f.startsWith(".tmp-"))
        : [];
      const leaked = afterTmp.filter((f) => !beforeTmp.has(f));
      ok(
        "atomic_failure_cleans_tmp",
        renameHits >= 1 && leaked.length === 0,
        leaked.length ? `tmp remains: ${leaked.join(",")}` : `renameHits=${renameHits}`
      );
      ok(
        "atomic_failure_propagates",
        !!atomicErr && /phx020_forced_rename_failure/.test(String(atomicErr.message || atomicErr)),
        atomicErr ? String(atomicErr.message || atomicErr) : "no throw"
      );
    }

    // 304 If-Modified-Since == Last-Modified; 200 when older
    {
      storage.ensureMediaStorageRoot(plainRoot);
      const saved = storage.savePublicMediaFile({
        bucket: "general",
        ext: "png",
        buffer: TINY_PNG,
        root: plainRoot,
      });
      const rel = saved.publicUrl.replace(/^\/media\//, "");
      process.env.MEDIA_STORAGE_DIR = plainRoot;
      process.env.NODE_ENV = "development";
      cache.clear();
      const mediaHandler = loadTs("pages/api/media.ts").default;

      const warm = makeStreamRes();
      await mediaHandler({ method: "GET", query: { p: rel }, headers: {} }, warm);
      await new Promise((r) => setTimeout(r, 40));
      const lastMod = warm.headers["last-modified"];
      ok("serve_has_last_modified", !!lastMod, String(lastMod));

      const r304 = makeStreamRes();
      await mediaHandler(
        {
          method: "GET",
          query: { p: rel },
          headers: { "if-modified-since": lastMod },
        },
        r304
      );
      await new Promise((r) => setTimeout(r, 20));
      ok("ims_equal_lastmod_304", r304.statusCode === 304, `status=${r304.statusCode}`);

      const older = new Date(Date.parse(String(lastMod)) - 60_000).toUTCString();
      const r200 = makeStreamRes();
      await mediaHandler(
        {
          method: "GET",
          query: { p: rel },
          headers: { "if-modified-since": older },
        },
        r200
      );
      await new Promise((r) => setTimeout(r, 40));
      ok("ims_older_200", r200.statusCode === 200, `status=${r200.statusCode}`);

      // ETag path still works
      const etag = warm.headers["etag"];
      const rEtag = makeStreamRes();
      await mediaHandler(
        {
          method: "GET",
          query: { p: rel },
          headers: { "if-none-match": etag },
        },
        rEtag
      );
      await new Promise((r) => setTimeout(r, 20));
      ok("etag_still_304", rEtag.statusCode === 304, `status=${rEtag.statusCode}`);
    }
  } finally {
    restoreEnv();
    for (const root of [...privateSegmentRoots, plainRoot]) {
      // Walk up to the mkdtemp parent for nested private/media paths
      let walk = root;
      for (let i = 0; i < 4; i++) {
        const base = path.basename(walk);
        if (base.startsWith("phx020-")) {
          rmTemp(walk);
          break;
        }
        const parent = path.dirname(walk);
        if (parent === walk) break;
        walk = parent;
      }
    }
  }

  console.log(`\nphx-020-tests: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error("FAIL  suite_exception —", err?.stack || err);
  process.exit(1);
});
