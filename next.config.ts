import type { NextConfig } from "next";
import { securityHeaderRules } from "./src/config/security-headers";

const nextConfig: NextConfig = {
  // Emit the minimal production server bundle consumed by the Docker image
  // (skipped when building for Cloudflare Workers via vinext).
  ...(process.env.VINEXT_CLOUDFLARE_BUILD === "1" ? {} : { output: "standalone" }),
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  async headers() { return securityHeaderRules(process.env); },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      ...(process.env.NEXT_PUBLIC_SUPABASE_URL ? (() => {
        const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
        return url.protocol === "https:" ? [{ protocol: "https" as const, hostname: url.hostname, port: "", pathname: "/storage/v1/object/public/menu-images/stores/**", search: "" }] : [];
      })() : []),
    ],
  },
  // Keep dev from creating documentation outside this bootstrap's file ownership.
  agentRules: false,
};

export default nextConfig;
