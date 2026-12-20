import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCharge, parseCharge } from "../src/battery.ts";

function source(name: string, vendor: number, part: string, percent: number) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Accessory Category</key>
	<string>Keyboard</string>
	<key>Current Capacity</key>
	<integer>${percent}</integer>
	<key>Max Capacity</key>
	<integer>100</integer>
	<key>Name</key>
	<string>${name}</string>
	<key>Part Identifier</key>
	<string>${part}</string>
	<key>Product ID</key>
	<integer>6520</integer>
	<key>Vendor ID</key>
	<integer>${vendor}</integer>
	<key>Vendor ID Source</key>
	<integer>2</integer>
</dict>
</plist>
`;
}

const voyager = (part: string, percent: number) => source("Wireless Voyager Slot 1", 12951, part, percent);

test("reads the left and right halves", () => {
  const output = source("Earbuds Case", 76, "Case", 71) + voyager("Left", 88) + voyager("Other", 80) + voyager("Right", 80);
  assert.deepEqual(parseCharge(output), { left: 88, right: 80 });
});

test("ignores other accessories", () => {
  assert.deepEqual(parseCharge(source("Earbuds", 76, "Left", 80) + source("Earbuds", 76, "Right", 79)), {});
});

test("formats both halves", () => {
  assert.equal(formatCharge({ left: 50, right: 48 }), "Current charge: 50% (L) • 48% (R)");
});

test("formats one half", () => {
  assert.equal(formatCharge({ right: 48 }), "Current charge: 48% (R)");
});

test("says when the keyboard is not connected", () => {
  assert.equal(formatCharge({}), "Voyager not connected");
});
