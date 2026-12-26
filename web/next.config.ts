import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    MYD1_STATE_STORAGE_MODE: process.env.NETLIFY === "true"
      ? (process.env.CONTEXT === "production" ? "blobs" : "readonly")
      : "disk"
  },
  outputFileTracingIncludes: {
    "/*": ["./public/state-profiles/*.json"]
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "64mb"
    },
    proxyClientMaxBodySize: "64mb"
  },
  async rewrites() {
    return [
      {
        source: "/discover",
        destination: "/search?mode=discover"
      }
    ];
  }
};

export default nextConfig;
