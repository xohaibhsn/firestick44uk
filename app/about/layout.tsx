import { SITE_ORIGIN, absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import BreadcrumbSchema from "@/components/BreadcrumbSchema";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `About Us — ${BRAND_NAME} | UK Streaming Specialists`,
    description:
      `Learn about ${BRAND_NAME} — a UK-based team dedicated to providing premium streaming devices and Firestick Subscriptions at fair prices.`,
    alternates: { canonical: absoluteUrl("/about") },
    openGraph: {
      title: `About Us — ${BRAND_NAME}`,
      description: "UK-based streaming specialists.",
      url: absoluteUrl("/about"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `About Us — ${BRAND_NAME}`,
      description: "UK-based streaming specialists.",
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
          { name: "About", url: absoluteUrl("/about") },
        ]}
      />
      {children}
    </>
  );
}
