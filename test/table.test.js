import assert from "node:assert/strict";
import test from "node:test";
import { HEROES } from "../js/heroes.js";
import { HEX_STEP, HEX_TURN, OPPOSITE, SHAPES, exitsAt, hasExit, pathsConnect, rotationFacing, sealAllows } from "../js/paths.js";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  OMEN_THRESHOLD,
  TABLE_CARDS,
  applyStory,
  armWalkRoll,
  attackSeat,
  adjustAxis,
  attributeDiceCount,
  beginPlace,
  canCrossSea,
  cardDiceCount,
  confirmPlace,
  continueHaunt,
  createTable,
  dismissRoll,
  endTurn,
  eventThreshold,
  findCell,
  grantPassage,
  giveItem,
  invokeGear,
  legalMoves,
  presentRoll,
  publicTraitor,
  requestSurrender,
  resolveGear,
  rollSpeed,
  rotatePlace,
  perform,
  stageBoardReview,
  step,
  throwRoll,
  traitorCount,
} from "../js/table.js";
import { pickAction, playAiTurn } from "../js/table-ai.js";

function seats(n = 4, control = "human") {
  const heroes = ["heracles", "perseus", "zeus", "hades", "poseidon", "athena"];
  return heroes.slice(0, n).map((heroId) => ({ control, heroId }));
}

function acting(state, index, speed = 6) {
  state.active = index;
  state.phase = "act";
  state.seats[index].speed = speed;
  state.seats[index].defeated = false;
}

function supply(tiles) {
  return {
    heaven: tiles.heaven || [{ shape: "dead", symbol: "bolt" }],
    mortal: tiles.mortal || [{ shape: "dead", symbol: "olive" }],
    hell: tiles.hell || [{ shape: "straight", symbol: "trident", role: "gate", gateId: "abyss" }],
  };
}

function startOf(state, realm) {
  return state.cells.find((cell) => cell.role === "start" && cell.realm === realm);
}

function frontOf(state, realm) {
  const start = startOf(state, realm);
  const seat = state.seats.find((item) => item.realm === realm) || state.seats[0];
  const dir = exitsAt(start.shape, start.rotation || 0).find((edge) => sealAllows(start, edge, seat));
  const [dx, dy] = HEX_STEP[dir];
  return { x: start.x + dx, y: start.y + dy, dir, back: OPPOSITE[dir], start };
}

function lay(state, realm, x, y, rotation, rng = () => 0.2) {
  const begun = step(state, realm, x, y);
  assert.equal(begun.pending, true);
  assert.equal(state.pendingPlace.rotation, 0);
  assert.equal(findCell(state, realm, x, y), null);
  const turns = (((rotation % 360) + 360) % 360) / HEX_TURN;
  for (let i = 0; i < turns; i += 1) rotatePlace(state, 1);
  return confirmPlace(state, rng);
}

function layFront(state, realm, shape, rng = () => 0.2) {
  const slot = frontOf(state, realm);
  const rotation = rotationFacing(shape, slot.back);
  return { ...lay(state, realm, slot.x, slot.y, rotation, rng), slot, rotation };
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
  assert.equal(HEROES.length, 6);

  const six = createTable({ seats: seats(6), rng: () => 0 });
  assert.equal(six.seats.length, 6);
  assert.equal(new Set(six.seats.map((seat) => seat.heroId)).size, 6);
  assert.deepEqual(six.seats.map((seat) => seat.heroId), ["heracles", "perseus", "zeus", "hades", "poseidon", "athena"]);
  assert.equal(six.seats.filter((seat) => seat.home === "heaven").length, 3);
  assert.equal(six.seats.filter((seat) => seat.traitor).length, 2);
});

test("the board starts with three realm starts, and gates are drawn", () => {
  const state = createTable({ seats: seats(4), rng: () => 0 });
  assert.equal(state.cells.length, 3);
  assert.ok(state.cells.every((cell) => cell.role === "start" && cell.revealed));
  assert.equal(state.cells.some((cell) => cell.role === "gate" || cell.terrain === "sea"), false);
  assert.ok(state.seats.every((seat) => seat.pawn));
  acting(state, 0, 4);
  assert.equal(step(state, "mortal", 0, 1).ok, false);
  assert.ok(state.cells.every((cell) => cell.locked));

  const drawnFrom = createTable({
    seats: seats(4),
    rng: () => 0,
    supply: supply({ mortal: [{ role: "gate", gateId: "sky", shape: "straight", symbol: "column" }] }),
  });
  acting(drawnFrom, 0, 4);
  const drawn = layFront(drawnFrom, "mortal", "straight", () => 0.2);
  assert.equal(drawn.role, "gate");
  assert.equal(findCell(drawnFrom, "mortal", drawn.slot.x, drawn.slot.y).role, "gate");
  assert.equal(drawnFrom.cells.filter((cell) => cell.revealed).length, 4);
});

test("only a placed gate crosses realms, and the sea hook stays shut", () => {
  const state = createTable({
    seats: seats(4),
    rng: () => 0.5,
    supply: supply({
      heaven: [{ role: "gate", gateId: "sky", shape: "straight", symbol: "column" }],
      mortal: [{ role: "gate", gateId: "sky", shape: "straight", symbol: "column" }, { terrain: "sea" }],
      hell: [{ role: "gate", gateId: "abyss", shape: "straight", symbol: "trident" }],
    }),
  });
  acting(state, 0, 4);
  assert.equal(canCrossSea(state.seats[0]), false);
  assert.equal(canCrossSea({ ship: true }), true);
  assert.equal(step(state, "mortal", 0, 1).ok, false);
  const opened = layFront(state, "mortal", "straight", () => 0.2);
  assert.equal(opened.ok, true);
  assert.equal(findCell(state, "mortal", opened.slot.x, opened.slot.y).role, "gate");
  const heavenFront = frontOf(state, "heaven");
  assert.equal(step(state, "heaven", heavenFront.x, heavenFront.y).ok, false);

  acting(state, 2, 3);
  const heavenGate = layFront(state, "heaven", "straight", () => 0.2);
  assert.equal(heavenGate.ok, true);
  acting(state, 0, 3);
  const crossed = step(state, "heaven", heavenGate.slot.x, heavenGate.slot.y);
  assert.equal(crossed.ok, true);
  assert.equal(state.seats[0].realm, "heaven");
  assert.equal(state.seats[0].x, heavenGate.slot.x);

  state.seats[0].x = 0;
  state.seats[0].y = 0;
  state.seats[0].speed = 2;
  assert.equal(step(state, "mortal", opened.slot.x, opened.slot.y).ok, false);
  assert.equal(state.seats[0].realm, "heaven");

  const blocked = createTable({
    seats: seats(4),
    rng: () => 0,
    supply: supply({ mortal: [{ terrain: "sea" }] }),
  });
  acting(blocked, 0, 2);
  const seaFront = frontOf(blocked, "mortal");
  assert.equal(step(blocked, "mortal", seaFront.x, seaFront.y).sea, true);
  assert.equal(blocked.seats[0].x, seaFront.start.x);
  assert.equal(findCell(blocked, "mortal", seaFront.x, seaFront.y).terrain, "sea");
  assert.equal(step(blocked, "mortal", seaFront.x, seaFront.y).ok, false);
});

test("three curses reveal every traitor and open the fight", () => {
  const state = createTable({
    seats: seats(4),
    rng: () => 0.4,
    supply: supply({
      heaven: [{ shape: "dead", symbol: "bolt" }],
      mortal: [{ shape: "straight", symbol: "column" }],
      hell: [{ shape: "straight", symbol: "trident" }],
    }),
  });
  const hidden = state.seats.filter((seat) => seat.traitor).map((seat) => seat.id);
  assert.equal(hidden.length >= 1, true);
  assert.equal(state.haunt.revealed, false);

  acting(state, 2, 3);
  assert.equal(layFront(state, "heaven", "dead", () => 0.1).ok, true);
  assert.equal(TABLE_CARDS[state.lastCard].kind, "curse");
  assert.equal(state.seats[2].curses.length, 1);
  assert.equal(state.seats[2].curses[0], state.lastCard);
  assert.equal(state.omen, 1);
  assert.equal(state.haunt.revealed, false);

  acting(state, 3, 3);
  assert.equal(layFront(state, "hell", "straight", () => 0.1).ok, true);
  assert.equal(state.omen, 2);
  assert.equal(publicTraitor(state, state.seats[3]), null);

  acting(state, 0, 3);
  assert.equal(layFront(state, "mortal", "straight", () => 0.1).ok, true);
  assert.equal(state.omen, OMEN_THRESHOLD);
  assert.equal(state.haunt.revealed, true);
  assert.equal(state.phase === "act" || state.phase === "over", true);
  const revealed = state.seats.filter((seat) => publicTraitor(state, seat) === true);
  assert.equal(revealed.length >= 1, true);
  assert.deepEqual(revealed.map((seat) => seat.id).sort(), hidden.sort());
});

test("an event roll can open the homecoming, and a miss does not", () => {
  const eventSupply = () => supply({ mortal: [{ shape: "dead", symbol: "flame" }] });
  const opened = createTable({ seats: seats(4), rng: () => 0.2, supply: eventSupply() });
  acting(opened, 0, 3);
  assert.equal(layFront(opened, "mortal", "dead", () => 0.9).ok, true);
  assert.equal(opened.phase, "story");
  assert.equal(opened.pendingStory, "odyssey");
  assert.equal(dismissRoll(opened).ok, false);
  assert.equal(endTurn(opened).ok, false);
  assert.equal(legalMoves(opened).length, 0);
  assert.equal(opened.roll == null, false);
  const hp = opened.seats[0].hp;
  assert.equal(applyStory(opened, "beacon").ok, true);
  assert.equal(opened.phase, "act");
  assert.ok(opened.seats[0].hp >= hp);
  assert.ok(opened.seats[0].items.includes("aegis"));

  const missed = createTable({ seats: seats(4), rng: () => 0.2, supply: eventSupply() });
  acting(missed, 0, 3);
  assert.equal(layFront(missed, "mortal", "dead", () => 0).ok, true);
  assert.equal(missed.phase, "act");
  assert.equal(missed.pendingStory, null);

  const fight = createTable({ seats: seats(4), rng: () => 0.2, supply: eventSupply() });
  acting(fight, 0, 4);
  layFront(fight, "mortal", "dead", () => 0.5);
  applyStory(fight, "strait");
  assert.equal(fight.foes[0].name, "海峽巨影");
  fight.seats[0].speed = 1;
  fight.phase = "act";
  const struck = attackSeat(fight, "nope");
  assert.equal(struck.ok, false);
});

test("calling up gear restates the card and does not stack it again", () => {
  const state = createTable({ seats: seats(4), rng: () => 0.2 });
  const seat = state.seats[0];
  seat.items = ["spear"];
  seat.atk = 4;
  state.active = 0;
  state.phase = "act";
  const used = invokeGear(state, "item");
  assert.equal(used.ok, true);
  assert.match(used.message, /青銅短矛/);
  assert.equal(seat.atk, 4);
  assert.equal(state.inspect, "spear");
  assert.equal(invokeGear(state, "curse").ok, false);
  seat.curses = ["salt"];
  const omen = state.omen;
  const curse = invokeGear(state, "curse");
  assert.equal(curse.ok, true);
  assert.match(curse.message, /鹽風/);
  assert.equal(state.omen, omen);
  state.phase = "roll";
  assert.equal(invokeGear(state, "item").ok, true);
});

test("dice count comes from the card, and one walk die sets speed", () => {
  assert.equal(TABLE_CARDS.beacon.dice, 1);
  assert.equal(TABLE_CARDS.drums.dice, 1);
  assert.equal(TABLE_CARDS.whisper.dice, 1);
  assert.equal(TABLE_CARDS.salt.dice, 1);
  assert.equal(TABLE_CARDS.rust.dice, 1);
  assert.equal(TABLE_CARDS.fog.dice, 1);
  assert.equal(cardDiceCount(TABLE_CARDS.salt), 1);
  assert.equal(cardDiceCount({ kind: "curse", dice: 3 }), 3);
  assert.equal(cardDiceCount(TABLE_CARDS.spear), 0);
  assert.deepEqual(presentRoll(() => 0, 3), [1, 1, 1]);
  assert.deepEqual(presentRoll(() => 0.99, 2), [6, 6]);

  const state = createTable({ seats: seats(4), rng: () => 0 });
  state.active = 0;
  state.phase = "roll";
  state.seats[0].raceId = "mortal";
  const speedDice = attributeDiceCount(state.seats[0], "walk");
  assert.equal(speedDice, state.seats[0].axes.speed);
  assert.ok(speedDice >= 2 && speedDice <= 6);
  const rolled = rollSpeed(state, () => 0.5);
  assert.equal(rolled.dice, speedDice);
  assert.deepEqual(rolled.faces, Array(speedDice).fill(4));
  assert.equal(rolled.total, 4 * speedDice);
  assert.equal(state.seats[0].speed, 4 * speedDice);
  assert.equal(state.roll.name, "步行");
  assert.equal(state.roll.dice, speedDice);
  assert.equal(dismissRoll(state).ok, true);
  assert.equal(state.roll, null);

  state.phase = "roll";
  state.seats[0].raceId = "demigod";
  const blessed = rollSpeed(state, () => 0);
  assert.equal(blessed.face, 1);
  assert.equal(blessed.total, speedDice);
  assert.equal(state.seats[0].speed, speedDice + 1);
  assert.equal(state.roll.name, "混血");
});

test("the dice screen stays armed until the throw", () => {
  const state = createTable({ seats: seats(4), rng: () => 0 });
  state.active = 0;
  state.phase = "roll";
  state.seats[0].raceId = "mortal";
  assert.equal(armWalkRoll(state).ok, true);
  assert.equal(state.roll.status, "armed");
  assert.equal(state.roll.faces, null);
  assert.equal(state.seats[0].speed, 0);
  assert.equal(dismissRoll(state).ok, false);
  const thrown = throwRoll(state, () => 0.5);
  const dice = attributeDiceCount(state.seats[0], "walk");
  assert.equal(thrown.face, 4);
  assert.equal(thrown.total, 4 * dice);
  assert.equal(state.seats[0].speed, 4 * dice);
  assert.deepEqual(state.roll.faces, Array(dice).fill(4));

  const curse = createTable({
    seats: seats(4),
    rng: () => 0.2,
    supply: supply({ mortal: [{ shape: "dead", symbol: "column" }] }),
  });
  acting(curse, 0, 5);
  const slot = frontOf(curse, "mortal");
  const begun = step(curse, "mortal", slot.x, slot.y);
  assert.equal(begun.pending, true);
  const turns = rotationFacing("dead", slot.back) / HEX_TURN;
  for (let i = 0; i < turns; i += 1) rotatePlace(curse, 1);
  const armed = confirmPlace(curse, () => 0.1, { arm: true });
  assert.equal(armed.armed, true);
  assert.equal(curse.roll.status, "armed");
  assert.equal(curse.roll.name, "鹽風");
  assert.equal(curse.roll.dice, attributeDiceCount(curse.seats[0], "curse"));
  assert.equal(curse.omen, 0);
  assert.equal(curse.seats[0].speed, 4);
  const cast = throwRoll(curse, () => 0.1);
  assert.equal(cast.ok, true);
  assert.equal(curse.omen, 1);
  assert.equal(curse.seats[0].speed, 0);
  assert.equal(curse.roll.faces.length, attributeDiceCount(curse.seats[0], "curse"));
  assert.match(curse.roll.effect, /餘下腳步作廢/);
});

test("an item keeps the remaining walk, and an omen card clears it except a speed bonus", () => {
  const item = createTable({
    seats: seats(4),
    rng: () => 0.2,
    supply: supply({ mortal: [{ shape: "dead", symbol: "olive" }] }),
  });
  acting(item, 0, 4);
  assert.equal(layFront(item, "mortal", "dead", () => 0.2).stopped, false);
  assert.equal(TABLE_CARDS[item.lastCard].kind, "item");
  assert.equal(item.seats[0].speed, 3);

  const sea = createTable({
    seats: seats(4),
    rng: () => 0.2,
    supply: supply({ mortal: [{ terrain: "sea" }] }),
  });
  acting(sea, 0, 4);
  const seaFront = frontOf(sea, "mortal");
  assert.equal(step(sea, "mortal", seaFront.x, seaFront.y).sea, true);
  assert.equal(sea.seats[0].speed, 3);
  assert.equal(sea.seats[0].x, seaFront.start.x);

  const event = createTable({
    seats: seats(4),
    rng: () => 0.2,
    supply: supply({ mortal: [{ shape: "dead", symbol: "helm" }] }),
  });
  acting(event, 0, 6);
  const opened = layFront(event, "mortal", "dead", () => 0.99);
  assert.equal(opened.stopped, true);
  assert.equal(TABLE_CARDS[event.lastCard].kind, "event");
  assert.equal(event.seats[0].speed, 1);
  assert.equal(event.roll.dice, attributeDiceCount(event.seats[0], "event"));
  assert.equal(event.roll.faces.length, attributeDiceCount(event.seats[0], "event"));
  assert.equal(eventThreshold(TABLE_CARDS.drums, event.roll.dice), 6 * event.roll.dice);
  assert.equal(event.roll.name, TABLE_CARDS.drums.name);
  assert.match(event.roll.effect, /餘下腳步作廢/);

  const curse = createTable({
    seats: seats(4),
    rng: () => 0.2,
    supply: supply({ mortal: [{ shape: "dead", symbol: "column" }] }),
  });
  acting(curse, 0, 5);
  assert.equal(layFront(curse, "mortal", "dead", () => 0.1).stopped, true);
  assert.equal(TABLE_CARDS[curse.lastCard].kind, "curse");
  assert.equal(curse.seats[0].speed, 0);
  assert.equal(curse.roll.dice, attributeDiceCount(curse.seats[0], "curse"));
  assert.equal(curse.roll.faces.length, attributeDiceCount(curse.seats[0], "curse"));
  assert.equal(curse.roll.title, "詛咒");
});

test("road shapes rotate in 90 degree steps and only join path to path", () => {
  assert.deepEqual([...exitsAt("straight", 0)].sort(), ["n", "s"]);
  assert.deepEqual([...exitsAt("straight", 90)].sort(), ["e", "w"]);
  assert.deepEqual([...exitsAt("corner", 0)].sort(), ["e", "n"]);
  assert.deepEqual([...exitsAt("fork", 0)].sort(), ["e", "n", "w"]);
  assert.deepEqual(exitsAt("dead", 0), ["n"]);
  assert.deepEqual(exitsAt("dead", 180), ["s"]);
  assert.equal(exitsAt("cross", 0).length, 4);
  assert.equal(SHAPES.dead.name, "掘頭");
  assert.equal(SHAPES.fork.name, "分叉");

  const state = createTable({
    seats: seats(4),
    rng: () => 0.3,
    supply: supply({ mortal: [{ shape: "dead", symbol: "olive" }] }),
  });
  const start = startOf(state, "mortal");
  assert.equal(start.shape, "fork");
  assert.equal(start.locked, true);
  assert.equal(hasExit(start, "s"), true);
  assert.equal(hasExit(start, "n"), false);
  acting(state, 0, 4);
  const slot = frontOf(state, "mortal");
  assert.equal(step(state, "mortal", slot.x, slot.y).pending, true);
  const need = rotationFacing("dead", slot.back);
  if (state.pendingPlace.rotation === need) rotatePlace(state, 1);
  assert.equal(confirmPlace(state, () => 0).ok, false);
  assert.equal(findCell(state, "mortal", slot.x, slot.y), null);
  assert.equal(state.seats[0].x, start.x);
  const turns = ((need - state.pendingPlace.rotation + 360) % 360) / HEX_TURN;
  for (let i = 0; i < turns; i += 1) rotatePlace(state, 1);
  assert.equal(confirmPlace(state, () => 0).ok, true);
  const tile = findCell(state, "mortal", slot.x, slot.y);
  assert.equal(tile.shape, "dead");
  assert.equal(tile.rotation, need);
  assert.equal(pathsConnect(start, tile, state.seats[0]), true);
  assert.equal(hasExit(tile, slot.dir), false);
  assert.equal(step(state, "mortal", start.x, start.y).ok, true);
  assert.equal(state.seats[0].x, start.x);
  assert.equal(state.seats[0].y, start.y);
});

test("a traitor already on heaven start does not win when haunt begins", () => {
  const state = createTable({
    seats: seats(4),
    rng: () => 0.4,
    supply: supply({ mortal: [{ shape: "straight", symbol: "column" }] }),
  });
  const zeus = state.seats.find((seat) => seat.heroId === "zeus");
  for (const seat of state.seats) seat.traitor = seat === zeus;
  assert.equal(zeus.x, 0);
  assert.equal(zeus.y, 0);
  assert.equal(zeus.realm, "heaven");
  state.omen = OMEN_THRESHOLD - 1;
  acting(state, 0, 3);
  assert.equal(layFront(state, "mortal", "straight", () => 0.1).ok, true);
  assert.equal(state.haunt.revealed, true);
  assert.equal(state.winner, null);
  assert.equal(state.haunt.pause, true);
  assert.equal(state.phase, "act");
  dismissRoll(state);
  state.seats[0].speed = 2;
  assert.equal(legalMoves(state).length, 0);
  assert.equal(endTurn(state).ok, false);
  assert.equal(continueHaunt(state).ok, true);
  assert.equal(state.haunt.pause, false);

  const slot = frontOf(state, "heaven");
  state.cells.push({
    realm: "heaven",
    x: slot.x,
    y: slot.y,
    role: "explore",
    terrain: "land",
    symbol: "laurel",
    shape: "straight",
    rotation: rotationFacing("straight", slot.back),
    revealed: true,
  });
  acting(state, state.seats.indexOf(zeus), 2);
  assert.equal(step(state, "heaven", slot.x, slot.y).ok, true);
  assert.equal(state.winner, null);
  assert.equal(step(state, "heaven", 0, 0).ok, true);
  assert.equal(state.winner, "traitor");
  assert.equal(zeus.heavenClaim, true);
});

test("armor soaks a hit before divine aegis is spent", () => {
  const state = createTable({ seats: seats(4), rng: () => 0 });
  const zeus = state.seats.find((seat) => seat.heroId === "zeus");
  const home = startOf(state, "mortal");
  zeus.realm = "mortal";
  zeus.x = home.x;
  zeus.y = home.y;
  zeus.guard = 2;
  zeus.aegis = true;
  zeus.hp = 6;
  zeus.traitor = true;
  state.seats[0].traitor = false;
  state.seats[0].atk = 2;
  state.haunt.revealed = true;
  state.haunt.pause = false;
  acting(state, 0, 1);
  assert.equal(attackSeat(state, zeus.id).ok, true);
  assert.equal(zeus.aegis, true);
  assert.equal(zeus.hp, 6);
  state.seats[0].atk = 4;
  state.seats[0].speed = 1;
  assert.equal(attackSeat(state, zeus.id).ok, true);
  assert.equal(zeus.aegis, false);
  assert.equal(zeus.hp, 6);
});

test("attack targets follow roads and remaining speed", () => {
  const state = createTable({ seats: seats(4), rng: () => 0 });
  const home = startOf(state, "mortal");
  const foe = state.seats[1];
  foe.realm = "mortal";
  foe.x = 4;
  foe.y = 4;
  foe.traitor = true;
  state.seats[0].traitor = false;
  state.haunt.revealed = true;
  state.haunt.pause = false;
  acting(state, 0, 2);
  assert.equal(legalMoves(state).some((move) => move.type === "attack"), false);
  foe.x = home.x;
  foe.y = home.y;
  assert.equal(legalMoves(state).some((move) => move.type === "attack" && move.targetId === foe.id), true);
  state.seats[0].speed = 0;
  assert.equal(legalMoves(state).some((move) => move.type === "attack"), false);
});

test("a defeated seat cannot confirm a pending tile", () => {
  const state = createTable({
    seats: seats(4),
    rng: () => 0.2,
    supply: supply({ mortal: [{ shape: "dead", symbol: "olive" }] }),
  });
  acting(state, 0, 4);
  const slot = frontOf(state, "mortal");
  assert.equal(beginPlace(state, "mortal", slot.x, slot.y).ok, true);
  state.seats[0].defeated = true;
  state.seats[0].hp = 0;
  rotatePlace(state, 1);
  const placed = confirmPlace(state, () => 0.2);
  assert.equal(placed.ok, false);
  assert.equal(state.seats[0].y, slot.start.y);
  assert.equal(findCell(state, "mortal", slot.x, slot.y), null);
  assert.equal(endTurn(state).ok, true);
  assert.equal(state.pendingPlace, null);
});

test("fog's speed bonus is a real step after the walk is cleared", () => {
  const state = createTable({
    seats: seats(4),
    rng: () => 0.2,
    supply: supply({ mortal: [{ shape: "dead", symbol: "trident" }] }),
  });
  acting(state, 0, 4);
  const opened = layFront(state, "mortal", "dead", () => 0.99);
  assert.equal(opened.stopped, true);
  assert.equal(TABLE_CARDS[state.lastCard].id, "fog");
  assert.equal(state.seats[0].speed, 1);
  assert.equal(legalMoves(state).length > 0, true);
});

test("ai crosses a linked gate once, then stops bouncing", () => {
  const state = createTable({
    seats: seats(4),
    rng: () => 0,
    supply: supply({ heaven: [], mortal: [], hell: [] }),
  });
  for (const [realm, x, y] of [["mortal", 3, 2], ["heaven", 4, -1]]) {
    state.cells.push({
      realm,
      x,
      y,
      role: "gate",
      gateId: "sky",
      terrain: "land",
      symbol: "column",
      shape: "dead",
      rotation: 0,
      revealed: true,
    });
  }
  const seat = state.seats[0];
  for (const other of state.seats) other.traitor = false;
  state.seats.find((other) => other.heroId === "zeus").traitor = true;
  seat.realm = "mortal";
  seat.x = 3;
  seat.y = 2;
  state.haunt.revealed = true;
  state.haunt.pause = false;
  acting(state, 0, 4);
  const first = pickAction(state, seat);
  assert.equal(first.type, "cross");
  assert.equal(perform(state, first).ok, true);
  assert.equal(pickAction(state, seat).type, "end");
  seat.gateCrosses = 0;
  seat.speed = 2;
  assert.equal(pickAction(state, seat).type, "end");

  const traitor = state.seats[3];
  traitor.traitor = true;
  traitor.realm = "mortal";
  traitor.x = 3;
  traitor.y = 2;
  traitor.cameFromRealm = null;
  traitor.gateCrosses = 0;
  acting(state, 3, 3);
  assert.equal(pickAction(state, traitor).type, "cross");
  assert.equal(pickAction(state, traitor).realm, "heaven");
});

test("a skipped haunt pause does not freeze the next ai turn", () => {
  const state = createTable({
    seats: [
      { control: "human", heroId: "heracles" },
      { control: "ai", heroId: "perseus" },
      { control: "ai", heroId: "zeus" },
      { control: "ai", heroId: "hades" },
    ],
    rng: () => 0.2,
    supply: supply({ mortal: [{ shape: "straight", symbol: "column" }] }),
  });
  state.omen = OMEN_THRESHOLD - 1;
  acting(state, 0, 4);
  assert.equal(layFront(state, "mortal", "straight", () => 0.1).ok, true);
  dismissRoll(state);
  assert.equal(state.haunt.pause, true);
  assert.equal(endTurn(state).ok, false);
  state.active = 1;
  state.phase = "roll";
  state.haunt.pause = true;
  playAiTurn(state, () => 0.4);
  assert.equal(state.haunt.pause, false);
  assert.equal(state.phase === "roll" && state.active === 1, false);
});

test("one weapon and one armor, curses stack, surrender needs a majority", () => {
  const state = createTable({ seats: seats(4), rng: () => 0 });
  state.seats.forEach((item, index) => {
    if (index > 0) item.control = "ai";
  });
  const seat = state.seats[0];
  assert.equal(giveItem(state, seat, "spear").equipped, true);
  assert.equal(seat.gear.weapon, "spear");
  assert.equal(seat.atk, 4);
  assert.equal(giveItem(state, seat, "aegis").equipped, true);
  assert.equal(seat.gear.armor, "aegis");
  assert.equal(seat.guard, 2);
  assert.equal(giveItem(state, seat, "linen").pending, true);
  assert.equal(seat.gear.armor, "aegis");
  assert.equal(resolveGear(state, "replace").ok, true);
  assert.equal(seat.gear.armor, "linen");
  assert.equal(seat.guard, 1);
  assert.equal(giveItem(state, seat, "spear").pending, true);
  assert.equal(resolveGear(state, "discard").ok, true);
  assert.equal(seat.gear.weapon, "spear");
  assert.equal(seat.items.length, 2);

  seat.curses = ["salt", "fog", "rust"];
  assert.equal(seat.curses.length, 3);
  seat.axes.mind = 1;
  const dead = adjustAxis(state, seat, "mind", -1);
  assert.equal(dead.dead, true);
  assert.equal(seat.axes.mind, 0);
  assert.equal(seat.hp, 0);
  assert.equal(seat.defeated, true);

  const early = requestSurrender(state);
  assert.equal(early.passed, false);
  assert.equal(early.need, 3);
  state.surrender = null;
  state.omen = 1;
  const later = requestSurrender(state);
  assert.equal(later.passed, true);
  assert.equal(state.phase, "over");
});

test("seated realms lock one start each, and seals block interleaved roads", () => {
  const state = createTable({ seats: seats(4), rng: () => 0 });
  assert.equal(state.cells.length, 3);
  const heaven = startOf(state, "heaven");
  const hell = startOf(state, "hell");
  const mortal = startOf(state, "mortal");
  assert.equal(pathsConnect(heaven, hell, state.seats[2]), false);
  assert.equal(pathsConnect(heaven, mortal, state.seats[2]), false);
  acting(state, 2, 3);
  assert.equal(legalMoves(state).some((move) => move.x === hell.x && move.y === hell.y), false);
  assert.equal(grantPassage(state.seats[2], "break-wall").ok, true);
  assert.equal(pathsConnect(heaven, hell, state.seats[2]), true);
  assert.equal(step(state, "hell", hell.x, hell.y).ok, true);
  assert.equal(state.seats[2].realm, "hell");

  const onlyMortal = createTable({
    seats: [0, 1, 2, 3].map(() => ({ control: "human", heroId: "heracles" })),
    rng: () => 0,
  });
  assert.equal(onlyMortal.cells.length, 1);
  assert.equal(onlyMortal.cells[0].realm, "mortal");
  assert.equal(onlyMortal.cells[0].locked, true);
});

test("a held curse opens open-road seals, and resolving one grants that flag", () => {
  const state = createTable({ seats: seats(4), rng: () => 0 });
  const holder = state.seats[0];
  const mortal = startOf(state, "mortal");
  const hell = startOf(state, "hell");
  assert.equal(sealAllows(mortal, "s", holder), false);
  assert.equal(sealAllows(hell, "e", holder), false);
  acting(state, 0, 3);
  assert.equal(legalMoves(state).some((move) => move.x === 1 && move.y === 1), false);

  for (const id of ["salt", "rust", "fog"]) {
    holder.curses = [id];
    holder.passage = [];
    assert.equal(sealAllows(mortal, "s", holder), true, id);
    assert.equal(sealAllows(hell, "e", holder), true, id);
  }
  holder.curses = ["salt", "rust", "fog"];
  assert.equal(legalMoves(state).some((move) => move.type === "develop" && move.x === 1 && move.y === 1), true);
  assert.equal(sealAllows(mortal, "w", holder), false);
  holder.curses = [];
  holder.passage = [];
  assert.equal(sealAllows(mortal, "s", holder), false);
  assert.equal(sealAllows(mortal, "w", holder), false);

  const played = createTable({
    seats: seats(4),
    rng: () => 0,
    supply: supply({
      mortal: [
        { shape: "dead", symbol: "column" },
        { shape: "dead", symbol: "olive" },
      ],
    }),
  });
  acting(played, 0, 4);
  const seat = played.seats[0];
  assert.equal(layFront(played, "mortal", "dead", () => 0.2).stopped, true);
  assert.deepEqual(seat.curses, ["salt"]);
  assert.ok(seat.passage.includes("open-road"));
  assert.equal(sealAllows(startOf(played, "mortal"), "s", seat), true);
  assert.match(played.log.map((entry) => entry.text).join("\n"), /咒封開了/);
});

test("reshuffling the discard keeps cards that were not drawn", () => {
  const state = createTable({
    seats: seats(4),
    rng: () => 0,
    supply: supply({ mortal: [{ shape: "dead", symbol: "column" }] }),
  });
  acting(state, 0, 4);
  state.deck = ["spear", "aegis", "linen"];
  state.discard = ["salt", "fog"];
  const before = [...state.deck, ...state.discard].sort();
  const placed = layFront(state, "mortal", "dead", () => 0);
  assert.equal(placed.cardId, "salt");
  const after = [...state.deck, ...state.discard].sort();
  assert.deepEqual(after, before);
  assert.ok(state.deck.includes("spear"));
  assert.ok(state.deck.includes("aegis"));
  assert.ok(state.deck.includes("linen"));
  assert.ok(state.log.some((entry) => entry.text.includes("洗回")));

  const missing = createTable({
    seats: seats(4),
    rng: () => 0,
    supply: supply({ mortal: [{ shape: "dead", symbol: "column" }] }),
  });
  acting(missing, 0, 4);
  missing.deck = ["spear"];
  missing.discard = ["aegis"];
  const drawn = layFront(missing, "mortal", "dead", () => 0);
  assert.equal(drawn.cardId, null);
  assert.deepEqual([...missing.deck, ...missing.discard].sort(), ["aegis", "spear"]);
});

test("ai does not spend steps on a sealed neighbor", () => {
  const state = createTable({
    seats: seats(4, "ai"),
    rng: () => 0,
    supply: supply({ heaven: [], mortal: [], hell: [] }),
  });
  const zeus = state.seats.find((seat) => seat.heroId === "zeus");
  acting(state, state.seats.indexOf(zeus), 4);
  assert.equal(legalMoves(state, zeus).length, 0);
  assert.equal(pickAction(state, zeus).type, "end");
  grantPassage(zeus, "unseal");
  const opened = legalMoves(state, zeus);
  const mortal = startOf(state, "mortal");
  assert.equal(opened.some((move) => move.x === mortal.x && move.y === mortal.y && move.type === "move"), true);
});

test("a review board shows item and curse glow, a dead end, and a 90 degree rotate", () => {
  const state = stageBoardReview();
  assert.equal(state.cells.some((cell) => cell.glow === "item"), true);
  assert.equal(state.cells.some((cell) => cell.glow === "curse"), true);
  const dead = state.cells.find((cell) => cell.shape === "dead");
  assert.equal(exitsAt(dead.shape, dead.rotation).length, 1);
  assert.equal(state.pendingPlace.rotation, 90);
  assert.equal(state.cells.filter((cell) => cell.role === "start" && cell.locked).length, 3);
});
