import { Color, Icon, LaunchType, MenuBarExtra, environment, getPreferenceValues, open } from "@raycast/api";
import { useEffect, useState } from "react";
import { ringsIcon } from "./ring";
import { PROVIDERS, Usage, loadUsage, savedUsage } from "./store";
import { formatDuration, timeFraction } from "./usage";

export default function MenuBar() {
  const { provider } = getPreferenceValues<Preferences.MenuBar>();
  const [usage, setUsage] = useState<Usage>(() => savedUsage(provider));
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Opening the menu counts as a manual refresh.
    loadUsage(provider, environment.launchType === LaunchType.UserInitiated)
      .then(setUsage)
      .finally(() => setIsLoading(false));
  }, [provider]);

  const now = Date.now();
  const { title, url } = PROVIDERS[provider];
  const limits = usage.reading?.limits ?? [];
  const session = limits.find((limit) => limit.name === "Session") ?? limits[0];
  const timeLeft = (resetsAt?: number) =>
    resetsAt !== undefined && resetsAt > now ? `Resets in ${formatDuration(resetsAt - now)}` : undefined;

  return (
    <MenuBarExtra
      icon={{
        source: ringsIcon(session ? session.percent / 100 : 0, session ? timeFraction(session, now) : 0),
        tintColor: Color.PrimaryText,
      }}
      tooltip={session ? `${title} ${session.name}: ${Math.round(session.percent)}%` : `${title} Usage`}
      isLoading={isLoading}
    >
      <MenuBarExtra.Section title={`${title} Usage`}>
        {limits.map((limit) => (
          <MenuBarExtra.Item
            key={limit.name}
            title={`${limit.name}: ${Math.round(limit.percent)}%`}
            subtitle={timeLeft(limit.resetsAt)}
            onAction={() => open(url)}
          />
        ))}
        {usage.error !== undefined && <MenuBarExtra.Item title={usage.error} />}
      </MenuBarExtra.Section>
      <MenuBarExtra.Section>
        <MenuBarExtra.Item title="Open Usage Settings" icon={Icon.Globe} onAction={() => open(url)} />
      </MenuBarExtra.Section>
    </MenuBarExtra>
  );
}
