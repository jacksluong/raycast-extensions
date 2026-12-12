const HOUR = 60 * 60 * 1000;
const SESSION_WINDOW = 5 * HOUR;
const WEEK_WINDOW = 7 * 24 * HOUR;

export type Limit = {
  name: "Session" | "Weekly" | "Fable";
  percent: number;
  resetsAt?: number;
  window: number;
};

export type Reading = {
  limits: Limit[];
  fetchedAt: number;
};

export class UsageError extends Error {
  retryAfter?: number;

  constructor(message: string, retryAfter?: number) {
    super(message);
    this.retryAfter = retryAfter;
  }
}

type Entry = { percent?: unknown; utilization?: unknown; resets_at?: unknown };

function toLimit(name: Limit["name"], window: number, entry: Entry | null | undefined): Limit | undefined {
  if (!entry) return undefined;
  const percent = typeof entry.percent === "number" ? entry.percent : entry.utilization;
  if (typeof percent !== "number" || !Number.isFinite(percent) || percent < 0) return undefined;
  const resetsAt = typeof entry.resets_at === "string" ? Date.parse(entry.resets_at) : NaN;
  return { name, percent, resetsAt: Number.isFinite(resetsAt) ? resetsAt : undefined, window };
}

export function parseClaudeUsage(data: unknown, now: number): Reading {
  if (typeof data !== "object" || data === null) throw new Error("Claude returned an unrecognized usage response.");
  const body = data as Record<string, unknown>;
  const list = Array.isArray(body.limits) ? (body.limits as Record<string, unknown>[]) : [];
  const byKind = (kind: string) => list.find((entry) => entry?.kind === kind) as Entry | undefined;
  const fable = list.find((entry) => {
    const scope = entry?.scope as { model?: { display_name?: unknown } } | null | undefined;
    return scope?.model?.display_name === "Fable";
  }) as Entry | undefined;

  const limits = [
    toLimit("Session", SESSION_WINDOW, byKind("session") ?? (body.five_hour as Entry | null)),
    toLimit("Weekly", WEEK_WINDOW, byKind("weekly_all") ?? (body.seven_day as Entry | null)),
    toLimit("Fable", WEEK_WINDOW, fable),
  ].filter((limit) => limit !== undefined);
  if (limits.length === 0) throw new Error("Claude returned no usage limits.");
  return { limits, fetchedAt: now };
}

type Window = { usedPercent?: unknown; windowDurationMins?: unknown; resetsAt?: unknown };

function toCodexLimit(name: Limit["name"], windows: (Window | null | undefined)[]): Limit | undefined {
  const window = name === "Session" ? SESSION_WINDOW : WEEK_WINDOW;
  const entry = windows.find((entry) => entry?.windowDurationMins === window / 60000);
  const percent = entry?.usedPercent;
  if (typeof percent !== "number" || !Number.isFinite(percent) || percent < 0) return undefined;
  const resetsAt = typeof entry?.resetsAt === "number" ? entry.resetsAt * 1000 : undefined;
  return { name, percent, resetsAt, window };
}

export function parseCodexUsage(data: unknown, now: number): Reading {
  if (typeof data !== "object" || data === null) throw new Error("Codex returned an unrecognized usage response.");
  type Bucket = { primary?: Window | null; secondary?: Window | null };
  const body = data as { rateLimits?: Bucket | null; rateLimitsByLimitId?: Record<string, Bucket> | null };
  const bucket = body.rateLimitsByLimitId?.codex ?? body.rateLimits;
  const windows = [bucket?.primary, bucket?.secondary];

  const limits = [toCodexLimit("Session", windows), toCodexLimit("Weekly", windows)].filter(
    (limit) => limit !== undefined,
  );
  if (limits.length === 0) throw new Error("Codex returned no usage limits.");
  return { limits, fetchedAt: now };
}

// Share of the window that has passed, 0 right after a reset.
export function timeFraction(limit: Limit, now: number): number {
  if (limit.resetsAt === undefined || now >= limit.resetsAt) return 0;
  const elapsed = now - (limit.resetsAt - limit.window);
  return Math.min(1, Math.max(0, elapsed / limit.window));
}

export function usageColor(percent: number): string {
  if (percent >= 100) return "#A30D12";
  if (percent >= 90) return "#FF453A";
  if (percent >= 70) return "#FFAA0A";
  return "#32D74B";
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes % 60 > 0 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return `${minutes}m`;
}
