import { spawn } from "node:child_process";
import { access, constants } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { createInterface } from "node:readline";
import { UsageError } from "./usage";

const TIMEOUT = 15000;

// Raycast starts extensions without the shell's PATH.
function folders(): string[] {
  const home = homedir();
  return [
    ...(process.env.PATH ?? "").split(delimiter).filter(Boolean),
    join(home, ".local", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    join(home, "Library", "pnpm"),
    join(home, ".npm-global", "bin"),
    join(home, ".bun", "bin"),
    join(home, ".volta", "bin"),
  ];
}

async function findCodex(): Promise<string> {
  for (const folder of folders()) {
    const path = join(folder, "codex");
    try {
      await access(path, constants.X_OK);
      return path;
    } catch {
      continue;
    }
  }
  throw new UsageError("Install the Codex CLI and sign in with ChatGPT first.");
}

type Reply = { id?: number; result?: unknown; error?: unknown };

// Asks the Codex CLI's own app server. Never refreshes its sign-in.
export async function fetchCodexUsage(): Promise<unknown> {
  const server = spawn(await findCodex(), ["app-server", "--listen", "stdio://"], {
    stdio: ["pipe", "pipe", "ignore"],
    env: { ...process.env, PATH: folders().join(delimiter) },
  });
  server.stdin.on("error", () => {});
  const lines = createInterface({ input: server.stdout });
  const replies = new Map<number, (reply: Reply) => void>();
  lines.on("line", (line) => {
    try {
      const reply: Reply = JSON.parse(line);
      if (typeof reply.id === "number") replies.get(reply.id)?.(reply);
    } catch {
      return;
    }
  });

  const send = (message: object) => server.stdin.write(JSON.stringify(message) + "\n");
  const request = (id: number, method: string, params?: object) =>
    new Promise<unknown>((resolve, reject) => {
      replies.set(id, (reply) =>
        reply.error ? reject(new UsageError(`Codex couldn't complete ${method}.`)) : resolve(reply.result),
      );
      send({ id, method, params });
    });

  async function ask() {
    await request(1, "initialize", { clientInfo: { name: "ai-usage-rings", version: "1.0.0" } });
    send({ method: "initialized" });
    const auth = (await request(2, "account/read", { refreshToken: false })) as {
      requiresOpenaiAuth?: boolean;
      account?: { type?: string } | null;
    } | null;
    if (!auth?.requiresOpenaiAuth || auth.account?.type !== "chatgpt") {
      throw new UsageError("Sign Codex in with ChatGPT to see usage.");
    }
    return request(3, "account/rateLimits/read");
  }

  let timer: NodeJS.Timeout | undefined;
  const stopped = new Promise<never>((_, reject) => {
    server.once("error", () => reject(new UsageError("Couldn't start the Codex CLI.")));
    server.once("close", () => reject(new UsageError("Codex stopped before reporting usage.")));
    timer = setTimeout(() => reject(new UsageError("Codex usage timed out.")), TIMEOUT);
  });
  try {
    return await Promise.race([ask(), stopped]);
  } finally {
    clearTimeout(timer);
    lines.close();
    server.kill();
  }
}
