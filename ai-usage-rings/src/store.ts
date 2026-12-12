import { Cache } from "@raycast/api";
import { fetchClaudeUsage } from "./claude";
import { fetchCodexUsage } from "./codex";
import { Reading, UsageError, formatDuration, parseClaudeUsage, parseCodexUsage } from "./usage";

export type Provider = "claude" | "codex";

export const PROVIDERS = {
  claude: { title: "Claude", url: "https://claude.ai/settings/usage" },
  codex: { title: "Codex", url: "https://chatgpt.com/settings/usage" },
};

export const REFRESH_INTERVAL = 5 * 60 * 1000;
const MANUAL_INTERVAL = 60 * 1000;
const FETCH_TIMEOUT = 30 * 1000;
const cache = new Cache();

type Saved = { reading?: Reading; retryAt?: number; startedAt?: number };

export type Usage = { reading?: Reading; error?: string };

function readSaved(provider: Provider): Saved {
  try {
    return JSON.parse(cache.get(`usage:${provider}`) ?? "{}");
  } catch {
    return {};
  }
}

function writeSaved(provider: Provider, saved: Saved) {
  cache.set(`usage:${provider}`, JSON.stringify(saved));
}

export function savedUsage(provider: Provider): Usage {
  return { reading: readSaved(provider).reading };
}

// The widget and the menu bar share readings, so each provider is asked at most once per interval.
export async function loadUsage(provider: Provider, manual: boolean): Promise<Usage & { fetched: boolean }> {
  let saved = readSaved(provider);
  // Another run is fetching, so wait for its reading.
  while (saved.startedAt !== undefined && Date.now() - saved.startedAt < FETCH_TIMEOUT) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    saved = readSaved(provider);
  }

  const age = saved.reading ? Date.now() - saved.reading.fetchedAt : Infinity;
  // Leave a margin so a run on the 5 minute interval always fetches.
  if (age < (manual ? MANUAL_INTERVAL : REFRESH_INTERVAL - 30 * 1000)) {
    return { reading: saved.reading, fetched: false };
  }
  if (saved.retryAt !== undefined && Date.now() < saved.retryAt) {
    const wait = formatDuration(saved.retryAt - Date.now());
    const error = `${PROVIDERS[provider].title} is rate limiting usage checks. Try again in ${wait}.`;
    return { reading: saved.reading, error, fetched: false };
  }

  writeSaved(provider, { ...saved, startedAt: Date.now() });
  try {
    const reading =
      provider === "claude"
        ? parseClaudeUsage(await fetchClaudeUsage(), Date.now())
        : parseCodexUsage(await fetchCodexUsage(), Date.now());
    writeSaved(provider, { reading });
    return { reading, fetched: true };
  } catch (caught) {
    const error = caught instanceof Error ? caught.message : "Couldn't load usage.";
    const retryAfter = caught instanceof UsageError ? caught.retryAfter : undefined;
    const retryAt = retryAfter === undefined ? undefined : Date.now() + Math.max(60, retryAfter) * 1000;
    writeSaved(provider, { reading: saved.reading, retryAt });
    return { reading: saved.reading, error, fetched: false };
  }
}
