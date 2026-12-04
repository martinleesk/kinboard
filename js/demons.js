import { HEX_STEP, pathsConnect } from "./paths.js";
import { UNBOUND_LESSER_DEMONS } from "./stories.js";

const STEP = Object.values(HEX_STEP);

function spotKey(spot) {
  return `${spot.realm}:${spot.x},${spot.y}`;
}

function sameSpot(a, b) {
  return Boolean(a && b && a.realm === b.realm && a.x === b.x && a.y === b.y);
}

function revealedAt(state, spot) {
  if (!spot) return null;
  return state.cells.find((cell) => cell.revealed && cell.realm === spot.realm && cell.x === spot.x && cell.y === spot.y) || null;
}

function openNeighbors(state, spot) {
  if (!spot) return [];
  const found = [];
  for (const [dx, dy] of STEP) {
    const cell = revealedAt(state, { realm: spot.realm, x: spot.x + dx, y: spot.y + dy });
    if (cell && !cell.roadblock && cell.terrain !== "sea") found.push(cell);
  }
  return found;
}

function homecomingTiles(state) {
  const home = state.goal?.home;
  const origin = revealedAt(state, home);
  if (!origin) return [];
  const seen = new Set([spotKey(origin)]);
  const queue = [origin];
  const tiles = [];
  while (queue.length) {
    const cell = queue.shift();
    if (!sameSpot(cell, home)) tiles.push(cell);
    for (const other of state.cells) {
      if (!other.revealed || other.roadblock || other.terrain === "sea") continue;
      const key = spotKey(other);
      if (seen.has(key)) continue;
      if (pathsConnect(cell, other, null) || pathsConnect(other, cell, null)) {
        seen.add(key);
        queue.push(other);
      }
    }
  }
  return tiles;
}

function exactTile(state, spot) {
  const cell = revealedAt(state, spot);
  return cell ? [cell] : [];
}

export function unboundLesserById(id) {
  return UNBOUND_LESSER_DEMONS.find((kind) => kind.id === id) || null;
}

export function lesserDemonSpots(state) {
  const pack = state.lesserDemons;
  if (!pack || !state.goal) return [];
  if (pack.spawn === "homecoming") return homecomingTiles(state);
  if (pack.spawn === "monster-neighbors") return openNeighbors(state, state.goal.monster);
  if (pack.spawn === "gate") return exactTile(state, state.goal.troyGate);
  if (pack.spawn === "underworld") {
    const start = state.cells.find((cell) => cell.revealed && cell.role === "start" && cell.realm === "hell");
    return start ? [start, ...openNeighbors(state, start)] : [];
  }
  if (pack.spawn === "fleece") return exactTile(state, state.goal.fleece);
  if (pack.spawn === "titan") return exactTile(state, state.goal.titan);
  return [];
}

function controllersFor(state, pack, index) {
  const traitors = state.seats.filter((seat) => seat.traitor).map((seat) => seat.id);
  if (pack.control === "shared") {
    return {
      controllerIds: traitors.slice(),
      assignedTo: traitors[index % Math.max(traitors.length, 1)] || null,
    };
  }
  const only = traitors[0] || null;
  return { controllerIds: only ? [only] : [], assignedTo: only };
}

function demonRoster(state) {
  return [...(state.lesserDemons?.units || []), ...(state.unboundDemons || [])];
}

export function spawnUnboundLesser(state, kindId, spot) {
  const kind = unboundLesserById(kindId);
  if (!kind) return { ok: false, reason: "沒有這款小惡魔。" };
  const cell = revealedAt(state, spot);
  if (!cell) return { ok: false, reason: "那一格不在專用地圖上。" };
  if (!state.unboundDemons) state.unboundDemons = [];
  const control = controllersFor(state, { control: "traitor" }, state.unboundDemons.length);
  const active = state.seats[state.active];
  const unit = {
    id: `unbound-${kind.id}-${state.unboundDemons.length + 1}`,
    name: kind.name,
    kind: "lesser-demon",
    demonKind: kind.id,
    behavior: kind.behavior,
    storyNote: kind.storyNote,
    axes: { ...kind.axes },
    realm: cell.realm,
    x: cell.x,
    y: cell.y,
    defeated: false,
    traitor: true,
    controllerIds: control.controllerIds,
    assignedTo: control.assignedTo,
    control: control.controllerIds.some((id) => state.seats.find((seat) => seat.id === id)?.control === "human") ? "human" : "ai",
    speed: 0,
    hand: [],
    rollMod: 0,
    hp: 1,
    spawned: true,
    attacksThisTurn: 0,
    zeroSteps: false,
    clung: false,
  };
  if (active && unit.controllerIds.includes(active.id) && !active.gorgon) {
    unit.speed = movePool(unit);
  }
  state.unboundDemons.push(unit);
  if (!state.foes) state.foes = [];
  state.foes.push(unit);
  return { ok: true, unit };
}

function movePool(demon) {
  const base = Math.max(0, demon.axes?.speed || 0);
  return demon.behavior === "harass" ? base + 1 : base;
}

export function spawnLesserDemons(state) {
  const pack = state.lesserDemons;
  if (!state.storyActive || !pack) return [];
  const spots = lesserDemonSpots(state);
  if (!spots.length || pack.units.length >= pack.count) return [];
  const notes = [];
  while (pack.units.length < pack.count) {
    const cell = spots[pack.units.length % spots.length];
    const control = controllersFor(state, pack, pack.units.length);
    const active = state.seats[state.active];
    const unit = {
      id: `demon-${pack.units.length + 1}`,
      name: pack.name,
      kind: "lesser-demon",
      axes: { ...pack.axes },
      realm: cell.realm,
      x: cell.x,
      y: cell.y,
      defeated: false,
      traitor: true,
      controllerIds: control.controllerIds,
      assignedTo: control.assignedTo,
      control: control.controllerIds.some((id) => state.seats.find((seat) => seat.id === id)?.control === "human") ? "human" : "ai",
      speed: 0,
      hand: [],
      rollMod: 0,
      hp: 1,
      spawned: true,
      attacksThisTurn: 0,
      zeroSteps: false,
    };
    if (active && unit.controllerIds.includes(active.id) && !active.gorgon) {
      unit.speed = movePool(unit);
    }
    pack.units.push(unit);
    if (!state.foes) state.foes = [];
    state.foes.push(unit);
    notes.push(`${unit.name}出現在專用地圖上。`);
  }
  return notes;
}

export function refreshControlledDemons(state, seat) {
  for (const demon of demonRoster(state)) {
    if (demon.defeated || !demon.controllerIds?.includes(seat.id)) continue;
    demon.attacksThisTurn = 0;
    if (demon.zeroSteps || demon.behavior === "melee") {
      demon.speed = 0;
      demon.zeroSteps = false;
    } else {
      demon.speed = movePool(demon);
    }
  }
}

function sameCell(a, b) {
  return a && b && a.realm === b.realm && a.x === b.x && a.y === b.y;
}

export function demonOrders(state, seat) {
  if (!state.storyActive || !seat?.traitor) return [];
  if (state.hiddenRoles && !seat.revealedTraitor) return [];
  const orders = [];
  for (const demon of demonRoster(state)) {
    if (demon.defeated || !demon.controllerIds?.includes(seat.id)) continue;
    for (const other of state.seats) {
      if (other.defeated || other.traitor) continue;
      if (sameCell(demon, other)) orders.push({ type: "demon-attack", demonId: demon.id, targetId: other.id });
    }
    if (demon.behavior === "melee" || demon.speed <= 0) continue;
    const here = state.cells.find((cell) => cell.realm === demon.realm && cell.x === demon.x && cell.y === demon.y);
    if (!here) continue;
    for (const other of state.cells) {
      if (!other.revealed || other.roadblock || other.terrain === "sea") continue;
      if (!pathsConnect(here, other, seat)) continue;
      orders.push({ type: "demon-move", demonId: demon.id, realm: other.realm, x: other.x, y: other.y });
    }
  }
  return orders.sort((a, b) => chaseRank(state, a) - chaseRank(state, b));
}

function chaseRank(state, order) {
  if (order.type !== "demon-move") return 0;
  const demon = demonRoster(state).find((unit) => unit.id === order.demonId);
  if (demon?.behavior !== "chase") return 0;
  const foes = state.seats.filter((seat) => !seat.defeated && !seat.traitor && seat.realm === order.realm);
  if (!foes.length) return 0;
  const best = Math.min(...foes.map((seat) => Math.abs(seat.x - order.x) + Math.abs(seat.y - order.y)));
  return best;
}

export function commandLesserDemon(state, demonId, order = {}) {
  const pack = state?.lesserDemons;
  if (!pack) return { ok: false, reason: "這一局沒有小惡魔。" };
  const demon = demonRoster(state).find((unit) => unit.id === demonId);
  if (!demon || !demon.spawned) return { ok: false, reason: "小惡魔尚未登場。" };
  const seat = state.seats[state.active];
  if (!seat || !demon.controllerIds.includes(seat.id)) return { ok: false, reason: "這隻小惡魔不由這一席操控。" };
  if (state.hiddenRoles && !seat.revealedTraitor) return { ok: false, reason: "潛伏期間不能公開指揮小惡魔，請先跳反。" };
  if (order.type === "move") {
    const allowed = demonOrders(state, seat).find((item) => item.type === "demon-move" && item.demonId === demonId && item.realm === order.realm && item.x === order.x && item.y === order.y);
    if (!allowed) return { ok: false, reason: "小惡魔走不過去。" };
    return { ok: true, demon, order: allowed };
  }
  if (order.type === "attack") {
    const allowed = demonOrders(state, seat).find((item) => item.type === "demon-attack" && item.demonId === demonId && item.targetId === order.targetId);
    if (!allowed) return { ok: false, reason: "小惡魔還不能發起對戰。" };
    return { ok: true, demon, order: allowed };
  }
  return { ok: false, reason: "沒有這個小惡魔指令。" };
}
