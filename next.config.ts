import type { NextConfig } from "next";

const r2PublicUrl = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  process.env.R2_PUBLIC_URL ||
  ""
)
  .trim()
  .replace(/\/+$/, "");

const r2RemotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
  {
    protocol: "https",
    hostname: "images.unsplash.com",
  },
  {
    protocol: "https",
    hostname: "*.r2.dev",
  },
];

if (r2PublicUrl) {
  try {
    const parsed = new URL(r2PublicUrl);
    if (
      parsed.protocol === "https:" &&
      parsed.hostname &&
      !parsed.hostname.endsWith(".r2.dev")
    ) {
      r2RemotePatterns.push({
        protocol: "https",
        hostname: parsed.hostname,
      });
    }
  } catch {
    // Abaikan jika R2_PUBLIC_URL belum valid saat konfigurasi dimuat
  }
}

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_R2_PUBLIC_URL: r2PublicUrl,
  },
  images: {
    remotePatterns: r2RemotePatterns,
  },
  /* config options here */
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
