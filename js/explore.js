import { shuffle } from "./cards.js";

/** Drawn when a map tile is developed. Separate from the battle deck. */
export const EXPLORE = {
  ration: {
    id: "ration",
    kind: "item",
    symbol: "ship",
    typeLabel: "道具",
    name: "旅人乾糧",
    text: "回復 1 點生命。",
    effect: "heal",
    amount: 1,
  },
  spearGift: {
    id: "spearGift",
    kind: "item",
    symbol: "shield",
    typeLabel: "道具",
    name: "拾得的短矛",
    text: "青銅短矛入手。",
    effect: "grant",
    card: "spear",
  },
  branch: {
    id: "branch",
    kind: "item",
    symbol: "laurel",
    typeLabel: "道具",
    name: "橄欖枝",
    text: "獲得 1 點減傷，直到你的下個回合。",
    effect: "guard",
    amount: 1,
  },
  beacon: {
    id: "beacon",
    kind: "event",
    symbol: "flame",
    typeLabel: "事件",
    name: "未熄的烽火",
    text: "有人提起還沒走完的歸航。",
    storyId: "odyssey",
  },
  mazeWhisper: {
    id: "mazeWhisper",
    kind: "event",
    symbol: "maze",
    typeLabel: "事件",
    name: "迷宮低語",
    text: "斬怪的故事只留了題目。",
    storyId: "perseus",
  },
  siegeDrum: {
    id: "siegeDrum",
    kind: "event",
    symbol: "helm",
    typeLabel: "事件",
    name: "城牆鼓聲",
    text: "圍城的故事只留了題目。",
    storyId: "troy",
  },
  ferry: {
    id: "ferry",
    kind: "event",
    symbol: "trident",
    typeLabel: "事件",
    name: "冥河渡口",
    text: "冥途的故事只留了題目。",
    storyId: "underworld",
  },
  salt: {
    id: "salt",
    kind: "curse",
    symbol: "column",
    typeLabel: "詛咒",
    name: "鹽風",
    text: "失去 1 點生命。",
    effect: "harm",
    amount: 1,
  },
  fog: {
    id: "fog",
    kind: "curse",
    symbol: "olive",
    typeLabel: "詛咒",
    name: "迷霧",
    text: "失去 1 點移動。",
    effect: "lose-mp",
    amount: 1,
  },
  rust: {
    id: "rust",
    kind: "curse",
    symbol: "bolt",
    typeLabel: "詛咒",
    name: "鏽蝕",
    text: "本回合攻擊 -1。",
    effect: "atk-down",
    amount: 1,
  },
  tide: {
    id: "tide",
    kind: "curse",
    symbol: "wave",
    typeLabel: "詛咒",
    name: "逆潮",
    text: "失去 1 點移動。",
    effect: "lose-mp",
    amount: 1,
  },
};

export const EXPLORE_LIST = Object.values(EXPLORE);
export const EXPLORE_IDS = EXPLORE_LIST.map((card) => card.id);

export function cardForSymbol(symbol) {
  return EXPLORE_LIST.find((card) => card.symbol === symbol) || null;
}

export function buildExploreDeck(rng = Math.random) {
  return shuffle([...EXPLORE_IDS, "ration", "salt"], rng);
}
