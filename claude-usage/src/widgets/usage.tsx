import { Action, ActionPanel, Cache, Icon, Toast, Widget, getPreferenceValues, showToast } from "@raycast/api";
import { useCallback, useEffect, useState } from "react";
import { UsageError, fetchUsage } from "../claude";
import { ringIcon } from "../ring";
import { Reading, formatDuration, parseUsage, timeFraction, usageColor } from "../usage";

const REFRESH_INTERVAL = 5 * 60 * 1000;
const MANUAL_INTERVAL = 60 * 1000;
const TICK_INTERVAL = 30 * 1000;
const cache = new Cache();

type Saved = { reading?: Reading; retryAt?: number };

function readSaved(): Saved {
  try {
    return JSON.parse(cache.get("usage") ?? "{}");
  } catch {
    return {};
  }
}

export default function Usage() {
  const [reading, setReading] = useState(() => readSaved().reading);
  const [error, setError] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);
  const [now, setNow] = useState(Date.now);

  // Resolves true when it fetched, false when the saved reading is recent enough.
  const load = useCallback(async (manual: boolean) => {
    const saved = readSaved();
    const age = saved.reading ? Date.now() - saved.reading.fetchedAt : Infinity;
    // Leave a margin so a run on the 5 minute interval always fetches.
    const isFresh = age < (manual ? MANUAL_INTERVAL : REFRESH_INTERVAL - 30 * 1000);
    const isWaiting = saved.retryAt !== undefined && Date.now() < saved.retryAt;
    if (isFresh || isWaiting) {
      setReading(saved.reading);
      setIsLoading(false);
      setNow(Date.now());
      if (manual && isWaiting) {
        throw new UsageError(
          `Claude is rate limiting usage checks. Try again in ${formatDuration(saved.retryAt! - Date.now())}.`,
        );
      }
      return false;
    }
    setIsLoading(true);
    try {
      const next = parseUsage(await fetchUsage(), Date.now());
      cache.set("usage", JSON.stringify({ reading: next }));
      setReading(next);
      setError(undefined);
      return true;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Couldn't load usage.";
      const retryAfter = caught instanceof UsageError ? caught.retryAfter : undefined;
      if (retryAfter !== undefined) {
        cache.set(
          "usage",
          JSON.stringify({ reading: saved.reading, retryAt: Date.now() + Math.max(60, retryAfter) * 1000 }),
        );
      }
      setReading(saved.reading);
      setError(message);
      if (manual) throw caught;
      return false;
    } finally {
      setIsLoading(false);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    load(false).catch(() => {});
    const refresh = setInterval(() => load(false).catch(() => {}), REFRESH_INTERVAL);
    const tick = setInterval(() => setNow(Date.now()), TICK_INTERVAL);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [load]);

  async function refresh() {
    const toast = await showToast({ style: Toast.Style.Animated, title: "Refreshing usage" });
    try {
      const fetched = await load(true);
      toast.style = Toast.Style.Success;
      toast.title = fetched ? "Usage refreshed" : "Usage is up to date";
    } catch (caught) {
      toast.style = Toast.Style.Failure;
      toast.title = "Couldn't refresh usage";
      toast.message = caught instanceof Error ? caught.message : undefined;
    }
  }

  const isStale = reading !== undefined && (error !== undefined || now - reading.fetchedAt > 2 * REFRESH_INTERVAL);
  const { showLabels } = getPreferenceValues<Preferences.Widgets.Usage>();
  const updated = reading ? `Updated ${formatDuration(now - reading.fetchedAt)} ago` : undefined;

  return (
    <Widget.Gauges
      isLoading={isLoading}
      actions={
        <ActionPanel>
          <Action title="Refresh Usage" icon={Icon.ArrowClockwise} onAction={refresh} />
          <Action.OpenInBrowser title="Open Usage Settings" url="https://claude.ai/settings/usage" />
        </ActionPanel>
      }
    >
      <Widget.EmptyState title={error ? "Couldn't load usage" : "No usage yet"} subtitle={error} />
      {reading?.limits.map((limit) => {
        const percent = Math.round(limit.percent);
        const time = timeFraction(limit, now);
        const hasReset = limit.resetsAt !== undefined && limit.resetsAt > now;
        const timeLeft = hasReset ? formatDuration(limit.resetsAt! - now) : undefined;
        return (
          <Widget.Gauges.Item
            key={limit.name}
            title={limit.name}
            value={String(percent)}
            subtitle={timeLeft && showLabels ? `${timeLeft} • ${limit.name}` : (timeLeft ?? limit.name)}
            fraction={Math.min(1, limit.percent / 100)}
            color={usageColor(limit.percent)}
            icon={{ source: { light: ringIcon(time, "#000000"), dark: ringIcon(time, "#FFFFFF") } }}
            isStale={isStale}
            tooltip={error ?? updated}
          />
        );
      })}
    </Widget.Gauges>
  );
}
