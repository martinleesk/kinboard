import { TABLE_CARDS, applyStory, assignHarm, continueHaunt, dismissRoll, endTurn, legalMoves, perform, playCard, throwRoll } from "./table.js";

/**
 * A computer seat clears its own settled 「繼續」 during its turn.
 * An endsTurn reveal still ends that turn. A curse or event that does not
 * end the turn leaves the same seat, the same clock, and the remaining steps.
 */
export function dismissOwnContinue(state) {
  const roll = state?.roll;
  if (!roll || roll.status !== "settled") return { ok: false, reason: "而家沒有繼續。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  const seat = state.seats?.[state.active];
  if (!seat || seat.control !== "ai") return { ok: false, reason: "這一席不是電腦。" };
  if (roll.seatId && roll.seatId !== seat.id) return { ok: false, reason: "繼續留在出牌嗰席。" };
  return dismissRoll(state);
}

function goalStep(state, seat, moves) {
  const goal = state.goal;
  const spot = !state.storyActive || !goal
    ? null
    : state.storyId === "titan"
      ? (seat.traitor ? goal.heaven : goal.titan)
      : state.storyId === "underworld"
        ? (seat.id === goal.rescueeId ? (seat.realm === "hell" ? goal.exit : { realm: "hell", x: 0, y: 1 }) : goal.exit)
        : state.storyId === "fleece"
          ? (goal.fleece.bearerId === seat.id ? goal.fleece.ship : goal.fleece)
          : state.storyId === "odyssey"
            ? (goal.choice === "strait" && goal.passedStrait ? goal.home : (goal.choice === "beacon" ? goal.beacon : goal.strait))
            : goal.troyGate || goal.monster || null;
  if (!spot) return moves.find((move) => move.type === "develop") || moves.find((move) => move.type === "move" || move.type === "cross") || null;
  const steps = moves.filter((move) => move.type === "move" || move.type === "cross" || move.type === "develop");
  let best = null;
  let bestScore = Math.abs(seat.x - spot.x) + Math.abs(seat.y - spot.y) + (seat.realm === spot.realm ? 0 : 3);
  for (const move of steps) {
    const realm = move.realm || seat.realm;
    const score = Math.abs(move.x - spot.x) + Math.abs(move.y - spot.y) + (realm === spot.realm ? 0 : 3);
    if (score < bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
}

export function pickAction(state, seat) {
  const moves = legalMoves(state, seat);
  const storyMove = moves.find((move) => move.type === "ignite" || move.type === "defeat-monster" || move.type === "take-fleece" || move.type === "return-fleece" || move.type === "seal-titan" || move.type === "tide");
  if (storyMove) return storyMove;
  const gorgon = moves.find((move) => move.type === "gorgon");
  if (gorgon) return gorgon;
  if (state.storyActive) {
    const attack = moves.find((move) => move.type === "attack" || move.type === "attack-foe" || move.type === "demon-attack");
    if (attack) return attack;
    const aimed = goalStep(state, seat, moves);
    if (aimed) return aimed;
  }
  const develop = moves.find((move) => move.type === "develop");
  if (develop && !state.storyActive) return develop;
  const walk = moves.find((move) => move.type === "move" || move.type === "cross" || move.type === "demon-move");
  if (walk) return walk;
  if (develop) return develop;
  return { type: "end" };
}

export function playAiTurn(state, rng = Math.random) {
  let guard = 16;
  while (guard-- > 0) {
    if (state.phase === "over" || state.winner) return;
    if (state.haunt?.pause) {
      continueHaunt(state);
      continue;
    }
    if (state.pendingHarm) {
      const loser = state.seats.find((seat) => seat.id === state.pendingHarm.seatId)
        || state.foes?.find((foe) => foe.id === state.pendingHarm.seatId);
      if (!loser || loser.control === "human") return;
      const keys = ["might", "guard", "speed", "spirit", "mind"];
      const key = keys.filter((item) => loser.axes[item] > 1).sort((a, b) => loser.axes[b] - loser.axes[a])[0] || "guard";
      assignHarm(state, key);
      continue;
    }
    if (state.roll?.status === "settled") {
      const endsTurn = Boolean(state.roll.endsTurn);
      const cleared = dismissOwnContinue(state);
      if (cleared.ok) {
        if (endsTurn) return;
        continue;
      }
      if (endsTurn) return;
    }
    if (state.roll?.status === "armed") {
      throwRoll(state, rng);
      continue;
    }
    if (state.phase === "story") {
      const storyId = state.pendingStory;
      const choice = storyId === "odyssey" ? "beacon" : null;
      if (choice) applyStory(state, choice);
      else return;
      continue;
    }
    const seat = state.seats[state.active];
    if (!seat || seat.control !== "ai" || seat.defeated) return;
    if (!state.storyActive && state.omen < 6) {
      const curse = (seat.hand || []).find((id) => TABLE_CARDS[id]?.kind === "curse");
      if (curse) {
        playCard(state, curse, rng);
        continue;
      }
    }
    if (state.phase !== "act") return;
    const action = pickAction(state, seat);
    if (!action || action.type === "end") {
      endTurn(state);
      return;
    }
    const result = perform(state, action, rng);
    if (!result?.ok) {
      endTurn(state);
      return;
    }
    if ((result.type === "attack" || result.type === "attack-foe" || result.type === "demon-attack") && state.pendingHarm) return;
    if (result.type === "develop" || result.ended || result.stopped) {
      if (state.roll?.endsTurn) dismissRoll(state);
      return;
    }
  }
}
