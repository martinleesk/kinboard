import { heroById } from "./heroes.js";
import { edgeDir, hasExit, sealAllows, OPPOSITE } from "./paths.js";

const AXIS_KEYS = ["might", "guard", "speed", "spirit", "mind"];
const AXIS_LABEL = { might: "力量", guard: "護體", speed: "速度", spirit: "靈魄", mind: "睿智" };

function log(state, text) {
  state.log.push({ text });
}

export function passiveKind(unit) {
  if (!unit || unit.silenced || unit.kind === "lesser-demon") return "";
  return heroById(unit.heroId)?.passive?.kind || "";
}

function sameCell(a, b) {
  return Boolean(a && b && a.realm === b.realm && a.x === b.x && a.y === b.y);
}

function isSeat(unit) {
  return Boolean(unit && unit.kind !== "lesser-demon");
}

function allies(state, seat) {
  return state.seats.filter((other) => isSeat(other) && other.id !== seat.id && !other.defeated && Boolean(other.traitor) === Boolean(seat.traitor));
}

function enemies(state, seat) {
  return state.seats.filter((other) => isSeat(other) && other.id !== seat.id && !other.defeated && Boolean(other.traitor) !== Boolean(seat.traitor));
}

function diceOf(unit, axis) {
  const raw = Number(unit?.axes?.[axis]);
  if (!Number.isInteger(raw) || raw < 1) return 0;
  return raw;
}

/** Declared contest axis, then this side's first-contest substitution. */
export function sideAxis(unit, axis) {
  const first = (unit?.contestsThisTurn || 0) === 0;
  if (!first || axis !== "might") return axis;
  const kind = passiveKind(unit);
  if (kind === "mind-for-might") return "mind";
  if (kind === "speed-for-might") return "speed";
  return axis;
}

export function sideDice(unit, axis) {
  const use = sideAxis(unit, axis);
  const base = diceOf(unit, use);
  const first = (unit?.contestsThisTurn || 0) === 0;
  const kind = passiveKind(unit);
  if (first && axis === "might" && kind === "might-plus-speed") return base + diceOf(unit, "speed");
  if (first && axis === "might" && kind === "might-plus-one") return base + 1;
  return base;
}

export function tieWinner(attacker, defender) {
  const a = passiveKind(attacker) === "tie-win";
  const b = passiveKind(defender) === "tie-win";
  if (a && !b) return attacker;
  if (b && !a) return defender;
  return null;
}

export function extraMargin(state, winner, axis) {
  if (!winner) return 0;
  let extra = 0;
  const kind = passiveKind(winner);
  if (kind === "margin-guard-mortal" && winner.realm === "mortal" && axis === "guard") extra += 1;
  if (kind === "margin-might-mortal" && winner.realm === "mortal" && axis === "might") extra += 1;
  if (kind === "margin-two-realms" && (winner.realm === "mortal" || winner.realm === "hell")) extra += 1;
  if (kind === "margin-ally" && allies(state, winner).some((ally) => sameCell(winner, ally))) extra += 1;
  if (!winner.silenced && heroById(winner.heroId)?.passive?.kind === "grudge" && winner.grudge) {
    extra += 1;
    winner.grudge = false;
  }
  return extra;
}

export function noteLoss(loser) {
  if (!loser || loser.silenced || loser.kind === "lesser-demon") return;
  if (heroById(loser.heroId)?.passive?.kind === "grudge") loser.grudge = true;
}

export function redirectLoser(state, loser) {
  if (!isSeat(loser)) return null;
  return state.seats.find((seat) => (
    passiveKind(seat) === "cover"
    && !seat.onceUsed
    && !seat.defeated
    && seat.id !== loser.id
    && Boolean(seat.traitor) === Boolean(loser.traitor)
    && sameCell(seat, loser)
  )) || null;
}

export function grantCommand(state, winner) {
  if (passiveKind(winner) !== "command" || winner.turnUsed) return;
  if ((winner.contestsThisTurn || 0) !== 1) return;
  winner.turnUsed = true;
  const ally = allies(state, winner)[0];
  if (!ally) {
    log(state, `${winner.name}的號令沒有找到還站著的友方。`);
    return;
  }
  ally.speed = (ally.speed || 0) + 1;
  log(state, `${winner.name}的號令讓${ally.name}本回合多 1 步。`);
}

export function wantsBulwark(loser) {
  return passiveKind(loser) === "bulwark" && !loser.turnUsed;
}

export function grantKillStep(attacker, defender) {
  if (!attacker || !defender?.defeated) return false;
  if (passiveKind(attacker) !== "tread" || attacker.attacksThisTurn !== 1) return false;
  attacker.speed = (attacker.speed || 0) + 1;
  return true;
}

export function grantReap(state, killer) {
  if (passiveKind(killer) !== "reap") return;
  const axis = AXIS_KEYS
    .filter((key) => (killer.axes?.[key] || 0) > 0 && (killer.axes?.[key] || 0) < 6)
    .sort((a, b) => killer.axes[a] - killer.axes[b])[0];
  if (!axis) return;
  killer.axes[axis] += 1;
  log(state, `${killer.name}的收取把${AXIS_LABEL[axis]}補回 1 點。`);
}

export function grantStride(seat) {
  if (!seat || seat.defeated || seat.gorgon || seat.zeroSteps) return;
  const kind = passiveKind(seat);
  if (kind === "extra-step") seat.speed = (seat.speed || 0) + 1;
  if (kind === "heaven-step" && seat.realm === "heaven") seat.speed = (seat.speed || 0) + 1;
}

function healOne(seat, capOf) {
  const axis = AXIS_KEYS
    .filter((key) => {
      const cur = seat.axes?.[key] || 0;
      return cur > 0 && cur < capOf(key);
    })
    .sort((a, b) => seat.axes[a] - seat.axes[b])[0];
  if (!axis) return "";
  seat.axes[axis] += 1;
  return axis;
}

export function finishSeatEffects(state, seat) {
  if (!seat) return;
  if (passiveKind(seat) === "field" && seat.realm === "mortal") {
    const axis = healOne(seat, (key) => seat.baseAxes?.[key] ?? 6);
    if (axis) log(state, `${seat.name}的回田把${AXIS_LABEL[axis]}補回 1 點。`);
  }
  if (seat.truceTarget) seat.truceTarget = null;
  if (state.veil?.ownerId === seat.id) state.veil = null;
  if (seat.silenced && seat.silenceArmed) {
    seat.silenced = false;
    seat.silenceArmed = false;
  }
}

export function veiled(state, realm, x, y) {
  const veil = state?.veil;
  return Boolean(veil && veil.realm === realm && veil.x === x && veil.y === y);
}

function revealedLand(state) {
  return state.cells.filter((cell) => cell.revealed && cell.terrain !== "sea");
}

export function passiveMoves(state, seat) {
  if (!seat || seat.silenced || seat.gorgon) return [];
  const kind = passiveKind(seat);
  const moves = [];
  if (kind === "swap" && !seat.onceUsed) {
    for (const ally of allies(state, seat)) {
      if (sameCell(seat, ally)) moves.push({ type: "swap", targetId: ally.id });
    }
  }
  if (kind === "open-way" && !seat.onceUsed) {
    for (const cell of state.cells) {
      if (cell.revealed && cell.roadblock) moves.push({ type: "open-way", realm: cell.realm, x: cell.x, y: cell.y });
    }
  }
  if (kind === "rally" && !seat.onceUsed && AXIS_KEYS.some((key) => seat.axes?.[key] === 1)) {
    moves.push({ type: "rally" });
  }
  if (kind === "mend-once" && !seat.onceUsed) {
    for (const ally of allies(state, seat)) {
      if (sameCell(seat, ally)) moves.push({ type: "mend", targetId: ally.id });
    }
  }
  if (kind === "mend-turn" && !seat.turnUsed) {
    moves.push({ type: "mend", targetId: seat.id });
    for (const ally of allies(state, seat)) {
      if (sameCell(seat, ally)) moves.push({ type: "mend", targetId: ally.id });
    }
  }
  if (kind === "carry" && !seat.onceUsed) {
    for (const cell of revealedLand(state)) {
      if (cell.realm !== "mortal" || cell.roadblock) continue;
      if (sameCell(seat, cell)) continue;
      moves.push({ type: "carry", realm: cell.realm, x: cell.x, y: cell.y });
    }
  }
  if (kind === "ferry" && !seat.onceUsed) {
    const near = [seat, ...state.seats.filter((other) => isSeat(other) && !other.defeated && sameCell(seat, other))];
    for (const cell of revealedLand(state)) {
      if (cell.realm !== "hell" || cell.roadblock) continue;
      for (const who of near) {
        if (sameCell(who, cell)) continue;
        moves.push({ type: "ferry", targetId: who.id, realm: cell.realm, x: cell.x, y: cell.y });
      }
    }
  }
  if (kind === "silence" && !seat.onceUsed && state.storyActive) {
    for (const foe of enemies(state, seat)) moves.push({ type: "silence", targetId: foe.id });
  }
  if (kind === "truce-any" && !seat.onceUsed && state.storyActive) {
    for (const other of state.seats) {
      if (!isSeat(other) || other.defeated || other.id === seat.id) continue;
      moves.push({ type: "truce", targetId: other.id });
    }
  }
  if (kind === "truce-near" && !seat.onceUsed && state.storyActive) {
    for (const foe of enemies(state, seat)) {
      if (sameCell(seat, foe)) moves.push({ type: "truce", targetId: foe.id });
    }
  }
  if (kind === "sleep" && !seat.onceUsed && state.storyActive) {
    for (const foe of enemies(state, seat)) {
      if (sameCell(seat, foe)) moves.push({ type: "sleep", targetId: foe.id });
    }
  }
  if (kind === "retarget" && !seat.onceUsed) {
    for (const cell of revealedLand(state)) {
      moves.push({ type: "retarget", realm: cell.realm, x: cell.x, y: cell.y });
    }
  }
  if (kind === "veil" && !seat.onceUsed) {
    for (const cell of revealedLand(state)) {
      if (sameCell(seat, cell)) continue;
      moves.push({ type: "veil", realm: cell.realm, x: cell.x, y: cell.y });
    }
  }
  return moves;
}

export function breachMoves(state, seat, here) {
  if (!here || seat.silenced || passiveKind(seat) !== "breach" || seat.onceUsed || seat.speed <= 0) return [];
  const moves = [];
  for (const other of state.cells) {
    if (!other.revealed || !other.roadblock || other.terrain === "sea") continue;
    const dir = edgeDir(here, other);
    if (!dir || !hasExit(here, dir) || !hasExit(other, OPPOSITE[dir])) continue;
    if (!sealAllows(here, dir, seat) || !sealAllows(other, OPPOSITE[dir], seat)) continue;
    moves.push({ type: "breach", realm: other.realm, x: other.x, y: other.y });
  }
  return moves;
}

function spendOnce(seat) {
  seat.onceUsed = true;
}

export function applyPassiveAction(state, seat, move) {
  const target = state.seats.find((item) => item.id === move.targetId) || null;
  if (move.type === "swap") {
    if (!target) return { ok: false, reason: "沒有可換位的友方。" };
    const from = { realm: seat.realm, x: seat.x, y: seat.y };
    const to = { realm: target.realm, x: target.x, y: target.y };
    spendOnce(seat);
    log(state, `${seat.name}的換位與${target.name}交換了位置。`);
    return { ok: true, type: "swap", relocate: to, also: { id: target.id, ...from } };
  }
  if (move.type === "open-way") {
    const cell = state.cells.find((item) => item.revealed && item.roadblock && item.realm === move.realm && item.x === move.x && item.y === move.y);
    if (!cell) return { ok: false, reason: "沒有可打開的路障。" };
    cell.roadblock = false;
    cell.opened = true;
    spendOnce(seat);
    log(state, `${seat.name}的開路把路障改成可通行。`);
    return { ok: true, type: "open-way" };
  }
  if (move.type === "rally") {
    const axis = AXIS_KEYS.includes(move.axis) && seat.axes[move.axis] === 1
      ? move.axis
      : AXIS_KEYS.find((key) => seat.axes[key] === 1);
    if (!axis) return { ok: false, reason: "沒有扣到 1 的五維。" };
    seat.axes[axis] = 2;
    spendOnce(seat);
    log(state, `${seat.name}的不屈把${AXIS_LABEL[axis]}從 1 撐回 2。`);
    return { ok: true, type: "rally" };
  }
  if (move.type === "mend") {
    const who = target || seat;
    if (!who || who.defeated) return { ok: false, reason: "沒有可救的人。" };
    const cap = (key) => (passiveKind(seat) === "mend-turn" ? (who.baseAxes?.[key] ?? 6) : 6);
    let axis = null;
    if (AXIS_KEYS.includes(move.axis) && (who.axes[move.axis] || 0) > 0 && who.axes[move.axis] < cap(move.axis)) {
      axis = move.axis;
      who.axes[axis] += 1;
    } else {
      axis = healOne(who, cap);
    }
    if (!axis) return { ok: false, reason: "沒有可回復的五維。" };
    if (passiveKind(seat) === "mend-turn") seat.turnUsed = true;
    else spendOnce(seat);
    log(state, `${seat.name}把${who.name}的${AXIS_LABEL[axis]}回復 1 點。`);
    return { ok: true, type: "mend" };
  }
  if (move.type === "carry" || move.type === "ferry") {
    const who = move.type === "ferry" ? (target || seat) : seat;
    if (!who || who.defeated) return { ok: false, reason: "沒有可移動的人。" };
    spendOnce(seat);
    log(state, move.type === "carry"
      ? `${seat.name}的負父走到已開通的人界格。`
      : `${seat.name}的擺渡把${who.name}送到已揭的冥界格。`);
    return { ok: true, type: move.type, relocate: { realm: move.realm, x: move.x, y: move.y }, whoId: who.id };
  }
  if (move.type === "silence") {
    if (!target || target.defeated) return { ok: false, reason: "沒有可廢權的敵人。" };
    target.silenced = true;
    target.silenceArmed = true;
    spendOnce(seat);
    log(state, `${seat.name}的廢權取消了${target.name}本回合的專屬被動。`);
    return { ok: true, type: "silence" };
  }
  if (move.type === "truce") {
    if (!target || target.defeated) return { ok: false, reason: "沒有可指定的人。" };
    target.truceTarget = seat.id;
    spendOnce(seat);
    log(state, `${seat.name}令${target.name}本回合不能對自己發起對戰。`);
    return { ok: true, type: "truce" };
  }
  if (move.type === "sleep") {
    if (!target || target.defeated) return { ok: false, reason: "沒有可入眠的敵人。" };
    target.sleepMove = true;
    spendOnce(seat);
    log(state, `${seat.name}的入眠讓${target.name}下一個回合不能移動。`);
    return { ok: true, type: "sleep" };
  }
  if (move.type === "retarget") {
    const cell = state.cells.find((item) => item.revealed && item.terrain !== "sea" && item.realm === move.realm && item.x === move.x && item.y === move.y);
    if (!cell) return { ok: false, reason: "沒有可改道的板塊。" };
    cell.roadblock = !cell.roadblock;
    spendOnce(seat);
    log(state, cell.roadblock
      ? `${seat.name}的改道封鎖了這一格的路口。`
      : `${seat.name}的改道解除了這一格的封鎖。`);
    return { ok: true, type: "retarget" };
  }
  if (move.type === "veil") {
    const cell = state.cells.find((item) => item.revealed && item.realm === move.realm && item.x === move.x && item.y === move.y);
    if (!cell) return { ok: false, reason: "沒有可遮的板塊。" };
    state.veil = { realm: cell.realm, x: cell.x, y: cell.y, ownerId: seat.id };
    spendOnce(seat);
    log(state, `${seat.name}的遮路讓這一格本回合不能進入。`);
    return { ok: true, type: "veil" };
  }
  if (move.type === "breach") {
    spendOnce(seat);
    log(state, `${seat.name}的穿障踏過路障，還可以繼續走。`);
    return { ok: true, type: "breach", relocate: { realm: move.realm, x: move.x, y: move.y }, speedCost: 1 };
  }
  return { ok: false, reason: "沒有這個專屬行動。" };
}

export const SKILL_MOVES = new Set([
  "swap", "open-way", "rally", "mend", "carry", "ferry", "silence", "truce", "sleep", "retarget", "veil", "breach",
]);

export function skillLabel(move, state) {
  const who = state.seats.find((seat) => seat.id === move.targetId);
  const spot = move.realm ? `${move.realm === "heaven" ? "天界" : move.realm === "hell" ? "冥界" : "人界"} ${move.x},${move.y}` : "";
  if (move.type === "swap") return `換位 ${who?.name || ""}`.trim();
  if (move.type === "open-way") return `開路 ${spot}`;
  if (move.type === "rally") return "不屈";
  if (move.type === "mend") return `救治 ${who?.name || ""}`.trim();
  if (move.type === "carry") return `負父 ${spot}`;
  if (move.type === "ferry") return `擺渡 ${who?.name || ""} ${spot}`.trim();
  if (move.type === "silence") return `廢權 ${who?.name || ""}`.trim();
  if (move.type === "truce") return `止戰 ${who?.name || ""}`.trim();
  if (move.type === "sleep") return `入眠 ${who?.name || ""}`.trim();
  if (move.type === "retarget") return `改道 ${spot}`;
  if (move.type === "veil") return `遮路 ${spot}`;
  if (move.type === "breach") return "穿障";
  return "專屬";
}
