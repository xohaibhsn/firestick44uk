import type { Metadata } from "next";
import { cache } from "react";
import "./globals.css";
import { CartProvider } from "./lib/cartContext";
import WhatsAppButton from "@/components/WhatsAppButton";
import MiniCartBar from "@/components/MiniCartBar";
import TrackingConsent from "@/components/TrackingConsent";
import AdsConversionTracking from "@/components/AdsConversionTracking";
import SidhuInsightsBeacon from "@/components/SidhuInsightsBeacon";
import PublicAdminBarStub from "@/components/admin/PublicAdminBarStub";
import JsonLd from "@/components/JsonLd";
import { SiteContentProvider } from "@/components/SiteContentProvider";
import CmsPreviewSeo from "@/components/CmsPreviewSeo";
import { getContactConfig } from "@/lib/contact-config";
import { getPublicSiteContent } from "@/lib/publicSiteContentServer";
import {
  defaultSocialImages,
  resolveDefaultOgImage,
} from "@/lib/socialMetadata";
import {
  absoluteUrl,
  BRAND_NAME,
  GOOGLE_SITE_VERIFICATION,
  SITE_INDEXABLE,
  SITE_ORIGIN,
  STORAGE_PREFIX,
} from "@/lib/siteConfig";

/** Request-scoped: metadata + RootLayout share one settings SELECT. */
const getSiteSettings = cache(async (): Promise<Record<string, string>> => {
  try {
    const pool = (await import("../lib/db")).default;
    // Fetch settings page + asset keys explicitly (never mix keys)
    const [rows]: any = await pool.query(
      `SELECT content_key, content_value FROM site_content
       WHERE page_name = 'settings'
          OR content_key IN (
            'favicon_url',
            'og_default_image',
            'whatsapp_icon_url',
            'site_logo_url'
          )`
    );
    const result: Record<string, string> = {};
    for (const r of rows) result[r.content_key] = r.content_value || "";
    return result;
  } catch {
    return {};
  }
});

/**
 * Cloudinary on-the-fly resize — browsers need small PNGs, not 200KB originals.
 * Stable URL (no per-request cache-bust query): caching works until CMS favicon_url changes.
 * Do not use for OG/twitter images.
 */
function faviconSizeUrl(url: string, size: number): string {
  const clean = (url || "").trim().split("?")[0];
  if (!clean) return "/api/favicon";
  if (clean.includes("res.cloudinary.com") && clean.includes("/upload/")) {
    return clean.replace(
      "/upload/",
      `/upload/c_fit,w_${size},h_${size},f_png,q_auto/`
    );
  }
  return clean;
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const title = settings.site_title || BRAND_NAME;
  const tagline = settings.site_tagline || "Best Firestick Service in UK";

  // EACH KEY SEPARATE — never reuse across roles
  const faviconUrl = (settings.favicon_url || "").trim();
  const ogImageUrl = (settings.og_default_image || "").trim();
  const logoUrl = (settings.site_logo_url || "").trim();
  const whatsappIconUrl = (settings.whatsapp_icon_url || "").trim();

  console.log("[site-assets] favicon:", faviconUrl || "(empty)");
  console.log("[site-assets] og:", ogImageUrl || "(empty)");
  console.log("[site-assets] logo:", logoUrl || "(empty)");
  console.log("[site-assets] whatsapp:", whatsappIconUrl || "(empty)");

  const icon32 = faviconUrl ? faviconSizeUrl(faviconUrl, 32) : "/api/favicon";
  const icon48 = faviconUrl ? faviconSizeUrl(faviconUrl, 48) : "/api/favicon";
  const icon180 = faviconUrl ? faviconSizeUrl(faviconUrl, 180) : "/api/favicon";
  // Social images must be stable — never append request-time cache-bust query params
  const ogFinal = resolveDefaultOgImage(ogImageUrl);
  const social = defaultSocialImages(ogFinal, title);

  const description =
    (settings.site_meta_description || "").trim() ||
    "Buy Firestick, streaming subscriptions and Android boxes in the UK. Fast delivery, easy setup, real support.";

  return {
    title: `${title} — ${tagline}`,
    description,
    keywords:
      "Firestick UK, Firestick subscription, Android box, streaming device, buy firestick UK",
    robots: {
      index: SITE_INDEXABLE,
      follow: SITE_INDEXABLE,
      googleBot: {
        index: SITE_INDEXABLE,
        follow: SITE_INDEXABLE,
      },
    },
    alternates: {
      canonical: SITE_ORIGIN,
    },
    authors: [{ name: title }],
    icons: {
      icon: [
        { url: icon32, sizes: "32x32", type: "image/png" },
        { url: icon48, sizes: "48x48", type: "image/png" },
        { url: icon180, sizes: "180x180", type: "image/png" },
      ],
      apple: [{ url: icon180, sizes: "180x180", type: "image/png" }],
      shortcut: icon48,
    },
    openGraph: {
      title: `${title} — ${tagline}`,
      description,
      url: SITE_ORIGIN,
      siteName: title,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — ${tagline}`,
      description,
      images: social.twitterImages,
    },
    metadataBase: new URL(SITE_ORIGIN),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const settings = await getSiteSettings();
  const contact = await getContactConfig();
  // SSR seed for PriceDisplay: VAT toggle + suffix text (fail → {} → no suffix).
  const vatSeed = await getPublicSiteContent([
    "prices_include_vat",
    "price_incl_vat_suffix",
  ]);
  const initialSiteContent =
    Object.prototype.hasOwnProperty.call(vatSeed, "prices_include_vat")
      ? vatSeed
      : undefined;
  const logoUrl = settings.site_logo_url || absoluteUrl("/logo.png");
  const organizationLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: BRAND_NAME,
    url: SITE_ORIGIN,
    logo: logoUrl,
    contactPoint: {
      "@type": "ContactPoint",
      ...(contact.phone ? { telephone: contact.phone } : {}),
      ...(contact.email ? { email: contact.email } : {}),
      contactType: "customer service",
      availableLanguage: "English",
    },
  };
  if (contact.telegramUrl) {
    organizationLd.sameAs = [contact.telegramUrl];
  }

  const consentKey = STORAGE_PREFIX + "tracking_consent_v1";

  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* Non-blocking Google Fonts (same families; display=swap). Avoids ~700ms render-block without next/font build fetch. */}
        <link
          id="f4uk-fonts"
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700;900&family=Inter:wght@300;400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          media="print"
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){var el=document.getElementById('f4uk-fonts');if(!el)return;function a(){el.media='all';}el.addEventListener('load',a);if(el.sheet)a();})();",
          }}
        />
        <noscript>
          <link
            rel="stylesheet"
            href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700;900&family=Inter:wght@300;400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          />
        </noscript>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var k=${JSON.stringify(consentKey)};var raw=localStorage.getItem(k);var known=false;if(raw&&String(raw).trim()){try{var p=JSON.parse(raw);if(p&&typeof p==='object'&&p.version===2&&typeof p.analytics==='boolean'&&typeof p.advertising==='boolean')known=true;}catch(e2){known=false;}}var d=document.documentElement;if(known){d.setAttribute('data-consent-known','1');}else{d.setAttribute('data-consent-known','0');d.setAttribute('data-consent-banner','1');}}catch(e){}})();`,
          }}
        />
        <noscript>
          <style>{".tc-banner--ssr{display:none!important}"}</style>
        </noscript>
        {GOOGLE_SITE_VERIFICATION ? (
          <meta
            name="google-site-verification"
            content={GOOGLE_SITE_VERIFICATION}
          />
        ) : null}
      </head>
      <body className="min-h-full flex flex-col">
        <JsonLd data={organizationLd} />
        <SiteContentProvider initialContent={initialSiteContent}>
          <CmsPreviewSeo />
          <CartProvider>
            {children}
            <MiniCartBar />
          </CartProvider>
          <TrackingConsent />
          <AdsConversionTracking />
          <SidhuInsightsBeacon />
          <PublicAdminBarStub />
          <WhatsAppButton />
        </SiteContentProvider>
      </body>
    </html>
  );
}
