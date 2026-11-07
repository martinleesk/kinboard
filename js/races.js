/**
 * Race stubs. Passive hooks are wired into the turn loop and intentionally do nothing.
 * Fill these in later without changing who acts when.
 */
export const RACES = {
  mortal: {
    id: "mortal",
    name: "凡人",
    passiveName: "堅韌",
    hook: "onTurnStart",
    hint: "預留：自己的回合開始時觸發。效果尚未撰寫。",
  },
  demigod: {
    id: "demigod",
    name: "半人神",
    passiveName: "混血",
    hook: "onAttack",
    hint: "預留：自己攻擊時觸發。效果尚未撰寫。",
  },
  deity: {
    id: "deity",
    name: "神",
    passiveName: "神威",
    hook: "onDamaged",
    hint: "預留：自己受傷時觸發。效果尚未撰寫。",
  },
  demon: {
    id: "demon",
    name: "惡魔",
    passiveName: "飢噬",
    hook: "onKill",
    hint: "預留：自己擊倒目標時觸發。效果尚未撰寫。",
  },
};

export const RACE_LIST = Object.values(RACES);

export function invokePassive(state, unit, hook) {
  const race = RACES[unit.raceId];
  const matched = Boolean(race && race.hook === hook);
  const entry = {
    unitId: unit.id,
    raceId: unit.raceId,
    hook,
    matched,
    applied: false,
  };
  state.passiveLog.push(entry);
  if (state.passiveLog.length > 200) state.passiveLog.shift();
  return entry;
}
