/**
 * PHX-021 — deploy readiness kit tests (no network except localhost stub; no DB).
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const Module = require("module");
const ts = require("typescript");
const { spawnSync } = require("child_process");
const bcrypt = require("bcryptjs");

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
  const res = {
    statusCode: 200,
    body: null,
    headers,
    setHeader(k, v) {
      headers[String(k).toLowerCase()] = v;
      return this;
    },
    getHeader(k) {
      return headers[String(k).toLowerCase()];
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(obj) {
      this.body = obj;
      return this;
    },
    end() {
      return this;
    },
  };
  return res;
}

function walkFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (
        ["node_modules", "legacy-f4uk", "retired", "legacy-archive", ".next", ".git"].includes(
          ent.name
        )
      ) {
        continue;
      }
      walkFiles(p, acc);
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(ent.name)) {
      acc.push(p);
    }
  }
  return acc;
}

console.log("phx-021-tests");

async function main() {
  // ── A) admin hash tool ───────────────────────────────────────────────────
  const hashTool = require(path.join(ROOT, "tools/admin-hash/make-admin-hash.js"));
  ok("hash_reject_short", hashTool.validatePassword("short").ok === false);
  ok("hash_reject_admin", hashTool.validatePassword("admin").ok === false);
  const longPw = ["Good", "Pass", "phrase", "99", "XY"].join("") + "!!";
  ok(
    "hash_reject_contains_password",
    hashTool.validatePassword("MyPasswordIsLong1").ok === false
  );
  ok("hash_accept_good", hashTool.validatePassword(longPw).ok === true);

  const h = hashTool.makeHash(longPw);
  ok("hash_cost12_prefix", /^\$2[aby]\$12\$/.test(h), h.slice(0, 7));
  ok("hash_compare_ok", bcrypt.compareSync(longPw, h) === true);

  let spawned = null;
  const fakeSpawn = (cmd, args, opts) => {
    spawned = { cmd, args, opts, stdin: "" };
    const listeners = { close: [], error: [] };
    const child = {
      stdin: {
        write(chunk) {
          spawned.stdin += String(chunk);
        },
        end() {
          setImmediate(() => listeners.close.forEach((fn) => fn(0)));
        },
      },
      on(ev, fn) {
        if (ev === "close") listeners.close.push(fn);
        if (ev === "error") listeners.error.push(fn);
        return child;
      },
    };
    return child;
  };
  const clipSentinel = ["CLIPONLY", "HASHVALUE", "NOTREAL"].join("");
  await hashTool.copyToClipboard(clipSentinel, fakeSpawn);
  ok("clipboard_uses_clip_exe", spawned && spawned.cmd === "clip.exe");
  ok(
    "clipboard_hash_via_stdin_only",
    spawned &&
      spawned.stdin.includes(clipSentinel) &&
      !(spawned.args || []).some((a) => String(a).includes(clipSentinel))
  );

  {
    const src = read("tools/admin-hash/make-admin-hash.js");
    ok(
      "hash_src_no_console_log_hash",
      !/console\.log\([^)]*\bhash\b/.test(src)
    );
    ok(
      "hash_src_no_fs_write_hash",
      !/fs\.write(?:File|Sync)?\([^)]*\bhash\b/.test(src) &&
        !/writeFileSync\([^)]*\bhash\b/.test(src)
    );
  }

  {
    const buf = fs.readFileSync(path.join(ROOT, "tools/admin-hash/make-admin-hash.cmd"));
    ok("cmd_has_crlf", buf.includes(Buffer.from("\r\n")));
    ok(
      "gitattributes_cmd_crlf",
      /\*\.cmd\s+text\s+eol=crlf/.test(read(".gitattributes"))
    );
  }

  // ── B) manifest ──────────────────────────────────────────────────────────
  const manifest = JSON.parse(read("config/phx-env-manifest.json"));
  ok("manifest_has_vars", Array.isArray(manifest.vars) && manifest.vars.length > 0);
  const byName = new Map(manifest.vars.map((v) => [v.name, v]));

  const IGNORE_ENV = {
    ALLOW_DB_MUTATION_TESTS: "local mutating-test gate only",
    APK_STORAGE_DIR: "optional postbuild APK sync helper",
    BASE_URL: "test harness base URL",
    VT_BASE: "visible-text capture tooling",
    PLAYWRIGHT_CORE_PATH: "optional playwright path",
    REPO_ROOT: "test root override",
    F4UK_NODE: "salvage tooling node path",
    F4UK_OURS_PRISTINE: "salvage fixture path",
    FIXTURE_OUT: "fixture output path",
    LOCALAPPDATA: "Windows OS env",
    PATH: "OS PATH",
    TEMP: "OS temp",
    TMP: "OS temp",
    TZ: "timezone",
    USERPROFILE: "Windows profile",
    RM_B3_HTTP_E2E: "optional e2e flag",
    RUN_LIVE: "optional live flag",
    S: "false-positive from comment text process.env.X patterns",
    X: "false-positive from comment text process.env.X patterns",
  };

  const dirs = ["app", "components", "lib", "pages", "hooks", "scripts", "db"].map((d) =>
    path.join(ROOT, d)
  );
  const files = dirs.flatMap((d) => walkFiles(d));
  files.push(path.join(ROOT, "next.config.ts"));
  const found = new Set();
  const re = /process\.env\.([A-Z][A-Z0-9_]*)/g;
  for (const f of files) {
    const s = fs.readFileSync(f, "utf8");
    let m;
    while ((m = re.exec(s))) found.add(m[1]);
  }
  // recovery auth reads via env object keys — ensure included
  for (const n of ["ADMIN_PASSWORD_HASH", "ADMIN_PASSWORD_SHA256", "ADMIN_PASSWORD"]) {
    found.add(n);
  }

  let missingManifest = [];
  for (const name of found) {
    if (byName.has(name)) continue;
    if (IGNORE_ENV[name]) continue;
    missingManifest.push(name);
  }
  ok(
    "manifest_covers_grep_env_names",
    missingManifest.length === 0,
    missingManifest.join(",") || "ok"
  );

  for (const v of manifest.vars) {
    ok(
      "manifest_schema_" + v.name,
      typeof v.name === "string" &&
        ["prod", "optional", "legacy"].includes(v.required) &&
        typeof v.secret === "boolean" &&
        typeof v.buildTime === "boolean" &&
        typeof v.format === "string" &&
        typeof v.note === "string" &&
        ["cursor", "owner-paste"].includes(v.setBy)
    );
    if (v.secret) {
      ok("secret_owner_paste_" + v.name, v.setBy === "owner-paste");
    }
  }

  // evaluate()
  const { evaluateEnv, loadEnvManifest } = loadTs("lib/envManifest.ts");
  const man = loadEnvManifest(ROOT);
  const sentinelPw = ["SEN", "TINEL_DB_", "PASS", "WORD_XYZ"].join("");
  // Valid-looking bcrypt shape ($2a$12$ + 53 chars) — dummy, not a real password hash.
  const sentinelHash =
    "$2a$12$" + "A".repeat(53);
  ok("sentinel_hash_format_len", sentinelHash.length === 60, String(sentinelHash.length));
  const outsideMedia = path.join(os.tmpdir(), "phx021-media-" + Date.now());

  const goodEnv = {
    DB_HOST: "127.0.0.1",
    DB_PORT: "3306",
    DB_USER: "u_ok",
    DB_PASSWORD: sentinelPw,
    DB_NAME: "u_project_ok",
    ADMIN_PASSWORD_HASH: sentinelHash,
    MEDIA_STORAGE_DIR: outsideMedia,
    NEXT_PUBLIC_SITE_URL: "https://example.com",
    NEXT_PUBLIC_BRAND_NAME: "Demo Store",
    NEXT_PUBLIC_SITE_INDEXABLE: "false",
    NODE_ENV: "production",
  };

  const okRows = evaluateEnv(goodEnv, { manifest: man, cwd: ROOT });
  ok(
    "evaluate_good_all_prod_ok",
    okRows.filter((r) => man.vars.find((v) => v.name === r.name)?.required === "prod").every((r) => r.status === "ok")
  );
  const blob = JSON.stringify(okRows);
  ok("evaluate_secret_absent", !blob.includes(sentinelPw) && !blob.includes(sentinelHash));

  const missing = evaluateEnv({}, { manifest: man, cwd: ROOT });
  ok(
    "evaluate_missing_prod",
    missing.find((r) => r.name === "DB_HOST")?.status === "missing"
  );

  const deny = evaluateEnv(
    { ...goodEnv, DB_NAME: ["u992747032_", "fire", "stick", "4uk"].join("") },
    { manifest: man, cwd: ROOT }
  );
  ok(
    "evaluate_denylist_db",
    deny.find((r) => r.name === "DB_NAME")?.status === "invalid"
  );

  const idx = evaluateEnv(
    { ...goodEnv, NEXT_PUBLIC_SITE_INDEXABLE: "true" },
    { manifest: man, cwd: ROOT }
  );
  ok(
    "evaluate_indexable_warn",
    idx.find((r) => r.name === "NEXT_PUBLIC_SITE_INDEXABLE")?.status === "warn-indexable"
  );

  const inside = evaluateEnv(
    { ...goodEnv, MEDIA_STORAGE_DIR: path.join(ROOT, "uploads-inside") },
    { manifest: man, cwd: ROOT }
  );
  ok(
    "evaluate_media_inside_cwd_invalid",
    inside.find((r) => r.name === "MEDIA_STORAGE_DIR")?.status === "invalid"
  );

  const legacy = evaluateEnv(
    {
      ...goodEnv,
      ADMIN_PASSWORD: ["leg", "acyPlain"].join(""),
    },
    { manifest: man, cwd: ROOT }
  );
  ok(
    "evaluate_legacy_set",
    legacy.find((r) => r.name === "ADMIN_PASSWORD")?.status === "unused-legacy-set"
  );
  ok(
    "evaluate_legacy_secret_absent",
    !JSON.stringify(legacy).includes("acyPlain")
  );

  // ── admin-env-health ─────────────────────────────────────────────────────
  {
    cache.clear();
    let authCalls = 0;
    const handler401 = loadTs("pages/api/admin-env-health.ts", {
      "../../lib/adminAuth": {
        requireAdminPermission: async (req, res) => {
          authCalls++;
          res.status(401).json({ error: "Unauthorized" });
          return null;
        },
      },
      "../../lib/db": { default: { query: async () => [[{}], []] } },
      "../../lib/mediaStorage": {
        MediaStorageError: class extends Error {
          constructor(m, s) {
            super(m);
            this.status = s;
            this.publicMessage = m;
          }
        },
        resolveMediaStorageRoot: () => outsideMedia,
      },
    }).default;
    const r401 = makeRes();
    await handler401({ method: "GET", headers: {} }, r401);
    ok("env_health_401", r401.statusCode === 401 || r401.statusCode === 403);
    ok("env_health_auth_called", authCalls >= 1);

    cache.clear();
    fs.mkdirSync(path.join(outsideMedia, "public"), { recursive: true });
    process.env.DB_HOST = "127.0.0.1";
    process.env.DB_PORT = "3306";
    process.env.DB_USER = "u_ok";
    process.env.DB_PASSWORD = sentinelPw;
    process.env.DB_NAME = "u_project_ok";
    process.env.ADMIN_PASSWORD_HASH = sentinelHash;
    process.env.MEDIA_STORAGE_DIR = outsideMedia;
    process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
    process.env.NEXT_PUBLIC_BRAND_NAME = "Demo Store";
    process.env.NEXT_PUBLIC_SITE_INDEXABLE = "false";
    process.env.NODE_ENV = "production";

    const handlerOk = loadTs("pages/api/admin-env-health.ts", {
      "../../lib/adminAuth": {
        requireAdminPermission: async () => ({
          authenticated: true,
          name: "t",
          role: "super_admin",
          sessionId: 1,
          principalType: "master",
        }),
      },
      "../../lib/db": {
        default: {
          query: async () => {
            return [[{ ok: 1 }], []];
          },
        },
      },
    }).default;
    const r200 = makeRes();
    await handlerOk({ method: "GET", headers: {} }, r200);
    ok("env_health_200", r200.statusCode === 200);
    ok(
      "env_health_nostore",
      /no-store/i.test(String(r200.headers["cache-control"] || ""))
    );
    const bodyStr = JSON.stringify(r200.body || {});
    ok("env_health_no_secret_sentinel", !bodyStr.includes(sentinelPw));
    ok(
      "env_health_no_media_path",
      !bodyStr.includes(outsideMedia.replace(/\\/g, "\\\\")) &&
        !bodyStr.includes(outsideMedia) &&
        !bodyStr.includes(outsideMedia.replace(/\\/g, "/"))
    );
    ok("env_health_runtime_shape", r200.body?.runtime?.mediaStorage && r200.body?.runtime?.db);

    try {
      fs.rmSync(outsideMedia, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }

  // ── smoke stub ───────────────────────────────────────────────────────────
  {
    const smoke = require(path.join(ROOT, "scripts/phx-smoke.js"));

    function startStub(mode) {
      return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
          const url = req.url || "/";
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
          res.setHeader("Content-Security-Policy", "default-src 'self'");

          if (url === "/" || url.startsWith("/?")) {
            let html =
              "<!doctype html><html><head><meta name=\"robots\" content=\"noindex, nofollow\"></head><body>ok</body></html>";
            if (mode === "no_robots") {
              html = "<!doctype html><html><head></head><body>ok</body></html>";
            }
            if (mode === "old_brand") {
              html =
                "<!doctype html><html><head><meta name=\"robots\" content=\"noindex\"></head><body>" +
                ["fire", "stick", "4uk"].join("") +
                "</body></html>";
            }
            res.statusCode = 200;
            res.end(html);
            return;
          }
          if (url.startsWith("/robots.txt")) {
            res.statusCode = 200;
            res.end("User-agent: *\nDisallow: /\n");
            return;
          }
          if (url.includes("doesnotexist")) {
            res.statusCode = 404;
            res.end("missing");
            return;
          }
          if (url.includes("package.json") || url.includes(".env")) {
            res.statusCode = mode === "traversal_open" ? 200 : 404;
            res.end(mode === "traversal_open" ? "OPEN" : "no");
            return;
          }
          if (url.includes("/media-private/receipts/")) {
            res.statusCode = mode === "receipt_open" ? 200 : 401;
            res.end(mode === "receipt_open" ? "img" : "no");
            return;
          }
          if (url.includes("/api/admin-env-health")) {
            res.statusCode = 401;
            res.end("no");
            return;
          }
          if (url.startsWith("/media/") && mode === "with_media") {
            res.statusCode = 200;
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
            res.end("img");
            return;
          }
          res.statusCode = 404;
          res.end("no");
        });
        server.listen(0, "127.0.0.1", () => {
          const addr = server.address();
          resolve({
            server,
            base: "http://127.0.0.1:" + addr.port,
          });
        });
      });
    }

    const good = await startStub("ok");
    const goodResult = await smoke.runSmoke({ base: good.base });
    ok("smoke_stub_pass", goodResult.ok === true, "failures=" + goodResult.failures.length);
    good.server.close();

    const badRobots = await startStub("no_robots");
    const badRobotsResult = await smoke.runSmoke({ base: badRobots.base });
    ok(
      "smoke_fail_missing_robots",
      badRobotsResult.ok === false &&
        badRobotsResult.failures.some((f) => /robots|noindex/i.test(f.name)),
      badRobotsResult.failures.map((f) => f.name).join(",")
    );
    badRobots.server.close();

    const brand = await startStub("old_brand");
    const brandResult = await smoke.runSmoke({ base: brand.base });
    ok(
      "smoke_fail_old_brand",
      brandResult.ok === false &&
        brandResult.failures.some((f) => /legacy_brand/i.test(f.name))
    );
    brand.server.close();

    const receipt = await startStub("receipt_open");
    const receiptResult = await smoke.runSmoke({ base: receipt.base });
    ok(
      "smoke_fail_receipt_200",
      receiptResult.ok === false &&
        receiptResult.failures.some((f) => f.name === "receipt_unauthorized")
    );
    receipt.server.close();

    const trav = await startStub("traversal_open");
    const travResult = await smoke.runSmoke({ base: trav.base });
    ok(
      "smoke_fail_traversal_200",
      travResult.ok === false &&
        travResult.failures.some((f) => /traversal/i.test(f.name))
    );
    trav.server.close();
  }

  // ── evidence encoding ────────────────────────────────────────────────────
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "phx021-enc-"));
    const good = path.join(tmp, "good.txt");
    const bom = path.join(tmp, "bom.txt");
    const u16 = path.join(tmp, "u16.txt");
    fs.writeFileSync(good, Buffer.from("hello\n", "utf8"));
    fs.writeFileSync(bom, Buffer.from([0xef, 0xbb, 0xbf, 0x68, 0x69]));
    fs.writeFileSync(u16, Buffer.from([0xff, 0xfe, 0x68, 0x00]));

    const check = path.join(ROOT, "tools/evidence/check-encoding.js");
    const rBad = spawnSync(NODE, [check, tmp], { encoding: "utf8" });
    ok("encoding_flags_bom_utf16", rBad.status === 1, "status=" + rBad.status);

    const onlyGood = fs.mkdtempSync(path.join(os.tmpdir(), "phx021-enc-ok-"));
    fs.writeFileSync(path.join(onlyGood, "a.txt"), Buffer.from("ok\n", "utf8"));
    const rOk = spawnSync(NODE, [check, onlyGood], { encoding: "utf8" });
    ok("encoding_clean_ok", rOk.status === 0, rOk.stdout.slice(0, 80));

    const writeUtf8 = require(path.join(ROOT, "tools/evidence/write-utf8.js"));
    const out = path.join(tmp, "piped.txt");
    writeUtf8.writeUtf8NoBom(out, Buffer.from([0xef, 0xbb, 0xbf, 0x61, 0x62]));
    const outBuf = fs.readFileSync(out);
    ok(
      "write_utf8_no_bom",
      !(outBuf[0] === 0xef && outBuf[1] === 0xbb && outBuf[2] === 0xbf) &&
        outBuf.toString("utf8") === "ab"
    );

    try {
      fs.rmSync(tmp, { recursive: true, force: true });
      fs.rmSync(onlyGood, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }

  // runbook + docs presence
  {
    const rb = read("docs/PHX-DEPLOY-RUNBOOK.md");
    ok("runbook_has_steps", /Step/.test(rb) && /MEDIA_STORAGE_DIR/.test(rb));
    ok("runbook_stop_noindex", /PHX-007/.test(rb) && /Noindex stays/i.test(rb));
    ok("runbook_never_stop_processes", /Stop running processes/i.test(rb));
    ok("readme_gates_encoding", /check-encoding/.test(read("scripts/README-gates.md")));
  }

  console.log(`\nphx-021-tests: ${passed} PASS, ${failed} FAIL`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(String(err && err.stack ? err.stack : err));
  process.exit(1);
});
