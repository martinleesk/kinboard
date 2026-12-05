/**
 * Kinboard Duel — Hearthstone-style Smart AI Opponent.
 * Pure JS decision engine: plays on curve, trades into Taunts & threats,
 * casts removal spells, uses Evolve on Turn 4+, and pushes lethal!
 */
import { DUEL_CARDS } from "./duel-cards.js";
import {
  MAX_BOARD,
  attackWithHero,
  attackWithMinion,
  canEvolve,
  cardNeedsTarget,
  endDuelTurn,
  evolveMinion,
  otherSide,
  playDuelCard,
  useDuelHeroPower,
  validAttackTargets,
  validTargetList,
} from "./duel-engine.js";

function bestSpellOrBattlecryTarget(state, sideKey, card, rule) {
  const targets = validTargetList(state, sideKey, rule);
  if (!targets.length) return null;
  const oppKey = otherSide(sideKey);

  if (rule === "friendly-minion") {
    return targets
      .map((t) => ({ t, m: state[sideKey].board.find((x) => x.uid === t.uid) }))
      .sort((a, b) => (b.m.atk + b.m.hp) - (a.m.atk + a.m.hp))[0]?.t || null;
  }

  const dmg = card.effect?.damage || card.battlecry?.damage || 0;
  // Check hero lethal first!
  const heroTarget = targets.find((t) => t.type === "hero");
  if (heroTarget && dmg >= state[oppKey].hp) return heroTarget;

  // Prefer killing an enemy minion cleanly (especially Taunt or high attack).
  const minionTargets = targets
    .filter((t) => t.type === "minion")
    .map((t) => ({ t, m: state[oppKey].board.find((x) => x.uid === t.uid) }))
    .filter((x) => x.m);
  if (minionTargets.length) {
    minionTargets.sort((a, b) => {
      const killA = !a.m.divineShield && a.m.hp <= dmg ? 10 : 0;
      const killB = !b.m.divineShield && b.m.hp <= dmg ? 10 : 0;
      const scoreA = killA + (a.m.taunt ? 4 : 0) + a.m.atk * 1.5;
      const scoreB = killB + (b.m.taunt ? 4 : 0) + b.m.atk * 1.5;
      return scoreB - scoreA;
    });
    return minionTargets[0].t;
  }
  return heroTarget || targets[0];
}

function chooseAttackTarget(state, sideKey, attackerAtk, validTargets) {
  const oppKey = otherSide(sideKey);
  const heroTarget = validTargets.find((t) => t.type === "hero");
  if (heroTarget && attackerAtk >= state[oppKey].hp) return heroTarget;

  const minions = validTargets
    .filter((t) => t.type === "minion")
    .map((t) => ({ t, m: state[oppKey].board.find((x) => x.uid === t.uid) }))
    .filter((x) => x.m);

  // If forced to hit Taunt or if a favorable kill exists, trade!
  if (minions.length) {
    const mustTaunt = !heroTarget;
    minions.sort((a, b) => {
      const killA = !a.m.divineShield && a.m.hp <= attackerAtk ? 8 : 0;
      const killB = !b.m.divineShield && b.m.hp <= attackerAtk ? 8 : 0;
      return (killB + b.m.atk * 2) - (killA + a.m.atk * 2);
    });
    const top = minions[0];
    if (mustTaunt || (!top.m.divineShield && top.m.hp <= attackerAtk && top.m.atk >= 2) || top.m.atk >= 4) {
      return top.t;
    }
  }
  return heroTarget || validTargets[0] || null;
}

/**
 * Execute ONE AI action and return what happened so the UI can animate step by step.
 * Returns `{ done: true }` when AI ends its turn.
 */
export function stepDuelAi(state, sideKey = "enemy") {
  if (state.winner || state.phase !== "play" || state.active !== sideKey) {
    return { done: true };
  }
  const side = state[sideKey];
  const oppKey = otherSide(sideKey);

  // 1. Play Coin if it unlocks a card in hand!
  const coinIdx = side.hand.findIndex((c) => c.cardId === "oracle-coin");
  if (coinIdx >= 0 && side.mana < 10) {
    const unlocks = side.hand.some((c, i) => i !== coinIdx && DUEL_CARDS[c.cardId]?.cost === side.mana + 1);
    if (unlocks) {
      playDuelCard(state, sideKey, coinIdx);
      return { done: false, action: "card", cardId: "oracle-coin" };
    }
  }

  // 2. Play best affordable card (prefer highest cost minion/aura/weapon/removal).
  const playable = side.hand
    .map((entry, idx) => ({ idx, card: DUEL_CARDS[entry.cardId] }))
    .filter(({ card }) => {
      if (!card || card.id === "oracle-coin" || card.cost > side.mana) return false;
      if (card.type === "minion" && side.board.length >= MAX_BOARD) return false;
      if (card.type === "weapon" && side.weapon && side.weapon.atk >= card.atk) return false;
      if (card.type === "aura" && side.aura?.id === card.auraId) return false;
      if (card.effect?.aoeEnemyMinions && state[oppKey].board.length < 2) return false;
      const needed = cardNeedsTarget(state, sideKey, card.id);
      if (needed && validTargetList(state, sideKey, needed).length === 0) return false;
      return true;
    })
    .sort((a, b) => {
      const prio = (c) => c.cost * 10 + (c.type === "minion" ? 4 : c.type === "aura" ? 3 : 2);
      return prio(b.card) - prio(a.card);
    });

  if (playable.length) {
    const pick = playable[0];
    const needed = cardNeedsTarget(state, sideKey, pick.card.id);
    const target = needed ? bestSpellOrBattlecryTarget(state, sideKey, pick.card, needed) : null;
    const res = playDuelCard(state, sideKey, pick.idx, target);
    if (res.ok) return { done: false, action: "card", cardId: pick.card.id, target };
  }

  // 3. Evolve a minion on Turn 4+ if opponent has a threat or we can push lethal!
  if (canEvolve(state, sideKey)) {
    const candidate = side.board
      .filter((m) => !m.evolved && !m.attacked)
      .sort((a, b) => (b.summoningSick ? 1 : 0) - (a.summoningSick ? 1 : 0) || b.atk - a.atk)[0];
    if (candidate && (state[oppKey].board.length > 0 || state[oppKey].hp <= 12)) {
      const res = evolveMinion(state, sideKey, candidate.uid);
      if (res.ok) return { done: false, action: "evolve", minionUid: candidate.uid };
    }
  }

  // 4. Attack with ready minions.
  const readyMinion = side.board.find((m) => !m.summoningSick && !m.attacked && m.atk > 0 && validAttackTargets(state, sideKey, m).length > 0);
  if (readyMinion) {
    const targets = validAttackTargets(state, sideKey, readyMinion);
    const target = chooseAttackTarget(state, sideKey, readyMinion.atk, targets);
    if (target) {
      const res = attackWithMinion(state, sideKey, readyMinion.uid, target);
      if (res.ok) return { done: false, action: "minion-attack", attackerUid: readyMinion.uid, target };
    }
  }

  // 5. Attack with equipped hero weapon.
  if (side.weapon && !side.heroAttacked) {
    const targets = validAttackTargets(state, sideKey, { rushOnly: false });
    const target = chooseAttackTarget(state, sideKey, side.weapon.atk, targets);
    if (target) {
      const res = attackWithHero(state, sideKey, target);
      if (res.ok) return { done: false, action: "hero-attack", target };
    }
  }

  // 6. Use Hero Power if enough mana remains.
  if (!side.powerUsed && side.mana >= side.powerCost) {
    let target = null;
    if (side.leaderId === "athena" && side.board.length > 0) {
      target = { side: sideKey, type: "minion", uid: side.board[0].uid };
    } else if (side.leaderId === "hades" || side.leaderId === "zeus") {
      const valid = validTargetList(state, sideKey, "enemy-any");
      const dmg = side.leaderId === "zeus" ? 2 : 1;
      const killable = valid.find((t) => t.type === "minion" && !state[oppKey].board.find((m) => m.uid === t.uid)?.divineShield && (state[oppKey].board.find((m) => m.uid === t.uid)?.hp || 99) <= dmg);
      target = killable || valid.find((t) => t.type === "hero") || valid[0];
    }
    const res = useDuelHeroPower(state, sideKey, target);
    if (res.ok) return { done: false, action: "hero-power", target };
  }

  // 7. End turn!
  endDuelTurn(state);
  return { done: true, action: "end-turn" };
}

export function playFullAiTurn(state, sideKey = "enemy") {
  let guard = 24;
  const steps = [];
  while (guard-- > 0 && !state.winner && state.active === sideKey) {
    const step = stepDuelAi(state, sideKey);
    steps.push(step);
    if (step.done) break;
  }
  return steps;
}
