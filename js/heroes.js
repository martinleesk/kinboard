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

/**
 * Illustrated heroes. A bloodline can seat more than one; passives stay on the race.
 * `mesh` / `meshBoard` are the fal GLBs from `assets/heroes/fal/`,
 * rigged with idle and walk by `python3 tools/import-fal-heroes.py`.
 * `boardYaw` is a slight 3/4 turn so the stride reads on a 112px tile.
 */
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
    mesh: "./assets/heroes/heracles.glb",
    meshBoard: "./assets/heroes/heracles.board.glb",
    boardYaw: 0.2,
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
    mesh: "./assets/heroes/perseus.glb",
    meshBoard: "./assets/heroes/perseus.board.glb",
    boardYaw: -0.22,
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
    mesh: "./assets/heroes/zeus.glb",
    meshBoard: "./assets/heroes/zeus.board.glb",
    boardYaw: 0.18,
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
    mesh: "./assets/heroes/hades.glb",
    meshBoard: "./assets/heroes/hades.board.glb",
    boardYaw: 0.2,
    standeeFace: "46% 20%",
    blurb: "冥府的主人。每一次打中，都取回一點生命。",
    axes: { might: 4, guard: 6, speed: 2, spirit: 5, mind: 4 },
    stats: { hp: 6, atk: 2, guard: 0 },
    skillName: "冥河汲取",
    skill: "攻擊 2 點。打中對手時，血脈會取回 1 點生命。",
  },
  {
    id: "poseidon",
    name: "波塞冬",
    english: "Poseidon",
    epithet: "海王",
    token: "波",
    raceId: "deity",
    realm: "heaven",
    portrait: "./assets/heroes/poseidon.jpg",
    pawn: "./assets/heroes/poseidon.jpg",
    figure: "./assets/pieces/poseidon.png",
    mesh: "./assets/heroes/poseidon.glb",
    meshBoard: "./assets/heroes/poseidon.board.glb",
    boardYaw: 0.2,
    standeeFace: "48% 18%",
    blurb: "短藍袍配上海綠披風，三叉戟斜持。",
    axes: { might: 5, guard: 4, speed: 3, spirit: 6, mind: 4 },
    stats: { hp: 6, atk: 2, guard: 0 },
    skillName: "潮湧",
    skill: "攻擊 2 點。本局第一次受到的傷害會被血脈擋下。",
  },
  {
    id: "athena",
    name: "雅典娜",
    english: "Athena",
    epithet: "智慧",
    token: "雅",
    raceId: "deity",
    realm: "heaven",
    portrait: "./assets/heroes/athena.jpg",
    pawn: "./assets/heroes/athena.jpg",
    figure: "./assets/pieces/athena.png",
    mesh: "./assets/heroes/athena.glb",
    meshBoard: "./assets/heroes/athena.board.glb",
    boardYaw: -0.18,
    standeeFace: "42% 16%",
    blurb: "橄欖冠與長袍，盾心是一整面青銅戈耳工。",
    axes: { might: 4, guard: 5, speed: 3, spirit: 4, mind: 6 },
    stats: { hp: 6, atk: 2, guard: 0 },
    skillName: "戈耳工",
    skill: "攻擊 2 點。本局第一次受到的傷害會被血脈擋下。",
  },
];

export function heroById(id) {
  return HEROES.find((hero) => hero.id === id) || null;
}

export function passiveForHero(hero) {
  return RACES[hero.raceId];
}

/** Showcase glTF, or the board LOD when `mode` is `"board"`. */
export function heroMeshUrl(hero, mode = "showcase") {
  if (!hero) return "";
  const url = mode === "board" ? (hero.meshBoard || hero.mesh || "") : (hero.mesh || "");
  // Bust the browser cache whenever the painted mesh is replaced in place.
  return url ? `${url}?v=fal` : "";
}
