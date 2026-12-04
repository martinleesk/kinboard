import assert from "node:assert/strict";
import test from "node:test";
import {
  ARENA_BOSSES,
  ARENA_HEROES,
  createRun,
  endArenaTurn,
  pickRewardCard,
  playArenaCard,
  useHeroPower,
} from "../js/arena-engine.js";

test("arena run starts with 6 heroes, 5-card hand, 3 energy, and telegraphed Medusa boss", () => {
  assert.equal(ARENA_HEROES.length, 6);
  assert.equal(ARENA_BOSSES.length, 3);
  const run = createRun("zeus", () => 0.25);
  assert.equal(run.screen, "battle");
  assert.equal(run.stage, 0);
  assert.equal(run.hero.energy, 3);
  assert.equal(run.hand.length, 5);
  assert.equal(run.boss.id, "medusa");
  assert.ok(run.boss.intent);
});

test("breaking a charging Boss stuns it for 1.5x damage and double-execute finishes the stage into reward draft", () => {
  const run = createRun("heracles", () => 0.2);
  // Set Medusa to her interruptible charge intent.
  run.boss.patternIndex = 1;
  run.boss.intent = { kind: "charge", label: "石化凝視（蓄力大招）", damage: 17, shield: 0, interruptible: true };
  run.boss.hp = 40;
  run.hand = ["bash", "double-execute"];
  run.hero.energy = 3;

  const first = playArenaCard(run, 0); // bash: 10 dmg + interrupt -> stunned!
  assert.equal(first.ok, true);
  assert.equal(first.fx.broke, true);
  assert.equal(run.boss.stunned, true);
  assert.equal(run.boss.hp, 30);

  const second = playArenaCard(run, 0); // double-execute: 22 * 1.5 = 33 dmg -> kills Medusa!
  assert.equal(second.ok, true);
  assert.equal(second.fx.cleared, true);
  assert.equal(run.screen, "reward");
  assert.equal(run.rewardChoices.length, 3);

  const picked = run.rewardChoices[0];
  const deckBefore = run.masterDeck.length;
  assert.equal(pickRewardCard(run, picked).ok, true);
  assert.equal(run.masterDeck.length, deckBefore + 1);
  assert.equal(run.stage, 1);
  assert.equal(run.boss.id, "cerberus");
  assert.equal(run.screen, "battle");
});

test("shield absorbs Boss strike, reflect hits Boss back, and hero power works once per turn", () => {
  const run = createRun("perseus", () => 0.2);
  const hpBefore = run.hero.hp;
  const bossBefore = run.boss.hp;
  run.boss.intent = { kind: "attack", label: "蛇髮毒噬", damage: 9, shield: 0, interruptible: false };

  const power = useHeroPower(run); // Perseus: +6 shield, +6 reflect
  assert.equal(power.ok, true);
  assert.equal(run.hero.shield, 6);
  assert.equal(run.hero.reflect, 6);
  assert.equal(useHeroPower(run).ok, false); // Once per turn

  const turn = endArenaTurn(run);
  assert.equal(turn.ok, true);
  assert.equal(turn.bossFx.blocked, 6);
  assert.equal(turn.bossFx.hpLost, 3);
  assert.equal(turn.bossFx.reflected, 6);
  assert.equal(run.hero.hp, hpBefore - 3);
  assert.equal(run.boss.hp, bossBefore - 6);
  assert.equal(run.turn, 2);
  assert.equal(run.hero.energy, 3);
  assert.equal(run.hand.length, 5);
});
