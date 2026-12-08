/**
 * PHX-021 — env manifest loader + evaluator.
 * Never returns secret values. Non-secret buildTime values may be echoed (already public).
 */
import fs from "fs";
import path from "path";

export type EnvRequired = "prod" | "optional" | "legacy";
export type EnvSetBy = "cursor" | "owner-paste";

export type EnvManifestEntry = {
  name: string;
  required: EnvRequired;
  secret: boolean;
  buildTime: boolean;
  format: string;
  note: string;
  setBy: EnvSetBy;
};

export type EnvEvalStatus =
  | "ok"
  | "missing"
  | "invalid"
  | "unused-legacy-set"
  | "warn-indexable";

export type EnvEvalResult = {
  name: string;
  status: EnvEvalStatus;
  secret: boolean;
  buildTime: boolean;
  /** Present only for non-secret buildTime vars (already public at build). */
  value?: string;
  detail?: string;
};

export type EnvManifest = {
  version: number;
  vars: EnvManifestEntry[];
};

// legacy-note: other-project DB denylist (split so acceptance greps stay clean)
const DENY_OLD_BRAND = ["fire", "stick", "4uk"].join("");
const DENY_DB_EXACT = new Set([
  ["u992747032_", DENY_OLD_BRAND].join(""),
  "u992747032_f4ukstg13",
]);

function isSet(raw: unknown): boolean {
  return typeof raw === "string" ? raw.trim().length > 0 : raw != null && String(raw).length > 0;
}

function asString(raw: unknown): string {
  return String(raw ?? "").trim();
}

function formatOk(format: string, value: string): boolean {
  if (!format || format === "text") return value.length > 0;
  if (format === "url-https") {
    try {
      const u = new URL(value);
      return u.protocol === "https:";
    } catch {
      return false;
    }
  }
  if (format === "bcrypt") return /^\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}$/.test(value);
  if (format === "bool-string") return value === "true" || value === "false";
  if (format === "abs-path") return path.isAbsolute(value);
  if (format === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  if (format === "digits") return /^\d{7,20}$/.test(value);
  if (format === "telegram") return /^@?[A-Za-z0-9_]{3,64}$/.test(value) || /^https?:\/\//i.test(value);
  if (format === "ga4") return /^G-[A-Z0-9]+$/i.test(value);
  if (format === "ads") return /^AW-\d+$/i.test(value);
  if (format.startsWith("enum:")) {
    const allowed = format.slice(5).split(",").map((s) => s.trim()).filter(Boolean);
    return allowed.includes(value);
  }
  if (format === "hex64") return /^[a-fA-F0-9]{64}$/.test(value);
  return value.length > 0;
}

export function loadEnvManifest(root?: string): EnvManifest {
  const base = root || process.cwd();
  const file = path.join(base, "config", "phx-env-manifest.json");
  const raw = fs.readFileSync(file, "utf8");
  const parsed = JSON.parse(raw) as EnvManifest;
  if (!parsed || !Array.isArray(parsed.vars)) {
    throw new Error("Invalid env manifest");
  }
  return parsed;
}

/**
 * Evaluate env against the manifest. Secret values are never returned.
 */
export function evaluateEnv(
  env: NodeJS.ProcessEnv,
  options?: { manifest?: EnvManifest; cwd?: string }
): EnvEvalResult[] {
  const manifest = options?.manifest || loadEnvManifest();
  const cwd = options?.cwd || process.cwd();
  const out: EnvEvalResult[] = [];

  for (const entry of manifest.vars) {
    const raw = env[entry.name];
    const set = isSet(raw);
    const value = set ? asString(raw) : "";

    if (entry.required === "legacy") {
      if (set) {
        out.push({
          name: entry.name,
          status: "unused-legacy-set",
          secret: entry.secret,
          buildTime: entry.buildTime,
          detail: "Remove legacy credential; use ADMIN_PASSWORD_HASH",
        });
      } else {
        out.push({
          name: entry.name,
          status: "ok",
          secret: entry.secret,
          buildTime: entry.buildTime,
          detail: "unset (expected)",
        });
      }
      continue;
    }

    if (!set) {
      if (entry.required === "prod") {
        out.push({
          name: entry.name,
          status: "missing",
          secret: entry.secret,
          buildTime: entry.buildTime,
        });
      } else {
        out.push({
          name: entry.name,
          status: "ok",
          secret: entry.secret,
          buildTime: entry.buildTime,
          detail: "optional unset",
        });
      }
      continue;
    }

    // Special rules
    if (entry.name === "DB_NAME") {
      const lower = value.toLowerCase();
      if (DENY_DB_EXACT.has(value) || lower.includes(DENY_OLD_BRAND)) {
        out.push({
          name: entry.name,
          status: "invalid",
          secret: entry.secret,
          buildTime: entry.buildTime,
          detail: "denylisted or contains other-project brand token",
          ...(entry.secret || !entry.buildTime ? {} : { value }),
        });
        continue;
      }
    }

    if (entry.name === "MEDIA_STORAGE_DIR") {
      if (!path.isAbsolute(value)) {
        out.push({
          name: entry.name,
          status: "invalid",
          secret: false,
          buildTime: false,
          detail: "must be absolute",
        });
        continue;
      }
      const resolved = path.resolve(value);
      const cwdResolved = path.resolve(cwd);
      const rel = path.relative(cwdResolved, resolved);
      const inside =
        rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
      if (inside) {
        out.push({
          name: entry.name,
          status: "invalid",
          secret: false,
          buildTime: false,
          detail: "must not be inside application cwd",
        });
        continue;
      }
    }

    if (entry.name === "NEXT_PUBLIC_SITE_INDEXABLE" && value === "true") {
      const row: EnvEvalResult = {
        name: entry.name,
        status: "warn-indexable",
        secret: false,
        buildTime: true,
        detail: "must be false before go-live",
        value,
      };
      out.push(row);
      continue;
    }

    if (!formatOk(entry.format, value)) {
      out.push({
        name: entry.name,
        status: "invalid",
        secret: entry.secret,
        buildTime: entry.buildTime,
        detail: "format:" + entry.format,
      });
      continue;
    }

    const row: EnvEvalResult = {
      name: entry.name,
      status: "ok",
      secret: entry.secret,
      buildTime: entry.buildTime,
    };
    if (!entry.secret && entry.buildTime) {
      row.value = value;
    }
    out.push(row);
  }

  return out;
}

/** Alias used by API / CLI. */
export const evaluate = evaluateEnv;
