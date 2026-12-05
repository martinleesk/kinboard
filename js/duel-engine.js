/**
 * Kinboard Duel — Hearthstone × Shadowverse 1v1 Core Rules Engine.
 * Pure JS state machine (zero DOM dependency, fully verified by node --test).
 */
import { shuffle } from "./cards.js";
import { DUEL_CARDS, DUEL_LEADERS } from "./duel-cards.js";

export const MAX_BOARD = 5;
export const MAX_HAND = 8;
export const MAX_MANA = 10;
export const EVOLVE_UNLOCK_TURN = 4;

let nextUid = 1;
function uid(prefix) {
  return `${prefix}-${nextUid++}`;
}

export function otherSide(sideKey) {
  return sideKey === "player" ? "enemy" : "player";
}

function makeSide(sideKey, leaderId, control, rng) {
  const leader = DUEL_LEADERS[leaderId] || DUEL_LEADERS.athena;
  return {
    sideKey,
    control,
    leaderId: leader.id,
    name: leader.name,
    title: leader.title,
    faction: leader.faction,
    art: leader.art,
    accent: leader.accent,
    powerName: leader.powerName,
    powerCost: leader.powerCost,
    powerTarget: leader.powerTarget,
    powerDesc: leader.powerDesc,
    hp: leader.hp,
    maxHp: leader.hp,
    armor: 0,
    mana: 0,
    maxMana: 0,
    evolvePoints: 2,
    evolvedThisTurn: false,
    powerUsed: false,
    weapon: null,
    heroAttacked: false,
    aura: null, // { id, name, art, left, desc }
    deck: shuffle([...leader.deck], rng),
    hand: [],
    board: [],
    graveyard: [],
    fatigue: 0,
  };
}

function log(state, text) {
  state.log.push({ turn: state.turn, text });
  if (state.log.length > 40) state.log.shift();
}

export function createDuel({ playerHeroId = "athena", enemyHeroId = "hades", skipMulligan = false, rng = Math.random } = {}) {
  const state = {
    phase: skipMulligan ? "play" : "mulligan",
    turn: 1,
    active: "player",
    winner: null,
    rng,
    player: makeSide("player", playerHeroId, "human", rng),
    enemy: makeSide("enemy", enemyHeroId, "ai", rng),
    log: [],
    lastFx: [],
  };
  // Opening hands: P1 draws 3, P2 draws 4 + 0-cost Oracle Coin.
  for (let i = 0; i < 3; i += 1) drawOne(state, "player", { silentFatigue: true });
  for (let i = 0; i < 4; i += 1) drawOne(state, "enemy", { silentFatigue: true });
  state.enemy.hand.push({ uid: uid("c"), cardId: "oracle-coin" });

  if (skipMulligan) {
    startTurn(state, "player", { skipDraw: false });
  }
  return state;
}

export function finishMulligan(state, swapIndices = []) {
  if (state.phase !== "mulligan") return { ok: false, reason: "開局換牌已結束。" };
  const player = state.player;
  const unique = [...new Set(swapIndices)].filter((i) => Number.isInteger(i) && i >= 0 && i < player.hand.length);
  const returned = [];
  for (const idx of unique.sort((a, b) => b - a)) {
    const [removed] = player.hand.splice(idx, 1);
    if (removed) returned.push(removed.cardId);
  }
  if (returned.length) {
    player.deck = shuffle([...player.deck, ...returned], state.rng);
    for (let i = 0; i < returned.length; i += 1) {
      drawOne(state, "player", { silentFatigue: true });
    }
    log(state, `開局更換了 ${returned.length} 張手牌。`);
  }
  state.phase = "play";
  startTurn(state, "player", { skipDraw: false });
  return { ok: true };
}

export function drawOne(state, sideKey, { silentFatigue = false } = {}) {
  const side = state[sideKey];
  if (side.deck.length === 0) {
    if (silentFatigue) return null;
    side.fatigue += 1;
    damageHero(state, sideKey, side.fatigue, "疲勞");
    return null;
  }
  const cardId = side.deck.pop();
  if (side.hand.length >= MAX_HAND) {
    log(state, `${side.name}手牌已滿，${DUEL_CARDS[cardId]?.name || cardId}被棄置。`);
    return null;
  }
  const entry = { uid: uid("c"), cardId };
  side.hand.push(entry);
  return entry;
}

function startTurn(state, sideKey, { skipDraw = false } = {}) {
  const side = state[sideKey];
  state.active = sideKey;
  side.maxMana = Math.min(MAX_MANA, side.maxMana + 1);
  side.mana = side.maxMana;
  side.powerUsed = false;
  side.evolvedThisTurn = false;
  side.heroAttacked = false;
  for (const minion of side.board) {
    minion.summoningSick = false;
    minion.attacked = false;
    minion.rushOnly = false;
  }
  if (!skipDraw) drawOne(state, sideKey);
  log(state, `第 ${state.turn} 回合：輪到${side.name}（神力 ${side.mana}/${side.maxMana}）。`);
  checkWin(state);
}

export function spawnMinion(state, sideKey, cardId, { rush = false } = {}) {
  const side = state[sideKey];
  const card = DUEL_CARDS[cardId];
  if (!card || card.type !== "minion") return null;
  if (side.board.length >= MAX_BOARD) return null;
  const kw = new Set(card.keywords || []);
  if (rush) kw.add("rush");
  const hasRush = kw.has("rush");
  const minion = {
    uid: uid("m"),
    cardId: card.id,
    name: card.name,
    art: card.art,
    atk: card.atk,
    hp: card.hp,
    maxHp: card.hp,
    taunt: kw.has("taunt"),
    divineShield: kw.has("divineShield"),
    lifesteal: kw.has("lifesteal"),
    rush: hasRush,
    evolved: false,
    legendary: Boolean(card.legendary),
    deathrattle: card.deathrattle ? { ...card.deathrattle } : null,
    summoningSick: !hasRush,
    rushOnly: hasRush,
    attacked: false,
  };
  side.board.push(minion);
  return minion;
}

function healHero(state, sideKey, amount) {
  const side = state[sideKey];
  if (!side || amount <= 0) return 0;
  const before = side.hp;
  side.hp = Math.min(side.maxHp, side.hp + amount);
  const healed = side.hp - before;
  if (healed > 0) state.lastFx.push({ kind: "heal", target: { side: sideKey, type: "hero" }, value: healed });
  return healed;
}

function damageHero(state, sideKey, amount, sourceName = "") {
  const side = state[sideKey];
  if (!side || amount <= 0) return 0;
  let rem = amount;
  if (side.armor > 0) {
    const blk = Math.min(side.armor, rem);
    side.armor -= blk;
    rem -= blk;
  }
  side.hp = Math.max(0, side.hp - rem);
  state.lastFx.push({ kind: "dmg", target: { side: sideKey, type: "hero" }, value: rem, sourceName });
  checkWin(state);
  return rem;
}

function damageMinion(state, sideKey, minion, amount, attackerSideKey = null, lifesteal = false) {
  if (!minion || amount <= 0) return { dealt: 0, died: false, poppedShield: false };
  if (minion.divineShield) {
    minion.divineShield = false;
    state.lastFx.push({ kind: "shield-pop", target: { side: sideKey, type: "minion", uid: minion.uid }, value: 0 });
    return { dealt: 0, died: false, poppedShield: true };
  }
  minion.hp -= amount;
  state.lastFx.push({ kind: "dmg", target: { side: sideKey, type: "minion", uid: minion.uid }, value: amount });
  if (lifesteal && attackerSideKey) {
    healHero(state, attackerSideKey, amount);
  }
  return { dealt: amount, died: minion.hp <= 0, poppedShield: false };
}

function cleanupDeaths(state) {
  let anyDied = false;
  for (const sideKey of ["player", "enemy"]) {
    const side = state[sideKey];
    const dead = side.board.filter((m) => m.hp <= 0);
    if (!dead.length) continue;
    anyDied = true;
    side.board = side.board.filter((m) => m.hp > 0);
    for (const m of dead) {
      if (!DUEL_CARDS[m.cardId]?.token) side.graveyard.push(m.cardId);
      log(state, `${side.name}的「${m.name}」陣亡。`);
      if (m.deathrattle?.damageEnemyHero) {
        damageHero(state, otherSide(sideKey), m.deathrattle.damageEnemyHero, `${m.name}亡語`);
      }
      if (m.deathrattle?.summon) {
        spawnMinion(state, sideKey, m.deathrattle.summon);
      }
      // Check Styx Ferry aura on both sides!
      for (const auraOwner of ["player", "enemy"]) {
        if (state[auraOwner].aura?.id === "styx-ferry") {
          healHero(state, auraOwner, 1);
          damageHero(state, otherSide(auraOwner), 1, "冥河渡口");
        }
      }
    }
  }
  if (anyDied) checkWin(state);
}

function checkWin(state) {
  if (state.winner) return state.winner;
  if (state.enemy.hp <= 0 && state.player.hp <= 0) {
    state.winner = "draw";
    state.phase = "over";
  } else if (state.enemy.hp <= 0) {
    state.winner = "player";
    state.phase = "over";
    log(state, `🏆 ${state.player.name}獲得勝利！`);
  } else if (state.player.hp <= 0) {
    state.winner = "enemy";
    state.phase = "over";
    log(state, `💀 ${state.enemy.name}獲得勝利！`);
  }
  return state.winner;
}

export function cardNeedsTarget(state, sideKey, cardId) {
  const card = DUEL_CARDS[cardId];
  if (!card) return null;
  if (card.type === "spell" && card.target && card.target !== "none") return card.target;
  if (card.type === "minion" && card.target) {
    // Minion battlecry targets are optional if no valid target exists.
    const targets = validTargetList(state, sideKey, card.target);
    return targets.length ? card.target : null;
  }
  return null;
}

export function validTargetList(state, sideKey, rule) {
  const oppKey = otherSide(sideKey);
  if (rule === "friendly-minion") {
    return state[sideKey].board.map((m) => ({ side: sideKey, type: "minion", uid: m.uid }));
  }
  if (rule === "enemy-minion") {
    return state[oppKey].board.map((m) => ({ side: oppKey, type: "minion", uid: m.uid }));
  }
  if (rule === "enemy-any") {
    return [
      ...state[oppKey].board.map((m) => ({ side: oppKey, type: "minion", uid: m.uid })),
      { side: oppKey, type: "hero" },
    ];
  }
  return [];
}

export function validAttackTargets(state, sideKey, attacker) {
  if (!attacker || state.winner || state.phase !== "play" || state.active !== sideKey) return [];
  const oppKey = otherSide(sideKey);
  const opp = state[oppKey];
  const taunts = opp.board.filter((m) => m.taunt);
  if (taunts.length) {
    return taunts.map((m) => ({ side: oppKey, type: "minion", uid: m.uid }));
  }
  const targets = opp.board.map((m) => ({ side: oppKey, type: "minion", uid: m.uid }));
  if (!attacker.rushOnly) {
    targets.push({ side: oppKey, type: "hero" });
  }
  return targets;
}

export function canEvolve(state, sideKey, minionUid = null) {
  if (!state || state.winner || state.phase !== "play" || state.active !== sideKey) return false;
  const side = state[sideKey];
  if (state.turn < EVOLVE_UNLOCK_TURN) return false;
  if (side.evolvePoints <= 0 || side.evolvedThisTurn) return false;
  if (!minionUid) return side.board.some((m) => !m.evolved);
  const m = side.board.find((item) => item.uid === minionUid);
  return Boolean(m && !m.evolved);
}

export function playDuelCard(state, sideKey, handIndex, targetSpec = null) {
  state.lastFx = [];
  if (state.winner || state.phase !== "play") return { ok: false, reason: "對戰未在進行中。" };
  if (state.active !== sideKey) return { ok: false, reason: "現在不是你的回合。" };
  const side = state[sideKey];
  const oppKey = otherSide(sideKey);
  const entry = side.hand[handIndex];
  const card = entry ? DUEL_CARDS[entry.cardId] : null;
  if (!card) return { ok: false, reason: "找不到這張手牌。" };
  if (side.mana < card.cost) return { ok: false, reason: "神力水晶不足。" };
  if (card.type === "minion" && side.board.length >= MAX_BOARD) {
    return { ok: false, reason: "戰場隨從已滿（上限 5 隻）。" };
  }

  const needed = cardNeedsTarget(state, sideKey, card.id);
  if (needed) {
    const valid = validTargetList(state, sideKey, needed);
    if (!valid.length) return { ok: false, reason: "場上沒有合法目標。" };
    const matched = targetSpec && valid.some((t) => t.side === targetSpec.side && t.type === targetSpec.type && t.uid === targetSpec.uid);
    if (!matched) return { ok: false, reason: "請先選擇一個合法目標。" };
  }

  side.mana -= card.cost;
  side.hand.splice(handIndex, 1);

  if (card.type === "minion") {
    const spawned = spawnMinion(state, sideKey, card.id);
    log(state, `${side.name}召喚了「${card.name}」（${card.atk}/${card.hp}）。`);
    const bc = card.battlecry;
    if (bc?.damage && targetSpec) {
      if (targetSpec.type === "hero") {
        damageHero(state, targetSpec.side, bc.damage, card.name);
      } else {
        const tm = state[targetSpec.side].board.find((m) => m.uid === targetSpec.uid);
        if (tm) damageMinion(state, targetSpec.side, tm, bc.damage, sideKey, false);
      }
      cleanupDeaths(state);
    }
    if (bc?.aoeEnemyMinions) {
      for (const em of state[oppKey].board) {
        damageMinion(state, oppKey, em, bc.aoeEnemyMinions, sideKey, false);
      }
      cleanupDeaths(state);
    }
    if (bc?.reviveFriendly && side.graveyard.length > 0 && side.board.length < MAX_BOARD) {
      const revivedId = side.graveyard[side.graveyard.length - 1];
      const rev = spawnMinion(state, sideKey, revivedId, { rush: true });
      if (rev) log(state, `${card.name}復活了「${rev.name}」並賦予【突襲】！`);
    }
    checkWin(state);
    return { ok: true, cardId: card.id, spawnedUid: spawned?.uid };
  }

  if (card.type === "weapon") {
    side.weapon = {
      cardId: card.id,
      name: card.name,
      art: card.art,
      atk: card.atk,
      durability: card.durability,
    };
    log(state, `${side.name}裝備了神器「${card.name}」（${card.atk}/${card.durability}）。`);
    return { ok: true, cardId: card.id };
  }

  if (card.type === "aura") {
    side.aura = {
      id: card.auraId,
      name: card.name,
      art: card.art,
      left: card.duration,
      desc: card.desc,
    };
    log(state, `${side.name}展開了神域場地「${card.name}」（持續 ${card.duration} 回合）！`);
    return { ok: true, cardId: card.id };
  }

  if (card.type === "spell") {
    const ef = card.effect || {};
    log(state, `${side.name}施放了法術「${card.name}」。`);
    if (ef.gainMana) {
      side.mana = Math.min(MAX_MANA, side.mana + ef.gainMana);
    }
    if (ef.buffAtk || ef.buffHp || ef.grantDivineShield) {
      const fm = targetSpec ? side.board.find((m) => m.uid === targetSpec.uid) : null;
      if (fm) {
        fm.atk += ef.buffAtk || 0;
        fm.hp += ef.buffHp || 0;
        fm.maxHp += ef.buffHp || 0;
        if (ef.grantDivineShield) fm.divineShield = true;
        state.lastFx.push({ kind: "buff", target: { side: sideKey, type: "minion", uid: fm.uid }, value: `+${ef.buffAtk || 0}/+${ef.buffHp || 0}` });
      }
    }
    if (ef.damage && targetSpec) {
      let killedMinion = false;
      if (targetSpec.type === "hero") {
        damageHero(state, targetSpec.side, ef.damage, card.name);
      } else {
        const tm = state[targetSpec.side].board.find((m) => m.uid === targetSpec.uid);
        if (tm) {
          const hit = damageMinion(state, targetSpec.side, tm, ef.damage, sideKey, false);
          killedMinion = hit.died;
        }
      }
      if (ef.healHero) healHero(state, sideKey, ef.healHero);
      cleanupDeaths(state);
      if (killedMinion && ef.drawOnKill) {
        for (let i = 0; i < ef.drawOnKill; i += 1) drawOne(state, sideKey);
      }
    }
    if (ef.aoeEnemyMinions) {
      for (const em of state[oppKey].board) {
        damageMinion(state, oppKey, em, ef.aoeEnemyMinions, sideKey, false);
      }
      cleanupDeaths(state);
    }
    if (ef.draw) {
      for (let i = 0; i < ef.draw; i += 1) drawOne(state, sideKey);
    }
    checkWin(state);
    return { ok: true, cardId: card.id };
  }

  return { ok: false, reason: "未知的卡牌類型。" };
}

export function attackWithMinion(state, sideKey, attackerUid, targetSpec) {
  state.lastFx = [];
  if (state.winner || state.phase !== "play" || state.active !== sideKey) {
    return { ok: false, reason: "現在不能發動攻擊。" };
  }
  const side = state[sideKey];
  const attacker = side.board.find((m) => m.uid === attackerUid);
  if (!attacker) return { ok: false, reason: "找不到攻擊隨從。" };
  if (attacker.summoningSick) return { ok: false, reason: "剛上場的隨從本回合還不能攻擊（需有突襲）。" };
  if (attacker.attacked) return { ok: false, reason: "這隻隨從本回合已經攻擊過了。" };
  if (attacker.atk <= 0) return { ok: false, reason: "攻擊力為 0，無法攻擊。" };

  const valid = validAttackTargets(state, sideKey, attacker);
  const okTarget = targetSpec && valid.some((t) => t.side === targetSpec.side && t.type === targetSpec.type && t.uid === targetSpec.uid);
  if (!okTarget) {
    const opp = state[otherSide(sideKey)];
    if (opp.board.some((m) => m.taunt)) return { ok: false, reason: "必須先攻擊具有【守護】的隨從！" };
    if (attacker.rushOnly && targetSpec?.type === "hero") return { ok: false, reason: "【突襲】隨從首回合只能攻擊敵方隨從！" };
    return { ok: false, reason: "這不是合法的攻擊目標。" };
  }

  attacker.attacked = true;
  if (targetSpec.type === "hero") {
    damageHero(state, targetSpec.side, attacker.atk, attacker.name);
    if (attacker.lifesteal) healHero(state, sideKey, attacker.atk);
    log(state, `${attacker.name}直擊${state[targetSpec.side].name}，造成 ${attacker.atk} 點傷害！`);
  } else {
    const defender = state[targetSpec.side].board.find((m) => m.uid === targetSpec.uid);
    const atkDmg = attacker.atk;
    const defDmg = defender.atk;
    damageMinion(state, targetSpec.side, defender, atkDmg, sideKey, attacker.lifesteal);
    damageMinion(state, sideKey, attacker, defDmg, targetSpec.side, defender.lifesteal);
    log(state, `${attacker.name}撞擊${defender.name}（互造成 ${atkDmg}/${defDmg} 傷害）。`);
    cleanupDeaths(state);
  }
  checkWin(state);
  return { ok: true };
}

export function attackWithHero(state, sideKey, targetSpec) {
  state.lastFx = [];
  if (state.winner || state.phase !== "play" || state.active !== sideKey) {
    return { ok: false, reason: "現在不能發動英雄攻擊。" };
  }
  const side = state[sideKey];
  if (!side.weapon || side.weapon.atk <= 0) return { ok: false, reason: "英雄沒有裝備武器。" };
  if (side.heroAttacked) return { ok: false, reason: "英雄本回合已經攻擊過了。" };

  const valid = validAttackTargets(state, sideKey, { rushOnly: false });
  const okTarget = targetSpec && valid.some((t) => t.side === targetSpec.side && t.type === targetSpec.type && t.uid === targetSpec.uid);
  if (!okTarget) return { ok: false, reason: "必須先擊破敵方【守護】隨從！" };

  const dmg = side.weapon.atk;
  side.heroAttacked = true;
  side.weapon.durability -= 1;
  const weaponName = side.weapon.name;
  if (side.weapon.durability <= 0) side.weapon = null;

  if (targetSpec.type === "hero") {
    damageHero(state, targetSpec.side, dmg, `${side.name}（${weaponName}）`);
    log(state, `${side.name}揮動「${weaponName}」直擊${state[targetSpec.side].name}造成 ${dmg} 傷！`);
  } else {
    const defender = state[targetSpec.side].board.find((m) => m.uid === targetSpec.uid);
    const defDmg = defender.atk;
    damageMinion(state, targetSpec.side, defender, dmg, sideKey, false);
    if (defDmg > 0) damageHero(state, sideKey, defDmg, defender.name);
    log(state, `${side.name}揮動「${weaponName}」斬擊${defender.name}！`);
    cleanupDeaths(state);
  }
  checkWin(state);
  return { ok: true };
}

export function useDuelHeroPower(state, sideKey, targetSpec = null) {
  state.lastFx = [];
  if (state.winner || state.phase !== "play" || state.active !== sideKey) {
    return { ok: false, reason: "現在不能發動英雄技能。" };
  }
  const side = state[sideKey];
  if (side.powerUsed) return { ok: false, reason: "本回合已經發動過英雄技能。" };
  if (side.mana < side.powerCost) return { ok: false, reason: "神力水晶不足。" };

  if (side.leaderId === "athena") {
    if (side.board.length === 0) {
      side.mana -= side.powerCost;
      side.powerUsed = true;
      spawnMinion(state, sideKey, "olympus-squire");
      log(state, `雅典娜發動「神盾祝福」，召喚了 1/2【守護】神殿侍衛！`);
      return { ok: true };
    }
    const target = targetSpec
      ? side.board.find((m) => m.uid === targetSpec.uid)
      : side.board[0];
    if (!target) return { ok: false, reason: "請選擇 1 隻友方隨從。" };
    side.mana -= side.powerCost;
    side.powerUsed = true;
    target.atk += 1;
    target.hp += 1;
    target.maxHp += 1;
    target.divineShield = true;
    state.lastFx.push({ kind: "buff", target: { side: sideKey, type: "minion", uid: target.uid }, value: "+1/+1 聖盾" });
    log(state, `雅典娜對「${target.name}」施放神盾祝福（+1/+1 並獲聖盾）！`);
    return { ok: true };
  }

  if (side.leaderId === "zeus" || side.leaderId === "hades") {
    const valid = validTargetList(state, sideKey, "enemy-any");
    const matched = targetSpec && valid.some((t) => t.side === targetSpec.side && t.type === targetSpec.type && t.uid === targetSpec.uid);
    if (!matched) return { ok: false, reason: "請選擇一個敵方目標。" };
    side.mana -= side.powerCost;
    side.powerUsed = true;
    const dmg = side.leaderId === "zeus" ? 2 : 1;
    let killed = false;
    if (targetSpec.type === "hero") {
      damageHero(state, targetSpec.side, dmg, side.powerName);
    } else {
      const tm = state[targetSpec.side].board.find((m) => m.uid === targetSpec.uid);
      if (tm) killed = damageMinion(state, targetSpec.side, tm, dmg, sideKey, false).died;
    }
    cleanupDeaths(state);
    if (side.leaderId === "hades" && killed && side.board.length < MAX_BOARD) {
      spawnMinion(state, sideKey, "styx-shade-token");
      log(state, `哈迪斯「冥河汲魂」收割成功，召喚 2/1【突襲】冥府陰魂！`);
    } else {
      log(state, `${side.name}發動「${side.powerName}」，造成 ${dmg} 點傷害！`);
    }
    checkWin(state);
    return { ok: true };
  }

  return { ok: false, reason: "未知的英雄技能。" };
}

export function evolveMinion(state, sideKey, minionUid) {
  state.lastFx = [];
  if (!canEvolve(state, sideKey, minionUid)) {
    return { ok: false, reason: state.turn < EVOLVE_UNLOCK_TURN ? `第 ${EVOLVE_UNLOCK_TURN} 回合才解鎖【神化】！` : "無法神化這隻隨從。" };
  }
  const side = state[sideKey];
  const m = side.board.find((item) => item.uid === minionUid);
  side.evolvePoints -= 1;
  side.evolvedThisTurn = true;
  m.evolved = true;
  m.atk += 2;
  m.hp += 2;
  m.maxHp += 2;
  if (m.summoningSick) {
    m.summoningSick = false;
    m.rush = true;
    m.rushOnly = true;
  }
  state.lastFx.push({ kind: "evolve", target: { side: sideKey, type: "minion", uid: m.uid }, value: "✨ 神化 +2/+2!" });
  log(state, `✨ ${side.name}神化了「${m.name}」（+2/+2 並獲得突襲）！`);
  return { ok: true, minionUid: m.uid };
}

export function endDuelTurn(state) {
  state.lastFx = [];
  if (state.winner || state.phase !== "play") return { ok: false, reason: "對戰已結束。" };
  const endingSideKey = state.active;
  const endingSide = state[endingSideKey];

  // End-of-turn Realm Aura trigger & countdown.
  if (endingSide.aura) {
    if (endingSide.aura.id === "olympus-sanctuary" && endingSide.board.length > 0) {
      for (const m of endingSide.board) {
        m.atk += 1;
        m.hp += 1;
        m.maxHp += 1;
      }
      log(state, `奧林匹斯神壇發光：所有友方隨從獲得 +1/+1！`);
    }
    endingSide.aura.left -= 1;
    if (endingSide.aura.left <= 0) {
      log(state, `${endingSide.name}的神域場地「${endingSide.aura.name}」力量散去。`);
      endingSide.aura = null;
    }
  }

  const nextKey = otherSide(endingSideKey);
  if (nextKey === "player") state.turn += 1;
  startTurn(state, nextKey);
  return { ok: true, active: state.active, turn: state.turn };
}
