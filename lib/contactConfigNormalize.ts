import {
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_TELEGRAM,
  CONTACT_WHATSAPP,
} from "@/lib/siteConfig";

export type ContactConfig = {
  whatsapp: string;
  email: string;
  telegram: string;
  phone: string;
  whatsappUrl: string;
  telegramUrl: string;
};

export const CONTACT_CONFIG_FALLBACK: ContactConfig = {
  whatsapp: CONTACT_WHATSAPP,
  email: CONTACT_EMAIL,
  telegram: CONTACT_TELEGRAM,
  phone: CONTACT_PHONE,
  whatsappUrl: "",
  telegramUrl: "",
};

/** Shared client/server precedence matching historical useContactConfig. */
export function normalizeContactFromMap(
  config: Record<string, string | undefined | null>
): ContactConfig {
  const whatsapp =
    String(config.contact_whatsapp || "").trim() ||
    String(config.whatsapp_number || "").trim() ||
    CONTACT_CONFIG_FALLBACK.whatsapp;
  const rawTg =
    String(config.contact_telegram || "").trim() ||
    CONTACT_CONFIG_FALLBACK.telegram;
  const telegramHandle = rawTg.replace(/^@/, "");

  return {
    whatsapp,
    email:
      String(config.contact_email || "").trim() || CONTACT_CONFIG_FALLBACK.email,
    telegram: rawTg
      ? rawTg.startsWith("@")
        ? rawTg
        : `@${telegramHandle}`
      : "",
    phone:
      String(config.contact_phone || "").trim() || CONTACT_CONFIG_FALLBACK.phone,
    whatsappUrl: whatsapp ? `https://wa.me/${whatsapp}` : "",
    telegramUrl: telegramHandle ? `https://t.me/${telegramHandle}` : "",
  };
}
