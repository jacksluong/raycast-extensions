import { Action, ActionPanel, Cache, Icon, Toast, Widget, getPreferenceValues, showToast } from "@raycast/api";
import { useCallback, useEffect, useState } from "react";
import { ringIcon } from "../ring";
import { PROVIDERS, Provider, REFRESH_INTERVAL, Usage, loadUsage, savedUsage } from "../store";
import { formatDuration, timeFraction, usageColor } from "../usage";

const TICK_INTERVAL = 30 * 1000;
const cache = new Cache();

export default function UsageWidget() {
  const { pages, showLabels } = getPreferenceValues<Preferences.Widgets.Usage>();
  const providers: Provider[] = pages === "both" ? ["claude", "codex"] : [pages];
  const [usage, setUsage] = useState<Record<Provider, Usage>>(() => ({
    claude: savedUsage("claude"),
    codex: savedUsage("codex"),
  }));
  const [shown, setShown] = useState(() => cache.get("page") as Provider | undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [now, setNow] = useState(Date.now);

  const load = useCallback(
    async (manual: boolean) => {
      const providers: Provider[] = pages === "both" ? ["claude", "codex"] : [pages];
      setIsLoading(true);
      const loaded = await Promise.all(providers.map((provider) => loadUsage(provider, manual)));
      setUsage((usage) => ({ ...usage, ...Object.fromEntries(providers.map((provider, i) => [provider, loaded[i]])) }));
      setIsLoading(false);
      setNow(Date.now());
      return loaded;
    },
    [pages],
  );

  useEffect(() => {
    load(false);
    const refresh = setInterval(() => load(false), REFRESH_INTERVAL);
    const tick = setInterval(() => setNow(Date.now()), TICK_INTERVAL);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [load]);

  async function refresh() {
    const toast = await showToast({ style: Toast.Style.Animated, title: "Refreshing usage" });
    const loaded = await load(true);
    const failed = loaded.find((usage) => usage.error !== undefined);
    if (failed) {
      toast.style = Toast.Style.Failure;
      toast.title = "Couldn't refresh usage";
      toast.message = failed.error;
    } else {
      toast.style = Toast.Style.Success;
      toast.title = loaded.some((usage) => usage.fetched) ? "Usage refreshed" : "Usage is up to date";
    }
  }

  // Raycast pages gauges by the card's width, so provider pages are switched here.
  const page = shown !== undefined && providers.includes(shown) ? shown : providers[0];
  const next = providers[(providers.indexOf(page) + 1) % providers.length];
  function showNext() {
    cache.set("page", next);
    setShown(next);
  }

  const { title, url } = PROVIDERS[page];
  const { reading, error } = usage[page];
  const isStale = reading !== undefined && (error !== undefined || now - reading.fetchedAt > 2 * REFRESH_INTERVAL);
  const updated = reading ? `Updated ${formatDuration(now - reading.fetchedAt)} ago` : undefined;

  return (
    <Widget.Gauges
      isLoading={isLoading}
      actions={
        <ActionPanel>
          {next !== page && (
            <Action title={`Show ${PROVIDERS[next].title} Usage`} icon={Icon.Switch} onAction={showNext} />
          )}
          <Action title="Refresh Usage" icon={Icon.ArrowClockwise} onAction={refresh} />
          <Action.OpenInBrowser title="Open Usage Settings" url={url} />
        </ActionPanel>
      }
    >
      <Widget.EmptyState title={error ? `Couldn't load ${title} usage` : `No ${title} usage yet`} subtitle={error} />
      {reading?.limits.map((limit) => {
        const time = timeFraction(limit, now);
        const hasReset = limit.resetsAt !== undefined && limit.resetsAt > now;
        const timeLeft = hasReset ? formatDuration(limit.resetsAt! - now) : undefined;
        return (
          <Widget.Gauges.Item
            key={`${page} ${limit.name}`}
            title={`${title} ${limit.name}`}
            value={`${Math.round(limit.percent)}%`}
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
