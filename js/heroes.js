import { RACES } from "./races.js";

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
    blurb: "披著獅皮，把試煉當成回家的路。",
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
    blurb: "鏡盾與飛翼涼鞋還在，腳步比旁人多一步。",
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
    blurb: "雷霆在手。這一局的第一擊碰不到他。",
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
    blurb: "冥府的主人。每一次打中，都取回一點生命。",
  },
];

export function heroById(id) {
  return HEROES.find((hero) => hero.id === id) || null;
}

export function passiveForHero(hero) {
  return RACES[hero.raceId];
}
