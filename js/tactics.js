/**
 * Tactical Combat Cards & Kinetic Mechanics (高張力戰術卡牌與連攜戰鬥).
 *
 * Replaces flat +1/-1 stat bumps with kinetic video-game actions:
 * Shield + Counter-Reflect, Ranged Snipes, Knockback + Interrupt,
 * Teleport/Blink, Stagger Execution, and High-Risk AoE bursts.
 */
import { damageBoss, interruptBoss, planDemonIntents } from "./boss.js";
import { edgeDir, exitsAt, hasExit, HEX_STEP, OPPOSITE, pathsConnect, sealAllows } from "./paths.js";

export const TACTICAL_CARDS = {
  "charge-strike": {
    id: "charge-strike",
    kind: "item",
    tag: "突襲",
    symbol: "shield",
    typeLabel: "戰技",
    name: "奧林匹斯衝鋒",
    text: "向敵人或首領發動突襲：造成 3 點傷害並破防 1；若不在同格會自動朝目標突進 1 步。",
    art: "./assets/cards/card-item.jpg",
    tactical: true,
    trialPower: 2,
  },
  shockwave: {
    id: "shockwave",
    kind: "item",
    tag: "破防",
    symbol: "bolt",
    typeLabel: "戰技",
    name: "青銅震盪波",
    text: "對 1 格內首領／敵人造成 2 點傷害與 2 點破防，直接打斷蓄力大招並擊退小惡魔。",
    art: "./assets/cards/card-item.jpg",
    tactical: true,
    trialPower: 2,
  },
  "war-cry": {
    id: "war-cry",
    kind: "event",
    tag: "爆發",
    symbol: "flame",
    typeLabel: "戰術",
    name: "阿瑞斯戰吼",
    text: "本回合下一次攻擊傷害 +3、破防 +1，且步數 +1。",
    art: "./assets/cards/card-event.jpg",
    tactical: true,
    trialPower: 2,
  },
  "aegis-guard": {
    id: "aegis-guard",
    kind: "item",
    tag: "護盾",
    symbol: "laurel",
    typeLabel: "防禦",
    name: "神盾格擋",
    text: "立刻獲得 3 點護盾與 2 點反傷（抵擋首領或敵人攻擊時反彈 2 點傷害）。",
    art: "./assets/cards/card-item.jpg",
    tactical: true,
    trialPower: 2,
  },
  "blink-step": {
    id: "blink-step",
    kind: "event",
    tag: "位移",
    symbol: "olive",
    typeLabel: "戰術",
    name: "赫耳墨斯瞬步",
    text: "瞬間避開危險格：獲得 2 點額外步數並無視下一次路障，且多抽 1 張牌。",
    art: "./assets/cards/card-event.jpg",
    tactical: true,
    trialPower: 1,
  },
  "sun-arrow": {
    id: "sun-arrow",
    kind: "item",
    tag: "遠程",
    symbol: "flame",
    typeLabel: "戰技",
    name: "阿波羅烈陽箭",
    text: "跨格遠程射擊（距離 2 格內）：對首領或敵人造成 3 點傷害並破防 1。",
    art: "./assets/cards/card-item.jpg",
    tactical: true,
    trialPower: 2,
  },
  "styx-chain": {
    id: "styx-chain",
    kind: "event",
    tag: "控場",
    symbol: "trident",
    typeLabel: "戰術",
    name: "冥河鎖鏈",
    text: "束縛首領使其下回合傷害 -2，並造成 1 點傷害與 1 點破防。",
    art: "./assets/cards/card-event.jpg",
    tactical: true,
    trialPower: 1,
  },
  "double-edge": {
    id: "double-edge",
    kind: "item",
    tag: "斬殺",
    symbol: "helm",
    typeLabel: "戰技",
    name: "雙重連斬",
    text: "造成 2 點傷害；若目標首領處於【破防暈眩】，改為造成 6 點處決巨傷！",
    art: "./assets/cards/card-item.jpg",
    tactical: true,
    trialPower: 2,
  },
  "athena-feint": {
    id: "athena-feint",
    kind: "event",
    tag: "反制",
    symbol: "maze",
    typeLabel: "反制",
    name: "雅典娜洞悉",
    text: "直接看穿並打斷首領本輪的預告攻擊（強制暈眩），並抽 1 張牌。",
    art: "./assets/cards/card-event.jpg",
    tactical: true,
    trialPower: 2,
  },
  "pyre-burst": {
    id: "pyre-burst",
    kind: "event",
    tag: "範圍",
    symbol: "flame",
    typeLabel: "獻祭",
    name: "烈焰獻祭",
    text: "高風險爆發：自損 1 點護體，對同界所有敵人與首領造成 4 點傷害並破防 2。",
    art: "./assets/cards/card-event.jpg",
    tactical: true,
    trialPower: 1,
  },
  ambrosia: {
    id: "ambrosia",
    kind: "item",
    tag: "回復",
    symbol: "laurel",
    typeLabel: "神糧",
    name: "奧林匹斯甘露",
    text: "回復 1 點最低的受損五維，並獲得 2 點護盾。",
    art: "./assets/cards/card-item.jpg",
    tactical: true,
    trialPower: 2,
  },
  "fate-parry": {
    id: "fate-parry",
    kind: "event",
    tag: "護盾",
    symbol: "column",
    typeLabel: "反制",
    name: "命運反轉",
    text: "獲得 2 點護盾、額外 1 步，且下一次比拼／攻擊總點 +2。",
    art: "./assets/cards/card-event.jpg",
    tactical: true,
    trialPower: 1,
  },
};

export const TACTICAL_DECK_IDS = [
  "charge-strike", "charge-strike",
  "shockwave", "shockwave",
  "war-cry", "war-cry",
  "aegis-guard", "aegis-guard", "aegis-guard",
  "blink-step", "blink-step",
  "sun-arrow", "sun-arrow",
  "styx-chain", "styx-chain",
  "double-edge", "double-edge",
  "athena-feint", "athena-feint",
  "pyre-burst",
  "ambrosia", "ambrosia",
  "fate-parry", "fate-parry",
  // Keep core curses & utility cards so hidden-role sabotage and seals remain rich.
  "linen", "linen",
  "salt", "salt",
  "rust", "rust",
  "fog", "fog",
];

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function log(state, text) {
  state.log.push({ text });
}

function nearestFoe(state, seat, maxDist) {
  const foes = (state.foes || []).filter((foe) => !foe.defeated && foe.hp > 0 && foe.realm === seat.realm);
  foes.sort((a, b) => manhattan(seat, a) - manhattan(seat, b));
  const best = foes[0];
  if (best && manhattan(seat, best) <= maxDist) return best;
  return null;
}

function bossInRange(state, seat, maxDist) {
  const boss = state.boss;
  if (!boss || boss.defeated) return null;
  if (boss.realm !== seat.realm) return null;
  return manhattan(seat, boss) <= maxDist ? boss : null;
}

function knockbackUnit(state, unit, from) {
  const here = state.cells.find((c) => c.realm === unit.realm && c.x === unit.x && c.y === unit.y);
  if (!here) return false;
  const candidates = [];
  for (const dir of exitsAt(here.shape, here.rotation || 0)) {
    const [dx, dy] = HEX_STEP[dir];
    const next = state.cells.find((c) => c.realm === unit.realm && c.x === unit.x + dx && c.y === unit.y + dy);
    if (!next || !next.revealed || next.roadblock || next.terrain === "sea") continue;
    if (!hasExit(next, OPPOSITE[dir])) continue;
    if (manhattan(from, next) >= manhattan(from, unit)) candidates.push(next);
  }
  if (!candidates.length) return false;
  const dest = candidates[0];
  unit.x = dest.x;
  unit.y = dest.y;
  planDemonIntents(state);
  return true;
}

function stepToward(state, seat, target) {
  if (!target || seat.realm !== target.realm) return false;
  const here = state.cells.find((c) => c.realm === seat.realm && c.x === seat.x && c.y === seat.y);
  if (!here) return false;
  let best = null;
  let bestDist = manhattan(seat, target);
  for (const dir of exitsAt(here.shape, here.rotation || 0)) {
    if (!sealAllows(here, dir, seat)) continue;
    const [dx, dy] = HEX_STEP[dir];
    const next = state.cells.find((c) => c.realm === seat.realm && c.x === seat.x + dx && c.y === seat.y + dy);
    if (!next || !pathsConnect(here, next, seat)) continue;
    const d = manhattan(next, target);
    if (d < bestDist) {
      bestDist = d;
      best = next;
    }
  }
  if (!best) return false;
  seat.x = best.x;
  seat.y = best.y;
  return true;
}

export function applyShieldAndDamage(state, seat, rawDamage, { sourceName = "攻擊", freeze = false, boss = null, adjustAxisFn }) {
  let remaining = Math.max(0, Math.floor(Number(rawDamage) || 0));
  let blocked = 0;
  if ((seat.shield || 0) > 0 && remaining > 0) {
    blocked = Math.min(seat.shield, remaining);
    seat.shield -= blocked;
    remaining -= blocked;
  }

  let reflected = 0;
  if ((seat.reflect || 0) > 0 && (blocked > 0 || remaining > 0)) {
    reflected = seat.reflect;
    seat.reflect = 0;
    if (boss && !boss.defeated) {
      damageBoss(state, reflected, { breakPower: 1, source: seat });
      log(state, `🛡 ${seat.name}的神盾反傷！反彈 ${reflected} 點傷害給${boss.name}！`);
    }
  }

  if (freeze && remaining > 0) {
    seat.zeroSteps = true;
    log(state, `${seat.name}受到石化凝視影響，下回合無法移動！`);
  }

  if (remaining <= 0) {
    log(state, `🛡 ${seat.name}用護盾完全擋下了${sourceName}（吸收 ${blocked} 點）！`);
    return { blocked, damage: 0, reflected };
  }

  // Apply unblocked damage to axes (choosing highest safe axis for crisp PvE pacing).
  const keys = ["guard", "might", "spirit", "mind", "speed"];
  for (let i = 0; i < remaining; i += 1) {
    if (seat.defeated) break;
    const safe = keys.filter((k) => (seat.axes?.[k] || 0) > 1).sort((a, b) => seat.axes[b] - seat.axes[a]);
    const pick = safe[0] || keys.slice().sort((a, b) => (seat.axes?.[b] || 0) - (seat.axes?.[a] || 0))[0];
    if (adjustAxisFn) adjustAxisFn(state, seat, pick, -1);
  }
  log(state, `💥 ${seat.name}被${sourceName}命中！${blocked ? `護盾吸收 ${blocked} 點，` : ""}承受 ${remaining} 點實傷。`);
  return { blocked, damage: remaining, reflected };
}

export function resolveTacticalCard(state, seat, card, { drawCard, adjustAxis, checkWin }) {
  const bonusDmg = seat.warCry || 0;
  const bonusBreak = seat.warCryBreak || 0;
  const consumeWarCry = () => {
    seat.warCry = 0;
    seat.warCryBreak = 0;
  };

  if (card.id === "war-cry") {
    seat.warCry = (seat.warCry || 0) + 3;
    seat.warCryBreak = (seat.warCryBreak || 0) + 1;
    seat.speed = (seat.speed || 0) + 1;
    log(state, `🔥 ${seat.name}施放「阿瑞斯戰吼」：下次攻擊傷害 +3、破防 +1，且額外 +1 步！`);
    return { ok: true, cardId: card.id };
  }

  if (card.id === "aegis-guard") {
    seat.shield = (seat.shield || 0) + 3;
    seat.reflect = (seat.reflect || 0) + 2;
    log(state, `🛡 ${seat.name}舉起「神盾格擋」：獲得 3 點護盾與 2 點反傷！`);
    return { ok: true, cardId: card.id };
  }

  if (card.id === "fate-parry") {
    seat.shield = (seat.shield || 0) + 2;
    seat.speed = (seat.speed || 0) + 1;
    seat.rollMod = (seat.rollMod || 0) + 2;
    log(state, `✨ ${seat.name}打出「命運反轉」：護盾 +2、步數 +1、下次擲骰 +2！`);
    return { ok: true, cardId: card.id };
  }

  if (card.id === "blink-step") {
    seat.speed = (seat.speed || 0) + 2;
    const drawn = drawCard ? drawCard(state, seat) : null;
    log(state, `⚡ ${seat.name}發動「赫耳墨斯瞬步」：步數 +2${drawn ? "並抽 1 張牌" : ""}！`);
    return { ok: true, cardId: card.id, drawn };
  }

  if (card.id === "ambrosia") {
    const keys = ["might", "guard", "speed", "spirit", "mind"];
    const lowest = keys
      .filter((k) => (seat.axes?.[k] || 0) > 0 && seat.axes[k] < (seat.baseAxes?.[k] ?? 6))
      .sort((a, b) => seat.axes[a] - seat.axes[b])[0];
    if (lowest && adjustAxis) adjustAxis(state, seat, lowest, 1);
    seat.shield = (seat.shield || 0) + 2;
    log(state, `🍯 ${seat.name}服下「奧林匹斯甘露」：護盾 +2${lowest ? "並回復 1 點受損五維" : ""}！`);
    return { ok: true, cardId: card.id };
  }

  if (card.id === "athena-feint") {
    const boss = state.boss;
    const drew = drawCard ? drawCard(state, seat) : null;
    if (boss && !boss.defeated && !boss.stunned) {
      interruptBoss(state, `${seat.name}以「雅典娜洞悉」看破並反制`);
    } else {
      seat.shield = (seat.shield || 0) + 2;
      log(state, `${seat.name}使用「雅典娜洞悉」取得戰術先機（護盾 +2${drew ? "、抽 1 牌" : ""}）。`);
    }
    return { ok: true, cardId: card.id, drawn: drew };
  }

  if (card.id === "styx-chain") {
    const boss = state.boss && !state.boss.defeated ? state.boss : null;
    if (boss) {
      boss.weakened = (boss.weakened || 0) + 2;
      if (boss.intent && boss.intent.damage > 0) {
        boss.intent.damage = Math.max(1, boss.intent.damage - 2);
      }
      damageBoss(state, 1 + bonusDmg, { breakPower: 1 + bonusBreak, source: seat });
      consumeWarCry();
      log(state, `⛓ ${seat.name}甩出「冥河鎖鏈」束縛${boss.name}！其下輪傷害 -2！`);
      if (checkWin) checkWin(state);
      return { ok: true, cardId: card.id };
    }
    const foe = nearestFoe(state, seat, 2);
    if (foe && adjustAxis) {
      adjustAxis(state, foe, "might", -1);
      log(state, `⛓ ${seat.name}用「冥河鎖鏈」削弱了${foe.name}！`);
    }
    return { ok: true, cardId: card.id };
  }

  if (card.id === "charge-strike") {
    const boss = state.boss && !state.boss.defeated ? state.boss : null;
    if (boss && boss.realm === seat.realm) {
      if (manhattan(seat, boss) > 0) stepToward(state, seat, boss);
      const dmg = 3 + bonusDmg;
      damageBoss(state, dmg, { breakPower: 1 + bonusBreak, source: seat });
      consumeWarCry();
      if (checkWin) checkWin(state);
      return { ok: true, cardId: card.id };
    }
    const foe = nearestFoe(state, seat, 2);
    if (foe) {
      if (manhattan(seat, foe) > 0) stepToward(state, seat, foe);
      if (adjustAxis) adjustAxis(state, foe, "guard", -(2 + bonusDmg));
      consumeWarCry();
      log(state, `⚔ ${seat.name}「奧林匹斯衝鋒」重創${foe.name}！`);
      if (checkWin) checkWin(state);
      return { ok: true, cardId: card.id };
    }
    seat.speed = (seat.speed || 0) + 1;
    seat.warCry = (seat.warCry || 0) + 2;
    log(state, `${seat.name}蓄勢衝鋒（步數 +1、下次傷害 +2）。`);
    return { ok: true, cardId: card.id };
  }

  if (card.id === "shockwave") {
    const boss = bossInRange(state, seat, 2);
    const foe = nearestFoe(state, seat, 1);
    if (!boss && !foe) {
      return { ok: false, reason: "2 格內沒有可震盪的首領或小惡魔。" };
    }
    if (boss) {
      damageBoss(state, 2 + bonusDmg, { breakPower: 2 + bonusBreak, source: seat });
      consumeWarCry();
    }
    if (foe) {
      const pushed = knockbackUnit(state, foe, seat);
      if (adjustAxis) adjustAxis(state, foe, "guard", -2);
      log(state, `💥 ${seat.name}的「青銅震盪波」轟飛了${foe.name}${pushed ? "（擊退 1 格）" : ""}！`);
    }
    if (checkWin) checkWin(state);
    return { ok: true, cardId: card.id };
  }

  if (card.id === "sun-arrow") {
    const boss = bossInRange(state, seat, 2) || (state.boss && !state.boss.defeated ? state.boss : null);
    const foe = nearestFoe(state, seat, 2);
    if (boss && boss.realm === seat.realm && manhattan(seat, boss) <= 2) {
      damageBoss(state, 3 + bonusDmg, { breakPower: 1 + bonusBreak, source: seat });
      consumeWarCry();
      if (checkWin) checkWin(state);
      return { ok: true, cardId: card.id };
    }
    if (foe) {
      if (adjustAxis) adjustAxis(state, foe, "guard", -(2 + bonusDmg));
      consumeWarCry();
      log(state, `🏹 ${seat.name}射出「阿波羅烈陽箭」遠程貫穿${foe.name}！`);
      if (checkWin) checkWin(state);
      return { ok: true, cardId: card.id };
    }
    return { ok: false, reason: "同界 2 格內沒有首領或敵人可射擊。" };
  }

  if (card.id === "double-edge") {
    const boss = bossInRange(state, seat, 1);
    if (boss) {
      const execute = boss.stunned ? 6 : 2;
      damageBoss(state, execute + bonusDmg, { breakPower: 1 + bonusBreak, source: seat });
      consumeWarCry();
      if (boss.stunned) log(state, `⚔ ${seat.name}觸發「雙重連斬」破防處決！`);
      if (checkWin) checkWin(state);
      return { ok: true, cardId: card.id };
    }
    const foe = nearestFoe(state, seat, 1);
    if (foe) {
      if (adjustAxis) adjustAxis(state, foe, "guard", -(2 + bonusDmg));
      consumeWarCry();
      log(state, `⚔ ${seat.name}以「雙重連斬」劈砍${foe.name}！`);
      if (checkWin) checkWin(state);
      return { ok: true, cardId: card.id };
    }
    return { ok: false, reason: "附近 1 格內沒有可連斬的目標。" };
  }

  if (card.id === "pyre-burst") {
    if ((seat.axes?.guard || 0) <= 1) return { ok: false, reason: "護體只剩 1，無法承受烈焰獻祭。" };
    if (adjustAxis) adjustAxis(state, seat, "guard", -1);
    const dmg = 4 + bonusDmg;
    let hitAny = false;
    if (state.boss && !state.boss.defeated && state.boss.realm === seat.realm) {
      damageBoss(state, dmg, { breakPower: 2 + bonusBreak, source: seat });
      hitAny = true;
    }
    for (const foe of state.foes || []) {
      if (foe.defeated || foe.realm !== seat.realm) continue;
      if (adjustAxis) adjustAxis(state, foe, "guard", -dmg);
      hitAny = true;
    }
    consumeWarCry();
    log(state, `🔥 ${seat.name}引爆「烈焰獻祭」（自損 1 護體），${hitAny ? "席捲同界所有敵軍！" : "但同界沒有敵軍！"}`);
    if (checkWin) checkWin(state);
    return { ok: true, cardId: card.id };
  }

  return { ok: false, reason: "這張戰術牌尚未定義效果。" };
}
