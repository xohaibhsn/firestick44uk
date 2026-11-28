import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `Track Your Order — ${BRAND_NAME}`,
    description:
      `Enter your Order ID to track your ${BRAND_NAME} order in real time. Check payment, dispatch and delivery status.`,
    alternates: { canonical: absoluteUrl("/order-tracking") },
    openGraph: {
      title: `Track Your Order — ${BRAND_NAME}`,
      description: `Real-time order tracking for ${BRAND_NAME} customers.`,
      url: absoluteUrl("/order-tracking"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `Track Your Order — ${BRAND_NAME}`,
      description: `Real-time order tracking for ${BRAND_NAME} customers.`,
      images: social.twitterImages,
    },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
