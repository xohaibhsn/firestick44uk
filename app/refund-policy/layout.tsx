import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `Refund Policy — ${BRAND_NAME}`,
    description:
      `${BRAND_NAME} Refund & Return Policy. 14-day returns on eligible physical products and a 7-day money-back guarantee on 1 Year subscription plans and above.`,
    alternates: { canonical: absoluteUrl("/refund-policy") },
    openGraph: {
      title: `Refund Policy — ${BRAND_NAME}`,
      url: absoluteUrl("/refund-policy"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `Refund Policy — ${BRAND_NAME}`,
      images: social.twitterImages,
    },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
