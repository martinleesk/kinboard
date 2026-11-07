/** Twelve original cards. One copy of each starts in the deck. */
export const HAND_SIZE = 3;

export const CARDS = {
  spear: {
    id: "spear",
    type: "weapon",
    typeLabel: "武器",
    symbol: "shield",
    name: "青銅短矛",
    text: "本回合攻擊 +2。若這一擊已經打出，加成不會補上。",
    warnIfAttacked: true,
    effects: [{ op: "bonusAtk", amount: 2 }],
  },
  sling: {
    id: "sling",
    type: "weapon",
    typeLabel: "武器",
    symbol: "bolt",
    name: "燧石投索",
    text: "對相鄰的敵人造成 1 點傷害。不佔用本回合的攻擊。",
    requires: "adjacent",
    effects: [{ op: "poke", amount: 1 }],
  },
  tempered: {
    id: "tempered",
    type: "weapon",
    typeLabel: "武器",
    symbol: "flame",
    name: "淬火短刃",
    text: "本回合攻擊 +1，然後抽 1 張牌。",
    effects: [{ op: "bonusAtk", amount: 1 }, { op: "draw", amount: 1 }],
  },
  axe: {
    id: "axe",
    type: "weapon",
    typeLabel: "武器",
    symbol: "helm",
    name: "祭儀重斧",
    text: "本回合攻擊 +3。打出後本回合不能再移動。",
    warnIfAttacked: true,
    effects: [{ op: "bonusAtk", amount: 3 }, { op: "lockMove" }],
  },
  shield: {
    id: "shield",
    type: "armor",
    typeLabel: "防具",
    symbol: "laurel",
    name: "橄欖木圓盾",
    text: "回復 1 點生命，並獲得 1 點減傷，直到你的下個回合。",
    effects: [{ op: "heal", amount: 1 }, { op: "guard", amount: 1 }],
  },
  linen: {
    id: "linen",
    type: "armor",
    typeLabel: "防具",
    symbol: "olive",
    name: "亞麻胸甲",
    text: "獲得 2 點減傷，直到你的下個回合。",
    effects: [{ op: "guard", amount: 2 }],
  },
  bandage: {
    id: "bandage",
    type: "armor",
    typeLabel: "防具",
    symbol: "column",
    name: "祭壇繃帶",
    text: "回復 3 點生命。",
    effects: [{ op: "heal", amount: 3 }],
  },
  mirror: {
    id: "mirror",
    type: "armor",
    typeLabel: "防具",
    symbol: "trident",
    name: "反射鏡盾",
    text: "獲得 1 點減傷。下一次你受到傷害時，對攻擊者造成 1 點傷害。",
    effects: [{ op: "guard", amount: 1 }, { op: "reflect", amount: 1 }],
  },
  stride: {
    id: "stride",
    type: "skill",
    typeLabel: "技能",
    symbol: "ship",
    name: "神諭疾步",
    text: "立即獲得 2 點移動。",
    effects: [{ op: "mp", amount: 2 }],
  },
  swap: {
    id: "swap",
    type: "skill",
    typeLabel: "技能",
    symbol: "maze",
    name: "側身換位",
    text: "與相鄰的敵人交換位置。",
    requires: "adjacent",
    effects: [{ op: "swap" }],
  },
  focus: {
    id: "focus",
    type: "skill",
    typeLabel: "技能",
    symbol: "bolt",
    name: "戰前聚焦",
    text: "本回合攻擊 +1。",
    warnIfAttacked: true,
    effects: [{ op: "bonusAtk", amount: 1 }],
  },
  salvage: {
    id: "salvage",
    type: "skill",
    typeLabel: "技能",
    symbol: "olive",
    name: "拾遺",
    text: "抽 2 張牌。",
    effects: [{ op: "draw", amount: 2 }],
  },
};

export const CARD_LIST = Object.values(CARDS);
export const DECK_IDS = CARD_LIST.map((card) => card.id);

export function shuffle(list, rng = Math.random) {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

export function freshDeck(rng = Math.random) {
  return shuffle(DECK_IDS, rng);
}
