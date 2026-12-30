import type { BucketUnit, Range } from "@/modules/visitor-analytics/domain/period";

const TIME_ZONE = "Asia/Kathmandu";

export const RANGE_LABEL: Record<Range, string> = {
  today: "Today",
  "7d": "7 days",
  "30d": "30 days",
  "12w": "12 weeks",
};

export const PREVIOUS_LABEL: Record<Range, string> = {
  today: "vs yesterday by now",
  "7d": "vs the 7 days before",
  "30d": "vs the 30 days before",
  "12w": "vs the 12 weeks before",
};

export function count(value: number): string {
  return value.toLocaleString("en-IN");
}

export function money(value: number): string {
  return `Rs. ${Math.round(value).toLocaleString("en-IN")}`;
}

/** null when there is nothing to compare with. */
export function change(now: number, before: number | null): number | null {
  if (before === null || before === 0) return null;
  return Math.round(((now - before) / before) * 100);
}

export function share(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

export function stay(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  return `${Math.round(seconds / 60)} min`;
}

function date(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, ...options }).format(new Date(iso));
}

export function dayLabel(iso: string): string {
  return date(iso, { day: "numeric", month: "short" });
}

export function hourLabel(hour: number): string {
  return `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
}

export function bucketLabel(iso: string, unit: BucketUnit, full = false): string {
  if (unit === "hour") return date(iso, { hour: "numeric", hour12: true }).toUpperCase();
  if (unit === "week") return full ? `Week of ${dayLabel(iso)}` : dayLabel(iso);
  return full ? date(iso, { weekday: "short", day: "numeric", month: "short" }) : dayLabel(iso);
}

export function clock(iso: string): string {
  return date(iso, { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();
}

export function relativeDay(iso: string, now = new Date()): string {
  const key = (value: string) => date(value, { year: "numeric", month: "2-digit", day: "2-digit" });
  if (key(iso) === key(now.toISOString())) return "Today";
  if (key(iso) === key(new Date(now.getTime() - 86_400_000).toISOString())) return "Yesterday";
  return date(iso, { weekday: "long", day: "numeric", month: "short" });
}
