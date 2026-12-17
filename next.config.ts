import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./src/lib/security/headers";
import { assertAuthBypassEnvironment } from "./src/lib/auth/e2e-bypass-guard";

assertAuthBypassEnvironment(process.env.VERCEL, process.env.E2E_AUTH_BYPASS);

const nextConfig: NextConfig = {
  // Keep client assets and Server Actions tied to their Vercel deployment
  // so a rollout does not mix cached pages with a different server build.
  deploymentId: process.env.VERCEL_URL?.split(".")[0].slice(0, 32),
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [...SECURITY_HEADERS],
      },
    ];
  },
};

export default nextConfig;
