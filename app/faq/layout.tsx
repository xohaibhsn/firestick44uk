import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `FAQ — ${BRAND_NAME} | Frequently Asked Questions`,
    description:
      "Find answers to common questions about ordering, delivery, Firestick setup, Firestick Subscriptions and more.",
    alternates: { canonical: absoluteUrl("/faq") },
    openGraph: {
      title: `FAQ — ${BRAND_NAME}`,
      description: "Answers to common questions about ordering and streaming.",
      url: absoluteUrl("/faq"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `FAQ — ${BRAND_NAME}`,
      description: "Answers to common questions about ordering and streaming.",
      images: social.twitterImages,
    },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
