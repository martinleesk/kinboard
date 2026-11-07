import assert from "node:assert/strict";
import test from "node:test";
import { planEnemyActions } from "../js/ai.js";
import { CARD_LIST, HAND_SIZE } from "../js/cards.js";
import { RACES, RACE_LIST } from "../js/races.js";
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

function ready(raceId = "mortal") {
  const state = createInitialState({ raceId, rng: () => 0 });
  state.phase = "act";
  state.mp = 2;
  state.units.player.row = 3;
  state.units.player.extraMove = 0;
  return state;
}

test("opening deal is a 12-card deck and a hand of three", () => {
  const state = createInitialState({ raceId: "mortal", rng: () => 0 });
  assert.equal(CARD_LIST.length, 12);
  assert.equal(HAND_SIZE, 3);
  const types = { weapon: 0, armor: 0, skill: 0 };
  for (const card of CARD_LIST) types[card.type] += 1;
  assert.deepEqual(types, { weapon: 4, armor: 4, skill: 4 });
  assert.deepEqual(RACE_LIST.map((race) => race.name), ["凡人", "半人神", "神", "惡魔"]);
  assert.deepEqual(RACES.mortal.hooks, ["onKill"]);
  assert.deepEqual(RACES.demigod.hooks, ["onTurnStart"]);
  assert.deepEqual(RACES.deity.hooks, ["onTurnStart", "onDamaged"]);
  assert.deepEqual(RACES.demon.hooks, ["onAttack"]);
  assert.equal(state.hand.length, 3);
  assert.equal(state.deck.length, 9);
  assert.equal(state.discarded.length, 0);
  assert.equal(new Set([...state.hand, ...state.deck]).size, 12);
  assert.equal(state.units.enemy.raceId, "demon");
});

test("a mortal turn can roll, step, attack, play one card, and end", () => {
  const state = createInitialState({ raceId: "mortal", rng: () => 0 });
  assert.equal(tryMove(state, 3, 2).ok, false);
  commitRoll(state, 3);
  assert.equal(state.mp, 3);
  assert.equal(tryMove(state, 3, 2).ok, true);
  assert.equal(state.mp, 2);

  const before = state.units.enemy.hp;
  assert.equal(tryAttack(state, "player").ok, true);
  assert.equal(state.units.enemy.hp, before - 2);
  assert.equal(tryAttack(state, "player").ok, false);

  state.hand = ["spear", "shield"];
  assert.equal(tryPlayCard(state, "spear").ok, true);
  assert.equal(state.units.player.bonusAtk, 2);
  assert.equal(tryPlayCard(state, "shield").ok, false);
  assert.deepEqual(state.hand, ["shield"]);

  assert.equal(endPlayerTurn(state).ok, true);
  assert.equal(state.phase, "enemy");
  assert.equal(state.units.player.bonusAtk, 0);
});

test("demigod adds one movement when the roll resolves", () => {
  const state = createInitialState({ raceId: "demigod", rng: () => 0 });
  assert.equal(state.units.player.extraMove, 1);
  const rolled = commitRoll(state, 2);
  assert.equal(rolled.mp, 3);
  assert.equal(state.units.player.extraMove, 0);
  state.hand = ["stride"];
  assert.equal(tryPlayCard(state, "stride").ok, true);
  assert.equal(state.mp, 5);
  assert.ok(state.log.some((entry) => entry.text.includes("混血")));
});

test("deity negates the first damaging hit of the bout, then later hits land", () => {
  const state = createInitialState({ raceId: "deity", rng: () => 0 });
  state.units.player.row = 3;
  state.units.enemy.hp = 4;
  state.phase = "act";
  assert.equal(state.units.player.aegis, true);

  const first = performAttack(state, "enemy");
  assert.equal(first.shielded, true);
  assert.equal(first.damage, 0);
  assert.equal(state.units.player.hp, 6);
  assert.equal(state.units.player.aegis, false);
  assert.equal(state.units.enemy.hp, 4);

  const second = performAttack(state, "enemy");
  assert.equal(second.damage, 2);
  assert.equal(state.units.player.hp, 4);
  assert.equal(state.units.enemy.hp, 5);

  finishEnemyPhase(state, () => 0);
  assert.equal(state.units.player.aegis, false);
  assert.equal(state.turn, 2);
});

test("demon steals one life when damage lands, and not when the hit is empty", () => {
  const state = ready("demon");
  state.units.player.hp = 4;
  assert.equal(tryAttack(state, "player").ok, true);
  assert.equal(state.units.enemy.hp, 4);
  assert.equal(state.units.player.hp, 5);

  const blocked = ready("demon");
  blocked.units.player.hp = 4;
  blocked.units.enemy.guard = 8;
  assert.equal(tryAttack(blocked, "player").damage, 0);
  assert.equal(blocked.units.player.hp, 4);
});

test("the warden's demon passive heals it after a real hit", () => {
  const state = ready("mortal");
  state.units.enemy.hp = 4;
  const hit = performAttack(state, "enemy");
  assert.equal(hit.damage, 2);
  assert.equal(state.units.player.hp, 4);
  assert.equal(state.units.enemy.hp, 5);
  assert.ok(state.log.some((entry) => entry.text.includes("飢噬")));
});

test("mortal heals two on a kill and does not pass max life", () => {
  const state = ready("mortal");
  state.units.player.hp = 4;
  state.units.enemy.hp = 2;
  tryAttack(state, "player");
  assert.equal(state.winner, "player");
  assert.equal(state.units.player.hp, 6);

  const capped = ready("mortal");
  capped.units.player.hp = 5;
  capped.units.enemy.hp = 2;
  tryAttack(capped, "player");
  assert.equal(capped.units.player.hp, 6);
  assert.ok(capped.log.some((entry) => entry.text.includes("堅韌")));
});

test("spear, shield, bandage, and mirror do what they say", () => {
  const spear = ready("mortal");
  spear.hand = ["spear"];
  tryPlayCard(spear, "spear");
  tryAttack(spear, "player");
  assert.equal(spear.units.enemy.hp, 2);

  const late = ready("mortal");
  late.hand = ["spear"];
  tryAttack(late, "player");
  tryPlayCard(late, "spear");
  assert.equal(late.units.enemy.hp, 4);
  assert.ok(late.log.some((entry) => entry.text.includes("趕不上")));

  const shield = ready("mortal");
  shield.hand = ["shield"];
  shield.units.player.hp = 6;
  tryPlayCard(shield, "shield");
  assert.equal(shield.units.player.guard, 1);
  assert.equal(shield.units.player.hp, 6);
  const hit = performAttack(shield, "enemy");
  assert.equal(hit.damage, 1);
  assert.equal(shield.units.player.hp, 5);

  const bandage = ready("mortal");
  bandage.units.player.hp = 2;
  bandage.hand = ["bandage"];
  tryPlayCard(bandage, "bandage");
  assert.equal(bandage.units.player.hp, 5);

  const mirror = ready("mortal");
  mirror.hand = ["mirror"];
  tryPlayCard(mirror, "mirror");
  performAttack(mirror, "enemy");
  assert.equal(mirror.units.player.hp, 5);
  assert.equal(mirror.units.enemy.hp, 5);
  assert.equal(mirror.units.player.reflect, 0);
});

test("axe locks movement, sling pokes without spending the attack, swap trades places", () => {
  const axe = ready("mortal");
  axe.hand = ["axe"];
  tryPlayCard(axe, "axe");
  assert.equal(axe.units.player.bonusAtk, 3);
  assert.equal(tryMove(axe, 3, 1).ok, false);

  const sling = ready("mortal");
  sling.hand = ["sling"];
  tryPlayCard(sling, "sling");
  assert.equal(sling.units.enemy.hp, 5);
  assert.equal(sling.attacked, false);
  tryAttack(sling, "player");
  assert.equal(sling.units.enemy.hp, 3);

  const swapped = ready("mortal");
  swapped.hand = ["swap"];
  assert.equal(tryPlayCard(swapped, "swap").ok, true);
  assert.equal(swapped.units.player.row, 2);
  assert.equal(swapped.units.enemy.row, 3);

  const far = ready("mortal");
  far.units.player.row = 4;
  far.hand = ["swap", "sling"];
  assert.equal(tryPlayCard(far, "swap").ok, false);
  assert.equal(tryPlayCard(far, "sling").ok, false);
  assert.deepEqual(far.hand, ["swap", "sling"]);
});

test("played cards return through the discard when the deck is empty", () => {
  const state = ready("mortal");
  state.hand = ["spear"];
  state.deck = [];
  state.discarded = ["shield", "bandage", "stride"];
  assert.equal(tryPlayCard(state, "salvage").ok, false);
  state.hand = ["salvage"];
  state.discarded = ["shield", "bandage", "stride"];
  assert.equal(tryPlayCard(state, "salvage").ok, true);
  assert.equal(state.hand.length, 2);
  assert.ok(state.log.some((entry) => entry.text.includes("洗回")));
  assert.equal(state.deck.length, 2);
  assert.equal(state.discarded.length, 0);

  const refill = ready("mortal");
  refill.hand = ["focus"];
  refill.deck = ["spear", "shield"];
  refill.discarded = [];
  refill.units.player.guard = 2;
  endPlayerTurn(refill);
  finishEnemyPhase(refill, () => 0);
  assert.equal(refill.turn, 2);
  assert.equal(refill.hand.length, 3);
  assert.equal(refill.units.player.guard, 0);
});

test("linen, focus, and tempered apply their listed effects", () => {
  const linen = ready("mortal");
  linen.hand = ["linen"];
  tryPlayCard(linen, "linen");
  assert.equal(linen.units.player.guard, 2);

  const focus = ready("mortal");
  focus.hand = ["focus"];
  tryPlayCard(focus, "focus");
  assert.equal(focus.units.player.bonusAtk, 1);

  const tempered = ready("mortal");
  tempered.hand = ["tempered"];
  tempered.deck = ["spear"];
  tempered.discarded = [];
  tryPlayCard(tempered, "tempered");
  assert.equal(tempered.units.player.bonusAtk, 1);
  assert.ok(tempered.hand.includes("spear"));
});

test("enemy plan keeps the demigod bonus on the roll action", () => {
  const state = createInitialState({ raceId: "mortal", rng: () => 0 });
  state.units.enemy.extraMove = 1;
  const actions = planEnemyActions(state, () => 0);
  assert.equal(actions[0].type, "roll");
  assert.equal(actions[0].value, 1);
  assert.equal(actions[0].bonus, 1);
  assert.equal(state.units.enemy.extraMove, 1);
  assert.ok(actions.some((action) => action.type === "attack"));
  assert.equal(actions.at(-1).type, "end");
});
