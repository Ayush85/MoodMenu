export const RANGES = ["today", "7d", "30d", "12w"] as const;
export type Range = (typeof RANGES)[number];
export type BucketUnit = "hour" | "day" | "week";

export type Period = {
  readonly range: Range;
  readonly unit: BucketUnit;
  readonly bucketSeconds: number;
  readonly bucketCount: number;
  readonly start: Date;
  readonly end: Date;
  /** Same length, ending the same time of day, so a part day meets a part day. */
  readonly previousStart: Date;
  readonly previousEnd: Date;
};

// The app runs on Nepal time (UTC+05:45, no daylight saving), as the menu
// greeting does, so a "day" here is the restaurant's day.
export const NEPAL_OFFSET_MINUTES = 345;

const HOUR = 3600;
const DAY = 24 * HOUR;

const SHAPE: Record<Range, { days: number; unit: BucketUnit; bucketSeconds: number }> = {
  today: { days: 1, unit: "hour", bucketSeconds: HOUR },
  "7d": { days: 7, unit: "day", bucketSeconds: DAY },
  "30d": { days: 30, unit: "day", bucketSeconds: DAY },
  "12w": { days: 84, unit: "week", bucketSeconds: 7 * DAY },
};

export function parseRange(value: unknown): Range {
  return RANGES.includes(value as Range) ? (value as Range) : "7d";
}

export function buildPeriod(range: Range, now: Date): Period {
  const { days, unit, bucketSeconds } = SHAPE[range];
  const offsetMs = NEPAL_OFFSET_MINUTES * 60_000;
  const dayMs = DAY * 1000;
  const localMidnight = Math.floor((now.getTime() + offsetMs) / dayMs) * dayMs - offsetMs;
  const start = localMidnight - (days - 1) * dayMs;
  const lengthMs = days * dayMs;

  return {
    range,
    unit,
    bucketSeconds,
    bucketCount: (days * DAY) / bucketSeconds,
    start: new Date(start),
    end: now,
    previousStart: new Date(start - lengthMs),
    previousEnd: new Date(now.getTime() - lengthMs),
  };
}

export function bucketStarts(period: Period): string[] {
  return Array.from({ length: period.bucketCount }, (_, index) =>
    new Date(period.start.getTime() + index * period.bucketSeconds * 1000).toISOString());
}

/** Spread sparse database rows over every bucket, so quiet days show as 0. */
export function fillBuckets(rows: readonly { bucket: number; value: number }[], count: number): number[] {
  const filled = new Array<number>(count).fill(0);
  for (const row of rows) {
    if (row.bucket >= 0 && row.bucket < count) filled[row.bucket] = row.value;
  }
  return filled;
}
