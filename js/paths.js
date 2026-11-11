/** Square road mouths. Rotation is clockwise in 90° steps so a slab stays square. */
export const HEX_TURN = 90;

export const HEX_DIRS = ["n", "e", "s", "w"];

export const HEX_STEP = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};

/** Screen angle of each edge, 0° pointing screen-right, clockwise positive in CSS. */
export const DIR_DEG = { n: -90, e: 0, s: 90, w: 180 };

export const SHAPES = {
  straight: { id: "straight", name: "直行", exits: ["n", "s"] },
  corner: { id: "corner", name: "轉彎", exits: ["n", "e"] },
  fork: { id: "fork", name: "分叉", exits: ["w", "n", "e"] },
  dead: { id: "dead", name: "掘頭", exits: ["n"] },
  cross: { id: "cross", name: "十字", exits: ["n", "e", "s", "w"] },
};

export const OPPOSITE = { n: "s", s: "n", e: "w", w: "e" };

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

/** Curse seals on this board use this flag. A resolved curse is stored as its card id. */
export const CURSE_ROAD = "open-road";

const CURSE_CARD_IDS = new Set(["salt", "rust", "fog"]);

/** 鹽風、鏽蝕、冥霧. The card id is not the road flag. */
export function curseOpensRoad(cardId) {
  return CURSE_CARD_IDS.has(cardId);
}

/**
 * Passage hook. A wall, skill gate, or curse gate stays shut until the seat
 * carries `seal.flag` on `seat.passage` (or `seat.skillPass`).
 * A curse seal tagged `open-road` also opens while the seat holds 鹽風、鏽蝕、
 * or 冥霧 (`salt`, `rust`, `fog`) in hand or in `seat.curses`.
 * Those ids are not the road flag. Playing one grants `open-road`.
 * Full skill cards are not in this slice; callers grant the flag.
 */
export function passageOpen(seat, seal) {
  if (!seal) return true;
  if (seat?.passage?.includes(seal.flag)) return true;
  if (seal.kind === "skill" && seat?.skillPass?.[seal.flag]) return true;
  if (seal.kind === "curse" && heldCurseOpens(seat, seal)) return true;
  return false;
}

function heldCurseIds(seat) {
  return [...(seat?.curses || []), ...(seat?.hand || [])];
}

function heldCurseOpens(seat, seal) {
  const held = heldCurseIds(seat);
  if (held.includes(seal.flag)) return true;
  if (seal.flag !== CURSE_ROAD) return false;
  return held.some((id) => CURSE_CARD_IDS.has(id));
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
  if (b.roadblock) return false;
  if (!hasExit(a, dir) || !hasExit(b, OPPOSITE[dir])) return false;
  if (!sealAllows(a, dir, seat) || !sealAllows(b, OPPOSITE[dir], seat)) return false;
  return true;
}

export function pathArt(realm, shape) {
  return `./assets/tiles/paths/${realm}-${shape}.jpg`;
}
