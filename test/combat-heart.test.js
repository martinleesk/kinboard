import assert from "node:assert/strict";
import test from "node:test";
import {
  BOSS_SPECS,
  createTable,
  endTurn,
  executeBossIntent,
  legalMoves,
  perform,
  playCard,
  telegraphedWarnings,
} from "../js/table.js";
import { pickAction } from "../js/table-ai.js";
import { STORY_LIST } from "../js/stories.js";

function seats() {
  return [
    { control: "human", heroId: "heracles" },
    { control: "ai", heroId: "perseus" },
    { control: "ai", heroId: "zeus" },
    { control: "ai", heroId: "hades" },
    { control: "ai", heroId: "poseidon" },
    { control: "ai", heroId: "athena" },
  ];
}

test("every story spawns a Mythic Boss with telegraphed intents and 3 starting tactical cards", () => {
  for (const story of STORY_LIST) {
    assert.ok(BOSS_SPECS[story.id], story.id);
    const state = createTable({
      seats: seats(),
      story: story.id,
      traitorIds: ["s6"],
      tacticalCombat: true,
      rng: () => 0.25,
    });
    assert.ok(state.boss, story.id);
    assert.equal(state.boss.defeated, false);
    assert.ok(state.boss.hp > 0);
    assert.ok(state.boss.intent);
    assert.equal(state.seats[0].hand.length, 3);
  }
});

test("shockwave interrupts a charging Boss into stunned, and war-cry + double-edge executes for massive damage", () => {
  const state = createTable({
    seats: seats(),
    story: "perseus",
    traitorIds: ["s6"],
    tacticalCombat: true,
    rng: () => 0.2,
  });
  const hero = state.seats[0];
  hero.realm = state.boss.realm;
  hero.x = state.boss.x;
  hero.y = state.boss.y;

  // Put Medusa onto her interruptible charge pattern (index 1: 石化凝視).
  state.boss.patternIndex = 1;
  state.boss.shield = 0;
  state.boss.intent = {
    kind: "charge",
    label: "石化凝視（蓄力大招）",
    detail: "可打斷",
    damage: 4,
    interruptible: true,
    targetCells: [{ realm: state.boss.realm, x: state.boss.x, y: state.boss.y }],
  };
  assert.equal(telegraphedWarnings(state, state.boss.realm, state.boss.x, state.boss.y)[0].interruptible, true);

  hero.hand = ["shockwave", "war-cry", "double-edge"];
  const interrupted = playCard(state, "shockwave");
  assert.equal(interrupted.ok, true);
  assert.equal(state.boss.stunned, true);
  assert.equal(state.boss.intent.kind, "stunned");

  // Combo: war-cry (+3 dmg) + double-edge (6 execute dmg while stunned) + 2 stun bonus = 11 dmg -> defeats Medusa!
  assert.equal(playCard(state, "war-cry").ok, true);
  const executed = playCard(state, "double-edge");
  assert.equal(executed.ok, true);
  assert.equal(state.boss.defeated, true);
  assert.equal(state.goal.monster.defeated, true);
  assert.equal(state.winner, "loyal");
});

test("aegis-guard blocks Boss telegraphed strike and reflects counter-damage, while stepping out dodges cleanly", () => {
  const state = createTable({
    seats: seats(),
    story: "underworld",
    traitorIds: ["s6"],
    tacticalCombat: true,
    rng: () => 0.2,
  });
  assert.equal(state.winner, null);
  const tank = state.seats[0];
  const dodger = state.seats[1];
  for (const seat of state.seats) {
    seat.realm = "heaven";
    seat.x = 0;
    seat.y = 0;
  }
  tank.realm = state.boss.realm;
  tank.x = state.boss.x;
  tank.y = state.boss.y;

  state.boss.shield = 0;
  state.boss.intent = {
    kind: "cleave",
    label: "冥火吐息",
    detail: "2傷",
    damage: 2,
    interruptible: false,
    targetCells: [{ realm: state.boss.realm, x: state.boss.x, y: state.boss.y }],
  };

  tank.hand = ["aegis-guard"];
  assert.equal(playCard(state, "aegis-guard").ok, true);
  assert.equal(tank.shield, 3);
  assert.equal(tank.reflect, 2);

  const bossHpBefore = state.boss.hp;
  const tankAxesBefore = { ...tank.axes };
  const dodgerAxesBefore = { ...dodger.axes };

  // Advance around all 6 seats to trigger real round-wrap Boss intent execution!
  for (let i = 0; i < 6; i += 1) {
    assert.equal(endTurn(state).ok, true);
  }
  assert.equal(state.seats[state.active].id, tank.id);
  // Tank blocked all 2 damage with shield (0 axis harm) and reflected 2 damage back onto Cerberus!
  assert.deepEqual(tank.axes, tankAxesBefore);
  assert.deepEqual(dodger.axes, dodgerAxesBefore);
  assert.equal(state.boss.hp, bossHpBefore - 2);
});

test("same-tile attack-boss rolls dice and damages Boss, and AI prioritizes interrupting charging Boss", () => {
  const state = createTable({
    seats: seats(),
    story: "fleece",
    traitorIds: ["s6"],
    tacticalCombat: true,
    rng: () => 0.4,
  });
  const hero = state.seats[0];
  hero.realm = state.boss.realm;
  hero.x = state.boss.x;
  hero.y = state.boss.y;
  state.boss.shield = 0;

  assert.ok(legalMoves(state, hero).some((move) => move.type === "attack-boss"));
  const hpBefore = state.boss.hp;
  const hit = perform(state, { type: "attack-boss" }, () => 0.8);
  assert.equal(hit.ok, true);
  assert.ok(state.boss.hp < hpBefore);

  // AI seat holding athena-feint chooses to interrupt a charging Boss immediately.
  endTurn(state);
  const ai = state.seats[state.active];
  state.boss.stunned = false;
  state.boss.intent = {
    kind: "charge",
    label: "焚天龍息（蓄力大招）",
    detail: "可打斷",
    damage: 5,
    interruptible: true,
    targetCells: [{ realm: state.boss.realm, x: state.boss.x, y: state.boss.y }],
  };
  ai.hand = ["athena-feint"];
  ai.aiPlayedCard = false;
  const action = pickAction(state, ai);
  assert.deepEqual(action, { type: "play-card", cardId: "athena-feint" });
});
