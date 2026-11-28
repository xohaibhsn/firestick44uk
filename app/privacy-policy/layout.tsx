import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `Privacy Policy — ${BRAND_NAME}`,
    description:
      `${BRAND_NAME} Privacy Policy. Learn how we collect, use, and protect your personal data in line with UK GDPR.`,
    alternates: { canonical: absoluteUrl("/privacy-policy") },
    openGraph: {
      title: `Privacy Policy — ${BRAND_NAME}`,
      url: absoluteUrl("/privacy-policy"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `Privacy Policy — ${BRAND_NAME}`,
      images: social.twitterImages,
    },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
