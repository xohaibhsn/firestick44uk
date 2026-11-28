/**
 * PHX-003 empty-DB bootstrap orchestrator.
 *
 * Default = DRY RUN: connects to nothing; prints ordered plan.
 * --print-sql : emit full schema + seed SQL to stdout (owner phpMyAdmin).
 * --apply : requires PHX_BOOTSTRAP_APPLY=1 + DB_* + PHX_EXPECTED_DB_NAME guards.
 *
 * Justification: all migrate-* DDL is folded into db/phx-schema.sql (union of
 * CREATE/ALTER definitions). Bootstrap therefore skips running individual
 * migrate-* scripts — a second apply is a no-op (CREATE IF NOT EXISTS +
 * INSERT IGNORE). Legacy migrate-* remain for upgrading older DBs.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const {
  getSeedPlan,
  applySeeds,
  emitSeedSql,
  FORBIDDEN_SEED_TABLES,
} = require("../../db/phx-seed");

const ROOT = path.resolve(__dirname, "..", "..");
const SCHEMA_PATH = path.join(ROOT, "db", "phx-schema.sql");

const DENYLIST_EXACT = ["u992747032_firestick4uk", "u992747032_f4ukstg13"];

const APPLY = process.argv.includes("--apply");
const PRINT_SQL = process.argv.includes("--print-sql");

function isDeniedDbName(name) {
  const n = String(name || "").trim().toLowerCase();
  if (!n) return true;
  if (DENYLIST_EXACT.some((d) => d.toLowerCase() === n)) return true;
  if (n.includes("firestick4uk")) return true;
  return false;
}

/** Split schema file into statement groups keyed by CREATE TABLE name. */
function parseSchemaStatements(sqlText) {
  const text = String(sqlText || "")
    .replace(/^\uFEFF/, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split(/\r?\n/)
    .filter((line) => !/^\s*--/.test(line))
    .join("\n");

  const parts = text
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  const byTable = {};
  const ordered = [];
  for (const stmt of parts) {
    const m = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+`?([a-zA-Z0-9_]+)`?/i.exec(stmt);
    if (m) {
      const table = m[1];
      byTable[table] = (byTable[table] || 0) + 1;
      ordered.push({ table, sql: stmt + ";" });
    } else if (/^SET\s+NAMES/i.test(stmt)) {
      ordered.push({ table: null, sql: stmt + ";" });
    } else {
      ordered.push({ table: null, sql: stmt + ";" });
    }
  }
  return { byTable, ordered, tableNames: Object.keys(byTable).sort() };
}

function loadSchema() {
  const raw = fs.readFileSync(SCHEMA_PATH, "utf8");
  return parseSchemaStatements(raw);
}

function printDryRunPlan() {
  const schema = loadSchema();
  const seedPlan = getSeedPlan();
  console.log("=== PHX bootstrap DRY RUN (no DB connection) ===");
  console.log("Mode: DRY-RUN");
  console.log("Schema file:", path.relative(ROOT, SCHEMA_PATH).replace(/\\/g, "/"));
  console.log("Tables:", schema.tableNames.length);
  for (const t of schema.tableNames) {
    console.log(`  - ${t}: ${schema.byTable[t]} CREATE statement(s)`);
  }
  console.log("Migrate scripts: SKIPPED (DDL folded into phx-schema.sql)");
  console.log("Seed row counts (planned INSERT IGNORE / existence-safe):");
  for (const [k, v] of Object.entries(seedPlan)) {
    console.log(`  - ${k}: ${v}`);
  }
  console.log("Forbidden seed tables (0 rows):", FORBIDDEN_SEED_TABLES.join(", "));
  console.log(
    "First admin: ADMIN_PASSWORD_HASH env master login (no admin_staff seed row)."
  );
  console.log("To apply: PHX_BOOTSTRAP_APPLY=1 + DB_* + PHX_EXPECTED_DB_NAME node scripts/db/phx-bootstrap.js --apply");
  return {
    mode: "dry-run",
    tables: schema.tableNames,
    schemaStatementsPerTable: schema.byTable,
    seedPlan,
    connected: false,
  };
}

function printFullSql() {
  const raw = fs.readFileSync(SCHEMA_PATH, "utf8");
  process.stdout.write(raw);
  if (!raw.endsWith("\n")) process.stdout.write("\n");
  process.stdout.write("\n");
  process.stdout.write(emitSeedSql());
  process.stdout.write("\n");
}

function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (!m) continue;
    const key = m[1].trim();
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function refuse(msg, code = 2) {
  const err = new Error(msg);
  err.code = code;
  throw err;
}

/**
 * Apply guards a–f. Returns connection + meta.
 * options.mysql / options.createConnection for tests.
 */
async function assertApplyGuards(options = {}) {
  if (process.env.PHX_BOOTSTRAP_APPLY !== "1") {
    refuse("REFUSED: set PHX_BOOTSTRAP_APPLY=1 for --apply");
  }
  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  const database = process.env.DB_NAME;
  const expected = process.env.PHX_EXPECTED_DB_NAME;
  if (!host || !user || !password || !database) {
    refuse("REFUSED: DB_HOST/DB_USER/DB_PASSWORD/DB_NAME required (values never printed)");
  }
  if (!expected || database !== expected) {
    refuse("REFUSED: DB_NAME must equal PHX_EXPECTED_DB_NAME (exact)");
  }
  if (isDeniedDbName(database)) {
    refuse("REFUSED: DB_NAME is denylisted or contains firestick4uk");
  }

  const mysql = options.mysql || require("mysql2/promise");
  const createConnection =
    options.createConnection || ((cfg) => mysql.createConnection(cfg));
  const conn = await createConnection({
    host,
    user,
    password,
    database,
    port: Number(process.env.DB_PORT) || 3306,
    multipleStatements: true,
  });

  try {
    const [dbRows] = await conn.query("SELECT DATABASE() AS db");
    const actual = dbRows[0] && dbRows[0].db;
    if (actual !== database) {
      refuse("REFUSED: SELECT DATABASE() does not equal DB_NAME");
    }

    const schema = loadSchema();
    const phxSet = new Set(schema.tableNames);
    const [existing] = await conn.query(
      `SELECT TABLE_NAME AS t FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE()`
    );
    const existingNames = (existing || []).map((r) => String(r.t));
    const foreign = existingNames.filter((t) => !phxSet.has(t));
    if (foreign.length) {
      refuse(
        "REFUSED: target DB contains non-PHX tables (foreign DB): " +
          foreign.slice(0, 20).join(",")
      );
    }

    return { conn, database, schema, existingNames };
  } catch (e) {
    try {
      await conn.end();
    } catch {
      /* ignore */
    }
    throw e;
  }
}

async function applyBootstrap(options = {}) {
  const { conn, database, schema, existingNames } = await assertApplyGuards(options);
  const summary = {
    mode: "apply",
    database, // name only — never credentials
    tables_created: [],
    tables_existing: [],
    seed_inserted: {},
    seed_skipped: {},
  };

  try {
    const before = new Set(existingNames);
    for (const item of schema.ordered) {
      if (!item.table) {
        await conn.query(item.sql);
        continue;
      }
      const existed = before.has(item.table);
      await conn.query(item.sql);
      if (existed) {
        if (!summary.tables_existing.includes(item.table)) {
          summary.tables_existing.push(item.table);
        }
      } else if (!summary.tables_created.includes(item.table)) {
        summary.tables_created.push(item.table);
        before.add(item.table);
      }
    }

    const seedResult = await applySeeds(conn);
    summary.seed_inserted = seedResult.inserted;
    summary.seed_skipped = seedResult.skipped;

    console.log("status=ok");
    console.log("database=" + database);
    console.log("tables_created=" + summary.tables_created.length);
    console.log("tables_existing=" + summary.tables_existing.length);
    console.log("seed_inserted=" + JSON.stringify(summary.seed_inserted));
    console.log("seed_skipped=" + JSON.stringify(summary.seed_skipped));
    return summary;
  } finally {
    try {
      await conn.end();
    } catch {
      /* ignore */
    }
  }
}

async function main() {
  if (PRINT_SQL) {
    printFullSql();
    return;
  }
  if (APPLY) {
    loadEnvLocal();
    const summary = await applyBootstrap();
    const outPath = process.env.PHX_BOOTSTRAP_SUMMARY_PATH;
    if (outPath) {
      fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), "utf8");
    }
    return;
  }
  printDryRunPlan();
}

module.exports = {
  DENYLIST_EXACT,
  isDeniedDbName,
  parseSchemaStatements,
  loadSchema,
  printDryRunPlan,
  printFullSql,
  assertApplyGuards,
  applyBootstrap,
  SCHEMA_PATH,
};

if (require.main === module) {
  main().catch((err) => {
    console.error(err && err.message ? err.message : err);
    process.exit(err && err.code ? Number(err.code) : 1);
  });
}
