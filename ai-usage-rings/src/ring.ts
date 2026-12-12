// Raycast draws the gauge ring 2.4 points thick around a 15 point icon.
const SIZE = 15;
const STROKE = 2.4;
const CENTER = SIZE / 2;
const RADIUS = CENTER - STROKE / 2;

function arc(fraction: number): string {
  if (fraction <= 0) return "";
  if (fraction >= 0.999) return `<circle cx="${CENTER}" cy="${CENTER}" r="${RADIUS}"/>`;
  const angle = fraction * 2 * Math.PI;
  const x = (CENTER + RADIUS * Math.sin(angle)).toFixed(3);
  const y = (CENTER - RADIUS * Math.cos(angle)).toFixed(3);
  return `<path d="M ${CENTER} ${CENTER - RADIUS} A ${RADIUS} ${RADIUS} 0 ${fraction > 0.5 ? 1 : 0} 1 ${x} ${y}"/>`;
}

// A ring that fills clockwise from the top.
export function ringIcon(fraction: number, color: string): string {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE * 4}" height="${SIZE * 4}" viewBox="0 0 ${SIZE} ${SIZE}">`,
    `<g fill="none" stroke="${color}" stroke-width="${STROKE}" stroke-linecap="round">`,
    `<circle cx="${CENTER}" cy="${CENTER}" r="${RADIUS}" stroke-opacity="0.1"/>`,
    arc(Math.min(1, Math.max(0, fraction))),
    "</g></svg>",
  ].join("");
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
