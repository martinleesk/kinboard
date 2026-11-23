import { MORE_HEROES } from "./roster.js";

/** Codex pentagon. Base values sit between 2 and 6. A live value of 0 is death. */
export const AXIS_MIN = 2;
export const AXIS_MAX = 6;
export const STAT_AXES = [
  { key: "might", label: "力量" },
  { key: "guard", label: "護體" },
  { key: "speed", label: "速度" },
  { key: "spirit", label: "靈魄" },
  { key: "mind", label: "睿智" },
];

/**
 * Illustrated heroes. Each hero has a unique passive. Shared race passives are not used.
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
    realmStatus: "locked",
    portrait: "./assets/heroes/heracles.jpg",
    pawn: "./assets/heroes/heracles.jpg",
    figure: "./assets/pieces/heracles.png",
    mesh: "./assets/heroes/heracles.glb",
    meshBoard: "./assets/heroes/heracles.board.glb",
    boardYaw: 0.2,
    standeeFace: "42% 24%",
    blurb: "披著獅皮，把試煉當成回家的路。",
    axes: { might: 6, guard: 4, speed: 3, spirit: 2, mind: 2 },
    skillName: "十二試煉",
    skill: "本回合第一次攻擊若未擊倒，可再攻一次。",
    passive: {
      id: "labors",
      name: "十二試煉",
      passiveName: "十二試煉",
      hint: "本回合第一次攻擊若未擊倒，可再攻一次。",
      timing: "每回合一趟",
    },
  },
  {
    id: "perseus",
    name: "珀爾修斯",
    english: "Perseus",
    epithet: "斬怪者",
    token: "珀",
    raceId: "demigod",
    realm: "mortal",
    realmStatus: "locked",
    portrait: "./assets/heroes/perseus.jpg",
    pawn: "./assets/heroes/perseus.jpg",
    figure: "./assets/pieces/perseus.png",
    mesh: "./assets/heroes/perseus.glb",
    meshBoard: "./assets/heroes/perseus.board.glb",
    boardYaw: -0.22,
    standeeFace: "46% 22%",
    blurb: "鏡盾與飛翼涼鞋還在。比拼勝出時，傷會回到對方面前。",
    axes: { might: 4, guard: 3, speed: 6, spirit: 4, mind: 3 },
    skillName: "美杜莎之盾",
    skill: "本回合比拼若勝出，反傷 1 點（對方自選五維扣除）。",
    passive: {
      id: "aegis-shield",
      name: "美杜莎之盾",
      passiveName: "美杜莎之盾",
      hint: "本回合比拼若勝出，反傷 1 點（對方自選五維扣除）。",
      timing: "每回合一趟",
    },
  },
  {
    id: "zeus",
    name: "宙斯",
    english: "Zeus",
    epithet: "天父",
    token: "宙",
    raceId: "deity",
    realm: "heaven",
    realmStatus: "locked",
    portrait: "./assets/heroes/zeus.jpg",
    pawn: "./assets/heroes/zeus.jpg",
    figure: "./assets/pieces/zeus.png",
    mesh: "./assets/heroes/zeus.glb",
    meshBoard: "./assets/heroes/zeus.board.glb",
    boardYaw: 0.18,
    standeeFace: "28% 34%",
    blurb: "雷霆在手。比拼勝出時，對方這一回合再也走不動。",
    axes: { might: 5, guard: 4, speed: 4, spirit: 6, mind: 5 },
    skillName: "雷霆",
    skill: "比拼勝出時，目標本回合剩餘步數歸零。",
    passive: {
      id: "thunder",
      name: "雷霆",
      passiveName: "雷霆",
      hint: "比拼勝出時，目標本回合剩餘步數歸零。",
      timing: "每回合一趟",
    },
  },
  {
    id: "hades",
    name: "哈迪斯",
    english: "Hades",
    epithet: "冥主",
    token: "哈",
    raceId: "demon",
    realm: "hell",
    realmStatus: "locked",
    portrait: "./assets/heroes/hades.jpg",
    pawn: "./assets/heroes/hades.jpg",
    figure: "./assets/pieces/hades.png",
    mesh: "./assets/heroes/hades.glb",
    meshBoard: "./assets/heroes/hades.board.glb",
    boardYaw: 0.2,
    standeeFace: "46% 20%",
    blurb: "冥府的主人。站在冥界時，比拼的差額更沉。",
    axes: { might: 4, guard: 6, speed: 2, spirit: 5, mind: 4 },
    skillName: "冥河之蔭",
    skill: "站在冥界時，比拼勝出的差額多 1 點。",
    passive: {
      id: "styx-shade",
      name: "冥河之蔭",
      passiveName: "冥河之蔭",
      hint: "站在冥界時，比拼勝出的差額多 1 點。",
      timing: "常駐，限冥界",
    },
  },
  {
    id: "poseidon",
    name: "波塞冬",
    english: "Poseidon",
    epithet: "未定",
    token: "波",
    raceId: "deity",
    realm: "heaven",
    realmStatus: "unsettled",
    portrait: "./assets/heroes/poseidon.jpg",
    pawn: "./assets/heroes/poseidon.jpg",
    figure: "./assets/pieces/poseidon.png",
    mesh: "./assets/heroes/poseidon.glb",
    meshBoard: "./assets/heroes/poseidon.board.glb",
    boardYaw: 0.2,
    standeeFace: "48% 18%",
    blurb: "三叉戟斜持，青袍覆肩。本局一次，已揭的路障可被潮水捲走。",
    axes: { might: 5, guard: 4, speed: 3, spirit: 6, mind: 4 },
    skillName: "潮湧",
    skill: "本局一次，移除一個已揭路障。",
    passive: {
      id: "tide",
      name: "潮湧",
      passiveName: "潮湧",
      hint: "本局一次，移除一個已揭路障。",
      timing: "每局一次",
    },
  },
  {
    id: "athena",
    name: "雅典娜",
    english: "Athena",
    epithet: "未定",
    token: "雅",
    raceId: "deity",
    realm: "heaven",
    realmStatus: "unsettled",
    portrait: "./assets/heroes/athena.jpg",
    pawn: "./assets/heroes/athena.jpg",
    figure: "./assets/pieces/athena.png",
    mesh: "./assets/heroes/athena.glb",
    meshBoard: "./assets/heroes/athena.board.glb",
    boardYaw: -0.18,
    standeeFace: "42% 16%",
    blurb: "橄欖冠與長袍，矛與一色金銅浮雕之盾。本局一次，令同格敵人停在原地。",
    axes: { might: 4, guard: 5, speed: 3, spirit: 4, mind: 6 },
    skillName: "戈耳工",
    skill: "對同一板塊上的一名敵人發動：其本回合不能移動或發起對戰。",
    passive: {
      id: "gorgon",
      name: "戈耳工",
      passiveName: "戈耳工",
      hint: "對同一板塊上的一名敵人發動：其本回合不能移動或發起對戰。",
      timing: "每局一次",
    },
  },
  ...MORE_HEROES,
];

const REALM_NAME = { heaven: "天界", mortal: "人界", hell: "冥界" };

/** Poseidon and Athena stay on a provisional heaven start. The caption does not call that official. */
export function realmCaption(hero) {
  if (!hero || hero.realmStatus === "unsettled") return "未定";
  return REALM_NAME[hero.realm] || "未定";
}

export function heroById(id) {
  return HEROES.find((hero) => hero.id === id) || null;
}

export function passiveForHero(hero) {
  return hero?.passive || null;
}

/**
 * Select cards were printing 技能 and 被動技能 with the same name and text.
 * Keep both only when the lines actually differ.
 */
export function listedAbilities(hero) {
  const passive = passiveForHero(hero);
  const skill = hero?.skillName
    ? { label: "技能", name: hero.skillName, text: hero.skill || "" }
    : null;
  const passiveLine = passive
    ? { label: "被動技能", name: passive.passiveName || passive.name || "", text: passive.hint || "" }
    : null;
  if (skill && passiveLine && skill.name === passiveLine.name && skill.text === passiveLine.text) {
    return [skill];
  }
  return [skill, passiveLine].filter(Boolean);
}

/**
 * Bind-pose extents are Y-up. A mesh stored on its side (longest axis across
 * the floor) needs one quarter turn so the feet point down. An upright mesh
 * returns null and is left alone.
 */
export function fallenCorrection(size) {
  const x = Math.abs(Number(size?.x) || 0);
  const y = Math.abs(Number(size?.y) || 0);
  const z = Math.abs(Number(size?.z) || 0);
  if (y >= x && y >= z) return null;
  if (x >= z) return { axis: "z", turns: -1 };
  return { axis: "x", turns: 1 };
}

/**
 * Showcase camera. The geometry box can miss the posed head (a short or
 * ground-only box aims at the feet and crops the face). The head bone and
 * the feet expand that box, and the same 27° fit still keeps a full figure
 * inside the frame when the box was already complete.
 */
export function showcaseFraming(box, focus = {}) {
  const sizeX = Math.abs(Number(box?.x) || 0);
  const sizeY = Math.abs(Number(box?.y) || 0);
  const mid = Number.isFinite(Number(box?.centerY)) ? Number(box.centerY) : 0;
  const boxTop = mid + sizeY / 2;
  const boxBottom = mid - sizeY / 2;
  const headY = Number(focus?.headY);
  const feetY = Number(focus?.feetY);
  const top = Number.isFinite(headY) ? Math.max(boxTop, headY) : boxTop;
  const bottom = Number.isFinite(feetY) ? Math.min(boxBottom, feetY) : boxBottom;
  const body = Math.max(top - bottom, 0.5);
  const span = Math.max(body, sizeX * 0.9);
  const lookY = bottom + body / 2;
  const fov = 27 * Math.PI / 180;
  const radius = (span * 0.72) / Math.tan(fov / 2);
  return { radius, lookY, span, top, bottom, visibleHalf: radius * Math.tan(fov / 2) };
}

/** Showcase glTF, or the board LOD when `mode` is `"board"`. */
export function heroMeshUrl(hero, mode = "showcase") {
  if (!hero) return "";
  const url = mode === "board" ? (hero.meshBoard || hero.mesh || "") : (hero.mesh || "");
  // Bust the browser cache whenever the painted mesh is replaced in place.
  return url ? `${url}?v=fal` : "";
}
