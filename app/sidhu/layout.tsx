import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: `Admin — ${BRAND_NAME}`,
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
  alternates: {
    canonical: absoluteUrl("/sidhu"),
  },
};

export default function SidhuLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
