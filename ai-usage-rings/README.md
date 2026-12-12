# AI Usage Rings

A Raycast extension that shows Claude and Codex usage limits as rings.

Each limit has two rings. The outer ring is usage. The inner ring is the time elapsed until the next reset.

- **AI Usage** widget: Claude session, weekly and Fable usage on one page, Codex session and weekly usage on another.
- **AI Usage Menu Bar** command: session usage as one icon in the menu bar.

## Requirements

- Raycast with widget support
- For Claude: Claude Code signed in with a Claude subscription
- For Codex: the Codex CLI signed in with ChatGPT

## Setup

Run `./install.sh ai-usage-rings` from the repo root.

- Widget: open Raycast, run **Manage Widgets** and add **AI Usage**.
- Menu bar: run **AI Usage Menu Bar** in Raycast.

## Usage

When the widget shows both providers, click it or press Enter to switch pages. **Refresh Usage** is in its actions.

Click the menu bar icon to see every limit.

## Settings

Widget, in **Configure Widget**:

- **Pages**: Claude and Codex, Claude, or Codex.
- **Show Labels**: adds each limit's name after its time left.

Menu bar command, in its command settings:

- **Provider**: Claude or Codex.

## Development

```bash
pnpm test
pnpm build
pnpm lint
```

To submit to the Raycast Store, run `pnpm run publish`.
