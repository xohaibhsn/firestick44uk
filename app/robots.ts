import type { MetadataRoute } from "next";
import { absoluteUrl, SITE_INDEXABLE } from "@/lib/siteConfig";

export default function robots(): MetadataRoute.Robots {
  if (!SITE_INDEXABLE) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/sidhu", "/api/"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
