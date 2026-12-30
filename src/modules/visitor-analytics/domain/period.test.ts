import assert from "node:assert/strict";
import test from "node:test";

import { bucketStarts, buildPeriod, fillBuckets, parseRange } from "./period";

// 23:30 UTC on 29 Dec is 05:15 on 30 Dec in Nepal.
const now = new Date("2026-12-29T23:30:00.000Z");

test("days start at midnight in Nepal, not in UTC", () => {
  const today = buildPeriod("today", now);
  assert.equal(today.start.toISOString(), "2026-12-29T18:15:00.000Z");
  assert.equal(today.bucketCount, 24);
  assert.equal(today.unit, "hour");
});

test("a range includes today and compares with the same part of the period before", () => {
  const week = buildPeriod("7d", now);
  assert.equal(week.start.toISOString(), "2026-12-23T18:15:00.000Z");
  assert.equal(week.previousStart.toISOString(), "2026-12-16T18:15:00.000Z");
  assert.equal(week.previousEnd.toISOString(), "2026-12-22T23:30:00.000Z");
  assert.equal(bucketStarts(week).length, 7);
  assert.equal(bucketStarts(week)[6], "2026-12-29T18:15:00.000Z");
});

test("twelve weeks are shown week by week", () => {
  const weeks = buildPeriod("12w", now);
  assert.equal(weeks.bucketCount, 12);
  assert.equal(weeks.unit, "week");
});

test("empty buckets are zero and rows outside the range are dropped", () => {
  assert.deepEqual(fillBuckets([{ bucket: 1, value: 4 }, { bucket: 9, value: 1 }, { bucket: -1, value: 2 }], 3), [0, 4, 0]);
});

test("an unknown range falls back to 7 days", () => {
  assert.equal(parseRange("30d"), "30d");
  assert.equal(parseRange("forever"), "7d");
  assert.equal(parseRange(null), "7d");
});
