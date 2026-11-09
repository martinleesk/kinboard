import { RACES } from "./races.js";

/** Codex pentagon. Base values sit between 2 and 6. A live value of 0 is death. */
export const AXIS_MIN = 2;
export const AXIS_MAX = 6;
export const STAT_AXES = [
  { key: "might", label: "力量" },
  { key: "guard", label: "防禦" },
  { key: "speed", label: "速度" },
  { key: "spirit", label: "精神" },
  { key: "mind", label: "智力" },
];

/** One illustrated hero for each bloodline. Passives stay on the race. */
export const HEROES = [
  {
    id: "heracles",
    name: "赫拉克勒斯",
    english: "Heracles",
    epithet: "力士",
    token: "赫",
    raceId: "mortal",
    realm: "mortal",
    portrait: "./assets/heroes/heracles.jpg",
    pawn: "./assets/heroes/heracles.jpg",
    figure: "./assets/pieces/heracles.png",
    standeeFace: "42% 24%",
    blurb: "披著獅皮，把試煉當成回家的路。",
    axes: { might: 6, guard: 4, speed: 3, spirit: 2, mind: 2 },
    stats: { hp: 6, atk: 2, guard: 0 },
    skillName: "十二試煉",
    skill: "近戰以 2 點攻擊結算。擊倒之後，血脈被動會把生命拉回來。",
  },
  {
    id: "perseus",
    name: "珀爾修斯",
    english: "Perseus",
    epithet: "斬怪者",
    token: "珀",
    raceId: "demigod",
    realm: "mortal",
    portrait: "./assets/heroes/perseus.jpg",
    pawn: "./assets/heroes/perseus.jpg",
    figure: "./assets/pieces/perseus.png",
    standeeFace: "46% 22%",
    blurb: "鏡盾與飛翼涼鞋還在，腳步比旁人多一步。",
    axes: { might: 4, guard: 3, speed: 6, spirit: 4, mind: 3 },
    stats: { hp: 6, atk: 2, guard: 0 },
    skillName: "鏡盾步伐",
    skill: "攻擊 2 點。自己的回合開始時，血脈會多給 1 點移動。",
  },
  {
    id: "zeus",
    name: "宙斯",
    english: "Zeus",
    epithet: "天父",
    token: "宙",
    raceId: "deity",
    realm: "heaven",
    portrait: "./assets/heroes/zeus.jpg",
    pawn: "./assets/heroes/zeus.jpg",
    figure: "./assets/pieces/zeus.png",
    standeeFace: "28% 34%",
    blurb: "雷霆在手。這一局的第一擊碰不到他。",
    axes: { might: 5, guard: 4, speed: 4, spirit: 6, mind: 5 },
    stats: { hp: 6, atk: 2, guard: 0 },
    skillName: "雷霆",
    skill: "攻擊 2 點。本局第一次受到的傷害會被血脈擋下。",
  },
  {
    id: "hades",
    name: "哈迪斯",
    english: "Hades",
    epithet: "冥主",
    token: "哈",
    raceId: "demon",
    realm: "hell",
    portrait: "./assets/heroes/hades.jpg",
    pawn: "./assets/heroes/hades.jpg",
    figure: "./assets/pieces/hades.png",
    standeeFace: "46% 20%",
    blurb: "冥府的主人。每一次打中，都取回一點生命。",
    axes: { might: 4, guard: 6, speed: 2, spirit: 5, mind: 4 },
    stats: { hp: 6, atk: 2, guard: 0 },
    skillName: "冥河汲取",
    skill: "攻擊 2 點。打中對手時，血脈會取回 1 點生命。",
  },
];

export function heroById(id) {
  return HEROES.find((hero) => hero.id === id) || null;
}

export function passiveForHero(hero) {
  return RACES[hero.raceId];
}
