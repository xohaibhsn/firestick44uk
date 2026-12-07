import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // 180 days; omit subdomain + browser-preload directives (ftp.staging may lack HTTPS).
  { key: "Strict-Transport-Security", value: "max-age=15552000" },
  { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.googleadservices.com https://www.google.com https://googleads.g.doubleclick.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https:; frame-src 'self' https://www.googletagmanager.com https://td.doubleclick.net https://bid.g.doubleclick.net; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'; media-src 'self'; manifest-src 'self';" },
];

const noStoreHeaders = [
  { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
];

function wwwToApexRedirects(): Array<{
  source: string;
  has: Array<{ type: "host"; value: string }>;
  destination: string;
  permanent: boolean;
}> {
  const raw = String(process.env.NEXT_PUBLIC_SITE_URL || "")
    .trim()
    .replace(/\/+$/, "");
  if (!raw) return [];
  let protocol = "https:";
  let host = "";
  try {
    const u = new URL(raw);
    protocol = u.protocol;
    host = u.hostname.toLowerCase();
  } catch {
    return [];
  }
  if (!host || host === "localhost" || host.endsWith(".localhost")) return [];
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return [];
  const apex = host.replace(/^www\./, "");
  if (!apex || apex === "localhost") return [];
  return [
    {
      source: "/:path*",
      has: [{ type: "host", value: `www.${apex}` }],
      destination: `${protocol}//${apex}/:path*`,
      permanent: true,
    },
  ];
}

const nextConfig: NextConfig = {
  // Hostinger runs the Next.js standalone server; keep this explicit so local
  // builds match production and postbuild can ship scripts/backup into the tree.
  output: "standalone",
  generateEtags: false,
  experimental: {
    globalNotFound: true,
  },
  images: {
    unoptimized: false,
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
  compress: true,
  async redirects() {
    return [...wwwToApexRedirects()];
  },
  async rewrites() {
    return [
      // Browsers auto-request /favicon.ico — serve dynamic DB favicon
      { source: "/favicon.ico", destination: "/api/favicon" },
      // PHX-019: persistent local media outside app dir (public buckets)
      { source: "/media/:path*", destination: "/api/media?p=:path*" },
      // PHX-019: private bank receipts (admin-only handler)
      {
        source: "/media-private/receipts/:file",
        destination: "/api/admin-receipt?f=:file",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/api/:path*",
        headers: noStoreHeaders,
      },
      // Favicon is public CMS media — override API no-store so browser/CDN can cache redirect.
      {
        source: "/api/favicon",
        headers: [
          { key: "Cache-Control", value: "public, max-age=3600" },
        ],
      },
      {
        source: "/sidhu",
        headers: noStoreHeaders,
      },
      {
        source: "/sidhu/:path*",
        headers: noStoreHeaders,
      },
      {
        source: "/cart",
        headers: noStoreHeaders,
      },
      {
        source: "/cart/:path*",
        headers: noStoreHeaders,
      },
      {
        source: "/downloads/:path*",
        headers: [
          { key: "Content-Disposition", value: "attachment" },
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
        ],
      },
    ];
  },
};

export default nextConfig;
