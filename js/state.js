import { STARTER_HAND } from "./cards.js";
import { invokePassive } from "./races.js";

export const COLS = 6;
export const ROWS = 6;

const TERRAIN = {
  "0,5": "grove",
  "2,0": "ruin",
  "2,4": "grove",
  "3,1": "ruin",
  "5,3": "grove",
};

export function pushLog(state, kind, text) {
  state.log.push({ kind, text });
}

export function createInitialState() {
  const state = {
    turn: 1,
    side: "player",
    phase: "roll",
    winner: null,
    dice: null,
    rolling: false,
    busy: false,
    mp: 0,
    attacked: false,
    cardPlayed: false,
    message: "",
    log: [],
    passiveLog: [],
    hand: [...STARTER_HAND],
    discarded: [],
    terrain: { ...TERRAIN },
    units: {
      player: {
        id: "player",
        name: "旅者・阿斯托",
        token: "阿",
        raceId: "demigod",
        row: 4,
        col: 2,
        hp: 6,
        maxHp: 6,
        atk: 2,
        bonusAtk: 0,
        guard: 0,
      },
      enemy: {
        id: "enemy",
        name: "哨衛・維瑞克",
        token: "維",
        raceId: "demon",
        row: 2,
        col: 2,
        hp: 6,
        maxHp: 6,
        atk: 2,
        bonusAtk: 0,
        guard: 0,
      },
    },
  };

  invokePassive(state, state.units.player, "onTurnStart");
  pushLog(state, "system", "對局開始。你是旅者・阿斯托（半人神）。對面是哨衛・維瑞克（惡魔）。");
  pushLog(state, "system", "種族被動只留下掛鉤，目前沒有任何效果。");
  pushLog(state, "system", "第 1 回合。先擲骰。");
  return state;
}

export function coordLabel(row, col) {
  return `第 ${row + 1} 行第 ${col + 1} 列`;
}
