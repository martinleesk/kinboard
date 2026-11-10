import { TABLE_CARDS, applyStory, continueHaunt, endTurn, legalMoves, perform, resolveGear, rollSpeed } from "./table.js";

const OMEN_SYMBOLS = ["column", "trident", "bolt"];

function curseFirst(state, move) {
  if (move.type !== "develop") return 0;
  const placed = state.cells.find((item) => item.realm === move.realm && item.x === move.x && item.y === move.y);
  const tile = placed || state.supply?.[move.realm]?.[0];
  return tile && OMEN_SYMBOLS.includes(tile.symbol) ? 1 : 0;
}

function goalScore(state, seat, move) {
  const realm = move?.realm || seat.realm;
  const x = move && Number.isInteger(move.x) ? move.x : seat.x;
  const y = move && Number.isInteger(move.y) ? move.y : seat.y;
  const here = { x, y };
  if (seat.traitor) {
    if (realm !== "heaven") return move?.type === "cross" && move.realm === "heaven" ? 30 : 0;
    return 200 - (Math.abs(x) + Math.abs(y) + Math.abs(x + y)) / 2;
  }
  const foes = state.seats.filter((other) => !other.defeated && other.traitor !== seat.traitor);
  if (foes.length === 0) return 0;
  let distance = 40;
  for (const foe of foes) {
    if (foe.realm === realm) {
      const dq = foe.x - here.x;
      const dr = foe.y - here.y;
      distance = Math.min(distance, (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2);
    } else if (move?.type === "cross" && move.realm === foe.realm) distance = Math.min(distance, 2);
  }
  return 100 - distance;
}

function aimAfterHaunt(state, seat, moves) {
  const steps = moves.filter((move) => move.type === "move" || move.type === "cross" || move.type === "develop");
  const here = goalScore(state, seat, null);
  let best = null;
  let bestScore = here;
  for (const move of steps) {
    const score = goalScore(state, seat, move);
    if (score > bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
}

export function pickAction(state, seat) {
  const moves = legalMoves(state, seat);
  if (moves.length === 0) return { type: "end" };
  if (state.haunt.revealed) {
    const attack = moves.find((move) => move.type === "attack" || move.type === "attack-foe");
    if (attack) return attack;
    const aimed = aimAfterHaunt(state, seat, moves);
    if (aimed) return aimed;
  }
  const develops = moves.filter((move) => move.type === "develop");
  if (develops.length > 0) {
    return [...develops].sort((a, b) => curseFirst(state, b) - curseFirst(state, a))[0];
  }
  const walk = moves.find((move) => move.type === "move");
  if (walk) return walk;
  const cross = moves.find((move) => move.type === "cross" && move.realm !== seat.cameFromRealm);
  return cross || { type: "end" };
}

export function playAiTurn(state, rng = Math.random) {
  let guard = 12;
  if (state.haunt.pause) continueHaunt(state);
  while (guard-- > 0) {
    if (state.phase === "over" || state.winner || state.haunt.pause) return;
    if (state.pendingGear) {
      const pending = state.pendingGear;
      const holder = state.seats.find((item) => item.id === pending.seatId);
      const incoming = TABLE_CARDS[pending.cardId];
      const current = TABLE_CARDS[holder?.gear?.[pending.slot]];
      const score = (card) => (card?.bonusAtk || 0) + (card?.guard || 0);
      resolveGear(state, score(incoming) >= score(current) ? "replace" : "discard");
      continue;
    }
    const seat = state.seats[state.active];
    if (!seat || seat.control !== "ai") return;
    if (state.phase === "story") {
      applyStory(state, seat.hp < seat.maxHp ? "beacon" : "strait");
      continue;
    }
    if (state.phase === "roll") {
      rollSpeed(state, rng);
      continue;
    }
    if (seat.speed <= 0 || seat.defeated) {
      endTurn(state);
      return;
    }
    const action = pickAction(state, seat);
    if (action.type === "end") {
      endTurn(state);
      return;
    }
    const result = perform(state, action, rng);
    if (!result?.ok) {
      endTurn(state);
      return;
    }
  }
}
