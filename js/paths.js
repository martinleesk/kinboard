/** Road mouths. Rotation is clockwise, and north is the top edge before spinning. */
export const SHAPES = {
  straight: { id: "straight", name: "直行", exits: ["n", "s"] },
  corner: { id: "corner", name: "轉彎", exits: ["n", "e"] },
  fork: { id: "fork", name: "分叉", exits: ["n", "e", "w"] },
  dead: { id: "dead", name: "掘頭", exits: ["n"] },
  cross: { id: "cross", name: "十字", exits: ["n", "e", "s", "w"] },
};

const ORDER = ["n", "e", "s", "w"];
export const OPPOSITE = { n: "s", s: "n", e: "w", w: "e" };

export function normalizeRotation(rotation) {
  return ((rotation % 360) + 360) % 360;
}

export function turnDir(dir, rotation) {
  const steps = normalizeRotation(rotation) / 90;
  return ORDER[(ORDER.indexOf(dir) + steps) % 4];
}

export function exitsAt(shape, rotation = 0) {
  return (SHAPES[shape]?.exits || []).map((dir) => turnDir(dir, rotation));
}

export function edgeDir(from, to) {
  if (!from || !to || from.realm !== to.realm) return null;
  if (to.x === from.x && to.y === from.y - 1) return "n";
  if (to.x === from.x && to.y === from.y + 1) return "s";
  if (to.x === from.x + 1 && to.y === from.y) return "e";
  if (to.x === from.x - 1 && to.y === from.y) return "w";
  return null;
}

export function hasExit(cell, dir) {
  if (!cell || cell.terrain === "sea" || !cell.revealed || !cell.shape) return false;
  return exitsAt(cell.shape, cell.rotation || 0).includes(dir);
}

export function pathsConnect(a, b) {
  const dir = edgeDir(a, b);
  if (!dir || !a?.revealed || !b?.revealed) return false;
  if (a.terrain === "sea" || b.terrain === "sea") return false;
  return hasExit(a, dir) && hasExit(b, OPPOSITE[dir]);
}

export function pathArt(realm, shape) {
  return `./assets/tiles/paths/${realm}-${shape}.jpg`;
}
