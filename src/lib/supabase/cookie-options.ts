export type SupabaseCookieOptions = {
  path: "/";
  sameSite: "lax";
  httpOnly: true;
  secure: boolean;
};

export function getSupabaseCookieOptions(
  isSecureDeployment = process.env.NODE_ENV === "production" ||
    process.env.VERCEL !== undefined,
): SupabaseCookieOptions {
  return {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: isSecureDeployment,
  };
}
