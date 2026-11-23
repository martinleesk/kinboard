/**
 * One pre-arranged board per story. Laid out once at the start, every cell
 * already revealed. Roadblocks and seals are part of the layout; they are
 * not rolled when a tile is uncovered, because tiles are no longer uncovered.
 *
 * The three realm starts keep their locked mouths and seals, so a skill or a
 * curse is still required to pass those gates. Story tiles sit on the open
 * mouths. 歸航 puts the beacon and the strait on two different cells; the
 * win checks still read `goal.beacon` and `goal.strait`.
 *
 * Seats are not parked on the start that matches their home realm. Opening
 * placement scatters them: designated starts first, then other standable land.
 */
import { shuffle } from "./cards.js";
import { CURSE_ROAD, pathArt } from "./paths.js";

const STARTS = {
  heaven: {
    realm: "heaven",
    x: 0,
    y: 0,
    role: "start",
    shape: "fork",
    rotation: 90,
    symbol: "laurel",
    seals: [
      { dir: "n", kind: "skill", flag: "unseal" },
      { dir: "e", kind: "wall", flag: "break-wall" },
    ],
  },
  mortal: {
    realm: "mortal",
    x: 1,
    y: 0,
    role: "start",
    shape: "fork",
    rotation: 180,
    symbol: "shield",
    seals: [
      { dir: "n", kind: "curse", flag: CURSE_ROAD },
      { dir: "e", kind: "skill", flag: "unseal" },
    ],
  },
  hell: {
    realm: "hell",
    x: 0,
    y: 1,
    role: "start",
    shape: "fork",
    rotation: 0,
    symbol: "trident",
    seals: [
      { dir: "n", kind: "wall", flag: "break-wall" },
      { dir: "e", kind: "curse", flag: CURSE_ROAD },
    ],
  },
};

function tile(spec) {
  return {
    terrain: "land",
    revealed: true,
    locked: spec.role === "start",
    roadblock: false,
    chest: false,
    glow: null,
    seals: [],
    ...spec,
    seals: (spec.seals || []).map((seal) => ({ ...seal })),
    art: pathArt(spec.realm, spec.shape),
  };
}

function board(extras) {
  return [tile(STARTS.heaven), tile(STARTS.mortal), tile(STARTS.hell), ...extras.map((spec) => tile(spec))];
}

function cross(extra) {
  return {
    realm: "mortal",
    x: 2,
    y: 0,
    role: "path",
    shape: "cross",
    rotation: 0,
    symbol: "olive",
    ...extra,
  };
}

/** Dead end facing west, sitting on the cross's east mouth. */
function beaconTile(extra = {}) {
  return {
    realm: "mortal",
    x: 3,
    y: 0,
    role: "beacon",
    shape: "dead",
    rotation: 270,
    symbol: "flame",
    ...extra,
  };
}

/** Roadblock on the cross's south mouth. Wall seal faces north (rotation 0). */
function southBlock(extra = {}) {
  return {
    realm: "mortal",
    x: 2,
    y: 1,
    role: "block",
    shape: "dead",
    rotation: 0,
    symbol: "column",
    roadblock: true,
    seals: [{ dir: "n", kind: "wall", flag: "break-wall" }],
    ...extra,
  };
}

const ANCHORS = {
  heavenStart: { realm: "heaven", x: 0, y: 0 },
  mortalStart: { realm: "mortal", x: 1, y: 0 },
  heavenMark: { realm: "heaven", x: 0, y: -1 },
  mark: { realm: "mortal", x: 2, y: 0 },
};

function withAnchors(extra = {}) {
  return {
    heavenStart: { ...ANCHORS.heavenStart },
    mortalStart: { ...ANCHORS.mortalStart },
    heavenMark: { ...ANCHORS.heavenMark },
    mark: { ...ANCHORS.mark },
    ...extra,
  };
}

export const STORY_MAPS = {
  odyssey: {
    id: "odyssey",
    anchors: withAnchors({
      strait: { realm: "mortal", x: 2, y: 0 },
      beacon: { realm: "mortal", x: 3, y: 0 },
    }),
    cells() {
      return board([
        cross({ role: "strait", symbol: "helm" }),
        beaconTile(),
        southBlock(),
      ]);
    },
  },
  perseus: {
    id: "perseus",
    anchors: withAnchors(),
    cells() {
      return board([
        cross({ role: "monster", symbol: "helm" }),
        { realm: "mortal", x: 2, y: -1, role: "path", shape: "dead", rotation: 180, symbol: "olive" },
        { realm: "mortal", x: 3, y: 0, role: "path", shape: "straight", rotation: 90, symbol: "shield" },
        southBlock(),
      ]);
    },
  },
  troy: {
    id: "troy",
    anchors: withAnchors(),
    cells() {
      return board([
        cross({ role: "gate", gateId: "troy", symbol: "column" }),
        southBlock(),
        { realm: "mortal", x: 3, y: 0, role: "camp-road", shape: "dead", rotation: 270, symbol: "flame" },
      ]);
    },
  },
  underworld: {
    id: "underworld",
    anchors: withAnchors(),
    cells() {
      return board([
        { realm: "hell", x: -1, y: 1, role: "path", shape: "dead", rotation: 90, symbol: "maze" },
        {
          realm: "mortal",
          x: 2,
          y: 0,
          role: "block",
          shape: "dead",
          rotation: 270,
          symbol: "column",
          roadblock: true,
          seals: [{ dir: "n", kind: "skill", flag: "unseal" }],
        },
      ]);
    },
  },
  fleece: {
    id: "fleece",
    anchors: withAnchors(),
    cells() {
      return board([
        cross({ role: "fleece", symbol: "laurel" }),
        southBlock(),
      ]);
    },
  },
  titan: {
    id: "titan",
    anchors: withAnchors(),
    cells() {
      return board([
        { realm: "heaven", x: 0, y: -1, role: "titan", shape: "cross", rotation: 0, symbol: "bolt" },
        {
          realm: "heaven",
          x: 1,
          y: -1,
          role: "block",
          shape: "dead",
          rotation: 270,
          symbol: "shield",
          roadblock: true,
          seals: [{ dir: "n", kind: "wall", flag: "break-wall" }],
        },
      ]);
    },
  },
};

export function storyMap(storyId) {
  return STORY_MAPS[storyId] || STORY_MAPS.odyssey;
}

export function layStoryMap(storyId) {
  const map = storyMap(storyId);
  const anchors = {};
  for (const [key, spot] of Object.entries(map.anchors)) anchors[key] = { ...spot };
  return { id: map.id, anchors, cells: map.cells() };
}

/** Revealed land a character can stand on. Sea and roadblocks are not starts. */
export function canStandOn(cell) {
  return Boolean(cell && cell.revealed && cell.terrain !== "sea" && !cell.roadblock);
}

function spotOf(cell) {
  return { realm: cell.realm, x: cell.x, y: cell.y };
}

/**
 * One opening spot per seat. Designated start tiles are filled before any
 * other standable land. Spots stay unique until the map has fewer standable
 * tiles than seats; only then does a spot repeat. `rng` is the match shuffle.
 */
export function scatterOpeningSpots(cells, seatCount, rng = Math.random) {
  const count = Math.max(0, Number(seatCount) || 0);
  if (!count) return [];
  const list = cells || [];
  const starts = shuffle(list.filter((cell) => cell.role === "start" && canStandOn(cell)), rng);
  const land = shuffle(list.filter((cell) => cell.role !== "start" && canStandOn(cell)), rng);
  const pool = [...starts, ...land];
  if (!pool.length) return [];
  const chosen = pool.slice(0, Math.min(count, pool.length)).map(spotOf);
  if (chosen.length < count) {
    const pile = shuffle(pool, rng);
    for (let i = 0; chosen.length < count; i += 1) chosen.push(spotOf(pile[i % pile.length]));
  }
  return shuffle(chosen, rng);
}
