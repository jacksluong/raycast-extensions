import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export class UsageError extends Error {
  retryAfter?: number;

  constructor(message: string, retryAfter?: number) {
    super(message);
    this.retryAfter = retryAfter;
  }
}

// Reads Claude Code's own sign-in. Never refreshes it.
async function readToken(): Promise<string> {
  let raw: string;
  try {
    const { stdout } = await run(
      "/usr/bin/security",
      ["find-generic-password", "-s", "Claude Code-credentials", "-w"],
      {
        timeout: 10000,
      },
    );
    raw = stdout;
  } catch {
    try {
      raw = await readFile(join(homedir(), ".claude", ".credentials.json"), "utf8");
    } catch {
      throw new UsageError("Sign in to Claude Code first.");
    }
  }
  let oauth: { accessToken?: unknown; expiresAt?: unknown } | undefined;
  try {
    oauth = JSON.parse(raw).claudeAiOauth;
  } catch {
    oauth = undefined;
  }
  if (typeof oauth?.accessToken !== "string" || !oauth.accessToken) {
    throw new UsageError("Sign in to Claude Code with a Claude subscription.");
  }
  if (typeof oauth.expiresAt === "number" && oauth.expiresAt <= Date.now()) {
    throw new UsageError("Claude Code's sign-in expired. Run Claude Code to renew it.");
  }
  return oauth.accessToken;
}

function retrySeconds(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, (date - Date.now()) / 1000) : undefined;
}

export async function fetchUsage(): Promise<unknown> {
  const token = await readToken();
  let response: Response;
  try {
    response = await fetch("https://api.anthropic.com/api/oauth/usage", {
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "oauth-2025-04-20",
        Accept: "application/json",
        "User-Agent": "claude-usage-widget",
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new UsageError("Couldn't reach Claude.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new UsageError("Claude Code's sign-in was rejected. Run Claude Code to renew it.");
  }
  if (response.status === 429) {
    throw new UsageError(
      "Claude is rate limiting usage checks.",
      retrySeconds(response.headers.get("Retry-After")) ?? 300,
    );
  }
  if (!response.ok) throw new UsageError(`Claude usage returned HTTP ${response.status}.`);
  try {
    return await response.json();
  } catch {
    throw new UsageError("Claude returned an unrecognized usage response.");
  }
}
