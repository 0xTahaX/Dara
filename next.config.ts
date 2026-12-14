import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep client assets and Server Actions tied to their Vercel deployment
  // so a rollout does not mix cached pages with a different server build.
  deploymentId: process.env.VERCEL_URL?.replace(/[^a-zA-Z0-9_-]/g, "-"),
};

export default nextConfig;
