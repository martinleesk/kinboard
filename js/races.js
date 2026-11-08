/**
 * Race passives. The turn loop calls onTurnStart, onAttack, onDamaged, and onKill.
 * A race only acts on the hooks listed here; unmatched calls stay in passiveLog.
 */
export const RACES = {
  mortal: {
    id: "mortal",
    name: "人類",
    passiveName: "堅韌",
    hooks: ["onKill"],
    hint: "擊倒對手時，回復 2 點生命。",
    healOnKill: 2,
    ring: "#c4a15a",
  },
  demigod: {
    id: "demigod",
    name: "半人神",
    passiveName: "混血",
    hooks: ["onTurnStart"],
    hint: "每個自己的回合，額外 1 點移動。",
    bonusMove: 1,
    ring: "#3aa6c9",
  },
  deity: {
    id: "deity",
    name: "神",
    passiveName: "神威",
    hooks: ["onTurnStart", "onDamaged"],
    hint: "本局第一次受到的傷害完全抵消。",
    ring: "#e6c56a",
  },
  demon: {
    id: "demon",
    name: "惡魔",
    passiveName: "飢噬",
    hooks: ["onAttack"],
    hint: "攻擊造成傷害時，回復 1 點生命。",
    lifesteal: 1,
    ring: "#c4474a",
  },
};

export const RACE_LIST = Object.values(RACES);

function who(unit) {
  return unit.id === "player" ? "" : `${unit.name}的`;
}

export function invokePassive(state, unit, hook, context = {}) {
  const race = RACES[unit.raceId];
  const matched = Boolean(race && race.hooks.includes(hook));
  const entry = {
    unitId: unit.id,
    raceId: unit.raceId,
    hook,
    matched,
    applied: false,
    note: "",
  };

  if (matched && hook === "onTurnStart" && race.id === "demigod") {
    unit.extraMove = race.bonusMove;
    entry.applied = true;
    entry.note = `${who(unit)}混血：本回合額外 ${race.bonusMove} 點移動。`;
  } else if (matched && hook === "onTurnStart" && race.id === "deity") {
    if (!unit.aegisSpent && !unit.aegis) {
      unit.aegis = true;
      entry.applied = true;
      entry.note = `${who(unit)}神威：本局的第一擊會被抵消。`;
    } else if (unit.aegis) {
      entry.applied = true;
    }
  } else if (matched && hook === "onDamaged" && race.id === "deity") {
    if (unit.aegis && context.damage > 0) {
      context.damage = 0;
      context.shielded = true;
      unit.aegis = false;
      unit.aegisSpent = true;
      entry.applied = true;
      entry.note = unit.id === "player"
        ? `神威抵消了${context.attackerName}的攻擊。`
        : `${unit.name}的神威抵消了你的攻擊。`;
    }
  } else if (matched && hook === "onAttack" && race.id === "demon") {
    if (context.damage > 0) {
      const before = unit.hp;
      unit.hp = Math.min(unit.maxHp, unit.hp + race.lifesteal);
      const healed = unit.hp - before;
      entry.applied = true;
      entry.note = healed > 0
        ? `${who(unit)}飢噬：吸取 ${healed} 點生命。`
        : `${who(unit)}飢噬：生命已滿，無法吸取。`;
    }
  } else if (matched && hook === "onKill" && race.id === "mortal") {
    const before = unit.hp;
    unit.hp = Math.min(unit.maxHp, unit.hp + race.healOnKill);
    const healed = unit.hp - before;
    entry.applied = true;
    entry.note = healed > 0
      ? `${who(unit)}堅韌：擊倒後回復 ${healed} 點生命。`
      : `${who(unit)}堅韌：生命已滿。`;
  }

  state.passiveLog.push(entry);
  if (state.passiveLog.length > 200) state.passiveLog.shift();
  return entry;
}
