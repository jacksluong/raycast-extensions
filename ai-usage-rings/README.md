# Claude Usage

A Raycast widget that shows Claude session, weekly and Fable usage.

Each gauge has two rings. The outer ring is usage. The inner ring is the time elapsed until the next reset.

## Requirements

- Raycast with widget support
- Claude Code signed in with a Claude subscription

## Setup

Run `./install.sh claude-usage` from the repo root. Then open Raycast, run **Manage Widgets** and add **Claude Usage**.

## Settings

**Show Labels** adds each limit's name after its time left. Turn it on in **Configure Widget**.

## Development

```bash
pnpm test
pnpm build
pnpm lint
```
