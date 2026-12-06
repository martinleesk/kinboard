/**
 * Kinboard Duel — Smart AI Opponent for Streamlined Hearthstone Rules (Phase A).
 * Pure logic (zero DOM dependencies).
 * Plays minions on mana curve, picks smart On-Play skill targets, respects Taunt,
 * and prioritizes lethal blows & favorable trades.
 */

import { DUEL_CARDS } from "./duel-cards.js";
import {
  MAX_BOARD,
  attackWithMinion,
  cardNeedsTarget,
  endTurn,
  otherSide,
  playCard,
  validAttackTargets,
  validTargetList,
} from "./duel-engine.js";

function chooseSkillTarget(state, sideKey, def) {
  const need = cardNeedsTarget(state, sideKey, def.id);
  if (!need) return null;
  const targets = validTargetList(state, sideKey, need);
  if (!targets.length) return null;
  const oppKey = otherSide(sideKey);
  const opp = state[oppKey];
  const fx = def.onPlay || {};

  if (fx.damage) {
    // Check direct lethal on enemy hero first
    const heroT = targets.find((t) => t.type === "hero");
    if (heroT && opp.hp <= fx.damage) return heroT;

    // Kill the highest-attack minion we can finish off cleanly
    const killables = targets
      .filter((t) => t.type === "minion")
      .map((t) => ({ t, m: opp.board.find((x) => x.uid === t.uid) }))
      .filter(({ m }) => m && m.hp <= fx.damage)
      .sort((a, b) => (b.m.atk + (b.m.taunt ? 2 : 0)) - (a.m.atk + (a.m.taunt ? 2 : 0)));
    if (killables.length) return killables[0].t;

    // Otherwise chip the biggest threat minion, or go face
    const bigMinion = targets
      .filter((t) => t.type === "minion")
      .map((t) => ({ t, m: opp.board.find((x) => x.uid === t.uid) }))
      .filter(({ m }) => m)
      .sort((a, b) => b.m.atk - a.m.atk)[0];
    return bigMinion ? bigMinion.t : heroT || targets[0];
  }

  if (fx.setAttackTo != null) {
    // Weaken the highest-attack enemy minion
    const strongest = targets
      .filter((t) => t.type === "minion")
      .map((t) => ({ t, m: opp.board.find((x) => x.uid === t.uid) }))
      .filter(({ m }) => m)
      .sort((a, b) => b.m.atk - a.m.atk)[0];
    return strongest ? strongest.t : targets[0];
  }

  return targets[0];
}

function pickCardToPlay(state, sideKey) {
  const side = state[sideKey];
  const opp = state[otherSide(sideKey)];
  let best = null;

  side.hand.forEach((entry, index) => {
    const def = DUEL_CARDS[entry.cardId];
    if (!def) return;
    if (def.type === "minion" && side.board.length >= MAX_BOARD) return;

    // Smart Coin usage: use coin only if it lets us play a card costing mana + 1 right now
    if (def.type === "coin") {
      const unlocksHigher = side.hand.some((other) => {
        const od = DUEL_CARDS[other.cardId];
        return od && od.type === "minion" && od.cost === side.mana + 1 && side.board.length < MAX_BOARD;
      });
      if (!unlocksHigher) return;
      const score = 100;
      if (!best || score > best.score) best = { index, target: null, score };
      return;
    }

    if (def.cost > side.mana) return;
    const target = chooseSkillTarget(state, sideKey, def);

    // Value high-cost curve plays, Taunt when low HP, AoE when opponent has wide board, and Deep-Sea synergies
    let score = def.cost * 10 + def.atk * 2 + def.hp * 1.5;
    if (def.taunt && side.hp <= 16) score += 8;
    if (def.onPlay?.aoeEnemyMinions && opp.board.length >= 2) score += opp.board.length * 6;
    if (def.onPlay?.aoeEnemyAll && opp.board.length >= 1) score += opp.board.length * 7;
    if (def.onPlay?.healHero && side.hp <= 22) score += def.onPlay.healHero * 2;
    if (def.onPlay?.damageEnemyHero && opp.hp <= def.onPlay.damageEnemyHero) score += 80;
    if (def.onPlay?.summonTokenCount?.count && side.board.length + 1 < MAX_BOARD) {
      score += Math.min(def.onPlay.summonTokenCount.count, MAX_BOARD - side.board.length - 1) * 6;
    }
    if (Array.isArray(def.onPlay?.ifAllyBuffSelf) && side.board.length >= 1) {
      score += ((def.onPlay.ifAllyBuffSelf[0] || 0) + (def.onPlay.ifAllyBuffSelf[1] || 0)) * 3;
    }

    if (!best || score > best.score) best = { index, target, score };
  });

  return best;
}

function pickAttackAction(state, sideKey) {
  const side = state[sideKey];
  const oppKey = otherSide(sideKey);
  const opp = state[oppKey];
  const ready = side.board.filter((m) => !m.summoningSick && !m.attacked && m.atk > 0);
  if (!ready.length) return null;

  const valid = validAttackTargets(state, sideKey);
  const heroTarget = valid.find((v) => v.type === "hero");

  // 1. Check total board lethal on enemy hero
  if (heroTarget) {
    const totalPower = ready.reduce((sum, m) => sum + m.atk, 0);
    if (totalPower >= opp.hp) {
      return { attackerUid: ready[0].uid, target: heroTarget };
    }
  }

  // 2. Evaluate best attack for first ready minion
  const attacker = ready[0];
  const minionTargets = valid
    .filter((v) => v.type === "minion")
    .map((v) => ({ target: v, enemy: opp.board.find((m) => m.uid === v.uid) }))
    .filter(({ enemy }) => enemy);

  // Must clear Taunt first if present
  if (!heroTarget && minionTargets.length) {
    const kill = minionTargets
      .filter(({ enemy }) => enemy.hp <= attacker.atk)
      .sort((a, b) => b.enemy.atk - a.enemy.atk)[0];
    return { attackerUid: attacker.uid, target: (kill || minionTargets[0]).target };
  }

  // Look for clean favorable value trade (kill enemy and survive, or kill higher-attack threat)
  const cleanKill = minionTargets
    .filter(({ enemy }) => enemy.hp <= attacker.atk && enemy.atk < attacker.hp)
    .sort((a, b) => b.enemy.atk - a.enemy.atk)[0];
  if (cleanKill) return { attackerUid: attacker.uid, target: cleanKill.target };

  const tradeUp = minionTargets
    .filter(({ enemy }) => enemy.hp <= attacker.atk && enemy.atk >= attacker.atk + 1)
    .sort((a, b) => b.enemy.atk - a.enemy.atk)[0];
  if (tradeUp) return { attackerUid: attacker.uid, target: tradeUp.target };

  // Otherwise strike enemy hero
  return { attackerUid: attacker.uid, target: heroTarget || valid[0] };
}

/**
 * Performs ONE single AI action so the UI can animate step-by-step.
 * Returns { done: boolean, action: string }.
 */
export function stepDuelAi(state, sideKey = "enemy") {
  if (state.winner || state.phase !== "play" || state.active !== sideKey) {
    return { done: true, action: "idle" };
  }

  const cardMove = pickCardToPlay(state, sideKey);
  if (cardMove) {
    const res = playCard(state, sideKey, cardMove.index, cardMove.target);
    if (res.ok) return { done: Boolean(state.winner), action: "play-card" };
  }

  const atkMove = pickAttackAction(state, sideKey);
  if (atkMove) {
    const res = attackWithMinion(state, sideKey, atkMove.attackerUid, atkMove.target);
    if (res.ok) return { done: Boolean(state.winner), action: "attack" };
  }

  endTurn(state);
  return { done: true, action: "end-turn" };
}

export function playFullAiTurn(state, sideKey = "enemy", maxSteps = 24) {
  let steps = 0;
  while (!state.winner && state.active === sideKey && steps < maxSteps) {
    const res = stepDuelAi(state, sideKey);
    steps += 1;
    if (res.done || res.action === "end-turn") break;
  }
  return steps;
}
