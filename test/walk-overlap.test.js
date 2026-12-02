import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseStepAction,
  commandLesserDemon,
  createTable,
  legalMoves,
  perform,
  playerActions,
  step,
} from "../js/table.js";

const ROSTER = ["heracles", "perseus", "zeus", "hades", "poseidon", "athena"];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** PvP attempt 30. Human traitor Athena opens on the titan cell, not the heaven start. */
function openAthenaOverlap() {
  const attempt = 30;
  const human = ROSTER[(attempt - 1) % ROSTER.length];
  const ids = [human, ...ROSTER.filter((id) => id !== human)];
  const start = (attempt - 1) % 6;
  const traitorIds = [];
  for (let i = 0; i < 2; i += 1) traitorIds.push(`s${((start + i) % 6) + 1}`);
  return createTable({
    seats: ids.map((heroId, index) => ({ control: index === 0 ? "human" : "ai", heroId })),
    story: "titan",
    traitorIds,
    rng: mulberry32(12020200 + attempt * 151),
  });
}

test("chooseStepAction takes the character walk when a demon order shares the cell", () => {
  const shared = [
    { type: "demon-move", demonId: "demon-1", realm: "heaven", x: 0, y: 0 },
    { type: "demon-move", demonId: "demon-2", realm: "heaven", x: 0, y: 0 },
    { type: "move", realm: "heaven", x: 0, y: 0 },
  ];
  const chosen = chooseStepAction(shared, "heaven", 0, 0);
  assert.equal(chosen.type, "move");
  assert.equal(chosen.realm, "heaven");
  assert.equal(chosen.x, 0);
  assert.equal(chosen.y, 0);

  const onlyDemon = chooseStepAction([
    { type: "demon-move", demonId: "demon-1", realm: "heaven", x: 1, y: 0 },
  ], "heaven", 1, 0);
  assert.equal(onlyDemon.type, "demon-move");
  assert.equal(onlyDemon.demonId, "demon-1");

  const gate = chooseStepAction([
    { type: "move", realm: "mortal", x: 1, y: 0 },
    { type: "cross", realm: "mortal", x: 1, y: 0 },
  ], "mortal", 1, 0);
  assert.equal(gate.type, "cross");

  const breach = chooseStepAction([
    { type: "demon-move", demonId: "demon-1", realm: "mortal", x: 2, y: 1 },
    { type: "breach", realm: "mortal", x: 2, y: 1 },
  ], "mortal", 2, 1);
  assert.equal(breach.type, "breach");

  const tide = chooseStepAction([
    { type: "tide", realm: "mortal", x: 2, y: 1 },
    { type: "breach", realm: "mortal", x: 2, y: 1 },
  ], "mortal", 2, 1);
  assert.equal(tide.type, "tide");

  assert.equal(chooseStepAction([], "heaven", 0, 0).type, "move");
});

test("seed 12024730: 行棋 onto heaven 0,0 moves Athena and spends a step", () => {
  const state = openAthenaOverlap();
  const athena = state.seats.find((seat) => seat.heroId === "athena");
  const heaven = state.goal.heaven;
  const titan = state.goal.titan;
  assert.equal(state.storyId, "titan");
  assert.equal(state.winner, null);
  assert.equal(athena.control, "human");
  assert.equal(athena.traitor, true);
  assert.equal(athena.id, state.seats[state.active].id);
  assert.equal(athena.realm, titan.realm);
  assert.equal(athena.x, titan.x);
  assert.equal(athena.y, titan.y);
  assert.equal(heaven.realm, "heaven");
  assert.equal(heaven.x, 0);
  assert.equal(heaven.y, 0);
  assert.equal(athena.speed, 3);
  assert.ok(state.lesserDemons.units.every((unit) => unit.x === titan.x && unit.y === titan.y && unit.speed === 2));

  const onStart = legalMoves(state, athena).filter((move) => move.realm === "heaven" && move.x === 0 && move.y === 0);
  assert.equal(onStart[0].type, "demon-move");
  assert.ok(onStart.some((move) => move.type === "move"));
  const dock = playerActions(state).steps.find((move) => move.realm === "heaven" && move.x === 0 && move.y === 0);
  assert.equal(dock.type, "move");

  const walked = step(state, "heaven", 0, 0);
  assert.equal(walked.ok, true);
  assert.equal(walked.type, "move");
  assert.equal(athena.realm, "heaven");
  assert.equal(athena.x, 0);
  assert.equal(athena.y, 0);
  assert.equal(athena.speed, 2);
  assert.ok(state.lesserDemons.units.every((unit) => unit.x === titan.x && unit.y === titan.y && unit.speed === 2));
  assert.equal(state.winner, "traitor");
  assert.match(state.log.map((entry) => entry.text).join("\n"), /叛徒佔領天界起點/);
});

test("the 行棋 button's own type walks Athena, and a demon order still moves the minion", () => {
  const walking = openAthenaOverlap();
  const athena = walking.seats.find((seat) => seat.heroId === "athena");
  const button = playerActions(walking).steps.find((move) => move.x === 0 && move.y === 0);
  assert.equal(button.type, "move");
  const taken = perform(walking, { type: button.type, realm: button.realm, x: button.x, y: button.y });
  assert.equal(taken.ok, true);
  assert.equal(taken.type, "move");
  assert.equal(athena.x, 0);
  assert.equal(athena.y, 0);
  assert.equal(athena.speed, 2);
  assert.equal(walking.winner, "traitor");

  const ordering = openAthenaOverlap();
  const captain = ordering.seats.find((seat) => seat.heroId === "athena");
  const demon = ordering.lesserDemons.units[0];
  const before = captain.speed;
  const ordered = commandLesserDemon(ordering, demon.id, { type: "move", realm: "heaven", x: 0, y: 0 });
  assert.equal(ordered.ok, true);
  assert.equal(ordered.type, "demon-move");
  assert.equal(captain.realm, "heaven");
  assert.equal(captain.x, 0);
  assert.equal(captain.y, -1);
  assert.equal(captain.speed, before);
  assert.equal(demon.x, 0);
  assert.equal(demon.y, 0);
  assert.equal(demon.speed, 1);
  assert.equal(ordering.winner, null);
});
