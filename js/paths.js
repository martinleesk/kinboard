/** Hex road mouths. Rotation is clockwise in 60° steps. North is the flat top before spinning. */
export const HEX_TURN = 60;

export const HEX_DIRS = ["n", "ne", "se", "s", "sw", "nw"];

export const HEX_STEP = {
  n: [0, -1],
  ne: [1, -1],
  se: [1, 0],
  s: [0, 1],
  sw: [-1, 1],
  nw: [-1, 0],
};

/** Screen angle of each flat edge, 0° pointing screen-right, clockwise positive in CSS. */
export const DIR_DEG = { n: -90, ne: -30, se: 30, s: 90, sw: 150, nw: 210 };

export const SHAPES = {
  straight: { id: "straight", name: "直行", exits: ["n", "s"] },
  corner: { id: "corner", name: "轉彎", exits: ["n", "ne"] },
  fork: { id: "fork", name: "分叉", exits: ["nw", "n", "ne"] },
  dead: { id: "dead", name: "掘頭", exits: ["n"] },
  cross: { id: "cross", name: "十字", exits: ["n", "ne", "s", "sw"] },
};

export const OPPOSITE = { n: "s", s: "n", ne: "sw", sw: "ne", se: "nw", nw: "se" };

export function normalizeRotation(rotation) {
  return ((rotation % 360) + 360) % 360;
}

export function turnDir(dir, rotation) {
  const index = HEX_DIRS.indexOf(dir);
  if (index < 0) return dir;
  const steps = Math.round(normalizeRotation(rotation) / HEX_TURN) % HEX_DIRS.length;
  return HEX_DIRS[(index + steps) % HEX_DIRS.length];
}

export function exitsAt(shape, rotation = 0) {
  return (SHAPES[shape]?.exits || []).map((dir) => turnDir(dir, rotation));
}

export function rotationFacing(shape, dir) {
  for (let step = 0; step < HEX_DIRS.length; step += 1) {
    const rotation = step * HEX_TURN;
    if (exitsAt(shape, rotation).includes(dir)) return rotation;
  }
  return null;
}

export function neighborOf(cell, dir) {
  const step = HEX_STEP[dir];
  if (!cell || !step) return null;
  return { x: cell.x + step[0], y: cell.y + step[1] };
}

export function edgeDir(from, to) {
  if (!from || !to || !Number.isInteger(from.x) || !Number.isInteger(to.x)) return null;
  for (const dir of HEX_DIRS) {
    const [dx, dy] = HEX_STEP[dir];
    if (to.x === from.x + dx && to.y === from.y + dy) return dir;
  }
  return null;
}

export function hasExit(cell, dir) {
  if (!cell || cell.terrain === "sea" || !cell.revealed || !cell.shape) return false;
  return exitsAt(cell.shape, cell.rotation || 0).includes(dir);
}

/** Seals are stored in the tile's unrotated frame and spin with `rotation`. */
export function worldSeals(cell, rotation = cell?.rotation || 0) {
  return (cell?.seals || []).map((seal) => ({ ...seal, dir: turnDir(seal.dir, rotation) }));
}

/**
 * Passage hook. A wall, skill gate, or curse gate stays shut until the seat
 * carries `seal.flag` on `seat.passage` (or `seat.skillPass` / a held curse id).
 * Full skill cards are not in this slice; callers grant the flag.
 */
export function passageOpen(seat, seal) {
  if (!seal) return true;
  if (seat?.passage?.includes(seal.flag)) return true;
  if (seal.kind === "skill" && seat?.skillPass?.[seal.flag]) return true;
  if (seal.kind === "curse" && seat?.curses?.includes(seal.flag)) return true;
  return false;
}

export function sealAllows(cell, dir, seat, rotation = undefined) {
  const spin = rotation == null ? (cell?.rotation || 0) : rotation;
  const seal = worldSeals(cell, spin).find((item) => item.dir === dir);
  if (!seal) return true;
  return passageOpen(seat, seal);
}

export function pathsConnect(a, b, seat) {
  const dir = edgeDir(a, b);
  if (!dir || !a?.revealed || !b?.revealed) return false;
  if (a.terrain === "sea" || b.terrain === "sea") return false;
  if (!hasExit(a, dir) || !hasExit(b, OPPOSITE[dir])) return false;
  if (!sealAllows(a, dir, seat) || !sealAllows(b, OPPOSITE[dir], seat)) return false;
  return true;
}

export function pathArt(realm, shape) {
  return `./assets/tiles/paths/${realm}-${shape}.jpg`;
}
