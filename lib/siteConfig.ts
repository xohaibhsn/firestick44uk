/**
 * Isomorphic site branding / origin / third-party IDs.
 * Reads NEXT_PUBLIC_* env with safe neutral defaults (never the old brand).
 * No secrets.
 */

function trimEnv(value: string | undefined): string {
  return String(value ?? "").trim();
}

function normalizeOrigin(raw: string): string {
  const trimmed = raw.replace(/\/+$/, "");
  if (!trimmed) return "http://localhost:3000";
  try {
    const u = new URL(trimmed);
    return `${u.protocol}//${u.host}`;
  } catch {
    return "http://localhost:3000";
  }
}

const rawOrigin = trimEnv(process.env.NEXT_PUBLIC_SITE_URL);
export const SITE_ORIGIN = normalizeOrigin(
  rawOrigin || "http://localhost:3000"
);

export const SITE_HOST = (() => {
  try {
    return new URL(SITE_ORIGIN).hostname.toLowerCase();
  } catch {
    return "localhost";
  }
})();

export const BRAND_NAME =
  trimEnv(process.env.NEXT_PUBLIC_BRAND_NAME) || "Store";
export const BRAND_UPPER = BRAND_NAME.toUpperCase();

export const GA4_ID = trimEnv(process.env.NEXT_PUBLIC_GA4_ID);
export const GOOGLE_ADS_ID = trimEnv(process.env.NEXT_PUBLIC_GOOGLE_ADS_ID);
export const GOOGLE_SITE_VERIFICATION = trimEnv(
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
);

export const SITE_INDEXABLE =
  trimEnv(process.env.NEXT_PUBLIC_SITE_INDEXABLE) === "true";

export const MEDIA_FOLDER_PREFIX =
  trimEnv(process.env.NEXT_PUBLIC_MEDIA_FOLDER_PREFIX) || "site";

export const CONTACT_WHATSAPP = trimEnv(
  process.env.NEXT_PUBLIC_CONTACT_WHATSAPP
);
export const CONTACT_TELEGRAM = trimEnv(
  process.env.NEXT_PUBLIC_CONTACT_TELEGRAM
);
export const CONTACT_EMAIL = trimEnv(process.env.NEXT_PUBLIC_CONTACT_EMAIL);
export const CONTACT_PHONE = trimEnv(process.env.NEXT_PUBLIC_CONTACT_PHONE);

/** Prefixed localStorage / cookie keys for this site (not env-driven). */
export const STORAGE_PREFIX = "phx_";

export function absoluteUrl(path = "/"): string {
  const p = String(path || "/");
  if (/^https?:\/\//i.test(p)) return p;
  const normalized = p.startsWith("/") ? p : `/${p}`;
  return `${SITE_ORIGIN}${normalized}`;
}

/** True when host is SITE_HOST or www.SITE_HOST (case-insensitive). */
export function isOwnHost(host: string | null | undefined): boolean {
  const h = String(host || "")
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, "");
  if (!h) return false;
  const apex = SITE_HOST.replace(/^www\./, "");
  const candidate = h.replace(/^www\./, "");
  return candidate === apex;
}

export function brandOrdersCsvSlug(): string {
  return BRAND_NAME.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "store";
}
