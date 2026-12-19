const TEHRAN_TIME_ZONE = "Asia/Tehran";

// Returns the current Gregorian date at the only business-calendar timezone.
export function getCurrentIsoTimestamp(now: Date = new Date()): string {
  if (Number.isNaN(now.getTime())) throw new RangeError("Invalid date.");
  return now.toISOString();
}

export function getTodayIso(now: Date = new Date()): string {
  if (Number.isNaN(now.getTime())) throw new RangeError("Invalid date.");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TEHRAN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}
