/** Square grid. North is -y. `size` is the pitch from cell center to cell center. */
export const HEX_SIZE = 128;

export function axialToPixel(q, r, size = HEX_SIZE) {
  return { x: q * size, y: r * size };
}

export function hexDisk(radius) {
  const cells = [];
  for (let y = -radius; y <= radius; y += 1) {
    for (let x = -radius; x <= radius; x += 1) cells.push({ x, y });
  }
  return cells;
}

export function hexDistance(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}
