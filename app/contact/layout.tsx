import { SITE_ORIGIN, absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import BreadcrumbSchema from "@/components/BreadcrumbSchema";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `Contact Us — ${BRAND_NAME} | UK Support`,
    description:
      `Get in touch with ${BRAND_NAME}. WhatsApp support, email, and contact form available. We reply within 24 hours.`,
    alternates: { canonical: absoluteUrl("/contact") },
    openGraph: {
      title: `Contact ${BRAND_NAME}`,
      description: "WhatsApp, email and form support available.",
      url: absoluteUrl("/contact"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `Contact ${BRAND_NAME}`,
      description: "WhatsApp, email and form support available.",
      images: social.twitterImages,
    },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BreadcrumbSchema
        items={[
          { name: "Home", url: SITE_ORIGIN },
          { name: "Contact", url: absoluteUrl("/contact") },
        ]}
      />
      {children}
    </>
  );
}
