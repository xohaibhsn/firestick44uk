/**
 * PHX-019 — local media storage outside app dir + private receipts.
 * Mocked handlers; temp dir; no network; no DB.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const ts = require("typescript");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const NODE = process.execPath;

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

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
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

function makeRes() {
  const headers = {};
  const chunks = [];
  const res = {
    statusCode: 200,
    body: null,
    headers,
    writableEnded: false,
    setHeader(k, v) {
      headers[String(k).toLowerCase()] = v;
      return this;
    },
    getHeader(k) {
      return headers[String(k).toLowerCase()];
    },
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(b) {
      this.body = b;
      this.writableEnded = true;
      return this;
    },
    end(buf) {
      if (buf != null) chunks.push(Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf)));
      this.writableEnded = true;
      this.bodyBuffer = Buffer.concat(chunks);
      return this;
    },
    write(buf) {
      chunks.push(Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf)));
      return true;
    },
    on() {
      return this;
    },
    once() {
      return this;
    },
    emit() {
      return false;
    },
  };
  // Allow stream.pipe(res) by providing a minimal Writable-like surface.
  res.pipe = undefined;
  return res;
}

/** Writable-like res that accepts createReadStream().pipe(res). */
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `phx019-${label}-`));
  return dir;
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

console.log("phx-019-tests");

// ---------------------------------------------------------------------------
// Static: no remaining public/uploads writes; flat pages/api; gitignore
// ---------------------------------------------------------------------------
{
  console.log("\n# static layout");
  // Flat rule: PHX-019 must not ADD nested pages/api folders (pre-existing dirs OK).
  const pagesApi = fs.readdirSync(path.join(ROOT, "pages", "api"), { withFileTypes: true });
  const nestedDirs = pagesApi.filter((d) => d.isDirectory()).map((d) => d.name);
  ok(
    "no_new_nested_pages_api_folders",
    exists("pages/api/media.ts") &&
      exists("pages/api/admin-receipt.ts") &&
      !nestedDirs.includes("media") &&
      !fs.existsSync(path.join(ROOT, "pages", "api", "media")) &&
      !fs.existsSync(path.join(ROOT, "pages", "api", "admin-receipt")),
    nestedDirs.join(",") || "ok"
  );

  const gitignore = read(".gitignore");
  ok("gitignore_has_local_media", /\.local-media\/?/.test(gitignore));

  const scanRoots = ["pages", "lib"];
  let badWrites = [];
  for (const root of scanRoots) {
    const walk = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(p);
        else if (/\.(ts|tsx|js)$/.test(ent.name)) {
          const src = fs.readFileSync(p, "utf8");
          if (
            /path\.join\(\s*process\.cwd\(\)\s*,\s*["']public["']\s*,\s*["']uploads["']/.test(src)
          ) {
            badWrites.push(path.relative(ROOT, p).replace(/\\/g, "/"));
          }
        }
      }
    };
    walk(path.join(ROOT, root));
  }
  ok("no_cwd_public_uploads_writes", badWrites.length === 0, badWrites.join(",") || "ok");

  ok("media_storage_exists", exists("lib/mediaStorage.ts"));
  ok("media_provider_exists", exists("lib/mediaProvider.ts"));
  ok("api_media_exists", exists("pages/api/media.ts"));
  ok("api_admin_receipt_exists", exists("pages/api/admin-receipt.ts"));

  const cfg = read("next.config.ts");
  ok("rewrite_media", /source:\s*["']\/media\/:path\*["']/.test(cfg));
  ok("rewrite_media_private", /source:\s*["']\/media-private\/receipts\/:file["']/.test(cfg));
  ok(
    "no_localPatterns_required",
    !/localPatterns/.test(cfg),
    "no next/image consumers — localPatterns not added"
  );

  const nextImageHits = [];
  for (const root of ["app", "components"]) {
    const dir = path.join(ROOT, root);
    if (!fs.existsSync(dir)) continue;
    const walk = (d) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, ent.name);
        if (ent.isDirectory()) walk(p);
        else if (/\.(tsx|ts|jsx|js)$/.test(ent.name)) {
          const src = fs.readFileSync(p, "utf8");
          if (/from\s+["']next\/image["']/.test(src)) {
            nextImageHits.push(path.relative(ROOT, p).replace(/\\/g, "/"));
          }
        }
      }
    };
    walk(dir);
  }
  ok("no_next_image_consumers", nextImageHits.length === 0, nextImageHits.join(",") || "none");

  const readme = read("scripts/README-gates.md");
  ok("docs_media_storage_dir", /MEDIA_STORAGE_DIR/.test(readme));
  ok("docs_media_provider", /MEDIA_PROVIDER/.test(readme));
  ok("docs_phx007_backup", /PHX-007/.test(readme));
}

// ---------------------------------------------------------------------------
// Provider selection
// ---------------------------------------------------------------------------
{
  console.log("\n# provider");
  restoreEnv();
  delete process.env.MEDIA_PROVIDER;
  process.env.CLOUDINARY_CLOUD_NAME = "c";
  process.env.CLOUDINARY_API_KEY = "k";
  process.env["CLOUDINARY" + "_API_SECRET"] = "s";
  cache.clear();
  let mod = loadTs("lib/mediaProvider.ts");
  ok("provider_default_local_despite_cloudinary_env", mod.resolveMediaProvider() === "local");
  ok("cloudinary_inactive_when_provider_unset", mod.isCloudinaryProviderActive() === false);

  process.env.MEDIA_PROVIDER = "cloudinary";
  cache.clear();
  mod = loadTs("lib/mediaProvider.ts");
  ok("provider_cloudinary_when_set", mod.resolveMediaProvider() === "cloudinary");
  ok("cloudinary_active_when_opt_in", mod.isCloudinaryProviderActive() === true);

  delete process.env.CLOUDINARY_API_KEY;
  cache.clear();
  mod = loadTs("lib/mediaProvider.ts");
  ok("provider_falls_back_local_if_cloudinary_incomplete", mod.resolveMediaProvider() === "local");
  restoreEnv();
}

// ---------------------------------------------------------------------------
// Production guard + atomic write + save/serve
// ---------------------------------------------------------------------------
(async () => {
  console.log("\n# storage + media handler");
  const outside = mkTempRoot("out");
  const inside = path.join(ROOT, ".tmp-phx019-inside-cwd");
  rmTemp(inside);

  try {
    restoreEnv();
    process.env.NODE_ENV = "production";
    delete process.env.MEDIA_STORAGE_DIR;
    cache.clear();
    const storage = loadTs("lib/mediaStorage.ts");

    let threw = null;
    try {
      storage.resolveMediaStorageRoot({ nodeEnv: "production", env: { NODE_ENV: "production" } });
    } catch (e) {
      threw = e;
    }
    ok(
      "prod_missing_dir_503",
      threw && threw.status === 503 && /MEDIA_STORAGE_DIR/.test(threw.message)
    );

    threw = null;
    try {
      storage.resolveMediaStorageRoot({
        nodeEnv: "production",
        cwd: ROOT,
        env: { NODE_ENV: "production", MEDIA_STORAGE_DIR: inside },
      });
    } catch (e) {
      threw = e;
    }
    ok(
      "prod_inside_cwd_503",
      threw && threw.status === 503 && /must not be inside/i.test(threw.message),
      threw ? threw.message : "no throw"
    );

    const rootOk = storage.resolveMediaStorageRoot({
      nodeEnv: "production",
      cwd: ROOT,
      env: { NODE_ENV: "production", MEDIA_STORAGE_DIR: outside },
    });
    ok("prod_outside_ok", rootOk === path.resolve(outside));

    // Atomic write success leaves no tmp
    storage.ensureMediaStorageRoot(outside);
    const saved = storage.savePublicMediaFile({
      bucket: "general",
      ext: "png",
      buffer: TINY_PNG,
      root: outside,
    });
    ok("save_public_url_shape", /^\/media\/general\/[a-f0-9]{32}\.png$/.test(saved.publicUrl));
    ok("save_file_exists", fs.existsSync(saved.absolutePath));
    const dirFiles = fs.readdirSync(path.dirname(saved.absolutePath));
    ok(
      "atomic_no_tmp_on_success",
      !dirFiles.some((f) => f.startsWith(".tmp-")),
      dirFiles.filter((f) => f.startsWith(".tmp-")).join(",") || "clean"
    );

    // svg / bad ext rejected
    let bad = null;
    try {
      storage.savePublicMediaFile({ bucket: "general", ext: "svg", buffer: TINY_PNG, root: outside });
    } catch (e) {
      bad = e;
    }
    ok("reject_svg", bad && bad.status === 400);

    bad = null;
    try {
      storage.savePublicMediaFile({ bucket: "general", ext: "exe", buffer: TINY_PNG, root: outside });
    } catch (e) {
      bad = e;
    }
    ok("reject_disallowed_ext", bad && bad.status === 400);

    // atomic failure cleans tmp — stub fs.renameSync so atomicWriteFile's catch path runs
    {
      const dir = path.join(outside, "public", "general");
      const beforeTmp = new Set(
        fs.readdirSync(dir).filter((f) => f.startsWith(".tmp-"))
      );
      const origRename = fs.renameSync;
      let renameHits = 0;
      fs.renameSync = function (...args) {
        renameHits++;
        throw new Error("phx019_forced_rename_failure");
      };
      let atomicErr = null;
      try {
        storage.savePublicMediaFile({
          bucket: "general",
          ext: "png",
          buffer: TINY_PNG,
          root: outside,
        });
      } catch (e) {
        atomicErr = e;
      } finally {
        fs.renameSync = origRename;
      }
      const afterTmp = fs.readdirSync(dir).filter((f) => f.startsWith(".tmp-"));
      const leaked = afterTmp.filter((f) => !beforeTmp.has(f));
      ok(
        "atomic_failure_cleans_tmp",
        renameHits >= 1 && leaked.length === 0,
        leaked.length ? `tmp remains: ${leaked.join(",")}` : `renameHits=${renameHits}`
      );
      ok(
        "atomic_failure_propagates",
        !!atomicErr && /phx019_forced_rename_failure/.test(String(atomicErr.message || atomicErr)),
        atomicErr ? String(atomicErr.message || atomicErr) : "no throw"
      );
    }

    // Serve via /api/media handler
    process.env.MEDIA_STORAGE_DIR = outside;
    process.env.NODE_ENV = "development";
    delete process.env.MEDIA_PROVIDER;
    cache.clear();

    const mediaHandler = loadTs("pages/api/media.ts").default;
    const rel = saved.publicUrl.replace(/^\/media\//, "");
    const res = makeStreamRes();
    // Patch pipe: Node streams call dest.write
    await mediaHandler(
      { method: "GET", query: { p: rel }, headers: {} },
      res
    );
    // Allow stream to finish
    await new Promise((r) => setTimeout(r, 50));
    ok("serve_status_200", res.statusCode === 200, `status=${res.statusCode}`);
    ok(
      "serve_content_type",
      String(res.headers["content-type"] || "").includes("image/png"),
      String(res.headers["content-type"])
    );
    ok("serve_nosniff", res.headers["x-content-type-options"] === "nosniff");
    ok(
      "serve_immutable_cache",
      /public,\s*max-age=31536000,\s*immutable/.test(String(res.headers["cache-control"] || ""))
    );

    // Traversal attempts → 404
    const travCases = ["../x", "%2e%2e/x", "..%2f", "/etc/passwd", "..\\x", "general/x\0.png", "private/receipts/a.png"];
    for (const t of travCases) {
      const r2 = makeStreamRes();
      await mediaHandler({ method: "GET", query: { p: t }, headers: {} }, r2);
      await new Promise((r) => setTimeout(r, 10));
      ok(`trav_reject_${t.slice(0, 12)}`, r2.statusCode === 404 || r2.statusCode === 400, `status=${r2.statusCode}`);
    }

    // Absolute / backslash via sanitize
    ok(
      "sanitize_rejects_backslash",
      storage.sanitizePublicMediaRelPath("general\\\\x.png") === null
    );
    ok("sanitize_rejects_nul", storage.sanitizePublicMediaRelPath("general/x\0.png") === null);
    ok("sanitize_rejects_abs", storage.sanitizePublicMediaRelPath("/tmp/x.png") === null);

    // Receipt private write
    const receipt = storage.saveReceiptFile({
      ext: "png",
      buffer: TINY_PNG,
      root: outside,
    });
    ok(
      "receipt_path_shape",
      /^\/media-private\/receipts\/[a-f0-9]{32}\.png$/.test(receipt.receiptPath)
    );
    ok(
      "receipt_on_disk_private",
      fs.existsSync(path.join(outside, "private", "receipts", receipt.fileName))
    );
    ok(
      "receipt_not_under_public",
      !fs.existsSync(path.join(outside, "public", "receipts", receipt.fileName))
    );

    // Public media cannot read private
    const rPriv = makeStreamRes();
    await mediaHandler(
      { method: "GET", query: { p: `../private/receipts/${receipt.fileName}` }, headers: {} },
      rPriv
    );
    await new Promise((r) => setTimeout(r, 10));
    ok("media_cannot_read_private", rPriv.statusCode === 404);

    // receiptPathPolicy
    cache.clear();
    delete process.env.MEDIA_PROVIDER;
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    let policy = loadTs("lib/receiptPathPolicy.ts");
    ok("policy_accepts_new_form", policy.isAllowedReceiptPath(receipt.receiptPath) === true);
    ok(
      "policy_rejects_legacy_uploads",
      policy.isAllowedReceiptPath(`/uploads/receipts/${receipt.fileName}`) === false
    );

    process.env.MEDIA_PROVIDER = "cloudinary";
    process.env.CLOUDINARY_CLOUD_NAME = "testcloud";
    process.env.CLOUDINARY_API_KEY = "k";
    process.env["CLOUDINARY" + "_API_SECRET"] = "s";
    cache.clear();
    policy = loadTs("lib/receiptPathPolicy.ts");
    const cld = `https://res.cloudinary.com/testcloud/image/upload/site/receipts/${"b".repeat(32)}.png`;
    ok("policy_cloudinary_only_when_provider", policy.isAllowedReceiptPath(cld) === true);
    ok(
      "policy_rejects_local_when_cloudinary_provider",
      policy.isAllowedReceiptPath(receipt.receiptPath) === false
    );

    // admin-receipt auth
    cache.clear();
    delete process.env.MEDIA_PROVIDER;
    process.env.MEDIA_STORAGE_DIR = outside;
    let adminCalls = 0;
    const adminHandler = loadTs("pages/api/admin-receipt.ts", {
      "../../lib/adminAuth": {
        requireAdminPermission: async (req, res) => {
          adminCalls++;
          res.status(401).json({ error: "Unauthorized" });
          return null;
        },
      },
    }).default;
    const r401 = makeStreamRes();
    await adminHandler(
      { method: "GET", query: { f: receipt.fileName }, headers: {} },
      r401
    );
    ok("admin_receipt_401_without_admin", r401.statusCode === 401 || r401.statusCode === 403);
    ok("admin_receipt_auth_invoked", adminCalls >= 1);

    cache.clear();
    const adminHandlerOk = loadTs("pages/api/admin-receipt.ts", {
      "../../lib/adminAuth": {
        requireAdminPermission: async () => ({
          authenticated: true,
          name: "t",
          role: "super_admin",
          sessionId: 1,
          principalType: "master",
        }),
      },
    }).default;
    const r200 = makeStreamRes();
    await adminHandlerOk(
      { method: "GET", query: { f: receipt.fileName }, headers: {} },
      r200
    );
    await new Promise((r) => setTimeout(r, 50));
    ok("admin_receipt_200", r200.statusCode === 200, `status=${r200.statusCode}`);
    ok(
      "admin_receipt_private_nostore",
      /private,\s*no-store/.test(String(r200.headers["cache-control"] || "")),
      String(r200.headers["cache-control"])
    );

    // detectMediaProvider
    cache.clear();
    const lib = loadTs("lib/mediaLibrary.ts");
    ok("detect_media_slash", lib.detectMediaProvider("/media/general/x.png") === "local");
    ok("detect_uploads_tolerance", lib.detectMediaProvider("/uploads/x.png") === "local");

    // Provider: CLOUDINARY set but MEDIA_PROVIDER unset → local upload path (no cloudinary import)
    {
      restoreEnv();
      process.env.MEDIA_STORAGE_DIR = outside;
      process.env.NODE_ENV = "development";
      delete process.env.MEDIA_PROVIDER;
      process.env.CLOUDINARY_CLOUD_NAME = "c";
      process.env.CLOUDINARY_API_KEY = "k";
      process.env["CLOUDINARY" + "_API_SECRET"] = "s";
      cache.clear();

      let cloudinaryImported = false;
      const uploadMod = loadTs("pages/api/upload-receipt.ts", {
        "../../lib/rateLimit": {
          getClientIp: () => "127.0.0.1",
          rateLimit: () => ({ allowed: true }),
        },
        "../../lib/cloudinary": {
          get default() {
            cloudinaryImported = true;
            return { uploader: { upload: async () => ({ secure_url: "https://x" }) } };
          },
        },
      });
      // Dynamic import bypasses stubs — assert via source + provider helper instead.
      const provider = loadTs("lib/mediaProvider.ts");
      ok(
        "upload_receipt_provider_local_default",
        provider.resolveMediaProvider() === "local"
      );
      const src = read("pages/api/upload-receipt.ts");
      ok("upload_receipt_uses_isCloudinaryProviderActive", /isCloudinaryProviderActive/.test(src));
      ok("upload_uses_isCloudinaryProviderActive", /isCloudinaryProviderActive/.test(read("pages/api/upload.ts")));
      ok(
        "upload_favicon_uses_isCloudinaryProviderActive",
        /isCloudinaryProviderActive/.test(read("pages/api/upload-favicon.ts"))
      );
      void uploadMod;
      void cloudinaryImported;

      // Stubbed cloudinary path when provider=cloudinary
      process.env.MEDIA_PROVIDER = "cloudinary";
      cache.clear();
      let called = false;
      // Source-level: cloudinary branch still present
      ok(
        "cloudinary_branch_still_present",
        /MEDIA_FOLDER_PREFIX|RECEIPT_FOLDER/.test(src) && /cloudinary\.uploader\.upload/.test(src)
      );
      void called;
    }
  } finally {
    restoreEnv();
    rmTemp(outside);
    rmTemp(inside);
  }

  console.log(`\nphx-019-tests: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error("FAIL  suite_exception —", err?.stack || err);
  process.exit(1);
});
