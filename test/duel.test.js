import assert from "node:assert/strict";
import test from "node:test";
import { playFullAiTurn } from "../js/duel-ai.js";
import {
  EVOLVE_UNLOCK_TURN,
  attackWithHero,
  attackWithMinion,
  canEvolve,
  createDuel,
  endDuelTurn,
  evolveMinion,
  finishMulligan,
  playDuelCard,
  spawnMinion,
  useDuelHeroPower,
} from "../js/duel-engine.js";

test("duel starts with mulligan, 30 HP, Coin for P2, and ramps mana 1->2 across turns", () => {
  const state = createDuel({ playerHeroId: "athena", enemyHeroId: "hades", rng: () => 0.25 });
  assert.equal(state.phase, "mulligan");
  assert.equal(state.player.hp, 30);
  assert.equal(state.enemy.hp, 30);
  assert.equal(state.player.hand.length, 3);
  assert.equal(state.enemy.hand.some((c) => c.cardId === "oracle-coin"), true);

  assert.equal(finishMulligan(state, [0]).ok, true);
  assert.equal(state.phase, "play");
  assert.equal(state.player.maxMana, 1);
  assert.equal(state.player.mana, 1);
  assert.equal(state.player.hand.length, 4); // 3 opening + 1 turn draw

  assert.equal(endDuelTurn(state).ok, true);
  assert.equal(state.active, "enemy");
  assert.equal(state.enemy.maxMana, 1);

  assert.equal(endDuelTurn(state).ok, true);
  assert.equal(state.active, "player");
  assert.equal(state.turn, 2);
  assert.equal(state.player.maxMana, 2);
  assert.equal(state.player.mana, 2);
});

test("Taunt enforces blocking, Divine Shield absorbs first hit, and Rush cannot hit hero on summon turn", () => {
  const state = createDuel({ playerHeroId: "athena", enemyHeroId: "hades", skipMulligan: true, rng: () => 0.2 });
  state.player.mana = 10;
  state.player.hand = [{ uid: "c1", cardId: "pegasus-scout" }]; // 2/2 Rush
  assert.equal(playDuelCard(state, "player", 0).ok, true);
  const pegasus = state.player.board[0];
  assert.equal(pegasus.rushOnly, true);

  // Rush minion cannot hit enemy hero on the turn it is summoned.
  assert.equal(attackWithMinion(state, "player", pegasus.uid, { side: "enemy", type: "hero" }).ok, false);

  // Enemy fields a non-taunt minion AND a Taunt + Divine Shield guardian.
  const wisp = spawnMinion(state, "enemy", "styx-wisp"); // 2/1 Deathrattle
  const guard = spawnMinion(state, "enemy", "hoplite-guard"); // 2/4 Taunt + Divine Shield
  assert.equal(attackWithMinion(state, "player", pegasus.uid, { side: "enemy", type: "minion", uid: wisp.uid }).ok, false);

  // Attacking the Taunt + Divine Shield pops shield without damaging guard's HP, while pegasus takes 2 and dies.
  const hit = attackWithMinion(state, "player", pegasus.uid, { side: "enemy", type: "minion", uid: guard.uid });
  assert.equal(hit.ok, true);
  assert.equal(guard.divineShield, false);
  assert.equal(guard.hp, 4);
  assert.equal(state.player.board.length, 0);
});

test("Turn 4 unlocks Evolve (+2/+2 & Rush), weapon attacks consume durability, and Hero Powers trigger", () => {
  const state = createDuel({ playerHeroId: "athena", enemyHeroId: "hades", skipMulligan: true, rng: () => 0.2 });
  const squire = spawnMinion(state, "player", "olympus-squire"); // 1/2 summoningSick
  assert.equal(canEvolve(state, "player", squire.uid), false);

  state.turn = EVOLVE_UNLOCK_TURN;
  assert.equal(canEvolve(state, "player", squire.uid), true);
  const evo = evolveMinion(state, "player", squire.uid);
  assert.equal(evo.ok, true);
  assert.equal(squire.atk, 3);
  assert.equal(squire.hp, 4);
  assert.equal(squire.summoningSick, false);
  assert.equal(squire.rushOnly, true);
  assert.equal(state.player.evolvePoints, 1);

  // Athena Hero Power buffs squire +1/+1 & Divine Shield.
  state.player.mana = 6;
  assert.equal(useDuelHeroPower(state, "player", { side: "player", type: "minion", uid: squire.uid }).ok, true);
  assert.equal(squire.atk, 4);
  assert.equal(squire.divineShield, true);

  // Equip Olympus Spear 2/2 and strike enemy hero directly.
  state.player.hand = [{ uid: "w1", cardId: "olympus-spear" }];
  assert.equal(playDuelCard(state, "player", 0).ok, true);
  assert.equal(attackWithHero(state, "player", { side: "enemy", type: "hero" }).ok, true);
  assert.equal(state.enemy.hp, 28);
  assert.equal(state.player.weapon.durability, 1);
});

test("smart AI opponent plays a full turn cleanly and hands control back to player", () => {
  const state = createDuel({ playerHeroId: "athena", enemyHeroId: "hades", skipMulligan: true, rng: () => 0.3 });
  assert.equal(endDuelTurn(state).ok, true);
  assert.equal(state.active, "enemy");

  const steps = playFullAiTurn(state, "enemy");
  assert.ok(steps.length >= 1);
  assert.equal(state.active, "player");
  assert.equal(state.turn, 2);
});
