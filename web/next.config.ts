import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
