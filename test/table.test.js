import assert from "node:assert/strict";
import test from "node:test";
import { HEROES } from "../js/heroes.js";
import { SHAPES, exitsAt, hasExit, pathsConnect } from "../js/paths.js";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  OMEN_THRESHOLD,
  TABLE_CARDS,
  applyStory,
  attackSeat,
  canCrossSea,
  confirmPlace,
  createTable,
  findCell,
  publicTraitor,
  rollSpeed,
  rotatePlace,
  step,
  traitorCount,
} from "../js/table.js";

function seats(n = 4, control = "human") {
  const heroes = ["heracles", "perseus", "zeus", "hades", "heracles", "perseus"];
  return heroes.slice(0, n).map((heroId) => ({ control, heroId }));
}

function acting(state, index, speed = 6) {
  state.active = index;
  state.phase = "act";
  state.seats[index].speed = speed;
  state.seats[index].defeated = false;
}

function lay(state, realm, x, y, rotation, rng = () => 0.2) {
  const begun = step(state, realm, x, y);
  assert.equal(begun.pending, true);
  assert.equal(state.pendingPlace.rotation, 0);
  assert.equal(findCell(state, realm, x, y).revealed, false);
  const turns = (((rotation % 360) + 360) % 360) / 90;
  for (let i = 0; i < turns; i += 1) rotatePlace(state, 1);
  return confirmPlace(state, rng);
}

test("four to six seats can share a realm, and traitors stay hidden", () => {
  assert.throws(() => createTable({ seats: seats(3), rng: () => 0 }), /4 到 6/);
  assert.equal(MIN_PLAYERS, 4);
  assert.equal(MAX_PLAYERS, 6);
  assert.equal(traitorCount(4), 1);
  assert.equal(traitorCount(5), 1);
  assert.equal(traitorCount(6), 2);

  const same = createTable({
    seats: [
      { control: "human", heroId: "heracles" },
      { control: "human", heroId: "perseus" },
      { control: "ai", heroId: "zeus" },
      { control: "ai", heroId: "hades" },
    ],
    rng: () => 0,
  });
  assert.equal(same.seats[0].home, "mortal");
  assert.equal(same.seats[1].home, "mortal");
  assert.equal(same.seats[0].x, same.seats[1].x);
  assert.equal(same.seats[2].home, "heaven");
  assert.equal(same.seats[3].home, "hell");
  assert.equal(same.seats.filter((seat) => seat.traitor).length, 1);
  assert.equal(publicTraitor(same, same.seats.find((seat) => seat.traitor)), null);
  assert.equal(HEROES.length, 4);

  const six = createTable({ seats: seats(6), rng: () => 0 });
  assert.equal(six.seats.filter((seat) => seat.traitor).length, 2);
});

test("only a gate crosses realms, and the sea hook stays shut", () => {
  const state = createTable({ seats: seats(4), rng: () => 0.5 });
  acting(state, 0, 4);
  assert.equal(canCrossSea(state.seats[0]), false);
  assert.equal(canCrossSea({ ship: true }), true);
  assert.equal(step(state, "mortal", 0, 1).ok, false);
  assert.equal(state.seats[0].y, 0);

  assert.equal(step(state, "heaven", 0, 0).ok, false);
  const opened = step(state, "mortal", 1, 0);
  assert.equal(opened.pending, true);
  assert.equal(confirmPlace(state, () => 0.2).ok, false);
  assert.equal(findCell(state, "mortal", 1, 0).revealed, false);
  rotatePlace(state, 1);
  assert.equal(confirmPlace(state, () => 0.2).ok, true);
  assert.equal(findCell(state, "mortal", 1, 0).role, "gate");
  assert.equal(findCell(state, "mortal", 1, 0).rotation, 90);
  assert.equal(state.seats[0].realm, "mortal");

  const crossed = step(state, "heaven", 1, 0);
  assert.equal(crossed.pending, true);
  assert.equal(findCell(state, "heaven", 1, 0).revealed, false);
  assert.equal(confirmPlace(state, () => 0.2).ok, true);
  assert.equal(state.seats[0].realm, "heaven");
  assert.equal(state.seats[0].x, 1);
  assert.equal(findCell(state, "heaven", 1, 0).revealed, true);

  state.seats[0].x = 0;
  state.seats[0].y = 0;
  state.seats[0].speed = 2;
  assert.equal(step(state, "mortal", 0, 0).ok, false);
  assert.equal(state.seats[0].realm, "heaven");
});

test("three curses reveal every traitor and open the fight", () => {
  const state = createTable({ seats: seats(4), rng: () => 0.4 });
  const hidden = state.seats.filter((seat) => seat.traitor).map((seat) => seat.id);
  assert.equal(hidden.length >= 1, true);
  assert.equal(state.haunt.revealed, false);

  acting(state, 2, 3);
  assert.equal(lay(state, "heaven", -1, 0, 90, () => 0.1).ok, true);
  assert.equal(TABLE_CARDS[state.lastCard].kind, "curse");
  assert.equal(state.omen, 1);
  assert.equal(state.haunt.revealed, false);

  acting(state, 3, 3);
  assert.equal(lay(state, "hell", 1, 0, 90, () => 0.1).ok, true);
  assert.equal(state.omen, 2);
  assert.equal(publicTraitor(state, state.seats[3]), null);

  acting(state, 0, 3);
  assert.equal(lay(state, "mortal", 1, 0, 90, () => 0.1).ok, true);
  assert.equal(state.omen, OMEN_THRESHOLD);
  assert.equal(state.haunt.revealed, true);
  assert.equal(state.phase === "act" || state.phase === "over", true);
  const revealed = state.seats.filter((seat) => publicTraitor(state, seat) === true);
  assert.equal(revealed.length >= 1, true);
  assert.deepEqual(revealed.map((seat) => seat.id).sort(), hidden.sort());
});

test("an event roll can open the homecoming, and a miss does not", () => {
  const opened = createTable({ seats: seats(4), rng: () => 0.2 });
  acting(opened, 0, 3);
  assert.equal(lay(opened, "mortal", 0, -1, 180, () => 0.9).ok, true);
  assert.equal(opened.phase, "story");
  assert.equal(opened.pendingStory, "odyssey");
  const hp = opened.seats[0].hp;
  assert.equal(applyStory(opened, "beacon").ok, true);
  assert.equal(opened.phase, "act");
  assert.ok(opened.seats[0].hp >= hp);
  assert.ok(opened.seats[0].items.includes("aegis"));

  const missed = createTable({ seats: seats(4), rng: () => 0.2 });
  acting(missed, 0, 3);
  assert.equal(lay(missed, "mortal", 0, -1, 180, () => 0).ok, true);
  assert.equal(missed.phase, "act");
  assert.equal(missed.pendingStory, null);

  const fight = createTable({ seats: seats(4), rng: () => 0.2 });
  acting(fight, 0, 4);
  lay(fight, "mortal", 0, -1, 180, () => 0.5);
  applyStory(fight, "strait");
  assert.equal(fight.foes[0].name, "海峽巨影");
  fight.seats[0].speed = 1;
  fight.phase = "act";
  const struck = attackSeat(fight, "nope");
  assert.equal(struck.ok, false);
});

test("road shapes rotate in quarter turns and only join path to path", () => {
  assert.deepEqual([...exitsAt("straight", 0)].sort(), ["n", "s"]);
  assert.deepEqual([...exitsAt("straight", 90)].sort(), ["e", "w"]);
  assert.deepEqual([...exitsAt("corner", 0)].sort(), ["e", "n"]);
  assert.deepEqual([...exitsAt("fork", 0)].sort(), ["e", "n", "w"]);
  assert.deepEqual(exitsAt("dead", 0), ["n"]);
  assert.deepEqual(exitsAt("dead", 180), ["s"]);
  assert.equal(exitsAt("cross", 0).length, 4);
  assert.equal(SHAPES.dead.name, "掘頭");
  assert.equal(SHAPES.fork.name, "分叉");

  const state = createTable({ seats: seats(4), rng: () => 0.3 });
  const start = findCell(state, "mortal", 0, 0);
  assert.equal(start.shape, "fork");
  assert.equal(hasExit(start, "n"), true);
  assert.equal(hasExit(start, "s"), false);
  acting(state, 0, 4);
  assert.equal(step(state, "mortal", 0, -1).pending, true);
  assert.equal(confirmPlace(state, () => 0).ok, false);
  assert.equal(findCell(state, "mortal", 0, -1).revealed, false);
  assert.equal(state.seats[0].y, 0);
  rotatePlace(state, 2);
  assert.equal(confirmPlace(state, () => 0).ok, true);
  const tile = findCell(state, "mortal", 0, -1);
  assert.equal(tile.shape, "dead");
  assert.equal(tile.rotation, 180);
  assert.equal(pathsConnect(start, tile), true);
  assert.equal(hasExit(tile, "n"), false);
  assert.equal(step(state, "mortal", 0, 0).ok, true);
  assert.equal(state.seats[0].y, 0);
});
