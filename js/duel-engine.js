/**
 * Kinboard Duel — Streamlined Hearthstone-style 1v1 CCG Pure State Machine (Phase A).
 * Zero DOM dependencies so every mechanic is deterministic and unit-tested via `node --test`.
 *
 * Core Loop:
 * - 30 HP Leaders, Mana 1 -> 10, 5-slot minion lanes, 20-card decks, Mulligan.
 * - Board clashes are pure Attack (力量) vs. Health (血量) with Taunt (守護) as the only board keyword.
 * - Every placed card fires its one-time On-Play Special Skill (入場技).
 * - Tracks rich match events & MVP card statistics for cinematic Winner Showcase.
 */

import { DUEL_CARDS, DUEL_LEADERS } from "./duel-cards.js";

export const MAX_BOARD = 5;
export const MAX_HAND = 8;
export const MAX_MANA = 10;

let nextUid = 1;
function uid(prefix = "u") {
  nextUid += 1;
  return `${prefix}-${nextUid}`;
}

export function createRng(seed = 1337) {
  let s = (Number(seed) || 1337) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function otherSide(sideKey) {
  return sideKey === "player" ? "enemy" : "player";
}

function createSide(leaderId, rng, customDeck = null) {
  const leader = DUEL_LEADERS[leaderId] || DUEL_LEADERS.athena;
  const deckIds = Array.isArray(customDeck) && customDeck.length ? customDeck : leader.deck;
  return {
    leaderId: leader.id,
    name: leader.name,
    title: leader.title,
    deckTitle: leader.deckTitle,
    faction: leader.faction,
    factionName: leader.factionName,
    theme: leader.theme,
    art: leader.art,
    accent: leader.accent,
    hp: leader.hp,
    maxHp: leader.hp,
    mana: 0,
    maxMana: 0,
    deck: shuffle(deckIds, rng),
    hand: [],
    board: [],
    graveyard: [],
    fatigue: 0,
    stats: {
      damageDealt: 0,
      cardsPlayed: 0,
      skillsTriggered: 0,
      minionsSlain: 0,
      cardImpact: {},
    },
  };
}

function addLog(state, text, meta = {}) {
  state.log.push({ id: uid("log"), turn: state.turn, text, ...meta });
  if (state.log.length > 48) state.log.shift();
}

function pushEvent(state, evt) {
  state.events.push({ id: uid("ev"), ...evt });
  if (state.events.length > 60) state.events.shift();
}

export function drainEvents(state) {
  const out = state.events.slice();
  state.events.length = 0;
  return out;
}

function recordCardImpact(side, cardId, points) {
  if (!cardId || !points) return;
  side.stats.cardImpact[cardId] = (side.stats.cardImpact[cardId] || 0) + points;
}

function makeMinionInstance(cardId) {
  const def = DUEL_CARDS[cardId];
  return {
    uid: uid("m"),
    cardId: def.id,
    name: def.name,
    art: def.art,
    faction: def.faction,
    cost: def.cost,
    atk: def.atk,
    baseAtk: def.atk,
    hp: def.hp,
    maxHp: def.hp,
    taunt: Boolean(def.taunt),
    legendary: Boolean(def.legendary),
    skillName: def.skillName || "",
    skillText: def.skillText || "",
    summoningSick: true,
    attacked: false,
  };
}

export function drawCards(state, sideKey, count = 1) {
  const side = state[sideKey];
  const drawn = [];
  for (let i = 0; i < count; i += 1) {
    if (!side.deck.length) {
      side.fatigue += 1;
      side.hp = Math.max(0, side.hp - side.fatigue);
      addLog(state, `${side.name} 牌庫已空，承受 ${side.fatigue} 點疲勞傷害！`, { kind: "fatigue", side: sideKey });
      pushEvent(state, { kind: "damage", side: sideKey, targetType: "hero", amount: side.fatigue });
      checkWinner(state, null);
      if (state.winner) break;
      continue;
    }
    const cardId = side.deck.pop();
    if (side.hand.length >= MAX_HAND) {
      side.graveyard.push(cardId);
      addLog(state, `${side.name} 手牌已滿，「${DUEL_CARDS[cardId]?.name || cardId}」化為灰燼。`, { kind: "burn", side: sideKey });
      continue;
    }
    const entry = { uid: uid("h"), cardId };
    side.hand.push(entry);
    drawn.push(entry);
  }
  return drawn;
}

export function checkWinner(state, sourceCardId = null) {
  if (state.winner) return state.winner;
  if (state.enemy.hp <= 0 && state.player.hp <= 0) {
    state.winner = "draw";
  } else if (state.enemy.hp <= 0) {
    state.winner = "player";
    state.lethalCardId = sourceCardId || state.lethalCardId;
  } else if (state.player.hp <= 0) {
    state.winner = "enemy";
    state.lethalCardId = sourceCardId || state.lethalCardId;
  }
  if (state.winner) {
    state.phase = "gameover";
    const winName = state.winner === "player" ? state.player.name : state.winner === "enemy" ? state.enemy.name : "雙方同歸於盡";
    addLog(state, state.winner === "draw" ? "平手！雙神同隕於神殿。" : `勝負已分！${winName} 贏得神域之戰！`, { kind: "victory" });
    pushEvent(state, { kind: "victory", winner: state.winner, lethalCardId: state.lethalCardId });
  }
  return state.winner;
}

export function createDuelState({
  playerLeader = "athena",
  enemyLeader = "hades",
  seed = Date.now(),
  playerDeck = null,
  enemyDeck = null,
} = {}) {
  const rng = createRng(seed);
  const state = {
    seed,
    rng,
    turn: 0,
    active: "player",
    phase: "mulligan",
    winner: null,
    lethalCardId: null,
    player: createSide(playerLeader, rng, playerDeck),
    enemy: createSide(enemyLeader, rng, enemyDeck),
    log: [],
    events: [],
    history: [],
    mulliganMarks: [],
  };

  // Opening hands: Player 1 draws 3; Player 2 draws 4 + 0-cost Oracle Coin
  drawCards(state, "player", 3);
  drawCards(state, "enemy", 4);
  state.enemy.hand.push({ uid: uid("h"), cardId: "oracle-coin" });

  // Enemy AI auto-mulligans cards costing >= 4
  const keepEnemy = [];
  const swapEnemy = [];
  for (const entry of state.enemy.hand) {
    const def = DUEL_CARDS[entry.cardId];
    if (entry.cardId !== "oracle-coin" && def && def.cost >= 4) {
      swapEnemy.push(entry.cardId);
    } else {
      keepEnemy.push(entry);
    }
  }
  if (swapEnemy.length) {
    state.enemy.hand = keepEnemy;
    state.enemy.deck.push(...swapEnemy);
    state.enemy.deck = shuffle(state.enemy.deck, rng);
    drawCards(state, "enemy", swapEnemy.length);
  }

  addLog(state, `${state.player.name} 與 ${state.enemy.name} 踏入神殿對戰桌，請檢視起手牌。`, { kind: "intro" });
  return state;
}

export function toggleMulliganMark(state, handIndex) {
  if (state.phase !== "mulligan") return state;
  if (handIndex < 0 || handIndex >= state.player.hand.length) return state;
  const idx = state.mulliganMarks.indexOf(handIndex);
  if (idx >= 0) state.mulliganMarks.splice(idx, 1);
  else state.mulliganMarks.push(handIndex);
  return state;
}

export function confirmMulligan(state, swapIndices = null) {
  if (state.phase !== "mulligan") return state;
  const marks = new Set(Array.isArray(swapIndices) ? swapIndices : state.mulliganMarks);
  const kept = [];
  const returned = [];
  state.player.hand.forEach((entry, i) => {
    if (marks.has(i)) returned.push(entry.cardId);
    else kept.push(entry);
  });
  if (returned.length) {
    state.player.hand = kept;
    state.player.deck.push(...returned);
    state.player.deck = shuffle(state.player.deck, state.rng);
    drawCards(state, "player", returned.length);
    addLog(state, `${state.player.name} 更換了 ${returned.length} 張起手牌。`, { kind: "mulligan" });
  }
  state.mulliganMarks = [];
  state.phase = "play";
  startTurn(state, "player");
  return state;
}

export function startTurn(state, sideKey) {
  if (state.winner) return state;
  state.active = sideKey;
  if (sideKey === "player") state.turn += 1;
  const side = state[sideKey];
  side.maxMana = Math.min(MAX_MANA, side.maxMana + 1);
  side.mana = side.maxMana;
  for (const m of side.board) {
    m.summoningSick = false;
    m.attacked = false;
  }
  drawCards(state, sideKey, 1);
  if (!state.winner) {
    addLog(state, `第 ${state.turn} 回合：輪到 ${side.name}（神力 ${side.mana}/${side.maxMana}）。`, {
      kind: "turn",
      side: sideKey,
    });
    pushEvent(state, { kind: "turn", side: sideKey, turn: state.turn });
  }
  return state;
}

export function cardNeedsTarget(state, sideKey, cardId) {
  const def = DUEL_CARDS[cardId];
  const need = def?.onPlay?.target || "none";
  if (need === "none") return null;
  // If a targeted skill has no valid target (e.g., enemy board empty for enemy-minion skill),
  // Hearthstone rule: minion can still be played without triggering the targeted skill!
  const list = validTargetList(state, sideKey, need);
  return list.length > 0 ? need : null;
}

export function validTargetList(state, sideKey, targetRule) {
  const oppKey = otherSide(sideKey);
  const opp = state[oppKey];
  const self = state[sideKey];
  if (targetRule === "enemy-any") {
    return [
      { side: oppKey, type: "hero" },
      ...opp.board.map((m) => ({ side: oppKey, type: "minion", uid: m.uid })),
    ];
  }
  if (targetRule === "enemy-minion") {
    return opp.board.map((m) => ({ side: oppKey, type: "minion", uid: m.uid }));
  }
  if (targetRule === "friendly-minion") {
    return self.board.map((m) => ({ side: sideKey, type: "minion", uid: m.uid }));
  }
  return [];
}

export function validAttackTargets(state, sideKey) {
  const oppKey = otherSide(sideKey);
  const opp = state[oppKey];
  const taunts = opp.board.filter((m) => m.taunt);
  if (taunts.length) {
    return taunts.map((m) => ({ side: oppKey, type: "minion", uid: m.uid }));
  }
  return [
    { side: oppKey, type: "hero" },
    ...opp.board.map((m) => ({ side: oppKey, type: "minion", uid: m.uid })),
  ];
}

function dealDamageToMinion(state, ownerKey, minion, amount, attackerSideKey = null, sourceCardId = null) {
  if (amount <= 0 || minion.hp <= 0) return 0;
  minion.hp -= amount;
  pushEvent(state, { kind: "damage", side: ownerKey, targetType: "minion", uid: minion.uid, amount });
  if (attackerSideKey) {
    state[attackerSideKey].stats.damageDealt += amount;
    recordCardImpact(state[attackerSideKey], sourceCardId, amount);
  }
  return amount;
}

function dealDamageToHero(state, targetSideKey, amount, attackerSideKey = null, sourceCardId = null) {
  if (amount <= 0) return 0;
  const target = state[targetSideKey];
  target.hp = Math.max(0, target.hp - amount);
  pushEvent(state, { kind: "damage", side: targetSideKey, targetType: "hero", amount });
  if (attackerSideKey) {
    state[attackerSideKey].stats.damageDealt += amount;
    recordCardImpact(state[attackerSideKey], sourceCardId, amount + (target.hp <= 0 ? 12 : 0));
  }
  checkWinner(state, sourceCardId);
  return amount;
}

function healHero(state, sideKey, amount, sourceCardId = null) {
  if (amount <= 0) return 0;
  const side = state[sideKey];
  const before = side.hp;
  side.hp = Math.min(side.maxHp, side.hp + amount);
  const healed = side.hp - before;
  if (healed > 0) {
    pushEvent(state, { kind: "heal", side: sideKey, targetType: "hero", amount: healed });
    recordCardImpact(side, sourceCardId, healed);
  }
  return healed;
}

function cleanupDeadMinions(state, creditSideKey = null) {
  for (const sideKey of ["player", "enemy"]) {
    const side = state[sideKey];
    const dead = side.board.filter((m) => m.hp <= 0);
    if (!dead.length) continue;
    side.board = side.board.filter((m) => m.hp > 0);
    for (const d of dead) {
      side.graveyard.push(d.cardId);
      pushEvent(state, { kind: "death", side: sideKey, uid: d.uid, cardId: d.cardId, name: d.name, faction: d.faction });
      addLog(state, `「${d.name}」陣亡。`, { kind: "death", side: sideKey, cardId: d.cardId });
      if (creditSideKey && creditSideKey !== sideKey) {
        state[creditSideKey].stats.minionsSlain += 1;
      }
    }
  }
}

function pushHistory(state, sideKey, cardId, summary) {
  state.history.push({ id: uid("his"), turn: state.turn, side: sideKey, cardId, summary });
  if (state.history.length > 10) state.history.shift();
}

function resolveOnPlaySkill(state, sideKey, def, summonedMinion, target) {
  const fx = def.onPlay;
  if (!fx) return false;
  const self = state[sideKey];
  const oppKey = otherSide(sideKey);
  const opp = state[oppKey];
  let triggered = false;

  if (fx.gainMana) {
    self.mana = Math.min(MAX_MANA, self.mana + fx.gainMana);
    triggered = true;
  }
  if (fx.draw) {
    drawCards(state, sideKey, fx.draw);
    recordCardImpact(self, def.id, fx.draw * 2);
    triggered = true;
  }
  if (fx.healHero) {
    healHero(state, sideKey, fx.healHero, def.id);
    triggered = true;
  }
  if (fx.damageEnemyHero) {
    dealDamageToHero(state, oppKey, fx.damageEnemyHero, sideKey, def.id);
    triggered = true;
  }
  if (fx.aoeEnemyMinions && opp.board.length) {
    for (const m of [...opp.board]) {
      dealDamageToMinion(state, oppKey, m, fx.aoeEnemyMinions, sideKey, def.id);
    }
    triggered = true;
  }
  if (fx.aoeEnemyAll) {
    for (const m of [...opp.board]) {
      dealDamageToMinion(state, oppKey, m, fx.aoeEnemyAll, sideKey, def.id);
    }
    dealDamageToHero(state, oppKey, fx.aoeEnemyAll, sideKey, def.id);
    triggered = true;
  }
  if (fx.buffRandomAlly) {
    const allies = self.board.filter((m) => !summonedMinion || m.uid !== summonedMinion.uid);
    if (allies.length) {
      const pick = allies[Math.floor(state.rng() * allies.length)];
      pick.atk += fx.buffRandomAlly[0];
      pick.hp += fx.buffRandomAlly[1];
      pick.maxHp += fx.buffRandomAlly[1];
      pushEvent(state, { kind: "buff", side: sideKey, uid: pick.uid, atk: fx.buffRandomAlly[0], hp: fx.buffRandomAlly[1] });
      recordCardImpact(self, def.id, fx.buffRandomAlly[0] + fx.buffRandomAlly[1]);
      triggered = true;
    }
  }
  if (fx.buffAllAllies) {
    const allies = self.board.filter((m) => !summonedMinion || m.uid !== summonedMinion.uid);
    for (const ally of allies) {
      ally.atk += fx.buffAllAllies[0];
      ally.hp += fx.buffAllAllies[1];
      ally.maxHp += fx.buffAllAllies[1];
      pushEvent(state, { kind: "buff", side: sideKey, uid: ally.uid, atk: fx.buffAllAllies[0], hp: fx.buffAllAllies[1] });
      recordCardImpact(self, def.id, fx.buffAllAllies[0] + fx.buffAllAllies[1]);
      triggered = true;
    }
  }
  if (fx.summonToken && self.board.length < MAX_BOARD) {
    const tok = makeMinionInstance(fx.summonToken);
    self.board.push(tok);
    pushEvent(state, { kind: "summon", side: sideKey, uid: tok.uid, cardId: tok.cardId });
    recordCardImpact(self, def.id, 3);
    triggered = true;
  }
  if (fx.summonTokenCount && self.board.length < MAX_BOARD) {
    const { id: tokId, count = 1 } = fx.summonTokenCount;
    for (let k = 0; k < count && self.board.length < MAX_BOARD; k += 1) {
      const tok = makeMinionInstance(tokId);
      self.board.push(tok);
      pushEvent(state, { kind: "summon", side: sideKey, uid: tok.uid, cardId: tok.cardId });
      recordCardImpact(self, def.id, 2);
      triggered = true;
    }
  }
  if (fx.ifAllyBuffSelf && summonedMinion) {
    const hasOtherAlly = self.board.some((m) => m.uid !== summonedMinion.uid);
    if (hasOtherAlly) {
      summonedMinion.atk += fx.ifAllyBuffSelf[0];
      summonedMinion.hp += fx.ifAllyBuffSelf[1];
      summonedMinion.maxHp += fx.ifAllyBuffSelf[1];
      pushEvent(state, {
        kind: "buff",
        side: sideKey,
        uid: summonedMinion.uid,
        atk: fx.ifAllyBuffSelf[0],
        hp: fx.ifAllyBuffSelf[1],
      });
      recordCardImpact(self, def.id, fx.ifAllyBuffSelf[0] + fx.ifAllyBuffSelf[1]);
      triggered = true;
    }
  }

  // Targeted skills
  if (target && fx.damage) {
    if (target.type === "hero") {
      dealDamageToHero(state, target.side, fx.damage, sideKey, def.id);
      triggered = true;
    } else if (target.type === "minion") {
      const m = state[target.side].board.find((x) => x.uid === target.uid);
      if (m) {
        dealDamageToMinion(state, target.side, m, fx.damage, sideKey, def.id);
        triggered = true;
      }
    }
  }
  if (target && fx.setAttackTo != null && target.type === "minion") {
    const m = state[target.side].board.find((x) => x.uid === target.uid);
    if (m) {
      const lost = Math.max(0, m.atk - fx.setAttackTo);
      m.atk = fx.setAttackTo;
      pushEvent(state, { kind: "debuff", side: target.side, uid: m.uid, newAtk: fx.setAttackTo });
      recordCardImpact(self, def.id, Math.max(2, lost));
      triggered = true;
    }
  }

  if (triggered && def.type === "minion") {
    self.stats.skillsTriggered += 1;
    pushEvent(state, {
      kind: "skill",
      side: sideKey,
      uid: summonedMinion?.uid,
      cardId: def.id,
      skillName: def.skillName,
    });
  }
  return triggered;
}

export function playCard(state, sideKey, handIndex, target = null, insertIndex = null) {
  if (state.winner || state.phase !== "play" || state.active !== sideKey) {
    return { ok: false, reason: "not-your-turn" };
  }
  const side = state[sideKey];
  const entry = side.hand[handIndex];
  if (!entry) return { ok: false, reason: "no-card" };
  const def = DUEL_CARDS[entry.cardId];
  if (!def) return { ok: false, reason: "unknown-card" };
  if (side.mana < def.cost) return { ok: false, reason: "no-mana" };
  if (def.type === "minion" && side.board.length >= MAX_BOARD) {
    return { ok: false, reason: "board-full" };
  }

  const requiredTarget = cardNeedsTarget(state, sideKey, def.id);
  if (requiredTarget) {
    const valid = validTargetList(state, sideKey, requiredTarget);
    const matched = target && valid.some((v) => v.side === target.side && v.type === target.type && (v.uid || null) === (target.uid || null));
    if (!matched) return { ok: false, reason: "invalid-target" };
  }

  side.mana -= def.cost;
  side.hand.splice(handIndex, 1);
  side.stats.cardsPlayed += 1;

  let summoned = null;
  if (def.type === "minion") {
    summoned = makeMinionInstance(def.id);
    if (typeof insertIndex === "number" && insertIndex >= 0 && insertIndex <= side.board.length) {
      side.board.splice(insertIndex, 0, summoned);
    } else {
      side.board.push(summoned);
    }
    recordCardImpact(side, def.id, 1);
    pushEvent(state, { kind: "summon", side: sideKey, uid: summoned.uid, cardId: def.id });
    const fired = resolveOnPlaySkill(state, sideKey, def, summoned, target);
    const skillNote = fired && def.skillName ? `，觸發【${def.skillName}】` : "";
    addLog(state, `${side.name} 派出「${def.name}」（${summoned.atk}/${summoned.hp}）${skillNote}。`, {
      kind: "play",
      side: sideKey,
      cardId: def.id,
    });
    pushHistory(state, sideKey, def.id, `上場 ${summoned.atk}/${summoned.hp}${skillNote}`);
  } else {
    // Oracle Coin
    resolveOnPlaySkill(state, sideKey, def, null, target);
    side.graveyard.push(def.id);
    addLog(state, `${side.name} 啟用「${def.name}」，本回合獲得 +1 神力。`, { kind: "coin", side: sideKey, cardId: def.id });
    pushHistory(state, sideKey, def.id, "獲得 +1 神力");
  }

  cleanupDeadMinions(state, sideKey);
  checkWinner(state, def.id);
  return { ok: true, card: def, minion: summoned };
}

export function attackWithMinion(state, sideKey, attackerUid, target) {
  if (state.winner || state.phase !== "play" || state.active !== sideKey) {
    return { ok: false, reason: "not-your-turn" };
  }
  const side = state[sideKey];
  const minion = side.board.find((m) => m.uid === attackerUid);
  if (!minion) return { ok: false, reason: "no-attacker" };
  if (minion.summoningSick || minion.attacked || minion.atk <= 0) {
    return { ok: false, reason: "cannot-attack" };
  }
  const valid = validAttackTargets(state, sideKey);
  const matched = target && valid.some((v) => v.side === target.side && v.type === target.type && (v.uid || null) === (target.uid || null));
  if (!matched) return { ok: false, reason: "blocked-by-taunt" };

  minion.attacked = true;
  const oppKey = otherSide(sideKey);

  if (target.type === "hero") {
    pushEvent(state, {
      kind: "attack",
      side: sideKey,
      attackerUid: minion.uid,
      attackerFaction: minion.faction,
      amount: minion.atk,
      targetSide: oppKey,
      targetType: "hero",
      targetTaunt: false,
    });
    dealDamageToHero(state, oppKey, minion.atk, sideKey, minion.cardId);
    addLog(state, `「${minion.name}」直擊 ${state[oppKey].name}，造成 ${minion.atk} 點傷害！`, {
      kind: "attack",
      side: sideKey,
      cardId: minion.cardId,
    });
    pushHistory(state, sideKey, minion.cardId, `直擊領袖 -${minion.atk}`);
  } else {
    const defender = state[oppKey].board.find((m) => m.uid === target.uid);
    if (!defender) return { ok: false, reason: "no-target" };
    pushEvent(state, {
      kind: "attack",
      side: sideKey,
      attackerUid: minion.uid,
      attackerFaction: minion.faction,
      amount: minion.atk,
      targetSide: oppKey,
      targetType: "minion",
      targetUid: defender.uid,
      targetTaunt: Boolean(defender.taunt),
    });
    const atkDmg = minion.atk;
    const defDmg = defender.atk;
    dealDamageToMinion(state, oppKey, defender, atkDmg, sideKey, minion.cardId);
    dealDamageToMinion(state, sideKey, minion, defDmg, oppKey, defender.cardId);
    addLog(state, `「${minion.name}」（${atkDmg}力）撞擊「${defender.name}」（${defDmg}力）！`, {
      kind: "clash",
      side: sideKey,
      cardId: minion.cardId,
    });
    pushHistory(state, sideKey, minion.cardId, `對撞「${defender.name}」`);
  }

  cleanupDeadMinions(state, sideKey);
  checkWinner(state, minion.cardId);
  return { ok: true };
}

export function endTurn(state) {
  if (state.winner || state.phase !== "play") return { ok: false, reason: "not-playing" };
  const next = otherSide(state.active);
  startTurn(state, next);
  return { ok: true, active: next };
}

export function hasAnyPlayableAction(state, sideKey = "player") {
  if (state.winner || state.phase !== "play" || state.active !== sideKey) return false;
  const side = state[sideKey];
  for (const entry of side.hand) {
    const def = DUEL_CARDS[entry.cardId];
    if (!def) continue;
    if (def.cost <= side.mana && (def.type !== "minion" || side.board.length < MAX_BOARD)) {
      return true;
    }
  }
  for (const m of side.board) {
    if (!m.summoningSick && !m.attacked && m.atk > 0) return true;
  }
  return false;
}

export function getMatchMvp(state) {
  const winKey = state.winner === "enemy" ? "enemy" : "player";
  const side = state[winKey];
  let bestId = state.lethalCardId && DUEL_CARDS[state.lethalCardId]?.type === "minion"
    ? state.lethalCardId
    : null;
  let bestScore = bestId ? (side.stats.cardImpact[bestId] || 1) : -1;

  for (const [cardId, score] of Object.entries(side.stats.cardImpact)) {
    const def = DUEL_CARDS[cardId];
    if (!def || def.type !== "minion") continue;
    if (score > bestScore) {
      bestScore = score;
      bestId = cardId;
    }
  }
  if (!bestId) {
    bestId = side.board[0]?.cardId || side.graveyard.find((id) => DUEL_CARDS[id]?.type === "minion") || DUEL_LEADERS[side.leaderId].deck[0];
    bestScore = Math.max(1, bestScore);
  }
  const card = DUEL_CARDS[bestId];
  const isLethal = state.lethalCardId === bestId;
  return {
    card,
    score: Math.max(1, bestScore),
    reason: isLethal ? "致勝終結者 · 給予致命一擊" : "全場最高戰功 · 決定戰局關鍵",
  };
}
