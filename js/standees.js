/** Display-only board figures. They do not block roads or enter combat. */

export const SAMPLE_NPC = {
  id: "oracle",
  name: "神諭",
  kind: "npc",
  realm: "mortal",
  x: 0,
  y: 0,
  art: "./assets/tokens/oracle.svg",
};

export const SAMPLE_MOB = {
  id: "claws",
  name: "爪牙",
  kind: "mob",
  mark: "claw",
  count: 3,
  realm: "hell",
  x: 0,
  y: 0,
};

export function showcaseStandees() {
  return {
    npcs: [{ ...SAMPLE_NPC }],
    mobs: [{ ...SAMPLE_MOB }],
  };
}

export function cellStandees(state, realm, x, y) {
  const activeId = state.seats[state.active]?.id;
  const heroes = state.seats
    .filter((seat) => !seat.defeated && seat.realm === realm && seat.x === x && seat.y === y)
    .sort((a, b) => Number(a.id === activeId) - Number(b.id === activeId));
  const npcs = (state.npcs || []).filter((npc) => npc.realm === realm && npc.x === x && npc.y === y);
  const mobs = (state.mobs || []).filter((mob) => mob.count > 0 && mob.realm === realm && mob.x === x && mob.y === y);
  const foes = (state.foes || []).filter((foe) => foe.hp > 0 && foe.realm === realm && foe.x === x && foe.y === y);
  return { heroes, npcs, mobs, foes };
}
