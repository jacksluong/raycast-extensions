import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

// ZSA Technology Labs
const VENDOR_ID = "12951";

export type Charge = {
  left?: number;
  right?: number;
};

function field(source: string, key: string): string | undefined {
  return source.match(new RegExp(`<key>${key}</key>\\s*<(?:string|integer)>([^<]*)<`))?.[1];
}

// pmset prints one property list per power source.
export function parseCharge(output: string): Charge {
  const charge: Charge = {};
  for (const source of output.split("<?xml")) {
    if (field(source, "Vendor ID") !== VENDOR_ID) continue;
    const percent = Number(field(source, "Current Capacity"));
    if (!Number.isFinite(percent)) continue;
    const part = field(source, "Part Identifier");
    if (part === "Left") charge.left = percent;
    if (part === "Right") charge.right = percent;
  }
  return charge;
}

export function formatCharge({ left, right }: Charge): string {
  const halves = [left !== undefined && `${left}% (L)`, right !== undefined && `${right}% (R)`].filter(Boolean);
  return halves.length > 0 ? `Current charge: ${halves.join(" • ")}` : "Voyager not connected";
}

export async function readCharge(): Promise<Charge> {
  const { stdout } = await run("/usr/bin/pmset", ["-g", "accps", "-xml"], { timeout: 10000 });
  return parseCharge(stdout);
}
