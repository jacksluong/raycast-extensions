import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDuration, parseClaudeUsage, parseCodexUsage, timeFraction, usageColor } from "../src/usage.ts";

const HOUR = 60 * 60 * 1000;
const now = Date.parse("2026-12-11T06:00:00Z");

test("parses Claude session, weekly and Fable limits", () => {
  const reading = parseClaudeUsage(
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
  const reading = parseClaudeUsage({ five_hour: null, seven_day: { utilization: 42, resets_at: null } }, now);
  assert.deepEqual(reading.limits, [{ name: "Weekly", percent: 42, resetsAt: undefined, window: 7 * 24 * HOUR }]);
});

test("parses Codex session and weekly limits", () => {
  const bucket = {
    primary: { usedPercent: 14, windowDurationMins: 300, resetsAt: 1797057456 },
    secondary: { usedPercent: 6, windowDurationMins: 10080, resetsAt: 1797580198 },
  };
  const reading = parseCodexUsage({ rateLimits: bucket, rateLimitsByLimitId: { codex: bucket } }, now);
  assert.deepEqual(reading.limits, [
    { name: "Session", percent: 14, resetsAt: 1797057456000, window: 5 * HOUR },
    { name: "Weekly", percent: 6, resetsAt: 1797580198000, window: 7 * 24 * HOUR },
  ]);
});

test("parses Codex usage with only a weekly limit", () => {
  const reading = parseCodexUsage(
    { rateLimits: { primary: { usedPercent: 50, windowDurationMins: 10080, resetsAt: 1797580198 }, secondary: null } },
    now,
  );
  assert.deepEqual(
    reading.limits.map((limit) => limit.name),
    ["Weekly"],
  );
});

test("rejects a response without limits", () => {
  assert.throws(() => parseCodexUsage({ rateLimits: { primary: null, secondary: null } }, now));
  assert.throws(() => parseClaudeUsage({}, now));
  assert.throws(() => parseClaudeUsage(null, now));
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

test("formats durations", () => {
  assert.equal(formatDuration(92 * 60000), "1h 32m");
  assert.equal(formatDuration(5 * 24 * HOUR + 22 * HOUR + 49 * 60000), "5d 22h");
  assert.equal(formatDuration(2 * 24 * HOUR + 5 * 60000), "2d");
  assert.equal(formatDuration(6 * 24 * HOUR + 3 * HOUR), "6d 3h");
  assert.equal(formatDuration(30000), "1m");
});
