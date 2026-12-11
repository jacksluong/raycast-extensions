import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDuration, formatRemaining, parseUsage, timeFraction, usageColor } from "../src/usage.ts";

const HOUR = 60 * 60 * 1000;
const now = Date.parse("2026-12-11T06:00:00Z");

test("parses session, weekly and Fable limits", () => {
  const reading = parseUsage(
    {
      limits: [
        { kind: "session", percent: 6, resets_at: "2026-12-11T07:30:00+00:00", scope: null },
        { kind: "weekly_all", percent: 16, resets_at: "2026-12-17T05:00:00+00:00", scope: null },
        {
          kind: "weekly_scoped",
          percent: 30,
          resets_at: "2026-12-17T05:00:00+00:00",
          scope: { model: { id: null, display_name: "Fable" }, surface: null },
        },
      ],
    },
    now,
  );
  assert.deepEqual(
    reading.limits.map((limit) => [limit.name, limit.percent]),
    [
      ["Session", 6],
      ["Weekly", 16],
      ["Fable", 30],
    ],
  );
  assert.equal(reading.limits[0].resetsAt, Date.parse("2026-12-11T07:30:00Z"));
});

test("falls back to the window fields and skips missing limits", () => {
  const reading = parseUsage({ five_hour: null, seven_day: { utilization: 42, resets_at: null } }, now);
  assert.deepEqual(reading.limits, [{ name: "Weekly", percent: 42, resetsAt: undefined, window: 7 * 24 * HOUR }]);
});

test("rejects a response without limits", () => {
  assert.throws(() => parseUsage({}, now));
  assert.throws(() => parseUsage(null, now));
});

test("time ring is empty after a reset and fills toward the next one", () => {
  const limit = { name: "Session" as const, percent: 0, resetsAt: now + 5 * HOUR, window: 5 * HOUR };
  assert.equal(timeFraction(limit, now), 0);
  assert.equal(timeFraction(limit, now + 2.5 * HOUR), 0.5);
  assert.equal(timeFraction(limit, now + 5 * HOUR), 0);
  assert.equal(timeFraction({ ...limit, resetsAt: undefined }, now), 0);
});

test("colors usage by threshold", () => {
  assert.equal(usageColor(69.9), usageColor(0));
  assert.notEqual(usageColor(70), usageColor(69.9));
  assert.equal(usageColor(89.9), usageColor(70));
  assert.notEqual(usageColor(90), usageColor(89.9));
  assert.equal(usageColor(99.9), usageColor(90));
  assert.notEqual(usageColor(100), usageColor(99.9));
});

test("formats time left", () => {
  assert.equal(formatRemaining(2 * 24 * HOUR + HOUR + 5 * 60000), "2d1h5m");
  assert.equal(formatRemaining(2 * 24 * HOUR + 5 * 60000), "2d0h5m");
  assert.equal(formatRemaining(79 * 60000), "1h19m");
  assert.equal(formatRemaining(30000), "1m");
});

test("formats durations", () => {
  assert.equal(formatDuration(92 * 60000), "1h 32m");
  assert.equal(formatDuration(6 * 24 * HOUR + 3 * HOUR), "6d 3h");
  assert.equal(formatDuration(30000), "1m");
});
