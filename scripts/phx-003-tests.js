/**
 * PHX-003 gates — empty-DB bootstrap, neutral seeds, old-brand script cleanup.
 * Mocked only; no real DB connections.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const SCHEMA_PATH = path.join(ROOT, "db", "phx-schema.sql");
const SEED_PATH = path.join(ROOT, "db", "phx-seed.js");
const BOOT_PATH = path.join(ROOT, "scripts", "db", "phx-bootstrap.js");

let passed = 0;
let failed = 0;
const coverageGaps = [];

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

function walkFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "node_modules" || ent.name === ".next" || ent.name === ".tmp-migrate-seeds") continue;
      walkFiles(p, acc);
    } else if (/\.(ts|tsx|js|jsx)$/.test(ent.name)) {
      acc.push(p);
    }
  }
  return acc;
}

/** Parse CREATE TABLE blocks from phx-schema.sql → { table: Set(columns) } */
function parseSchemaColumns(sql) {
  const out = {};
  const inferred = [];
  const re =
    /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+`?([a-zA-Z0-9_]+)`?\s*\(([\s\S]*?)\)\s*ENGINE\s*=/gi;
  let m;
  while ((m = re.exec(sql))) {
    const table = m[1];
    const body = m[2];
    const cols = new Set();
    for (const line of body.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || /^(PRIMARY|UNIQUE|KEY|INDEX|CONSTRAINT|CHECK)\b/i.test(trimmed)) continue;
      const cm = /^`?([a-zA-Z_][a-zA-Z0-9_]*)`?\s+/.exec(trimmed);
      if (cm) {
        cols.add(cm[1]);
        if (/--\s*PHX-INFERRED/.test(trimmed)) {
          inferred.push(`${table}.${cm[1]}`);
        }
      }
    }
    out[table] = cols;
  }
  return { tables: out, inferred };
}

/** Collect runtime table + high-confidence columns (INSERT lists, UPDATE SETs, table.col). */
function collectRuntimeColumns() {
  const roots = [path.join(ROOT, "lib"), path.join(ROOT, "pages"), path.join(ROOT, "app")];
  const files = roots.flatMap((d) => walkFiles(d));
  const byTable = {};
  const tableNames = new Set();

  const knownTables = new Set(
    Object.keys(parseSchemaColumns(fs.readFileSync(SCHEMA_PATH, "utf8")).tables)
  );
  for (const t of [
    "products",
    "site_content",
    "insights_sessions",
    "insights_events",
    "insights_daily_summary",
    "insights_page_daily",
    "insights_geo_daily",
    "insights_settings",
    "insights_cleanup_lease",
    "insights_source_daily",
    "blog_posts",
    "orders",
    "order_items",
    "order_idempotency_keys",
    "admin_staff",
    "admin_sessions",
    "admin_audit_log",
    "faqs",
    "customer_reviews",
    "content_drafts",
    "content_revisions",
    "coupons",
    "url_redirects",
    "chat_leads",
    "contact_messages",
    "seo_diagnostic_issues",
    "seo_decision_evidence",
    "seo_decision_outcomes",
    "media_assets",
    "berlin_training",
    "berlin_training_chat_messages",
  ]) {
    knownTables.add(t);
  }

  function ensure(t) {
    tableNames.add(t);
    if (!byTable[t]) byTable[t] = new Set();
  }

  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    const strings = [];
    const reStr = /`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'/g;
    let sm;
    while ((sm = reStr.exec(src))) strings.push(sm[0].slice(1, -1));

    for (const str of strings) {
      if (!/\b(SELECT|INSERT|UPDATE|DELETE|FROM|JOIN)\b/i.test(str)) continue;

      // Table mentions
      const tableRe = /(?:FROM|INTO|UPDATE|JOIN)\s+[`']?([a-zA-Z_][a-zA-Z0-9_]*)[`']?/gi;
      let tm;
      while ((tm = tableRe.exec(str))) {
        if (knownTables.has(tm[1])) ensure(tm[1]);
      }

      // INSERT INTO table (cols)
      const insertRe =
        /INSERT\s+INTO\s+[`']?([a-zA-Z_][a-zA-Z0-9_]*)[`']?\s*\(([^)]+)\)/gi;
      let im;
      while ((im = insertRe.exec(str))) {
        const t = im[1];
        if (!knownTables.has(t)) continue;
        ensure(t);
        for (const c of im[2].split(",")) {
          const name = c.trim().replace(/[`'"]/g, "").split(/\s+/)[0];
          if (name && /^[a-zA-Z_]/.test(name)) byTable[t].add(name);
        }
      }

      // UPDATE table SET col=?
      const upd = /UPDATE\s+[`']?([a-zA-Z_][a-zA-Z0-9_]*)[`']?\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+|$)/i.exec(
        str
      );
      if (upd && knownTables.has(upd[1])) {
        ensure(upd[1]);
        for (const part of upd[2].split(",")) {
          const name = part.trim().replace(/[`'"]/g, "").split(/\s*=/)[0].trim();
          if (name && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) byTable[upd[1]].add(name);
        }
      }

      // Qualified table.column
      const qcol = /([a-zA-Z_][a-zA-Z0-9_]*)\s*\.\s*([a-zA-Z_][a-zA-Z0-9_]*)/g;
      let qm;
      while ((qm = qcol.exec(str))) {
        if (knownTables.has(qm[1])) {
          ensure(qm[1]);
          byTable[qm[1]].add(qm[2]);
        }
      }
    }
  }
  return { byTable, tableNames };
}

function scriptsGrepHits() {
  const pattern = /firestick4uk|447518787653|firestick44|u992747032_firestick4uk/i;
  const excludeDirs = new Set([
    "legacy-f4uk",
    "legacy-archive",
    "retired",
    "fixtures",
    "baselines",
  ]);
  const hits = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (excludeDirs.has(ent.name)) continue;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.(js|ts|tsx|mjs|cjs|md|json)$/i.test(ent.name)) {
        const rel = path.relative(path.join(ROOT, "scripts"), p).replace(/\\/g, "/");
        // Justify: gate/phase/phx tests may mention old brand as negative assertions.
        if (/^phase|^phx-/.test(ent.name) || /(^|\/)phase|^phx-/.test(rel)) {
          continue;
        }
        const text = fs.readFileSync(p, "utf8");
        const lines = text.split(/\r?\n/);
        lines.forEach((line, i) => {
          if (!pattern.test(line)) return;
          // Justify: denylist comparisons / refuse messages that name the forbidden DBs
          if (
            /denylist|REFUSED|isDeniedDbName|contains firestick4uk|u992747032_firestick4uk|u992747032_f4ukstg13/i.test(
              line
            ) &&
            /denied|refuse|includes\(|===\s*["']u992747032|DENYLIST/i.test(line)
          ) {
            return;
          }
          if (/isDeniedDbName|DENYLIST_EXACT|n\.includes\(["']firestick4uk/.test(line)) return;
          if (/n === ["']u992747032_firestick4uk["']/.test(line)) return;
          hits.push(`${rel}:${i + 1}:${line.trim().slice(0, 120)}`);
        });
      }
    }
  }
  walk(path.join(ROOT, "scripts"));
  return hits;
}

async function run() {
  const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
  const { tables: schemaTables, inferred } = parseSchemaColumns(schemaSql);
  const runtime = collectRuntimeColumns();

  // T1 column_coverage
  for (const [table, cols] of Object.entries(runtime.byTable)) {
    const schemaCols = schemaTables[table];
    if (!schemaCols) {
      coverageGaps.push({ table, column: "*", reason: "table missing" });
      continue;
    }
    for (const col of cols) {
      if (col === "*" || col === "COUNT" || col === "c" || col === "ok" || col === "total") continue;
      if (!schemaCols.has(col)) {
        coverageGaps.push({ table, column: col, reason: "column missing" });
      }
    }
  }
  ok("T1_column_coverage", coverageGaps.length === 0, `gaps=${coverageGaps.length}`);
  if (coverageGaps.length) {
    for (const g of coverageGaps.slice(0, 30)) {
      console.error(`  gap ${g.table}.${g.column} (${g.reason})`);
    }
  }

  // T2 table_coverage
  const missingTables = [...runtime.tableNames].filter((t) => !schemaTables[t]);
  ok("T2_table_coverage", missingTables.length === 0, missingTables.join(",") || "all present");

  // T3 schema_no_insert_no_dbname
  ok(
    "T3_schema_no_insert_no_dbname",
    !/INSERT\s+INTO\b/i.test(schemaSql) && !/u992747032_/i.test(schemaSql)
  );

  // T4 seeds_neutral
  const seedMod = require(SEED_PATH);
  const seedSrc = fs.readFileSync(SEED_PATH, "utf8");
  const emit = seedMod.emitSeedSql();
  const badRe =
    /firestick4uk|Firestick4UK|447518787653|firestick44|@gmail|wa\.me\/|t\.me\//i;
  ok("T4_seeds_neutral_src", !badRe.test(seedSrc) && !badRe.test(emit));
  ok(
    "T4_forbidden_table_rows",
    seedMod.FORBIDDEN_SEED_TABLES.every((t) => !new RegExp(`INTO\\s+${t}\\b`, "i").test(emit))
  );
  const plan = seedMod.getSeedPlan();
  ok(
    "T4_seed_plan_positive",
    plan.site_content > 0 && plan.faqs > 0 && plan.insights_settings > 0
  );

  // T5 orchestrator_dry_run_no_connect
  let createConnectionCalled = false;
  const Module = require("module");
  const origLoad = Module._load;
  Module._load = function (request, _parent, _isMain) {
    if (request === "mysql2" || request === "mysql2/promise") {
      return {
        createConnection: async () => {
          createConnectionCalled = true;
          throw new Error("should not connect");
        },
        createPool: () => {
          createConnectionCalled = true;
          throw new Error("should not connect");
        },
      };
    }
    return origLoad.apply(this, arguments);
  };
  try {
    delete require.cache[require.resolve(BOOT_PATH)];
    const boot = require(BOOT_PATH);
    const dry = boot.printDryRunPlan();
    ok("T5_dry_run_no_connect", createConnectionCalled === false && dry.connected === false);
    ok("T5_dry_run_has_tables", dry.tables && dry.tables.length >= 20);
  } finally {
    Module._load = origLoad;
  }

  // T6 apply_guards + T7 denylist + T8 idempotent
  delete require.cache[require.resolve(BOOT_PATH)];
  const boot = require(BOOT_PATH);

  async function expectRefuse(label, envPatch, opts = {}) {
    const saved = { ...process.env };
    try {
      for (const k of Object.keys(envPatch)) {
        if (envPatch[k] === undefined) delete process.env[k];
        else process.env[k] = envPatch[k];
      }
      let refused = false;
      try {
        await boot.assertApplyGuards(opts);
      } catch (e) {
        refused = /REFUSED/i.test(String(e && e.message));
      }
      ok(label, refused);
    } finally {
      for (const k of Object.keys(process.env)) {
        if (!(k in saved)) delete process.env[k];
      }
      Object.assign(process.env, saved);
    }
  }

  await expectRefuse("T6a_missing_apply_flag", {
    PHX_BOOTSTRAP_APPLY: undefined,
    DB_HOST: "127.0.0.1",
    DB_USER: "u",
    DB_PASSWORD: "p",
    DB_NAME: "phx_ok",
    PHX_EXPECTED_DB_NAME: "phx_ok",
  });
  await expectRefuse("T6b_missing_db_env", {
    PHX_BOOTSTRAP_APPLY: "1",
    DB_HOST: undefined,
    DB_USER: "u",
    DB_PASSWORD: "p",
    DB_NAME: "phx_ok",
    PHX_EXPECTED_DB_NAME: "phx_ok",
  });
  await expectRefuse("T6c_name_mismatch", {
    PHX_BOOTSTRAP_APPLY: "1",
    DB_HOST: "127.0.0.1",
    DB_USER: "u",
    DB_PASSWORD: "p",
    DB_NAME: "phx_ok",
    PHX_EXPECTED_DB_NAME: "other",
  });

  function mockConnFactory(state) {
    return async function createConnection() {
      return {
        async query(sql) {
          const q = String(sql);
          if (/SELECT DATABASE/i.test(q)) return [[{ db: process.env.DB_NAME }], []];
          if (/information_schema\.TABLES/i.test(q)) {
            return [state.tables.map((t) => ({ t })), []];
          }
          if (/CREATE TABLE/i.test(q)) {
            const m = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+`?([a-zA-Z0-9_]+)`?/i.exec(q);
            if (m && !state.tables.includes(m[1])) {
              state.tables.push(m[1]);
              state.creates++;
            }
            return [[], []];
          }
          if (/INSERT IGNORE/i.test(q) || (/INSERT INTO/i.test(q) && /faqs/i.test(q))) {
            if (state.insertMode === "first") {
              state.inserts++;
              return [{ affectedRows: 1 }, []];
            }
            return [{ affectedRows: 0 }, []];
          }
          if (/SELECT id FROM faqs/i.test(q)) {
            return [state.insertMode === "first" ? [] : [{ id: 1 }], []];
          }
          if (/^SET\s+NAMES/i.test(q)) return [[], []];
          return [[], []];
        },
        async end() {},
      };
    };
  }

  for (const bad of ["u992747032_firestick4uk", "u992747032_f4ukstg13", "my_firestick4uk_copy"]) {
    await expectRefuse("T7_denylist_" + bad, {
      PHX_BOOTSTRAP_APPLY: "1",
      DB_HOST: "127.0.0.1",
      DB_USER: "u",
      DB_PASSWORD: "p",
      DB_NAME: bad,
      PHX_EXPECTED_DB_NAME: bad,
    });
  }

  // T6e SELECT DATABASE mismatch
  {
    const saved = { ...process.env };
    process.env.PHX_BOOTSTRAP_APPLY = "1";
    process.env.DB_HOST = "127.0.0.1";
    process.env.DB_USER = "u";
    process.env.DB_PASSWORD = "p";
    process.env.DB_NAME = "phx_ok";
    process.env.PHX_EXPECTED_DB_NAME = "phx_ok";
    let refused = false;
    try {
      await boot.assertApplyGuards({
        createConnection: async () => ({
          async query(sql) {
            if (/SELECT DATABASE/i.test(sql)) return [[{ db: "other_db" }], []];
            return [[], []];
          },
          async end() {},
        }),
      });
    } catch (e) {
      refused = /REFUSED/i.test(String(e && e.message));
    }
    ok("T6e_select_database_mismatch", refused);
    Object.assign(process.env, saved);
  }

  // T6f foreign tables
  {
    const saved = { ...process.env };
    process.env.PHX_BOOTSTRAP_APPLY = "1";
    process.env.DB_HOST = "127.0.0.1";
    process.env.DB_USER = "u";
    process.env.DB_PASSWORD = "p";
    process.env.DB_NAME = "phx_ok";
    process.env.PHX_EXPECTED_DB_NAME = "phx_ok";
    let refused = false;
    try {
      await boot.assertApplyGuards({
        createConnection: async () => ({
          async query(sql) {
            if (/SELECT DATABASE/i.test(sql)) return [[{ db: "phx_ok" }], []];
            if (/information_schema\.TABLES/i.test(sql)) return [[{ t: "wordpress_users" }], []];
            return [[], []];
          },
          async end() {},
        }),
      });
    } catch (e) {
      refused = /REFUSED|foreign/i.test(String(e && e.message));
    }
    ok("T6f_foreign_tables", refused);
    Object.assign(process.env, saved);
  }

  // T8 idempotent mocked apply twice
  {
    const saved = { ...process.env };
    process.env.PHX_BOOTSTRAP_APPLY = "1";
    process.env.DB_HOST = "127.0.0.1";
    process.env.DB_USER = "u";
    process.env.DB_PASSWORD = "p";
    process.env.DB_NAME = "phx_ok";
    process.env.PHX_EXPECTED_DB_NAME = "phx_ok";
    const state = { tables: [], creates: 0, inserts: 0, insertMode: "first" };
    await boot.applyBootstrap({ createConnection: mockConnFactory(state) });
    const creates1 = state.creates;
    const inserts1 = state.inserts;
    state.insertMode = "second";
    state.creates = 0;
    state.inserts = 0;
    const s2 = await boot.applyBootstrap({ createConnection: mockConnFactory(state) });
    ok(
      "T8_idempotent",
      creates1 > 0 &&
        inserts1 > 0 &&
        state.creates === 0 &&
        s2.tables_created.length === 0 &&
        Object.values(s2.seed_inserted).every((n) => n === 0),
      `c1=${creates1} i1=${inserts1} c2=${state.creates}`
    );
    Object.assign(process.env, saved);
  }

  // T9 migrate_core
  const migCore = read("scripts/migrate-core-runtime-schema.js");
  ok(
    "T9_migrate_core_no_old_contacts",
    !/447518787653/.test(migCore) && !/@firestick44/.test(migCore)
  );
  ok(
    "T9_data_repair_removed",
    !/REPLACE 447934519060/.test(migCore) &&
      !/content_value='447518787653'/.test(migCore) &&
      !/content_value='\+447518787653'/.test(migCore)
  );

  // T10 backup
  const bk = require(path.join(ROOT, "scripts/backup/offsite-db-backup.js"));
  ok("T10_prefix_phx", bk.PUBLIC_ID_PREFIX === "phx-db-");
  {
    const saved = process.env.BACKUP_EXPECTED_DB;
    delete process.env.BACKUP_EXPECTED_DB;
    let threw = false;
    try {
      bk.resolveExpectedDb(null);
    } catch (e) {
      threw = e && e.code === 2;
    }
    ok("T10_requires_expected_db_env", threw);
    if (saved !== undefined) process.env.BACKUP_EXPECTED_DB = saved;
    else delete process.env.BACKUP_EXPECTED_DB;
  }
  {
    const saved = process.env.BACKUP_CLOUD_FOLDER;
    const saved2 = process.env.NEXT_PUBLIC_MEDIA_FOLDER_PREFIX;
    delete process.env.BACKUP_CLOUD_FOLDER;
    process.env.NEXT_PUBLIC_MEDIA_FOLDER_PREFIX = "acme";
    ok("T10_folder_from_media_prefix", bk.resolveCloudFolder() === "acme-backups");
    process.env.BACKUP_CLOUD_FOLDER = "custom-folder";
    ok("T10_folder_from_env", bk.resolveCloudFolder() === "custom-folder");
    if (saved !== undefined) process.env.BACKUP_CLOUD_FOLDER = saved;
    else delete process.env.BACKUP_CLOUD_FOLDER;
    if (saved2 !== undefined) process.env.NEXT_PUBLIC_MEDIA_FOLDER_PREFIX = saved2;
    else delete process.env.NEXT_PUBLIC_MEDIA_FOLDER_PREFIX;
  }

  // T11 vt + leads
  const vt = read("scripts/tools/visible-text-capture.js");
  const leads = read("scripts/migrate-leads-handled.js");
  ok(
    "T11_vt_no_hardcoded_old_domain",
    !/firestick4uk\.com/.test(vt) && /VT_BASE|NEXT_PUBLIC_SITE_URL/.test(vt)
  );
  ok(
    "T11_leads_no_hardcoded_db",
    !/ALTER TABLE u992747032_firestick4uk/i.test(leads) &&
      /ALTER TABLE chat_leads/.test(leads) &&
      /DB_NAME/.test(leads)
  );

  // T12 scripts_grep_zero (scoped; phase/phx justified exclusions)
  const hits = scriptsGrepHits();
  ok("T12_scripts_grep_zero", hits.length === 0, hits.slice(0, 5).join(" | ") || "0 hits");

  // T13 optional local DB
  let t13 = "SKIPPED — no local DB";
  try {
    const net = require("net");
    const canConnect = await new Promise((resolve) => {
      const sock = net.connect({ host: "127.0.0.1", port: 3306 }, () => {
        sock.end();
        resolve(true);
      });
      sock.on("error", () => resolve(false));
      setTimeout(() => {
        sock.destroy();
        resolve(false);
      }, 400);
    });
    if (!canConnect) {
      ok("T13_local_db", true, t13);
    } else {
      t13 = "SKIPPED — local port open but disposable apply not auto-run without credentials";
      ok("T13_local_db", true, t13);
    }
  } catch {
    ok("T13_local_db", true, t13);
  }

  // Extra: retired schema pointer
  const oldSchema = read("app/lib/schema.sql");
  ok(
    "schema_sql_retired",
    /RETIRED \(PHX-003\)/.test(oldSchema) && !/INSERT\s+INTO\b/i.test(oldSchema) && !/CREATE\s+TABLE/i.test(oldSchema)
  );
  ok("npm_db_bootstrap", /"db:bootstrap"\s*:\s*"node scripts\/db\/phx-bootstrap\.js"/.test(read("package.json")));

  // Write column-coverage artifact helper data to stdout summary
  console.log(
    "META tables=",
    Object.keys(schemaTables).length,
    "inferred=",
    inferred.length,
    "gaps=",
    coverageGaps.length
  );

  console.log(`\nphx-003-tests: ${passed} PASS, ${failed} FAIL`);
  process.exit(failed ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
