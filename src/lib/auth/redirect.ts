const APP_ORIGIN = "https://dara.invalid";
const MAX_DECODE_PASSES = 32;

// Allows only normalized, same-origin absolute paths for post-auth redirects.
export function getSafeRedirectPath(value: unknown, fallback = "/dashboard") {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) {
    return fallback;
  }
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;

  let decoded = value;
  let stable = false;
  try {
    for (let pass = 0; pass < MAX_DECODE_PASSES; pass += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) {
        stable = true;
        break;
      }
      decoded = next;
    }
  } catch {
    return fallback;
  }

  if (
    !stable ||
    !decoded.startsWith("/") ||
    decoded.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(decoded)
  ) {
    return fallback;
  }

  try {
    const url = new URL(decoded, APP_ORIGIN);
    if (
      url.origin !== APP_ORIGIN ||
      !url.pathname.startsWith("/") ||
      url.pathname.startsWith("//")
    ) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
