import assert from "node:assert/strict";
import test from "node:test";
import { planEnemyActions } from "../js/ai.js";
import { CARD_LIST } from "../js/cards.js";
import { RACE_LIST } from "../js/races.js";
import {
  commitRoll,
  endPlayerTurn,
  finishEnemyPhase,
  performAttack,
  tryAttack,
  tryMove,
  tryPlayCard,
} from "../js/rules.js";
import { createInitialState } from "../js/state.js";

test("starter board has both units, four races, and three sample cards", () => {
  const state = createInitialState();
  assert.equal(state.phase, "roll");
  assert.equal(state.units.player.raceId, "demigod");
  assert.equal(state.units.enemy.raceId, "demon");
  assert.deepEqual(RACE_LIST.map((race) => race.name), ["凡人", "半人神", "神", "惡魔"]);
  assert.deepEqual(CARD_LIST.map((card) => card.type), ["weapon", "armor", "skill"]);
  assert.equal(state.hand.length, 3);
  assert.equal(state.passiveLog.at(-1).applied, false);
});

test("a turn can roll, step in, attack, play one card, then end", () => {
  const state = createInitialState();
  assert.equal(tryMove(state, 3, 2).ok, false);

  commitRoll(state, 3);
  assert.equal(state.phase, "act");
  assert.equal(state.mp, 3);

  assert.equal(tryMove(state, 3, 2).ok, true);
  assert.equal(state.units.player.row, 3);
  assert.equal(state.mp, 2);

  const before = state.units.enemy.hp;
  assert.equal(tryAttack(state, "player").ok, true);
  assert.equal(state.units.enemy.hp, before - state.units.player.atk);
  assert.equal(tryAttack(state, "player").ok, false);

  assert.equal(tryPlayCard(state, "spear").ok, true);
  assert.equal(state.units.player.bonusAtk, 2);
  assert.equal(tryPlayCard(state, "shield").ok, false);
  assert.equal(state.hand.includes("spear"), false);

  assert.equal(endPlayerTurn(state).ok, true);
  assert.equal(state.phase, "enemy");
  assert.equal(state.units.player.bonusAtk, 0);
});

test("spear increases the next hit and shield reduces incoming damage", () => {
  const state = createInitialState();
  commitRoll(state, 2);
  tryMove(state, 3, 2);
  tryPlayCard(state, "spear");
  tryAttack(state, "player");
  assert.equal(state.units.enemy.hp, 2);

  const shielded = createInitialState();
  shielded.units.player.row = 3;
  shielded.phase = "act";
  assert.equal(tryPlayCard(shielded, "shield").ok, true);
  assert.equal(shielded.units.player.guard, 1);
  assert.equal(shielded.units.player.hp, 6);
  const hit = performAttack(shielded, "enemy");
  assert.equal(hit.damage, 1);
  assert.equal(shielded.units.player.hp, 5);
});

test("stride adds movement after the roll", () => {
  const state = createInitialState();
  commitRoll(state, 1);
  assert.equal(tryPlayCard(state, "stride").ok, true);
  assert.equal(state.mp, 3);
  assert.equal(tryMove(state, 3, 2).ok, true);
});

test("a killing blow ends the round and records an empty onKill hook", () => {
  const state = createInitialState();
  state.units.enemy.hp = 2;
  commitRoll(state, 1);
  tryMove(state, 3, 2);
  tryAttack(state, "player");
  assert.equal(state.winner, "player");
  assert.equal(state.phase, "over");
  assert.equal(state.passiveLog.some((entry) => entry.hook === "onKill" && entry.applied === false), true);
});

test("enemy plan moves closer, then the next player turn clears guard", () => {
  const state = createInitialState();
  const snapshot = structuredClone(state.units);
  const low = planEnemyActions(state, () => 0);
  assert.deepEqual(
    low.map((action) => action.type),
    ["roll", "move", "attack", "end"],
  );
  assert.deepEqual(state.units, snapshot);

  state.units.player.guard = 1;
  finishEnemyPhase(state);
  assert.equal(state.turn, 2);
  assert.equal(state.phase, "roll");
  assert.equal(state.units.player.guard, 0);
  assert.equal(state.passiveLog.at(-1).hook, "onTurnStart");
  assert.equal(state.passiveLog.at(-1).applied, false);
});
