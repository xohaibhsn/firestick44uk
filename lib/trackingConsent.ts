/** Client-side tracking preference model (no identity, no DB). */

import {
  GA4_ID,
  GOOGLE_ADS_ID as SITE_GOOGLE_ADS_ID,
  STORAGE_PREFIX,
} from "@/lib/siteConfig";

export const TRACKING_CONSENT_STORAGE_KEY =
  STORAGE_PREFIX + "tracking_consent_v1";
export const TRACKING_CONSENT_VERSION = 2;
export const TRACKING_OPEN_PREFERENCES_EVENT = "phx:open-tracking-preferences";
/** Fired after a preference is written to localStorage (same-tab listeners). */
export const TRACKING_CONSENT_CHANGED_EVENT = "phx:tracking-consent-changed";

export const GA_MEASUREMENT_ID = GA4_ID;
export const GOOGLE_ADS_ID = SITE_GOOGLE_ADS_ID;

/** Cart localStorage key — shared with cartContext / insights. */
export const CART_STORAGE_KEY = STORAGE_PREFIX + "cart";

export type TrackingConsentPreference = {
  version: typeof TRACKING_CONSENT_VERSION;
  analytics: boolean;
  advertising: boolean;
  updatedAt?: string;
};

export function isTrackingConsentPreference(
  value: unknown
): value is TrackingConsentPreference {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.version === TRACKING_CONSENT_VERSION &&
    typeof v.analytics === "boolean" &&
    typeof v.advertising === "boolean"
  );
}

export function readTrackingConsent(): TrackingConsentPreference | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TRACKING_CONSENT_STORAGE_KEY);
    if (!raw || !String(raw).trim()) return null;
    const parsed = JSON.parse(raw);
    if (!isTrackingConsentPreference(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeTrackingConsent(
  preference: Omit<TrackingConsentPreference, "version" | "updatedAt"> & {
    analytics: boolean;
    advertising: boolean;
  }
): TrackingConsentPreference {
  const next: TrackingConsentPreference = {
    version: TRACKING_CONSENT_VERSION,
    analytics: !!preference.analytics,
    advertising: !!preference.advertising,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        TRACKING_CONSENT_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      /* ignore quota / private mode */
    }
    try {
      window.dispatchEvent(
        new CustomEvent(TRACKING_CONSENT_CHANGED_EVENT, { detail: next })
      );
    } catch {
      /* ignore */
    }
  }
  return next;
}

export function openTrackingPreferences(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(TRACKING_OPEN_PREFERENCES_EVENT));
}

export function anyOptionalTrackingGranted(
  preference: TrackingConsentPreference | null
): boolean {
  return !!(preference && (preference.analytics || preference.advertising));
}

/**
 * GA4 / gtag first-party cookie names.
 * // legacy-note: previously tied to a hardcoded GA4 property id
 */
export function isGoogleAnalyticsCookieName(name: string): boolean {
  const n = String(name || "");
  if (n === "_ga" || n === "_gid") return true;
  if (n.startsWith("_ga_")) return true;
  if (n.startsWith("_gat")) return true;
  return false;
}

/**
 * Google Ads conversion-linker / click first-party cookies (_gcl_*, _gac_*).
 */
export function isGoogleAdsCookieName(name: string): boolean {
  const n = String(name || "");
  return n.startsWith("_gcl_") || n.startsWith("_gac_");
}

/** Pure selector — never returns cart/admin/consent keys. */
export function selectGoogleTrackingCookiesToClear(
  cookieNames: string[],
  opts: { clearAnalytics: boolean; clearAdvertising: boolean }
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of cookieNames) {
    const name = String(raw || "").trim();
    if (!name || seen.has(name)) continue;
    if (
      name === TRACKING_CONSENT_STORAGE_KEY ||
      name === CART_STORAGE_KEY ||
      name === "orderSuccess" ||
      name.startsWith("admin")
    ) {
      continue;
    }
    const hitA = opts.clearAnalytics && isGoogleAnalyticsCookieName(name);
    const hitAd = opts.clearAdvertising && isGoogleAdsCookieName(name);
    if (!hitA && !hitAd) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

function cookieDomainCandidates(hostname: string): Array<string | null> {
  const host = String(hostname || "").trim().toLowerCase();
  const domains: Array<string | null> = [null];
  if (!host || host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return domains;
  }
  domains.push(host);
  if (!host.startsWith(".")) domains.push(`.${host}`);
  const parts = host.replace(/^\./, "").split(".");
  if (parts.length >= 2) {
    const base = parts.slice(-2).join(".");
    domains.push(`.${base}`);
  }
  return [...new Set(domains)];
}

/**
 * Expire only selected Google tracking cookies for path=/ on host-only and
 * apex Domain variants. Does not touch localStorage / sessionStorage.
 */
export function clearRevokedGoogleTrackingCookies(opts: {
  clearAnalytics: boolean;
  clearAdvertising: boolean;
}): string[] {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return [];
  }
  if (!opts.clearAnalytics && !opts.clearAdvertising) return [];

  const names = (document.cookie || "")
    .split(";")
    .map((part) => part.split("=")[0].trim())
    .filter(Boolean);
  const targets = selectGoogleTrackingCookiesToClear(names, opts);
  if (!targets.length) return [];

  const domains = cookieDomainCandidates(window.location.hostname);
  const expired = "Thu, 01 Jan 1970 00:00:00 GMT";
  for (const name of targets) {
    for (const domain of domains) {
      const domainAttr = domain ? `; domain=${domain}` : "";
      document.cookie = `${name}=; expires=${expired}; path=/${domainAttr}`;
    }
  }
  return targets;
}
