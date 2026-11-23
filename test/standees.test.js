import assert from "node:assert/strict";
import test from "node:test";
import { RACE_LIST } from "../js/races.js";
import { cellStandees } from "../js/standees.js";
import { createTable } from "../js/table.js";

function seats() {
  return [
    { control: "human", heroId: "zeus" },
    { control: "ai", heroId: "heracles" },
    { control: "ai", heroId: "perseus" },
    { control: "ai", heroId: "hades" },
    { control: "ai", heroId: "poseidon" },
    { control: "ai", heroId: "athena" },
  ];
}

test("opening starts show heroes, the oracle, and a mob stack", () => {
  const rings = RACE_LIST.map((race) => race.ring);
  assert.equal(new Set(rings).size, 4);
  assert.deepEqual(RACE_LIST.map((race) => race.name), ["人類", "半人神", "神", "惡魔"]);

  const state = createTable({ seats: seats(), rng: () => 0 });
  assert.equal(state.seats.find((seat) => seat.heroId === "zeus").home, "heaven");
  for (const seat of state.seats) assert.equal(seat.draftModel, undefined);

  const heavenStart = state.cells.find((cell) => cell.realm === "heaven" && cell.role === "start");
  const heaven = cellStandees(state, heavenStart.realm, heavenStart.x, heavenStart.y);
  assert.ok(heaven.heroes.length >= 1);
  assert.equal(heavenStart.revealed, true);

  const mortalStart = state.cells.find((cell) => cell.realm === "mortal" && cell.role === "start");
  const mortal = cellStandees(state, "mortal", mortalStart.x, mortalStart.y);
  assert.equal(mortal.npcs.length, 1);
  assert.equal(mortal.npcs[0].name, "神諭");
  assert.equal(mortalStart.revealed, true);

  const hellStart = state.cells.find((cell) => cell.realm === "hell" && cell.role === "start");
  const hell = cellStandees(state, "hell", hellStart.x, hellStart.y);
  assert.ok(hell.mobs[0].count >= 2);
  assert.equal(hell.mobs[0].count, 3);

  const onMortal = state.seats.find((seat) => seat.realm === mortalStart.realm && seat.x === mortalStart.x && seat.y === mortalStart.y);
  state.active = state.seats.findIndex((seat) => seat.id === onMortal.id);
  const ordered = cellStandees(state, "mortal", mortalStart.x, mortalStart.y);
  assert.equal(ordered.heroes.at(-1).id, state.seats[state.active].id);
});
