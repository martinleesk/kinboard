/** Flat-top axial layout. North is the top flat; size is center-to-vertex. */
export const HEX_SIZE = 62;

export function axialToPixel(q, r, size = HEX_SIZE) {
  const dist = Math.sqrt(3) * size;
  const seX = dist * Math.sqrt(3) / 2;
  const seY = dist / 2;
  return {
    x: q * seX,
    y: q * seY + r * dist,
  };
}

export function hexDisk(radius) {
  const cells = [];
  for (let q = -radius; q <= radius; q += 1) {
    for (let r = -radius; r <= radius; r += 1) {
      const s = -q - r;
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= radius) cells.push({ x: q, y: r });
    }
  }
  return cells;
}

export function hexDistance(a, b) {
  const dq = a.x - b.x;
  const dr = a.y - b.y;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}
