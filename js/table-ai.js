import { applyStory, endTurn, legalMoves, perform, rollSpeed } from "./table.js";

function curseFirst(state, move) {
  if (move.type !== "develop") return 0;
  const cell = state.cells.find((item) => item.realm === move.realm && item.x === move.x && item.y === move.y);
  return cell && ["column", "trident", "bolt"].includes(cell.symbol) ? 1 : 0;
}

export function pickAction(state, seat) {
  const moves = legalMoves(state, seat);
  if (moves.length === 0) return { type: "end" };
  if (state.haunt.revealed) {
    const attack = moves.find((move) => move.type === "attack" || move.type === "attack-foe");
    if (attack) return attack;
    if (seat.traitor) {
      const cross = moves.find((move) => move.type === "cross" && move.realm === "heaven");
      if (cross) return cross;
    }
  }
  const develops = moves.filter((move) => move.type === "develop");
  if (develops.length > 0) {
    return [...develops].sort((a, b) => curseFirst(state, b) - curseFirst(state, a))[0];
  }
  return moves.find((move) => move.type === "cross")
    || moves.find((move) => move.type === "move")
    || { type: "end" };
}

export function playAiTurn(state, rng = Math.random) {
  let guard = 10;
  while (guard-- > 0) {
    if (state.phase === "over" || state.winner || state.haunt.pause) return;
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
