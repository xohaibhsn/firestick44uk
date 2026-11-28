import { absoluteUrl, BRAND_NAME } from "@/lib/siteConfig";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: `Order Confirmation — ${BRAND_NAME}`,
  description:
    `Your ${BRAND_NAME} order confirmation. This page is for customers completing checkout.`,
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
  alternates: {
    canonical: absoluteUrl("/cart/success"),
  },
};

export default function CartSuccessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
