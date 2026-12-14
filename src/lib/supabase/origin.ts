/** Validates a configuration URL without normalizing or stripping user input. */
export function isSupabaseOrigin(value: string): boolean {
  if (!value || value !== value.trim() || /[/?#]/.test(value.slice(value.indexOf("://") + 3))) {
    return false;
  }

  try {
    const parsed = new URL(value);
    const secure = parsed.protocol === "https:";
    const localHttp = parsed.protocol === "http:" && parsed.hostname === "localhost";
    return (
      (secure || localHttp) &&
      !parsed.username &&
      !parsed.password &&
      parsed.origin === value &&
      parsed.pathname === "/" &&
      !parsed.search &&
      !parsed.hash
    );
  } catch {
    return false;
  }
}
