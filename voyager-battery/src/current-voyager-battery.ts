import { showHUD } from "@raycast/api";
import { formatCharge, readCharge } from "./battery";

export default async function CurrentVoyagerBattery() {
  await showHUD(formatCharge(await readCharge()));
}
