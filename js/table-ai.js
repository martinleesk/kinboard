import {
  applyStory,
  assignHarm,
  castAiCouncilVotes,
  dismissRoll,
  endTurn,
  legalMoves,
  perform,
  playCard,
  submitAiTrialCards,
  telegraphedWarnings,
  throwRoll,
} from "./table.js";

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
    const dangerPenalty = state.tacticalCombat && telegraphedWarnings(state, realm, move.x, move.y).length ? 2 : 0;
    const score = Math.abs(move.x - spot.x) + Math.abs(move.y - spot.y) + (realm === spot.realm ? 0 : 3) + dangerPenalty;
    if (score < bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
}

/** A chest draw needs a card in the match deck or the discard. Both empty means every card is already in a hand. */
function chestDrawable(state) {
  return (state?.deck?.length || 0) > 0 || (state?.discard?.length || 0) > 0;
}

function pickTacticalCard(state, seat) {
  if (!state.tacticalCombat || !seat.hand?.length || seat.aiPlayedCard) return null;
  const boss = state.boss && !state.boss.defeated ? state.boss : null;
  const inDanger = telegraphedWarnings(state, seat.realm, seat.x, seat.y).length > 0;
  // Priority 1: Interrupt a charging Boss ultimate!
  if (boss?.intent?.interruptible) {
    if (seat.hand.includes("athena-feint")) return "athena-feint";
    if (seat.hand.includes("shockwave")) return "shockwave";
  }
  // Priority 2: Shield up when standing in a telegraphed danger zone.
  if (inDanger && (seat.shield || 0) < 2) {
    if (seat.hand.includes("aegis-guard")) return "aegis-guard";
    if (seat.hand.includes("fate-parry")) return "fate-parry";
    if (seat.hand.includes("ambrosia")) return "ambrosia";
  }
  // Priority 3: Execute a stunned Boss or play offensive combo!
  if (boss?.stunned && seat.hand.includes("double-edge")) return "double-edge";
  if (boss && !seat.traitor) {
    for (const id of ["war-cry", "sun-arrow", "charge-strike", "styx-chain"]) {
      if (seat.hand.includes(id)) return id;
    }
  }
  return null;
}

export function pickAction(state, seat) {
  const moves = legalMoves(state, seat);
  if (state.hiddenRoles && seat.traitor && !seat.revealedTraitor && seat.exiled) {
    const reveal = moves.find((move) => move.type === "reveal-traitor");
    if (reveal) return reveal;
  }
  const cardId = pickTacticalCard(state, seat);
  if (cardId) return { type: "play-card", cardId };
  const storyMove = moves.find((move) => move.type === "ignite" || move.type === "defeat-monster" || move.type === "take-fleece" || move.type === "return-fleece" || move.type === "seal-titan" || move.type === "tide");
  if (storyMove) return storyMove;
  const gorgon = moves.find((move) => move.type === "gorgon");
  if (gorgon) return gorgon;
  const chest = moves.find((move) => move.type === "open-chest");
  // Opening is still preferred when a card can be drawn. An empty deck and
  // discard fails inside openChest, and the caller then ends the turn, so
  // a computer must walk or take another legal action instead.
  if (chest && chestDrawable(state)) return chest;
  if (state.storyActive) {
    const bossAttack = !seat.traitor ? moves.find((move) => move.type === "attack-boss") : null;
    if (bossAttack) return bossAttack;
    const attack = moves.find((move) => {
      if (move.type === "attack-foe" || move.type === "demon-attack") return true;
      if (move.type !== "attack") return false;
      if (!state.hiddenRoles) return true;
      const target = state.seats.find((item) => item.id === move.targetId);
      if (!target) return false;
      if (seat.traitor) return !target.traitor && Boolean(seat.revealedTraitor);
      return Boolean(target.revealedTraitor);
    });
    if (attack) return attack;
    const aimed = goalStep(state, seat, moves);
    if (aimed) return aimed;
  }
  const walk = moves.find((move) => move.type === "move" || move.type === "cross" || move.type === "demon-move");
  if (walk) return walk;
  return { type: "end" };
}

export function playAiTurn(state, rng = Math.random) {
  let guard = 16;
  while (guard-- > 0) {
    if (state.phase === "over" || state.winner) return;
    if (state.trial?.status === "collect") {
      submitAiTrialCards(state, rng);
      if (state.trial) return;
    }
    if (state.council?.status === "voting") {
      castAiCouncilVotes(state);
      if (state.council) return;
    }
    if (state.trial || state.council) return;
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
    if (state.phase !== "act") return;
    const action = pickAction(state, seat);
    if (!action || action.type === "end") {
      seat.aiPlayedCard = false;
      endTurn(state);
      return;
    }
    if (action.type === "play-card") {
      seat.aiPlayedCard = true;
      playCard(state, action.cardId, rng);
      continue;
    }
    const result = perform(state, action, rng);
    if (!result?.ok) {
      seat.aiPlayedCard = false;
      endTurn(state);
      return;
    }
    if ((result.type === "attack" || result.type === "attack-foe" || result.type === "demon-attack") && state.pendingHarm) return;
    if (result.type === "open-chest") continue;
    if (result.type === "develop" || result.ended || result.stopped) {
      if (state.roll?.endsTurn) dismissRoll(state);
      return;
    }
  }
}
