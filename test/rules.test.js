import assert from "node:assert/strict";
import test from "node:test";
import { RACES } from "../js/races.js";
import { HEROES } from "../js/heroes.js";
import { OMEN_THRESHOLD, SEAT_COUNT } from "../js/table.js";

test("shared race passives are retired and the live table is six seats", () => {
  for (const race of Object.values(RACES)) {
    assert.deepEqual(race.hooks, []);
    assert.equal(race.passiveName, "人物專屬");
  }
  assert.equal(HEROES.length, 40);
  assert.equal(SEAT_COUNT, 6);
  assert.equal(OMEN_THRESHOLD, 6);
  assert.equal(new Set(HEROES.map((hero) => hero.passive.id)).size, 40);
});
