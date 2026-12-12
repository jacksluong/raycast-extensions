// An arc that fills clockwise from the top.
function arc(center: number, radius: number, fraction: number): string {
  if (fraction <= 0) return "";
  if (fraction >= 0.999) return `<circle cx="${center}" cy="${center}" r="${radius}"/>`;
  const angle = fraction * 2 * Math.PI;
  const x = (center + radius * Math.sin(angle)).toFixed(3);
  const y = (center - radius * Math.cos(angle)).toFixed(3);
  return `<path d="M ${center} ${center - radius} A ${radius} ${radius} 0 ${fraction > 0.5 ? 1 : 0} 1 ${x} ${y}"/>`;
}

function ring(center: number, radius: number, fraction: number, track: string): string {
  const filled = arc(center, radius, Math.min(1, Math.max(0, fraction)));
  return `<circle cx="${center}" cy="${center}" r="${radius}" ${track}/>${filled}`;
}

function icon(size: number, stroke: number, color: string, rings: string): string {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 4}" height="${size * 4}" viewBox="0 0 ${size} ${size}">`,
    `<g fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round">${rings}</g></svg>`,
  ].join("");
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

// Raycast draws the gauge ring 2.4 points thick around a 15 point icon.
export function ringIcon(fraction: number, color: string): string {
  return icon(15, 2.4, color, ring(7.5, 6.3, fraction, 'stroke-opacity="0.1"'));
}

// The menu bar icon: usage outside, time inside. Raycast tints it one solid color, so the tracks are thin lines.
export function ringsIcon(usage: number, time: number): string {
  const track = 'stroke-width="0.75"';
  return icon(16, 2, "#000000", ring(8, 6.75, usage, track) + ring(8, 3.85, time, track));
}
