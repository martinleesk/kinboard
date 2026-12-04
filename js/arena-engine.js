/**
 * Kinboard Arena — Mythic Card Battler Core Engine (神裔對決 · 純卡牌對戰核心).
 *
 * Pure, framework-free state machine:
 * - 6 playable Greek Heroes with unique Signature Cards & Hero Powers
 * - 3 escalating Mythic Bosses (Medusa -> Cerberus -> Kronos) with Telegraphed Intents
 * - Energy, Shield, Reflect, Strength, Break/Stun (1.5x vuln), and Post-Boss 3-pick Rewards
 */
import { shuffle } from "./cards.js";

export const ARENA_HEROES = [
  {
    id: "heracles",
    name: "赫拉克勒斯",
    title: "奧林匹斯力士",
    hp: 68,
    cut: "./assets/select/heracles-cut.png",
    face: "./assets/select/heracles-face.jpg",
    accent: "#e88b48",
    powerName: "十二試煉",
    powerDesc: "消耗 1 能量：本回合獲得 +3 力量（所有攻擊 +3 傷害）。",
    powerCost: 1,
    signatureCard: "lion-cleave",
    blurb: "高血量猛攻型。用爆發力量與破防重擊輾壓首領。",
  },
  {
    id: "athena",
    name: "雅典娜",
    title: "智慧與戰神",
    hp: 60,
    cut: "./assets/select/athena-cut.png",
    face: "./assets/select/athena-face.jpg",
    accent: "#e6c56a",
    powerName: "雅典娜之盾",
    powerDesc: "消耗 1 能量：獲得 8 點護盾並抽 1 張牌。",
    powerCost: 1,
    signatureCard: "gorgon-counter",
    blurb: "攻守兼備。精準疊盾反制大招，靠抽牌打出流暢連擊。",
  },
  {
    id: "zeus",
    name: "宙斯",
    title: "雷霆天父",
    hp: 58,
    cut: "./assets/select/zeus-cut.png",
    face: "./assets/select/zeus-face.jpg",
    accent: "#6bc5ff",
    powerName: "天罰落雷",
    powerDesc: "消耗 1 能量：造成 7 點雷傷與 1 點破防。",
    powerCost: 1,
    signatureCard: "zeus-bolt",
    blurb: "極致破防爆發。連續雷霆擊潰首領架勢並打出處決。",
  },
  {
    id: "perseus",
    name: "珀爾修斯",
    title: "斬怪英雄",
    hp: 60,
    cut: "./assets/select/perseus-cut.png",
    face: "./assets/select/perseus-face.jpg",
    accent: "#5cd6a9",
    powerName: "鏡盾反折",
    powerDesc: "消耗 1 能量：獲得 6 點護盾與 6 點反傷。",
    powerCost: 1,
    signatureCard: "winged-flurry",
    blurb: "靈活連擊與反傷專家。讓首領的猛攻反噬自身。",
  },
  {
    id: "poseidon",
    name: "波塞冬",
    title: "怒海之主",
    hp: 64,
    cut: "./assets/select/poseidon-cut.png",
    face: "./assets/select/poseidon-face.jpg",
    accent: "#3aa6c9",
    powerName: "怒潮衝擊",
    powerDesc: "消耗 1 能量：造成 6 點傷害、獲得 5 點護盾並破防 1。",
    powerCost: 1,
    signatureCard: "trident-surge",
    blurb: "穩健控場。怒潮同時破防兼顧防禦，不怕持久戰。",
  },
  {
    id: "hades",
    name: "哈迪斯",
    title: "冥府之王",
    hp: 62,
    cut: "./assets/select/hades-cut.png",
    face: "./assets/select/hades-face.jpg",
    accent: "#c86bd6",
    powerName: "冥河汲魂",
    powerDesc: "消耗 1 能量：造成 6 點傷害並回復 4 點生命。",
    powerCost: 1,
    signatureCard: "styx-reap",
    blurb: "吸血續航與詛咒削弱。越打越強、越戰越穩。",
  },
];

export const ARENA_CARDS = {
  // --- Core Starter Cards ---
  strike: {
    id: "strike",
    name: "青銅斬擊",
    type: "attack",
    tag: "攻擊",
    cost: 1,
    icon: "⚔",
    art: "./assets/cards/card-item.jpg",
    desc: "造成 7 點傷害。",
    damage: 7,
  },
  defend: {
    id: "defend",
    name: "圓盾格擋",
    type: "defense",
    tag: "防禦",
    cost: 1,
    icon: "🛡",
    art: "./assets/cards/card-item.jpg",
    desc: "獲得 7 點護盾。",
    shield: 7,
  },
  bash: {
    id: "bash",
    name: "震盪重擊",
    type: "attack",
    tag: "破防",
    cost: 2,
    icon: "💥",
    art: "./assets/cards/card-item.jpg",
    desc: "造成 10 點傷害與 2 點破防，直接打斷蓄力大招！",
    damage: 10,
    breakPower: 2,
  },
  "swift-step": {
    id: "swift-step",
    name: "神諭疾步",
    type: "skill",
    tag: "抽牌",
    cost: 0,
    icon: "⚡",
    art: "./assets/cards/card-event.jpg",
    desc: "抽 2 張牌並獲得 3 點護盾。",
    draw: 2,
    shield: 3,
  },

  // --- Hero Signature Cards ---
  "lion-cleave": {
    id: "lion-cleave",
    name: "獅王碎岩",
    type: "attack",
    tag: "專屬",
    cost: 2,
    icon: "🦁",
    art: "./assets/cards/card-item.jpg",
    desc: "造成 14 點重傷與 2 點破防（力量加成兩倍）。",
    damage: 14,
    breakPower: 2,
    strengthScale: 2,
  },
  "gorgon-counter": {
    id: "gorgon-counter",
    name: "戈耳工神盾",
    type: "defense",
    tag: "專屬",
    cost: 1,
    icon: "🦉",
    art: "./assets/cards/card-event.jpg",
    desc: "獲得 10 點護盾、6 點反傷，並抽 1 張牌。",
    shield: 10,
    reflect: 6,
    draw: 1,
  },
  "zeus-bolt": {
    id: "zeus-bolt",
    name: "奧林匹斯雷霆",
    type: "attack",
    tag: "專屬",
    cost: 1,
    icon: "🌩",
    art: "./assets/cards/card-event.jpg",
    desc: "造成 9 點雷傷與 2 點破防；若擊破架勢，回復 1 點能量！",
    damage: 9,
    breakPower: 2,
    energyOnBreak: 1,
  },
  "winged-flurry": {
    id: "winged-flurry",
    name: "飛翼三連斬",
    type: "attack",
    tag: "專屬",
    cost: 1,
    icon: "🪶",
    art: "./assets/cards/card-item.jpg",
    desc: "連續造成 3 次 4 點傷害（每次吃滿力量加成）。",
    damage: 4,
    hits: 3,
  },
  "trident-surge": {
    id: "trident-surge",
    name: "三叉戟巨浪",
    type: "attack",
    tag: "專屬",
    cost: 2,
    icon: "🔱",
    art: "./assets/cards/card-event.jpg",
    desc: "造成 11 點傷害、獲得 8 點護盾與 2 點破防。",
    damage: 11,
    shield: 8,
    breakPower: 2,
  },
  "styx-reap": {
    id: "styx-reap",
    name: "冥府收割",
    type: "attack",
    tag: "專屬",
    cost: 2,
    icon: "💀",
    art: "./assets/cards/card-curse.jpg",
    desc: "造成 11 點傷害、使首領虛弱（傷害 -4）並回復 5 HP。",
    damage: 11,
    weaken: 4,
    heal: 5,
  },

  // --- Reward Pool Mythic Cards ---
  "war-cry": {
    id: "war-cry",
    name: "阿瑞斯戰吼",
    type: "power",
    tag: "爆發",
    cost: 1,
    icon: "🔥",
    art: "./assets/cards/card-event.jpg",
    desc: "整場戰鬥永久獲得 +3 力量，並抽 1 張牌。",
    permStrength: 3,
    draw: 1,
  },
  "double-execute": {
    id: "double-execute",
    name: "雙重處決",
    type: "attack",
    tag: "斬殺",
    cost: 1,
    icon: "🗡",
    art: "./assets/cards/card-item.jpg",
    desc: "造成 8 點傷害；若首領處於【破防暈眩】，改為 22 點處決巨傷！",
    damage: 8,
    executeDamage: 22,
  },
  "aegis-wall": {
    id: "aegis-wall",
    name: "金銅神盾壁",
    type: "defense",
    tag: "反傷",
    cost: 1,
    icon: "🛡",
    art: "./assets/cards/card-item.jpg",
    desc: "獲得 12 點護盾與 8 點反傷。",
    shield: 12,
    reflect: 8,
  },
  "athena-feint": {
    id: "athena-feint",
    name: "雅典娜洞悉",
    type: "skill",
    tag: "反制",
    cost: 1,
    icon: "👁",
    art: "./assets/cards/card-event.jpg",
    desc: "直接打斷並【暈眩】首領（無論是否蓄力），抽 1 張牌！",
    forceStun: true,
    draw: 1,
  },
  "apollo-volley": {
    id: "apollo-volley",
    name: "阿波羅烈陽箭雨",
    type: "attack",
    tag: "連擊",
    cost: 2,
    icon: "☀",
    art: "./assets/cards/card-event.jpg",
    desc: "連續射出 4 支烈陽箭，每支造成 4 點傷害與 1 點破防。",
    damage: 4,
    hits: 4,
    breakPower: 1,
  },
  "ambrosia-cup": {
    id: "ambrosia-cup",
    name: "奧林匹斯甘露",
    type: "skill",
    tag: "回復",
    cost: 1,
    icon: "🍯",
    art: "./assets/cards/card-event.jpg",
    desc: "回復 10 點生命、獲得 6 點護盾並回復 1 點能量。",
    heal: 10,
    shield: 6,
    gainEnergy: 1,
  },
  "pyre-sacrifice": {
    id: "pyre-sacrifice",
    name: "普羅米修斯聖火",
    type: "attack",
    tag: "獻祭",
    cost: 0,
    icon: "🔥",
    art: "./assets/cards/card-curse.jpg",
    desc: "0 費高風險！自損 4 HP，造成 16 點巨傷與 2 點破防。",
    selfDamage: 4,
    damage: 16,
    breakPower: 2,
  },
  "hermes-surge": {
    id: "hermes-surge",
    name: "赫耳墨斯神速",
    type: "skill",
    tag: "加速",
    cost: 0,
    icon: "🪽",
    art: "./assets/cards/card-event.jpg",
    desc: "立刻獲得 +2 點能量並抽 2 張牌！",
    gainEnergy: 2,
    draw: 2,
  },
};

export const REWARD_POOL = [
  "war-cry",
  "double-execute",
  "aegis-wall",
  "athena-feint",
  "apollo-volley",
  "ambrosia-cup",
  "pyre-sacrifice",
  "hermes-surge",
];

export const ARENA_BOSSES = [
  {
    id: "medusa",
    stageName: "第一界 · 人界石柱迷宮",
    name: "美杜莎",
    title: "石化魔女",
    art: "./assets/bosses/medusa.jpg",
    bg: "./assets/ui/board-mortal.jpg",
    maxHp: 56,
    maxBreak: 3,
    pattern: [
      { kind: "attack", label: "蛇髮毒噬", damage: 9, shield: 0, interruptible: false },
      { kind: "charge", label: "石化凝視（蓄力大招）", damage: 17, shield: 0, interruptible: true },
      { kind: "guard", label: "青銅蛇鱗", damage: 6, shield: 9, interruptible: false },
    ],
  },
  {
    id: "cerberus",
    stageName: "第二界 · 冥河黑曜石門",
    name: "刻耳柏洛斯",
    title: "冥門三頭犬",
    art: "./assets/bosses/cerberus.jpg",
    bg: "./assets/ui/board-hell.jpg",
    maxHp: 76,
    maxBreak: 4,
    pattern: [
      { kind: "attack", label: "三首連咬", damage: 12, shield: 0, interruptible: false },
      { kind: "guard", label: "煉獄鎖鏈", damage: 8, shield: 10, interruptible: false },
      { kind: "charge", label: "冥火煉獄息（蓄力大招）", damage: 22, shield: 0, interruptible: true },
    ],
  },
  {
    id: "kronos",
    stageName: "最終界 · 奧林匹斯雷雲之巔",
    name: "泰坦王克洛諾斯",
    title: "吞時巨神",
    art: "./assets/bosses/kronos.jpg",
    bg: "./assets/ui/board-heaven.jpg",
    maxHp: 104,
    maxBreak: 4,
    pattern: [
      { kind: "attack", label: "星辰巨鐮", damage: 14, shield: 5, interruptible: false },
      { kind: "charge", label: "時間碎裂（滅世蓄力）", damage: 26, shield: 0, interruptible: true },
      { kind: "guard", label: "泰坦不滅甲", damage: 11, shield: 14, interruptible: false },
    ],
  },
];

export function heroSpec(id) {
  return ARENA_HEROES.find((h) => h.id === id) || ARENA_HEROES[0];
}

function starterDeck(hero) {
  return [
    "strike", "strike", "strike", "strike",
    "defend", "defend", "defend",
    "bash",
    "swift-step",
    hero.signatureCard,
  ];
}

export function createRun(heroId, rng = Math.random) {
  const hero = heroSpec(heroId);
  const state = {
    screen: "battle",
    stage: 0,
    turn: 1,
    rng,
    hero: {
      ...hero,
      hp: hero.hp,
      maxHp: hero.hp,
      shield: 0,
      reflect: 0,
      energy: 3,
      maxEnergy: 3,
      strength: 0,
      tempStrength: 0,
      powerUsed: false,
    },
    masterDeck: starterDeck(hero),
    drawPile: [],
    hand: [],
    discardPile: [],
    boss: null,
    rewardChoices: [],
    events: [],
    outcome: null, // null | "victory" | "defeat"
  };
  startStage(state, 0);
  return state;
}

export function startStage(state, stageIndex) {
  const spec = ARENA_BOSSES[stageIndex];
  state.stage = stageIndex;
  state.turn = 1;
  state.screen = "battle";
  state.rewardChoices = [];
  state.hero.shield = 0;
  state.hero.reflect = 0;
  state.hero.strength = 0;
  state.hero.tempStrength = 0;
  state.hero.energy = state.hero.maxEnergy;
  state.hero.powerUsed = false;

  state.drawPile = shuffle([...state.masterDeck], state.rng);
  state.hand = [];
  state.discardPile = [];

  state.boss = {
    ...spec,
    hp: spec.maxHp,
    shield: 0,
    breakLeft: spec.maxBreak,
    stunned: false,
    weakened: 0,
    patternIndex: 0,
    intent: null,
  };
  planBossIntent(state);
  drawCards(state, 5);
  pushEvent(state, "stage", `${spec.stageName} — ${spec.name}現身！`);
}

function pushEvent(state, kind, text, value = null) {
  state.events.push({ kind, text, value });
  if (state.events.length > 20) state.events.shift();
}

export function planBossIntent(state) {
  const boss = state.boss;
  if (!boss || boss.hp <= 0) return null;
  if (boss.stunned) {
    boss.intent = {
      kind: "stunned",
      label: "破防暈眩（承傷 1.5x）",
      damage: 0,
      shield: 0,
      interruptible: false,
    };
    return boss.intent;
  }
  const step = boss.pattern[boss.patternIndex % boss.pattern.length];
  const dmg = step.damage > 0 ? Math.max(1, step.damage - (boss.weakened || 0)) : 0;
  boss.intent = {
    kind: step.kind,
    label: step.label,
    damage: dmg,
    shield: step.shield || 0,
    interruptible: Boolean(step.interruptible),
  };
  return boss.intent;
}

export function drawCards(state, count) {
  const drawn = [];
  for (let i = 0; i < count; i += 1) {
    if (state.hand.length >= 8) break;
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) break;
      state.drawPile = shuffle(state.discardPile, state.rng);
      state.discardPile = [];
    }
    const id = state.drawPile.pop();
    if (id) {
      state.hand.push(id);
      drawn.push(id);
    }
  }
  return drawn;
}

function hitBoss(state, baseDmg, { breakPower = 0, strengthScale = 1 } = {}) {
  const boss = state.boss;
  const totalStrength = (state.hero.strength || 0) + (state.hero.tempStrength || 0);
  let dmg = Math.max(0, baseDmg + totalStrength * strengthScale);
  if (boss.stunned) dmg = Math.round(dmg * 1.5);

  let blocked = 0;
  if (boss.shield > 0 && dmg > 0) {
    blocked = Math.min(boss.shield, dmg);
    boss.shield -= blocked;
    dmg -= blocked;
  }
  boss.hp = Math.max(0, boss.hp - dmg);

  let broke = false;
  if (boss.hp > 0 && breakPower > 0 && !boss.stunned) {
    if (boss.intent?.interruptible) {
      boss.stunned = true;
      boss.breakLeft = 0;
      boss.shield = 0;
      broke = true;
      planBossIntent(state);
    } else {
      boss.breakLeft = Math.max(0, boss.breakLeft - breakPower);
      if (boss.breakLeft === 0) {
        boss.stunned = true;
        boss.shield = 0;
        broke = true;
        planBossIntent(state);
      }
    }
  }
  return { dealt: dmg, blocked, broke };
}

function checkStageClear(state) {
  if (state.boss.hp > 0) return false;
  if (state.stage >= ARENA_BOSSES.length - 1) {
    state.screen = "victory";
    state.outcome = "victory";
    pushEvent(state, "victory", "🏆 你斬殺了泰坦王克洛諾斯，稱霸三界！");
  } else {
    const picks = shuffle([...REWARD_POOL], state.rng).slice(0, 3);
    state.rewardChoices = picks;
    state.screen = "reward";
    pushEvent(state, "clear", `🏆 擊敗${state.boss.name}！選擇一張眾神賜福卡。`);
  }
  return true;
}

export function playArenaCard(state, handIndex) {
  if (state.screen !== "battle") return { ok: false, reason: "現在不在戰鬥中。" };
  const cardId = state.hand[handIndex];
  const card = ARENA_CARDS[cardId];
  if (!card) return { ok: false, reason: "找不到這張牌。" };
  if (state.hero.energy < card.cost) return { ok: false, reason: "能量不足！" };

  state.hero.energy -= card.cost;
  state.hand.splice(handIndex, 1);
  state.discardPile.push(cardId);

  const fx = {
    cardId,
    dealt: 0,
    shieldGained: 0,
    healed: 0,
    broke: false,
    stunned: false,
    selfDamage: 0,
    cleared: false,
  };

  if (card.selfDamage) {
    state.hero.hp = Math.max(1, state.hero.hp - card.selfDamage);
    fx.selfDamage = card.selfDamage;
  }
  if (card.permStrength) {
    state.hero.strength += card.permStrength;
  }
  if (card.shield) {
    state.hero.shield += card.shield;
    fx.shieldGained += card.shield;
  }
  if (card.reflect) {
    state.hero.reflect += card.reflect;
  }
  if (card.heal) {
    const before = state.hero.hp;
    state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + card.heal);
    fx.healed = state.hero.hp - before;
  }
  if (card.gainEnergy) {
    state.hero.energy += card.gainEnergy;
  }
  if (card.weaken) {
    state.boss.weakened = (state.boss.weakened || 0) + card.weaken;
    planBossIntent(state);
  }
  if (card.forceStun && !state.boss.stunned) {
    state.boss.stunned = true;
    state.boss.breakLeft = 0;
    state.boss.shield = 0;
    fx.broke = true;
    fx.stunned = true;
    planBossIntent(state);
  }

  const hits = card.hits || (card.damage ? 1 : 0);
  const rawDmg = card.executeDamage && state.boss.stunned ? card.executeDamage : (card.damage || 0);
  for (let i = 0; i < hits; i += 1) {
    if (state.boss.hp <= 0) break;
    const res = hitBoss(state, rawDmg, {
      breakPower: card.breakPower || 0,
      strengthScale: card.strengthScale || 1,
    });
    fx.dealt += res.dealt;
    if (res.broke) fx.broke = true;
  }

  if (fx.broke && card.energyOnBreak) {
    state.hero.energy += card.energyOnBreak;
  }
  if (card.draw) {
    drawCards(state, card.draw);
  }

  fx.cleared = checkStageClear(state);
  return { ok: true, fx };
}

export function useHeroPower(state) {
  if (state.screen !== "battle") return { ok: false, reason: "現在不在戰鬥中。" };
  const hero = state.hero;
  if (hero.powerUsed) return { ok: false, reason: "本回合已使用過神技。" };
  if (hero.energy < hero.powerCost) return { ok: false, reason: "能量不足！" };

  hero.energy -= hero.powerCost;
  hero.powerUsed = true;
  const fx = { dealt: 0, shieldGained: 0, healed: 0, broke: false, cleared: false };

  if (hero.id === "heracles") {
    hero.tempStrength += 3;
  } else if (hero.id === "athena") {
    hero.shield += 8;
    fx.shieldGained = 8;
    drawCards(state, 1);
  } else if (hero.id === "zeus") {
    const res = hitBoss(state, 7, { breakPower: 1 });
    fx.dealt = res.dealt;
    fx.broke = res.broke;
  } else if (hero.id === "perseus") {
    hero.shield += 6;
    hero.reflect += 6;
    fx.shieldGained = 6;
  } else if (hero.id === "poseidon") {
    const res = hitBoss(state, 6, { breakPower: 1 });
    hero.shield += 5;
    fx.dealt = res.dealt;
    fx.shieldGained = 5;
    fx.broke = res.broke;
  } else if (hero.id === "hades") {
    const res = hitBoss(state, 6, { breakPower: 0 });
    const before = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + 4);
    fx.dealt = res.dealt;
    fx.healed = hero.hp - before;
  }

  fx.cleared = checkStageClear(state);
  return { ok: true, fx };
}

export function endArenaTurn(state) {
  if (state.screen !== "battle") return { ok: false, reason: "現在不在戰鬥中。" };

  // Discard remaining hand.
  state.discardPile.push(...state.hand);
  state.hand = [];

  const boss = state.boss;
  const hero = state.hero;
  const bossFx = {
    stunnedRecover: false,
    incoming: 0,
    blocked: 0,
    hpLost: 0,
    reflected: 0,
    bossShield: 0,
    cleared: false,
    defeated: false,
  };

  if (boss.stunned) {
    boss.stunned = false;
    boss.breakLeft = boss.maxBreak;
    boss.weakened = 0;
    boss.patternIndex += 1;
    bossFx.stunnedRecover = true;
  } else {
    const intent = boss.intent || planBossIntent(state);
    if (intent.shield > 0) {
      boss.shield += intent.shield;
      bossFx.bossShield = intent.shield;
    }
    if (intent.damage > 0) {
      bossFx.incoming = intent.damage;
      let rem = intent.damage;
      if (hero.shield > 0) {
        const blk = Math.min(hero.shield, rem);
        hero.shield -= blk;
        rem -= blk;
        bossFx.blocked = blk;
      }
      if (hero.reflect > 0) {
        const ref = hitBoss(state, hero.reflect, { breakPower: 1, strengthScale: 0 });
        bossFx.reflected = ref.dealt;
        hero.reflect = 0;
      }
      if (rem > 0) {
        hero.hp = Math.max(0, hero.hp - rem);
        bossFx.hpLost = rem;
      }
    }
    boss.weakened = 0;
    boss.patternIndex += 1;
  }

  if (hero.hp <= 0) {
    state.screen = "defeat";
    state.outcome = "defeat";
    bossFx.defeated = true;
    return { ok: true, bossFx };
  }

  if (checkStageClear(state)) {
    bossFx.cleared = true;
    return { ok: true, bossFx };
  }

  // Next player turn!
  state.turn += 1;
  hero.shield = 0;
  hero.reflect = 0;
  hero.tempStrength = 0;
  hero.energy = hero.maxEnergy;
  hero.powerUsed = false;
  planBossIntent(state);
  drawCards(state, 5);
  return { ok: true, bossFx };
}

export function pickRewardCard(state, cardId) {
  if (state.screen !== "reward") return { ok: false, reason: "現在不在獎勵畫面。" };
  if (cardId && state.rewardChoices.includes(cardId)) {
    state.masterDeck.push(cardId);
  }
  state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + 15);
  startStage(state, state.stage + 1);
  return { ok: true, stage: state.stage };
}
