import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep client assets and Server Actions tied to their Vercel deployment
  // so a rollout does not mix cached pages with a different server build.
  deploymentId: process.env.VERCEL_URL?.split(".")[0].slice(0, 32),
};

export default nextConfig;
