import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `Products — ${BRAND_NAME} | Streaming Devices UK`,
    description:
      "Browse our full range of Firestick devices, Firestick Subscription plans, and Android boxes. Best prices in the UK.",
    alternates: { canonical: absoluteUrl("/products") },
    openGraph: {
      title: `Products — ${BRAND_NAME} | Streaming Devices UK`,
      description:
        "Browse our full range of Firestick devices, Firestick Subscription plans, and Android boxes. Best prices in the UK.",
      url: absoluteUrl("/products"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `Products — ${BRAND_NAME} | Streaming Devices UK`,
      description:
        "Browse our full range of Firestick devices, Firestick Subscription plans, and Android boxes. Best prices in the UK.",
      images: social.twitterImages,
    },
  };
}

export default function ProductsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
