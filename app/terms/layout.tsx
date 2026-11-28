import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `Terms & Conditions — ${BRAND_NAME}`,
    description:
      `Read the Terms & Conditions for ${BRAND_NAME}. Covers orders, payments, refunds, and your rights as a UK customer.`,
    alternates: { canonical: absoluteUrl("/terms") },
    openGraph: {
      title: `Terms & Conditions — ${BRAND_NAME}`,
      url: absoluteUrl("/terms"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `Terms & Conditions — ${BRAND_NAME}`,
      images: social.twitterImages,
    },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
