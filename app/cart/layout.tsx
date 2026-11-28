import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";
import { defaultSocialImages } from "@/lib/socialMetadata";
import { getDefaultOgImageFromSettings } from "@/lib/socialMetadataServer";

export async function generateMetadata(): Promise<Metadata> {
  const social = defaultSocialImages(await getDefaultOgImageFromSettings());

  return {
    title: `Cart & Checkout — ${BRAND_NAME}`,
    description:
      "Complete your order for Firestick devices, Streaming Plans and Android boxes. Secure checkout with bank transfer or cash on delivery.",
    robots: {
      index: false,
      follow: false,
      googleBot: {
        index: false,
        follow: false,
      },
    },
    alternates: {
      canonical: absoluteUrl("/cart"),
    },
    openGraph: {
      title: `Cart & Checkout — ${BRAND_NAME}`,
      description:
        "Complete your order for Firestick devices, Streaming Plans and Android boxes. Secure checkout.",
      url: absoluteUrl("/cart"),
      siteName: BRAND_NAME,
      type: "website",
      images: social.images,
    },
    twitter: {
      card: "summary_large_image",
      title: `Cart & Checkout — ${BRAND_NAME}`,
      description:
        "Complete your order for Firestick devices, Streaming Plans and Android boxes. Secure checkout.",
      images: social.twitterImages,
    },
  };
}

export default function CartLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
