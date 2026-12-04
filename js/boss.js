/**
 * Mythic Boss & Enemy Intent Telegraphing Engine (神話首領與敵軍意圖預告).
 *
 * Every story fields an active Mythic Boss with HP, Shield, Stagger (Break)
 * pips, Fury escalation, and telegraphed intents rendered directly onto the
 * board tiles before execution. Players can dodge danger zones, shield/reflect
 * hits, or interrupt charging ultimates to stun the Boss for massive bonus
 * damage.
 */
import { HEX_STEP } from "./paths.js";

export const BOSS_SPECS = {
  odyssey: {
    id: "boss-scylla",
    name: "海怪斯庫拉",
    title: "吞船六首",
    maxHp: 14,
    maxStagger: 3,
    baseShield: 2,
    anchorKey: "strait",
    pattern: [
      { kind: "cleave", label: "觸手橫掃", detail: "橫掃自身與相鄰格，造成 3 點傷害。", damage: 3, radius: 1, interruptible: false },
      { kind: "charge", label: "深淵漩渦（蓄力大招）", detail: "下回合引爆全界大漩渦造成 4 點傷害！使用破防或反制牌可打斷並暈眩！", damage: 4, radius: 2, interruptible: true },
      { kind: "guard", label: "巨礁甲殼", detail: "為自身疊加 4 點護盾，並強化全場小惡魔。", damage: 0, shield: 4, radius: 0, interruptible: false },
    ],
  },
  perseus: {
    id: "boss-medusa",
    name: "美杜莎",
    title: "石化魔女",
    maxHp: 12,
    maxStagger: 2,
    baseShield: 1,
    anchorKey: "mark",
    pattern: [
      { kind: "strike", label: "蛇髮毒噬", detail: "猛擊同格與最近目標，造成 3 點傷害。", damage: 3, radius: 1, interruptible: false },
      { kind: "charge", label: "石化凝視（蓄力大招）", detail: "下回合對預告格釋放 4 點傷害並封鎖移動！可打斷！", damage: 4, radius: 2, interruptible: true, freeze: true },
      { kind: "cleave", label: "迷宮毒霧", detail: "覆蓋自身與鄰格，造成 2 點傷害並疊加 2 點護盾。", damage: 2, shield: 2, radius: 1, interruptible: false },
    ],
  },
  troy: {
    id: "boss-colossus",
    name: "特洛伊巨木戰像",
    title: "攻城神機",
    maxHp: 15,
    maxStagger: 3,
    baseShield: 3,
    anchorKey: "mark",
    pattern: [
      { kind: "guard", label: "青銅盾牆", detail: "架起 4 點厚重護盾，準備衝撞。", damage: 0, shield: 4, radius: 0, interruptible: false },
      { kind: "charge", label: "城門破撞（蓄力大招）", detail: "下回合猛烈撞擊預告格造成 5 點毀滅傷害！可打斷！", damage: 5, radius: 1, interruptible: true },
      { kind: "cleave", label: "城牆箭雨", detail: "覆蓋周圍 2 格造成 2 點傷害。", damage: 2, radius: 2, interruptible: false },
    ],
  },
  underworld: {
    id: "boss-cerberus",
    name: "三頭犬刻耳柏洛斯",
    title: "冥門守衛",
    maxHp: 13,
    maxStagger: 3,
    baseShield: 1,
    anchorKey: "hellStart",
    pattern: [
      { kind: "cleave", label: "冥火吐息", detail: "灼燒自身與鄰格造成 3 點傷害。", damage: 3, radius: 1, interruptible: false },
      { kind: "charge", label: "三首撕裂（蓄力大招）", detail: "下回合撲殺預告格造成 4 點傷害！使用破防牌可打斷！", damage: 4, radius: 2, interruptible: true },
      { kind: "strike", label: "亡魂嚎叫", detail: "強化場上冥府陰魂並對鄰格造成 2 點傷害。", damage: 2, radius: 1, interruptible: false },
    ],
  },
  fleece: {
    id: "boss-ladon",
    name: "守羊巨龍拉冬",
    title: "不眠金龍",
    maxHp: 14,
    maxStagger: 3,
    baseShield: 2,
    anchorKey: "mark",
    pattern: [
      { kind: "cleave", label: "龍炎掃射", detail: "噴吐金焰覆蓋鄰格造成 3 點傷害。", damage: 3, radius: 1, interruptible: false },
      { kind: "guard", label: "金鱗反甲", detail: "獲得 3 點護盾與 2 點反傷。", damage: 0, shield: 3, reflect: 2, radius: 0, interruptible: false },
      { kind: "charge", label: "焚天龍息（蓄力大招）", detail: "下回合全範圍龍息造成 5 點傷害！可打斷！", damage: 5, radius: 2, interruptible: true },
    ],
  },
  titan: {
    id: "boss-kronos",
    name: "泰坦王克洛諾斯",
    title: "吞時巨神",
    maxHp: 16,
    maxStagger: 3,
    baseShield: 3,
    anchorKey: "heavenMark",
    pattern: [
      { kind: "strike", label: "巨鐮斬擊", detail: "斬擊鄰近區域造成 3 點傷害。", damage: 3, radius: 1, interruptible: false },
      { kind: "charge", label: "時間碎裂（蓄力大招）", detail: "下回合撕裂時空造成 5 點傷害！必須打斷或開盾硬扛！", damage: 5, radius: 2, interruptible: true },
      { kind: "guard", label: "泰坦神軀", detail: "回復 4 點護盾並喚醒泰坦殘軍。", damage: 0, shield: 4, radius: 0, interruptible: false },
    ],
  },
};

function log(state, text) {
  state.log.push({ text });
}

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function cellsWithin(state, origin, radius) {
  if (!origin) return [];
  return (state.cells || [])
    .filter((cell) => cell.revealed && cell.terrain !== "sea" && cell.realm === origin.realm && manhattan(origin, cell) <= radius)
    .map((cell) => ({ realm: cell.realm, x: cell.x, y: cell.y }));
}

function resolveAnchor(state, anchorKey) {
  const anchors = state.mapAnchors || {};
  if (anchorKey === "hellStart") {
    const hell = state.cells.find((cell) => cell.role === "start" && cell.realm === "hell");
    if (hell) return { realm: hell.realm, x: hell.x, y: hell.y };
  }
  const spot = anchors[anchorKey] || anchors.mark || state.cells[0];
  return spot ? { realm: spot.realm, x: spot.x, y: spot.y } : { realm: "mortal", x: 2, y: 0 };
}

export function spawnStoryBoss(state) {
  const spec = BOSS_SPECS[state.storyId] || BOSS_SPECS.odyssey;
  const spot = resolveAnchor(state, spec.anchorKey);
  const boss = {
    id: spec.id,
    name: spec.name,
    title: spec.title,
    kind: "boss",
    realm: spot.realm,
    x: spot.x,
    y: spot.y,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    stagger: spec.maxStagger,
    maxStagger: spec.maxStagger,
    shield: spec.baseShield,
    reflect: 0,
    fury: 0,
    weakened: 0,
    stunned: false,
    defeated: false,
    patternIndex: 0,
    intent: null,
  };
  state.boss = boss;
  planBossIntent(state);
  planDemonIntents(state);
  log(state, `神話首領「${boss.name}（${boss.title}）」降臨戰場！HP ${boss.hp}／破防 ${boss.stagger}。`);
  return boss;
}

export function planBossIntent(state) {
  const boss = state?.boss;
  if (!boss || boss.defeated) {
    if (boss) boss.intent = null;
    return null;
  }
  if (boss.stunned) {
    boss.intent = {
      kind: "stunned",
      label: "破防暈眩",
      detail: "首領被擊破架勢，本輪無法攻擊且承受傷害 +2！",
      damage: 0,
      interruptible: false,
      targetCells: [],
    };
    return boss.intent;
  }
  const spec = BOSS_SPECS[state.storyId] || BOSS_SPECS.odyssey;
  const step = spec.pattern[boss.patternIndex % spec.pattern.length];
  const furyBonus = Math.floor((boss.fury || 0) / 2);
  const dmg = step.damage > 0 ? Math.max(1, step.damage + furyBonus - (boss.weakened || 0)) : 0;
  let targetCells = [];
  if (step.damage > 0) {
    targetCells = cellsWithin(state, boss, step.radius || 0);
    // Also lock onto the closest living hero in the same realm if outside base radius.
    const sameRealmHeroes = (state.seats || [])
      .filter((seat) => !seat.defeated && seat.realm === boss.realm)
      .sort((a, b) => manhattan(boss, a) - manhattan(boss, b));
    if (sameRealmHeroes[0] && !targetCells.some((c) => c.x === sameRealmHeroes[0].x && c.y === sameRealmHeroes[0].y)) {
      targetCells.push({ realm: sameRealmHeroes[0].realm, x: sameRealmHeroes[0].x, y: sameRealmHeroes[0].y });
    }
  }
  boss.intent = {
    kind: step.kind,
    label: step.label,
    detail: step.detail,
    damage: dmg,
    shield: step.shield || 0,
    reflect: step.reflect || 0,
    freeze: Boolean(step.freeze),
    interruptible: Boolean(step.interruptible),
    targetCells,
  };
  return boss.intent;
}

export function planDemonIntents(state) {
  for (const demon of state.lesserDemons?.units || []) {
    if (demon.defeated) {
      demon.intent = null;
      continue;
    }
    const targetCells = [{ realm: demon.realm, x: demon.x, y: demon.y }];
    for (const [dx, dy] of Object.values(HEX_STEP)) {
      const hasHero = (state.seats || []).some(
        (seat) => !seat.defeated && seat.realm === demon.realm && seat.x === demon.x + dx && seat.y === demon.y + dy,
      );
      if (hasHero) targetCells.push({ realm: demon.realm, x: demon.x + dx, y: demon.y + dy });
    }
    demon.intent = {
      kind: "strike",
      label: `${demon.name}伏擊`,
      damage: Math.max(1, Math.floor((demon.axes?.might || 2) / 2)),
      targetCells,
    };
  }
}

export function telegraphedWarnings(state, realm, x, y) {
  const warnings = [];
  const boss = state?.boss;
  if (boss && !boss.defeated && boss.intent?.damage > 0) {
    const hit = (boss.intent.targetCells || []).some((cell) => cell.realm === realm && cell.x === x && cell.y === y);
    if (hit) {
      warnings.push({
        sourceId: boss.id,
        sourceName: boss.name,
        kind: boss.intent.kind,
        label: boss.intent.label,
        damage: boss.intent.damage,
        interruptible: Boolean(boss.intent.interruptible),
      });
    }
  }
  for (const demon of state?.lesserDemons?.units || []) {
    if (demon.defeated || !demon.intent?.damage) continue;
    const hit = (demon.intent.targetCells || []).some((cell) => cell.realm === realm && cell.x === x && cell.y === y);
    if (hit) {
      warnings.push({
        sourceId: demon.id,
        sourceName: demon.name,
        kind: "demon",
        label: demon.intent.label,
        damage: demon.intent.damage,
        interruptible: false,
      });
    }
  }
  return warnings;
}

export function interruptBoss(state, reason = "打斷") {
  const boss = state?.boss;
  if (!boss || boss.defeated) return { ok: false, reason: "場上沒有存活的首領。" };
  if (boss.stunned) return { ok: false, reason: "首領已經處於破防暈眩狀態。" };
  boss.stunned = true;
  boss.stagger = 0;
  boss.shield = 0;
  planBossIntent(state);
  log(state, `⚡ ${reason}！${boss.name}架勢崩潰進入【破防暈眩】，預告攻擊取消且承傷 +2！`);
  return { ok: true, stunned: true };
}

export function damageBoss(state, rawAmount, { breakPower = 0, source = null } = {}) {
  const boss = state?.boss;
  if (!boss || boss.defeated) return { ok: false, reason: "首領已經倒下。" };
  const stunBonus = boss.stunned ? 2 : 0;
  let remaining = Math.max(0, Math.floor(Number(rawAmount) || 0) + stunBonus);
  let blocked = 0;
  if (boss.shield > 0 && remaining > 0) {
    blocked = Math.min(boss.shield, remaining);
    boss.shield -= blocked;
    remaining -= blocked;
  }
  const dealt = remaining;
  boss.hp = Math.max(0, boss.hp - dealt);

  let broke = false;
  if (!boss.defeated && boss.hp > 0 && breakPower > 0 && !boss.stunned) {
    if (boss.intent?.interruptible) {
      interruptBoss(state, `${source?.name || "英雄"}打斷了${boss.intent.label}`);
      broke = true;
    } else {
      boss.stagger = Math.max(0, boss.stagger - breakPower);
      if (boss.stagger === 0) {
        interruptBoss(state, `${source?.name || "英雄"}擊破了${boss.name}的防禦條`);
        broke = true;
      }
    }
  }

  let reflected = 0;
  if (boss.reflect > 0 && source && !source.defeated && dealt + blocked > 0) {
    reflected = boss.reflect;
    boss.reflect = 0;
  }

  if (boss.hp <= 0) {
    boss.defeated = true;
    boss.intent = null;
    log(state, `🏆 ${source?.name || "英雄"}給予致命一擊，斬殺了神話首領「${boss.name}」！`);
    if (state.storyId === "perseus" && state.goal?.monster) {
      state.goal.monster.defeated = true;
    }
  } else {
    log(state, `${source?.name || "英雄"}對${boss.name}造成 ${dealt} 點傷害${blocked ? `（${blocked} 點被護盾吸收）` : ""}，剩餘 HP ${boss.hp}/${boss.maxHp}。`);
  }

  return { ok: true, dealt, blocked, broke, reflected, defeated: boss.defeated, hp: boss.hp };
}

export function executeBossIntent(state, applySeatHit) {
  const boss = state?.boss;
  if (!boss || boss.defeated || state.winner || state.phase === "over") return { ok: false, skipped: true };

  if (boss.stunned) {
    boss.stunned = false;
    boss.stagger = boss.maxStagger;
    boss.weakened = 0;
    boss.patternIndex = (boss.patternIndex + 1) % (BOSS_SPECS[state.storyId]?.pattern.length || 3);
    log(state, `${boss.name}從暈眩中甦醒，重整架勢！`);
    planBossIntent(state);
    return { ok: true, recovered: true, hits: [] };
  }

  const intent = boss.intent || planBossIntent(state);
  const hits = [];
  if (intent.shield > 0) {
    boss.shield = (boss.shield || 0) + intent.shield;
  }
  if (intent.reflect > 0) {
    boss.reflect = (boss.reflect || 0) + intent.reflect;
  }

  if (intent.damage > 0) {
    for (const seat of state.seats || []) {
      if (seat.defeated) continue;
      const inZone = (intent.targetCells || []).some(
        (cell) => cell.realm === seat.realm && cell.x === seat.x && cell.y === seat.y,
      );
      if (!inZone) continue;
      const outcome = applySeatHit(state, seat, intent.damage, {
        sourceName: `${boss.name}的${intent.label}`,
        freeze: Boolean(intent.freeze),
        boss,
      });
      hits.push({ seatId: seat.id, ...outcome });
    }
    if (!hits.length) {
      log(state, `${boss.name}施展了「${intent.label}」，但眾英雄成功走位閃避！`);
    }
  } else {
    log(state, `${boss.name}施展了「${intent.label}」（護盾 ${boss.shield}）。`);
  }

  boss.fury = (boss.fury || 0) + 1;
  boss.weakened = 0;
  boss.patternIndex = (boss.patternIndex + 1) % (BOSS_SPECS[state.storyId]?.pattern.length || 3);
  if (!boss.defeated) {
    planBossIntent(state);
    planDemonIntents(state);
  }
  return { ok: true, intent: intent.label, hits };
}
