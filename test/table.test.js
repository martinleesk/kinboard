import assert from "node:assert/strict";
import test from "node:test";
import { HEROES, STAT_AXES, heroById } from "../js/heroes.js";
import { HEX_STEP, HEX_TURN, OPPOSITE, exitsAt, hasExit, pathsConnect, rotationFacing, sealAllows, worldSeals } from "../js/paths.js";
import {
  beginMode,
  chooseMode,
  confirmMatch,
  confirmSelection,
  createSession,
  loginSession,
  selectHero,
  selectRace,
  setStory,
} from "../js/flow.js";
import { STORIES } from "../js/stories.js";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROADBLOCK_CHANCE,
  SEAT_COUNT,
  adjustAxis,
  applyStory,
  assignHarm,
  attackSeat,
  attributeDiceCount,
  beginPlace,
  commandLesserDemon,
  confirmPlace,
  armWalkRoll,
  concedeTurn,
  createTable,
  endTurn,
  findCell,
  freshSupply,
  grantPassage,
  legalMoves,
  perform,
  playCard,
  playerActions,
  presentRoll,
  publicTraitor,
  turnControls,
  resolveWisdom,
  rollSpeed,
  settleScore,
  stageBoardReview,
  step,
  traitorCount,
} from "../js/table.js";
import { pickAction, playAiTurn } from "../js/table-ai.js";

const HERO_IDS = ["heracles", "perseus", "zeus", "hades", "poseidon", "athena"];

function seats(control = "human") {
  return HERO_IDS.map((heroId) => ({ control, heroId }));
}

function make(extra = {}) {
  const state = createTable({ seats: seats(), rng: () => 0.4, ...extra });
  if (!extra.holdChoice && state.phase === "story") applyStory(state, "beacon");
  return state;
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

function act(state, index) {
  state.active = index;
  state.phase = "act";
  state.pendingStory = null;
  state.roll = null;
  const seat = state.seats[index];
  seat.defeated = false;
  seat.gorgon = false;
  seat.speed = seat.axes.speed;
  return seat;
}

function zeusOpener() {
  const state = createTable({
    seats: [
      { control: "human", heroId: "zeus" },
      { control: "ai", heroId: "heracles" },
      { control: "ai", heroId: "perseus" },
      { control: "ai", heroId: "hades" },
      { control: "ai", heroId: "poseidon" },
      { control: "ai", heroId: "athena" },
    ],
    rng: () => 0.2,
    story: "perseus",
  });
  return state;
}

/** Perseus on the mortal start, chest underfoot, every match card already in his hand. */
function emptyPileChest() {
  const state = zeusOpener();
  const perseus = state.seats.find((seat) => seat.heroId === "perseus");
  const cell = state.cells.find((item) => item.role === "start" && item.realm === "mortal");
  for (const tile of state.cells) tile.chest = false;
  cell.chest = true;
  perseus.traitor = false;
  perseus.realm = cell.realm;
  perseus.x = cell.x;
  perseus.y = cell.y;
  perseus.hand = [...state.deck, ...state.discard];
  state.deck = [];
  state.discard = [];
  for (const seat of state.seats) {
    if (seat === perseus) continue;
    if (seat.realm === cell.realm && seat.x === cell.x && seat.y === cell.y) {
      seat.x += 9;
      seat.y += 9;
    }
  }
  act(state, state.seats.indexOf(perseus));
  perseus.control = "ai";
  perseus.speed = 6;
  return { state, perseus, cell };
}

test("dock walk and chest follow the acting human, remaining steps, and the tile underfoot", () => {
  const state = zeusOpener();
  state.seats[0].heroId = "heracles";
  const mortal = state.cells.find((cell) => cell.role === "start" && cell.realm === "mortal");
  const heracles = state.seats[0];
  heracles.realm = mortal.realm;
  heracles.x = mortal.x;
  heracles.y = mortal.y;
  heracles.home = "mortal";
  for (const cell of state.cells) cell.chest = false;

  const offered = playerActions(state);
  assert.equal(offered.act, true);
  assert.equal(offered.chest, false);
  assert.equal(offered.chestReason, "這一格沒有寶箱。");
  assert.ok(offered.steps.length > 0);
  assert.equal(offered.steps.every((move) => move.type === "move" || move.type === "cross" || move.type === "breach"), true);
  assert.equal(perform(state, { type: "open-chest" }).ok, false);

  const move = offered.steps[0];
  const before = heracles.speed;
  const walked = perform(state, move);
  assert.equal(walked.ok, true);
  assert.equal(heracles.speed, before - 1);
  assert.equal(heracles.x, move.x);
  assert.equal(heracles.y, move.y);
  assert.equal(state.seats[state.active].id, heracles.id);

  const here = findCell(state, heracles.realm, heracles.x, heracles.y);
  here.chest = true;
  state.deck.push("spear");
  const speed = heracles.speed;
  assert.equal(playerActions(state).chest, true);
  const opened = perform(state, { type: "open-chest" });
  assert.equal(opened.ok, true);
  assert.equal(opened.ended, false);
  assert.equal(opened.cardId, "spear");
  assert.equal(heracles.speed, speed);
  assert.equal(here.chest, false);
  assert.equal(state.phase, "act");

  heracles.speed = 0;
  const stuck = playerActions(state);
  assert.equal(stuck.act, true);
  assert.equal(stuck.steps.length, 0);
  assert.equal(stuck.chest, false);
  assert.match(stuck.walkReason, /步數用完/);
  assert.equal(perform(state, { type: "move", realm: "mortal", x: 9, y: 9 }).ok, false);

  const boxed = zeusOpener();
  const zeus = boxed.seats[0];
  zeus.x = 50;
  zeus.y = 50;
  const nowhere = playerActions(boxed);
  assert.equal(nowhere.act, true);
  assert.equal(nowhere.steps.length, 0);
  assert.equal(nowhere.chest, false);
  assert.equal(nowhere.walkReason, "沒有可走的格子。");
  assert.equal(nowhere.chestReason, "這一格沒有寶箱。");

  endTurn(state);
  const watching = playerActions(state);
  assert.equal(state.seats[state.active].control, "ai");
  assert.deepEqual(watching, { act: false, steps: [], chest: false, walkReason: "", chestReason: "" });

  const choosing = createTable({
    seats: [
      { control: "human", heroId: "heracles" },
      { control: "ai", heroId: "perseus" },
      { control: "ai", heroId: "zeus" },
      { control: "ai", heroId: "hades" },
      { control: "ai", heroId: "poseidon" },
      { control: "ai", heroId: "athena" },
    ],
    rng: () => 0.2,
    story: "odyssey",
  });
  assert.equal(choosing.phase, "story");
  assert.equal(playerActions(choosing).act, false);
  const fighting = zeusOpener();
  fighting.battle = { margin: 1 };
  assert.equal(playerActions(fighting).act, false);
  fighting.battle = null;
  fighting.winner = "loyal";
  assert.equal(playerActions(fighting).act, false);
});

test("the human can end a fresh turn with steps left, and dice stays unarmed", () => {
  const state = zeusOpener();
  const zeus = state.seats[0];
  assert.equal(zeus.name, "宙斯");
  assert.equal(zeus.speed, 4);
  assert.equal(zeus.speed, zeus.axes.speed);
  assert.equal(state.phase, "act");
  assert.equal(state.roll, null);
  assert.equal(armWalkRoll().ok, false);
  assert.deepEqual(turnControls(state), { roll: false, end: true });

  zeus.speed = 1;
  assert.deepEqual(turnControls(state), { roll: false, end: true });
  zeus.speed = 0;
  assert.deepEqual(turnControls(state), { roll: false, end: true });
  zeus.speed = 4;

  const ended = endTurn(state);
  assert.equal(ended.ok, true);
  assert.equal(state.turn, 2);
  assert.equal(state.seats[state.active].control, "ai");
  assert.equal(state.phase, "act");
  assert.deepEqual(turnControls(state), { roll: false, end: false });
});

test("an armed roll can be dropped, and the countdown still ends the turn", () => {
  const state = zeusOpener();
  state.roll = { status: "armed", kind: "combat", dice: 5, title: "力量" };
  assert.deepEqual(turnControls(state), { roll: true, end: false });
  const before = state.seats[state.active].id;
  const beforeTurn = state.turn;
  const conceded = concedeTurn(state);
  assert.equal(conceded.ok, true);
  assert.notEqual(state.seats[state.active].id, before);
  assert.notEqual(state.turn, beforeTurn);
  assert.equal(state.winner, null);
  assert.notEqual(state.phase, "over");
  const again = concedeTurn(state);
  assert.equal(again.ok, true);
  assert.notEqual(state.turn, conceded.turn);
});

test("繼續, placement, and another seat keep both turn actions off", () => {
  const state = zeusOpener();
  state.roll = { status: "settled", endsTurn: true, seatId: state.seats[0].id, name: "鹽風" };
  assert.deepEqual(turnControls(state), { roll: false, end: false });
  const before = state.turn;
  const conceded = concedeTurn(state);
  assert.equal(conceded.ok, true);
  assert.notEqual(state.turn, before);
  assert.equal(state.roll, null);
  assert.equal(state.phase, "act");

  const placing = zeusOpener();
  placing.pendingPlace = { realm: "heaven", rotation: 0, tile: { shape: "dead" } };
  assert.deepEqual(turnControls(placing), { roll: false, end: false });
  placing.pendingPlace = null;
  placing.battle = { margin: 0 };
  assert.deepEqual(turnControls(placing), { roll: false, end: false });
  placing.battle = null;
  placing.roll = { status: "rolling", kind: "wisdom" };
  assert.deepEqual(turnControls(placing), { roll: false, end: false });

  const watching = zeusOpener();
  watching.seats[0].control = "ai";
  assert.deepEqual(turnControls(watching), { roll: false, end: false });
});

test("a timed-out turn hands off and does not keep the same seat", () => {
  const state = make();
  const opener = state.seats[0];
  const mortalStart = startOf(state, "mortal");
  opener.realm = mortalStart.realm;
  opener.x = mortalStart.x;
  opener.y = mortalStart.y;
  assert.equal(opener.heroId, "heracles");
  assert.equal(state.turn, 1);
  const slot = frontOf(state, "mortal");
  assert.equal(step(state, "mortal", slot.x, slot.y).ok, true);
  assert.equal(state.pendingPlace, null);
  state.pendingPlace = { realm: "mortal", rotation: 0, tile: { shape: "dead" } };
  const result = concedeTurn(state);
  assert.equal(result.ok, true);
  assert.equal(state.pendingPlace, null);
  assert.equal(state.turn, 2);
  assert.notEqual(state.seats[state.active].id, opener.id);
  assert.equal(state.phase, "act");
  state.phase = "story";
  assert.equal(concedeTurn(state).ok, false);
  assert.equal(state.turn, 2);
});

test("a match is six unique heroes, and the locked axes stay", () => {
  assert.equal(SEAT_COUNT, 6);
  assert.equal(MIN_PLAYERS, 6);
  assert.equal(MAX_PLAYERS, 6);
  assert.equal(ROADBLOCK_CHANCE, 0);
  assert.throws(() => createTable({ seats: seats().slice(0, 5), rng: () => 0 }), /6 位/);
  assert.throws(() => createTable({
    seats: [
      { heroId: "heracles" },
      { heroId: "heracles" },
      { heroId: "zeus" },
      { heroId: "hades" },
      { heroId: "poseidon" },
      { heroId: "athena" },
    ],
    rng: () => 0,
  }), /不可重複/);
  assert.deepEqual(STAT_AXES.map((axis) => axis.label), ["力量", "護體", "速度", "靈魄", "睿智"]);
  assert.equal(HEROES.length, 40);
  assert.deepEqual(HERO_IDS.map((id) => heroById(id).name), ["赫拉克勒斯", "珀爾修斯", "宙斯", "哈迪斯", "波塞冬", "雅典娜"]);
  assert.deepEqual(heroById("poseidon").axes, { might: 5, guard: 4, speed: 3, spirit: 6, mind: 4 });
  assert.deepEqual(heroById("athena").axes, { might: 4, guard: 5, speed: 3, spirit: 4, mind: 6 });
  assert.deepEqual(HERO_IDS.map((id) => heroById(id).passive.id), ["labors", "aegis-shield", "thunder", "styx-shade", "tide", "gorgon"]);

  const state = make({ traitorIds: ["s6"] });
  assert.equal(state.seats.length, 6);
  assert.equal(new Set(state.seats.map((seat) => seat.heroId)).size, 6);
  assert.ok(state.cells.length > 3);
  assert.equal(state.cells.filter((cell) => cell.role === "start").length, 3);
  assert.ok(state.cells.every((cell) => cell.revealed && cell.terrain !== "sea"));
  assert.equal(state.phase, "act");
  assert.equal(state.seats[0].speed, state.seats[0].axes.speed);
  assert.equal(state.storyActive, true);
  assert.equal(publicTraitor(state, state.seats[5]), true);
  assert.equal(state.lesserDemons.count, 2);
  assert.equal(state.lesserDemons.spawn, "homecoming");
  assert.deepEqual(state.lesserDemons.axes, { might: 4, guard: 3, speed: 3, spirit: 2, mind: 1 });
  assert.equal(state.lesserDemons.units.length, 2);
  assert.equal(legalMoves(state).some((move) => move.type === "develop"), false);
  assert.equal(commandLesserDemon(state, "demon-1", { type: "move" }).ok, false);
  for (const realm of ["heaven", "mortal", "hell"]) {
    assert.equal(freshSupply()[realm].some((tile) => tile.terrain === "sea"), false);
    assert.equal(state.supply[realm].some((tile) => tile?.terrain === "sea"), false);
  }
});

test("steps equal speed, a chest draws from the match deck, and a roadblock stays shut", () => {
  const state = make();
  const walker = state.seats[0];
  const mortalStart = startOf(state, "mortal");
  walker.realm = mortalStart.realm;
  walker.x = mortalStart.x;
  walker.y = mortalStart.y;
  assert.equal(rollSpeed(state).dice, 0);
  assert.equal(walker.speed, walker.axes.speed);
  assert.equal(attributeDiceCount(walker, "walk"), 0);
  assert.equal(beginPlace(state).ok, false);
  assert.equal(confirmPlace(state).ok, false);
  const slot = frontOf(state, "mortal");
  assert.equal(step(state, "mortal", 0, 1).ok, false);
  const before = walker.speed;
  const stepped = step(state, "mortal", slot.x, slot.y);
  assert.equal(stepped.ok, true);
  assert.equal(stepped.type, "move");
  assert.equal(walker.x, slot.x);
  assert.equal(walker.y, slot.y);
  assert.equal(walker.speed, before - 1);
  assert.equal(state.seats[state.active].id, walker.id);
  assert.equal(pathsConnect(slot.start, findCell(state, "mortal", slot.x, slot.y), walker), true);
  const block = state.cells.find((cell) => cell.roadblock);
  assert.ok(block);
  assert.equal(pathsConnect(findCell(state, "mortal", slot.x, slot.y), block, walker), false);

  const chest = state.cells.find((cell) => !cell.roadblock);
  chest.chest = true;
  walker.realm = chest.realm;
  walker.x = chest.x;
  walker.y = chest.y;
  const speed = walker.speed;
  state.deck.push("spear");
  const opened = perform(state, { type: "open-chest" });
  assert.equal(opened.ok, true);
  assert.equal(opened.ended, false);
  assert.equal(opened.cardId, "spear");
  assert.equal(walker.hand.at(-1), "spear");
  assert.equal(walker.speed, speed);
  assert.equal(chest.chest, false);
  assert.equal(state.seats[state.active].id, walker.id);
  walker.hand = Array.from({ length: 8 }, () => "spear");
  assert.equal(playCard(state, "spear").ok, true);
  assert.equal(walker.hand.length, 7);
});

test("the story is already running, and a wisdom roll cannot start it", () => {
  const pending = createTable({ seats: seats(), story: "odyssey", traitorIds: ["s6"], rng: () => 0.2 });
  assert.equal(pending.storyActive, true);
  assert.equal(pending.phase, "story");
  assert.equal(pending.cells.every((cell) => cell.revealed), true);
  assert.ok(pending.cells.some((cell) => cell.roadblock));
  assert.ok(pending.cells.some((cell) => (cell.seals || []).length > 0));
  assert.equal(pending.lesserDemons.units.length, 2);
  assert.equal(resolveWisdom(pending).ok, false);
  assert.match(resolveWisdom(pending).reason, /預兆已經取消/);
  const seat = pending.seats[2];
  pending.active = 2;
  const other = pending.seats[0];
  other.traitor = false;
  other.realm = seat.realm;
  other.x = seat.x;
  other.y = seat.y;
  assert.equal(attackSeat(pending, other.id, "might", () => 0).ok, false);
  assert.equal(applyStory(pending, "beacon").ok, true);
  assert.equal(pending.storiesResolved.odyssey, "beacon");
  assert.equal(pending.phase, "act");
  assert.equal(publicTraitor(pending, pending.seats[5]), true);
  assert.equal(publicTraitor(pending, seat), false);
  assert.notEqual(pending.winner, "loyal");
  const foe = pending.seats[5];
  foe.realm = seat.realm;
  foe.x = seat.x;
  foe.y = seat.y;
  act(pending, 2);
  foe.realm = seat.realm;
  foe.x = seat.x;
  foe.y = seat.y;
  assert.equal(attackSeat(pending, foe.id, "might", () => 0).ok, true);
});

test("same-tile contests spend the margin on axes, and passives fire", () => {
  const state = make({ traitorIds: ["s2"] });
  state.storyActive = true;
  const hero = act(state, 0);
  const foe = state.seats[1];
  foe.x = hero.x + 4;
  foe.y = hero.y;
  assert.equal(legalMoves(state).some((move) => move.type === "attack"), false);
  foe.realm = hero.realm;
  foe.x = hero.x;
  foe.y = hero.y;
  hero.axes.might = 1;
  foe.axes.might = 1;
  const tied = attackSeat(state, foe.id, "might", () => 0);
  assert.equal(tied.margin, 0);
  assert.equal(hero.laborsUsed, true);
  assert.equal(state.phase, "act");
  hero.axes.might = 2;
  foe.axes.might = 1;
  foe.axes.guard = 4;
  const hit = attackSeat(state, foe.id, "might", () => 0);
  assert.equal(hit.margin, 1);
  assert.equal(assignHarm(state, "guard").ok, true);
  assert.equal(foe.axes.guard, 3);
  assert.equal(foe.defeated, false);

  const perseus = make({ traitorIds: ["s1"] });
  perseus.storyActive = true;
  const hunter = act(perseus, 1);
  const prey = perseus.seats[0];
  prey.realm = hunter.realm;
  prey.x = hunter.x;
  prey.y = hunter.y;
  hunter.axes.might = 2;
  prey.axes.might = 1;
  for (const key of ["guard", "speed", "spirit", "mind"]) prey.axes[key] = 4;
  const reflected = attackSeat(perseus, prey.id, "might", () => 0);
  assert.equal(reflected.margin, 2);
  assert.equal(hunter.reflectUsed, true);
  while (perseus.pendingHarm) assignHarm(perseus, "guard");
  hunter.reflectUsed = true;
  prey.axes.might = 1;
  hunter.axes.might = 2;
  act(perseus, 1);
  prey.realm = hunter.realm;
  prey.x = hunter.x;
  prey.y = hunter.y;
  const plain = attackSeat(perseus, prey.id, "might", () => 0);
  assert.equal(plain.margin, 1);

  const bolt = make({ traitorIds: ["s1"] });
  bolt.storyActive = true;
  const zeus = act(bolt, 2);
  const marked = bolt.seats[0];
  marked.realm = zeus.realm;
  marked.x = zeus.x;
  marked.y = zeus.y;
  marked.speed = 4;
  zeus.axes.might = 2;
  marked.axes.might = 1;
  attackSeat(bolt, marked.id, "might", () => 0);
  assert.equal(marked.speed, 0);
  assert.equal(marked.zeroSteps, true);
  assert.equal(zeus.thunderUsed, true);

  const shade = make({ traitorIds: ["s1"] });
  shade.storyActive = true;
  const hades = act(shade, 3);
  const soul = shade.seats[0];
  hades.realm = "hell";
  soul.realm = "hell";
  soul.x = hades.x;
  soul.y = hades.y;
  hades.axes.might = 2;
  soul.axes.might = 1;
  const hellish = attackSeat(shade, soul.id, "might", () => 0);
  assert.equal(hellish.margin, 2);
  while (shade.pendingHarm) assignHarm(shade, "guard");
  hades.realm = "mortal";
  soul.realm = "mortal";
  soul.x = hades.x;
  soul.y = hades.y;
  for (const key of ["guard", "speed", "spirit", "mind"]) soul.axes[key] = 4;
  soul.axes.might = 1;
  hades.axes.might = 2;
  act(shade, 3);
  const inland = attackSeat(shade, soul.id, "might", () => 0);
  assert.equal(inland.margin, 1);

  const tide = make();
  const wave = act(tide, 4);
  tide.cells[0].roadblock = true;
  assert.equal(perform(tide, { type: "tide" }).ok, true);
  assert.equal(tide.cells[0].roadblock, false);
  assert.equal(wave.tideUsed, true);
  tide.cells[0].roadblock = true;
  assert.equal(perform(tide, { type: "tide" }).ok, false);

  const gaze = make({ traitorIds: ["s1"] });
  gaze.storyActive = true;
  const athena = act(gaze, 5);
  const frozen = gaze.seats[0];
  frozen.realm = athena.realm;
  frozen.x = athena.x;
  frozen.y = athena.y;
  assert.equal(perform(gaze, { type: "gorgon", targetId: frozen.id }).ok, true);
  assert.equal(frozen.gorgonPending, true);
  endTurn(gaze);
  while (gaze.seats[gaze.active].id !== frozen.id && !gaze.winner) endTurn(gaze);
  assert.equal(frozen.gorgon, true);
  assert.equal(frozen.speed, 0);
  assert.equal(legalMoves(gaze, frozen).some((move) => move.type === "attack" || move.type === "move"), false);

  const dying = make({ traitorIds: ["s2"] });
  dying.storyActive = true;
  const slayer = act(dying, 0);
  const victim = dying.seats[1];
  victim.realm = slayer.realm;
  victim.x = slayer.x;
  victim.y = slayer.y;
  victim.hand = ["spear", "fog"];
  victim.axes.might = 1;
  slayer.axes.might = 2;
  slayer.laborsUsed = true;
  attackSeat(dying, victim.id, "might", () => 0);
  while (dying.pendingHarm) assignHarm(dying, "might");
  assert.equal(victim.defeated, true);
  assert.deepEqual(victim.hand, []);
  assert.ok(dying.discard.includes("spear"));
  assert.ok(dying.discard.includes("fog"));
});

test("cards change axes or the next dice total, and there is no hand cap", () => {
  const state = make();
  const seat = act(state, 0);
  const might = seat.axes.might;
  seat.hand = ["spear", "beacon", "drums", "salt"];
  assert.equal(playCard(state, "spear").ok, true);
  assert.equal(seat.axes.might, might + 1);
  assert.equal(playCard(state, "beacon").ok, true);
  assert.equal(seat.rollMod, 2);
  assert.equal(playCard(state, "drums").ok, true);
  assert.equal(seat.contestAxis, "guard");
  playCard(state, "salt", () => 0.99);
  assert.equal(state.omen, undefined);
  assert.ok(seat.axes.guard >= 1);
  seat.hand = Array.from({ length: 12 }, () => "aegis");
  assert.equal(playCard(state, "aegis").ok, true);
  assert.equal(seat.hand.length, 11);
});

function awaken(story, traitorIds) {
  const state = make({ story, traitorIds });
  if (state.phase === "story") applyStory(state, "beacon");
  if (!state.winner) state.phase = "act";
  return state;
}

test("the six stories resolve on their own win lines", () => {
  assert.deepEqual(Object.keys(STORIES), ["odyssey", "perseus", "troy", "underworld", "fleece", "titan"]);
  assert.equal(traitorCount("odyssey"), 1);
  assert.equal(traitorCount("troy"), 2);
  assert.equal(traitorCount("titan"), 2);
  for (const story of Object.values(STORIES)) {
    assert.equal(story.status, "playable");
    assert.equal(story.lesserDemon.count, 2);
    assert.deepEqual(Object.keys(story.lesserDemon.axes), ["might", "guard", "speed", "spirit", "mind"]);
    assert.ok(story.lesserDemon.spawn);
  }
  assert.deepEqual(STORIES.odyssey.choices.map((choice) => choice.id), ["beacon", "strait"]);

  const home = awaken("odyssey", ["s6"]);
  const homecomer = home.seats.find((seat) => seat.id === home.goal.homecomerId);
  act(home, home.seats.indexOf(homecomer));
  homecomer.realm = home.goal.beacon.realm;
  homecomer.x = home.goal.beacon.x;
  homecomer.y = home.goal.beacon.y;
  assert.equal(perform(home, { type: "ignite" }).ok, true);
  assert.equal(home.winner, "loyal");

  const lost = awaken("odyssey", ["s6"]);
  const named = lost.seats.find((seat) => seat.id === lost.goal.homecomerId);
  assert.equal(adjustAxis(lost, named, "mind", -named.axes.mind).dead, true);
  assert.equal(lost.winner, "traitor");

  const strait = awaken("odyssey", ["s6"]);
  strait.goal.choice = "strait";
  strait.storiesResolved.odyssey = "strait";
  const sailor = strait.seats.find((seat) => seat.id === strait.goal.homecomerId);
  sailor.realm = strait.goal.strait.realm;
  sailor.x = strait.goal.strait.x;
  sailor.y = strait.goal.strait.y;
  act(strait, strait.seats.indexOf(sailor));
  perform(strait, { type: "end" });
  sailor.realm = strait.goal.home.realm;
  sailor.x = strait.goal.home.x;
  sailor.y = strait.goal.home.y;
  sailor.defeated = false;
  strait.goal.passedStrait = true;
  assert.equal(settleScore(strait), "loyal");

  const hunt = awaken("perseus", ["s6"]);
  const slayer = hunt.seats.find((seat) => seat.id === hunt.goal.slayerId);
  act(hunt, hunt.seats.indexOf(slayer));
  slayer.realm = hunt.goal.monster.realm;
  slayer.x = hunt.goal.monster.x;
  slayer.y = hunt.goal.monster.y;
  assert.equal(perform(hunt, { type: "defeat-monster" }).ok, true);
  assert.equal(hunt.winner, "loyal");
  assert.equal(hunt.goal.monster.axes, null);

  const fallen = awaken("perseus", ["s6"]);
  const rescuee = fallen.seats.find((seat) => seat.id === fallen.goal.rescueeId);
  adjustAxis(fallen, rescuee, "speed", -rescuee.axes.speed);
  assert.equal(fallen.winner, "traitor");

  const siege = awaken("troy", ["s5", "s6"]);
  assert.equal(siege.seats.filter((seat) => seat.traitor).length, 2);
  const loyal = siege.seats.find((seat) => !seat.traitor);
  loyal.realm = siege.goal.troyGate.realm;
  loyal.x = siege.goal.troyGate.x;
  loyal.y = siege.goal.troyGate.y;
  siege.winner = null;
  siege.phase = "act";
  assert.equal(settleScore(siege), "loyal");

  const camp = awaken("troy", ["s5", "s6"]);
  for (const seat of camp.seats.filter((item) => !item.traitor)) seat.defeated = true;
  camp.winner = null;
  camp.phase = "act";
  assert.equal(settleScore(camp), "traitor");

  const gate = awaken("troy", ["s1", "s2"]);
  const holder = gate.seats.find((seat) => seat.traitor);
  const otherTraitor = gate.seats.filter((seat) => seat.traitor)[1];
  for (const seat of gate.seats) {
    if (seat.traitor) continue;
    seat.realm = "hell";
    seat.x = 0;
    seat.y = 1;
  }
  holder.realm = gate.goal.troyGate.realm;
  holder.x = gate.goal.troyGate.x;
  holder.y = gate.goal.troyGate.y;
  otherTraitor.realm = gate.goal.greekCamp.realm;
  otherTraitor.x = gate.goal.greekCamp.x;
  otherTraitor.y = gate.goal.greekCamp.y;
  gate.winner = null;
  gate.phase = "act";
  assert.equal(settleScore(gate), "traitor");

  const descent = awaken("underworld", ["s6"]);
  const saved = descent.seats.find((seat) => seat.id === descent.goal.rescueeId);
  saved.realm = descent.goal.exit.realm;
  saved.x = descent.goal.exit.x;
  saved.y = descent.goal.exit.y;
  descent.goal.wasInHell = true;
  assert.equal(settleScore(descent), "loyal");

  const trapped = awaken("underworld", ["s6"]);
  const soul = trapped.seats.find((seat) => seat.id === trapped.goal.rescueeId);
  for (const seat of trapped.seats.filter((item) => !item.traitor && item.id !== soul.id)) seat.defeated = true;
  soul.realm = "hell";
  assert.equal(settleScore(trapped), "traitor");

  const fleece = awaken("fleece", ["s6"]);
  const bearer = act(fleece, 0);
  bearer.traitor = false;
  bearer.realm = fleece.goal.fleece.realm;
  bearer.x = fleece.goal.fleece.x;
  bearer.y = fleece.goal.fleece.y;
  assert.equal(perform(fleece, { type: "take-fleece" }).ok, true);
  bearer.realm = fleece.goal.fleece.ship.realm;
  bearer.x = fleece.goal.fleece.ship.x;
  bearer.y = fleece.goal.fleece.ship.y;
  fleece.goal.fleece.realm = bearer.realm;
  fleece.goal.fleece.x = bearer.x;
  fleece.goal.fleece.y = bearer.y;
  fleece.goal.fleece.escaped = true;
  assert.equal(settleScore(fleece), "loyal");

  const stolen = awaken("fleece", ["s6"]);
  const thief = stolen.seats.find((seat) => seat.traitor);
  thief.realm = stolen.goal.fleece.realm;
  thief.x = stolen.goal.fleece.x;
  thief.y = stolen.goal.fleece.y;
  act(stolen, stolen.seats.indexOf(thief));
  stolen.goal.fleece.taken = true;
  stolen.goal.fleece.bearerId = stolen.seats[0].id;
  stolen.seats[0].realm = thief.realm;
  stolen.seats[0].x = thief.x;
  stolen.seats[0].y = thief.y;
  assert.equal(perform(stolen, { type: "return-fleece" }).ok, true);
  assert.equal(stolen.winner, "traitor");

  const war = awaken("titan", ["s1", "s2"]);
  const god = war.seats.find((seat) => seat.heroId === "zeus");
  const sealer = war.seats.find((seat) => !seat.traitor && seat.heroId !== "zeus");
  for (const seat of war.seats) {
    if (!seat.traitor) continue;
    seat.realm = "hell";
    seat.x = 0;
    seat.y = 1;
  }
  god.realm = war.goal.heaven.realm;
  god.x = war.goal.heaven.x;
  god.y = war.goal.heaven.y;
  sealer.realm = war.goal.titan.realm;
  sealer.x = war.goal.titan.x;
  sealer.y = war.goal.titan.y;
  war.winner = null;
  war.phase = "act";
  act(war, war.seats.indexOf(sealer));
  assert.equal(perform(war, { type: "seal-titan" }).ok, true);
  assert.equal(war.winner, "loyal");

  const sky = awaken("titan", ["s3"]);
  const planted = sky.seats.find((seat) => seat.traitor);
  planted.realm = sky.goal.heaven.realm;
  planted.x = sky.goal.heaven.x;
  planted.y = sky.goal.heaven.y;
  sky.winner = null;
  sky.phase = "act";
  assert.equal(settleScore(sky), "traitor");
});

test("the story map is already connected, and seals stay shut until granted", () => {
  const state = make();
  const start = startOf(state, "mortal");
  assert.equal(start.locked, true);
  assert.equal(hasExit(start, "s"), true);
  assert.equal(beginPlace(state, "mortal", 9, 9).ok, false);
  const slot = frontOf(state, "mortal");
  const tile = findCell(state, "mortal", slot.x, slot.y);
  assert.ok(tile);
  assert.equal(pathsConnect(start, tile, state.seats[0]), true);

  const heaven = startOf(state, "heaven");
  const hell = startOf(state, "hell");
  const zeus = state.seats.find((seat) => seat.heroId === "zeus");
  zeus.realm = heaven.realm;
  zeus.x = heaven.x;
  zeus.y = heaven.y;
  assert.equal(pathsConnect(heaven, hell, zeus), false);
  act(state, state.seats.indexOf(zeus));
  assert.equal(step(state, "hell", hell.x, hell.y).ok, false);
  assert.equal(grantPassage(zeus, "break-wall").ok, true);
  assert.equal(pathsConnect(heaven, hell, zeus), true);
  assert.equal(step(state, "hell", hell.x, hell.y).ok, true);
  assert.equal(zeus.realm, "hell");
});

test("an idle ai ends the turn, and the review board still shows both glows", () => {
  const state = make({ supply: { heaven: [], mortal: [], hell: [] } });
  const zeus = state.seats.find((seat) => seat.heroId === "zeus");
  const heaven = startOf(state, "heaven");
  zeus.realm = heaven.realm;
  zeus.x = heaven.x;
  zeus.y = heaven.y;
  for (const seat of state.seats) {
    if (seat.id !== zeus.id && seat.realm === zeus.realm && seat.x === zeus.x && seat.y === zeus.y) seat.x += 8;
  }
  const here = state.cells.find((cell) => cell.realm === zeus.realm && cell.x === zeus.x && cell.y === zeus.y);
  if (here) here.chest = false;
  act(state, state.seats.indexOf(zeus));
  zeus.control = "ai";
  assert.equal(pickAction(state, zeus).type, "end");
  playAiTurn(state, () => 0.4);
  assert.equal(state.seats[state.active].id === zeus.id, false);

  const review = stageBoardReview();
  assert.equal(review.cells.some((cell) => cell.glow === "item"), true);
  assert.equal(review.cells.some((cell) => cell.glow === "curse"), true);
  assert.equal(review.pendingPlace, null);
  assert.equal(review.cells.every((cell) => cell.revealed), true);
  assert.equal(review.cells.filter((cell) => cell.role === "start" && cell.locked).length, 3);
  assert.equal(presentRoll(() => 0, 3).join(","), "1,1,1");
});

test("an ai does not open a chest when the deck and discard are both empty", () => {
  const { state, perseus, cell } = emptyPileChest();
  assert.equal(perseus.speed, 6);
  assert.equal(perseus.hand.length, 17);
  assert.equal(state.deck.length, 0);
  assert.equal(state.discard.length, 0);

  const moves = legalMoves(state, perseus);
  const walks = moves.filter((move) => move.type === "move" || move.type === "cross");
  assert.equal(walks.length, 1);
  assert.equal(moves.some((move) => move.type === "open-chest"), true);

  const action = pickAction(state, perseus);
  assert.equal(action.type, "move");
  assert.equal(action.realm, cell.realm);
  assert.equal(action.x, cell.x + 1);
  assert.equal(action.y, cell.y);

  const x = perseus.x;
  const y = perseus.y;
  playAiTurn(state, () => 0);
  assert.equal(cell.chest, true);
  assert.equal(state.deck.length, 0);
  assert.equal(state.discard.length, 0);
  assert.ok(perseus.speed < 6 || perseus.x !== x || perseus.y !== y);
  assert.match(state.log.map((entry) => entry.text).join("\n"), /沿已開的路走了一步/);

  const human = state.seats.find((seat) => seat.control === "human");
  human.realm = cell.realm;
  human.x = cell.x;
  human.y = cell.y;
  human.defeated = false;
  state.winner = null;
  state.phase = "act";
  state.pendingHarm = null;
  state.battle = null;
  state.roll = null;
  act(state, state.seats.indexOf(human));
  assert.equal(playerActions(state).chest, true);
  const refused = perform(state, { type: "open-chest" });
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, "牌堆已經空了。");
  assert.equal(cell.chest, true);
});

test("an ai still opens a chest before walking when a card can be drawn", () => {
  const drawn = emptyPileChest();
  drawn.state.deck = ["spear"];
  const moves = legalMoves(drawn.state, drawn.perseus);
  assert.equal(moves.some((move) => move.type === "move" || move.type === "cross"), true);
  assert.equal(pickAction(drawn.state, drawn.perseus).type, "open-chest");
  const opened = perform(drawn.state, { type: "open-chest" });
  assert.equal(opened.ok, true);
  assert.equal(opened.cardId, "spear");
  assert.equal(drawn.cell.chest, false);
  assert.equal(drawn.perseus.speed, 6);

  const reshuffled = emptyPileChest();
  reshuffled.state.deck = [];
  reshuffled.state.discard = ["fog"];
  assert.equal(pickAction(reshuffled.state, reshuffled.perseus).type, "open-chest");
  const fromDiscard = perform(reshuffled.state, { type: "open-chest" });
  assert.equal(fromDiscard.ok, true);
  assert.equal(fromDiscard.cardId, "fog");
  assert.equal(reshuffled.cell.chest, false);
  assert.equal(reshuffled.perseus.speed, 6);
  assert.match(reshuffled.state.log.map((entry) => entry.text).join("\n"), /棄掉的牌洗回了/);
});

test("lesser demons use the locked count, spawn, axes, and control", () => {
  const shades = awaken("underworld", ["s6"]);
  assert.equal(shades.seats.length, 6);
  assert.equal(shades.lesserDemons.units.length, 2);
  assert.deepEqual(shades.lesserDemons.units[0].axes, { might: 2, guard: 2, speed: 3, spirit: 5, mind: 3 });
  const hell = startOf(shades, "hell");
  assert.ok(shades.lesserDemons.units.some((unit) => unit.x === hell.x && unit.y === hell.y && unit.realm === "hell"));
  assert.ok(shades.lesserDemons.units.every((unit) => unit.realm === "hell"));
  const boss = shades.seats.find((seat) => seat.traitor);
  assert.deepEqual(shades.lesserDemons.units[0].controllerIds, [boss.id]);
  const loyal = shades.seats.find((seat) => !seat.traitor);
  act(shades, shades.seats.indexOf(loyal));
  assert.match(commandLesserDemon(shades, "demon-1", { type: "move", realm: "hell", x: hell.x, y: hell.y }).reason, /操控/);

  const hunt = awaken("perseus", ["s6"]);
  assert.equal(hunt.goal.monster.axes, null);
  assert.equal(hunt.lesserDemons.units.length, 2);
  assert.deepEqual(hunt.lesserDemons.units[0].axes, { might: 3, guard: 2, speed: 4, spirit: 3, mind: 2 });
  assert.ok(hunt.lesserDemons.units.every((unit) => (
    Math.abs(unit.x - hunt.goal.monster.x) + Math.abs(unit.y - hunt.goal.monster.y) === 1
    && unit.realm === hunt.goal.monster.realm
  )));

  const home = awaken("odyssey", ["s6"]);
  assert.equal(home.lesserDemons.units.length, 2);
  assert.deepEqual(home.lesserDemons.units[0].axes, { might: 4, guard: 3, speed: 3, spirit: 2, mind: 1 });
  assert.ok(home.lesserDemons.units.every((unit) => !(unit.x === home.goal.home.x && unit.y === home.goal.home.y)));
  const captain = home.seats.find((seat) => seat.traitor);
  act(home, home.seats.indexOf(captain));
  home.lesserDemons.units[0].speed = home.lesserDemons.units[0].axes.speed;
  const sailed = commandLesserDemon(home, "demon-1", {
    type: "move",
    realm: home.goal.home.realm,
    x: home.goal.home.x,
    y: home.goal.home.y,
  });
  assert.equal(sailed.ok, true);
  assert.equal(home.lesserDemons.units[0].x, home.goal.home.x);

  const siege = awaken("troy", ["s5", "s6"]);
  assert.equal(siege.lesserDemons.units.length, 2);
  assert.ok(siege.lesserDemons.units.every((unit) => unit.x === siege.goal.troyGate.x && unit.y === siege.goal.troyGate.y));
  assert.deepEqual(siege.lesserDemons.units[0].axes, { might: 3, guard: 4, speed: 2, spirit: 2, mind: 1 });
  const traitors = siege.seats.filter((seat) => seat.traitor).map((seat) => seat.id);
  assert.deepEqual(siege.lesserDemons.units[0].controllerIds, traitors);
  assert.deepEqual(siege.lesserDemons.units[1].controllerIds, traitors);
  assert.notEqual(siege.lesserDemons.units[0].assignedTo, siege.lesserDemons.units[1].assignedTo);

  const wool = awaken("fleece", ["s6"]);
  assert.equal(wool.lesserDemons.units.length, 2);
  assert.ok(wool.lesserDemons.units.every((unit) => unit.x === wool.goal.fleece.x && unit.y === wool.goal.fleece.y));
  const sky = awaken("titan", ["s1", "s2"]);
  if (!sky.winner) {
    assert.equal(sky.lesserDemons.units.length, 2);
    assert.ok(sky.lesserDemons.units.every((unit) => unit.x === sky.goal.titan.x && unit.y === sky.goal.titan.y));
  }
  assert.deepEqual(STORIES.fleece.lesserDemon.axes, { might: 4, guard: 4, speed: 2, spirit: 3, mind: 1 });
  assert.deepEqual(STORIES.titan.lesserDemon.axes, { might: 5, guard: 4, speed: 2, spirit: 3, mind: 2 });
});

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

function cardBag(state) {
  return [...state.deck, ...state.discard, ...state.seats.flatMap((seat) => seat.hand || [])].sort();
}

function southCurse(state) {
  const mortal = startOf(state, "mortal");
  const south = worldSeals(mortal).find((seal) => seal.dir === "s");
  assert.equal(south?.kind, "curse");
  assert.equal(south?.flag, "open-road");
  return mortal;
}

test("holding or playing 鹽風, 鏽蝕, or 冥霧 opens the open-road curse seal", () => {
  const state = make();
  const holder = state.seats[0];
  const mortal = southCurse(state);
  const hell = startOf(state, "hell");
  assert.equal(sealAllows(mortal, "s", holder), false);
  assert.equal(sealAllows(hell, "e", holder), false);

  for (const id of ["salt", "rust", "fog"]) {
    holder.hand = [id];
    holder.curses = [];
    holder.passage = [];
    assert.equal(sealAllows(mortal, "s", holder), true, id);
    assert.equal(sealAllows(hell, "e", holder), true, id);
    assert.equal(sealAllows(mortal, "w", holder), false, id);
    assert.equal(sealAllows(hell, "n", holder), false, id);
  }

  holder.hand = ["salt", "rust", "fog"];
  holder.curses = [];
  holder.passage = [];
  assert.equal(legalMoves(state).some((move) => move.type === "develop"), false);

  for (const id of ["salt", "rust", "fog"]) {
    const played = make();
    const seat = act(played, 0);
    const before = cardBag(played);
    const taken = played.deck.splice(played.deck.indexOf(id), 1);
    seat.hand = taken;
    seat.curses = [];
    seat.passage = [];
    assert.deepEqual(cardBag(played), before);
    const result = playCard(played, id, () => 0.2);
    assert.equal(result.ok, true, id);
    assert.deepEqual(seat.hand, []);
    assert.ok(seat.curses.includes(id), id);
    assert.ok(seat.passage.includes("open-road"), id);
    assert.deepEqual(cardBag(played), before, id);
    assert.equal(sealAllows(southCurse(played), "s", seat), true, id);
    assert.equal(sealAllows(startOf(played, "hell"), "e", seat), true, id);
    assert.equal(sealAllows(startOf(played, "mortal"), "w", seat), false, id);
    assert.match(played.log.map((entry) => entry.text).join("\n"), /咒封開了/);
  }

  const plain = make();
  const walker = act(plain, 0);
  walker.hand = ["spear"];
  assert.equal(sealAllows(startOf(plain, "mortal"), "s", walker), false);
  assert.equal(playCard(plain, "spear").ok, true);
  assert.ok(!(walker.passage || []).includes("open-road"));
  assert.equal(sealAllows(startOf(plain, "mortal"), "s", walker), false);
});

test("a drawn match keeps the south curse seal, and 冥霧 still opens it", () => {
  const session = createSession();
  assert.equal(loginSession(session, { name: "QA", steamid: "qa" }).ok, true);
  assert.equal(beginMode(session).ok, true);
  assert.equal(chooseMode(session, "solo").ok, true);
  assert.equal(selectRace(session, "demigod").ok, true);
  assert.equal(selectHero(session, "perseus").ok, true);
  assert.equal(confirmSelection(session).ok, true);
  assert.equal(setStory(session, "perseus").ok, false);
  const started = confirmMatch(session, mulberry32(20260405));
  assert.equal(started.ok, true);
  const state = session.table;
  const poseidon = state.seats.find((seat) => seat.heroId === "poseidon");
  const human = state.seats.find((seat) => seat.control === "human");
  assert.equal(human.heroId, "perseus");
  assert.equal(poseidon.control, "ai");
  assert.equal(state.storyActive, true);
  const mortal = southCurse(state);
  assert.equal(sealAllows(mortal, "s", poseidon), false);

  const before = cardBag(state);
  const fogAt = state.deck.lastIndexOf("fog");
  assert.ok(fogAt >= 0);
  poseidon.hand.push(state.deck.splice(fogAt, 1)[0]);
  assert.ok(poseidon.hand.includes("fog"));
  assert.deepEqual(cardBag(state), before);
  assert.equal(sealAllows(mortal, "s", poseidon), true);
  assert.equal(sealAllows(mortal, "w", poseidon), false);

  for (const seed of [20262442, 20262830]) {
    const dealt = createTable({ seats: seats(), rng: mulberry32(seed), story: "odyssey" });
    if (dealt.phase === "story") applyStory(dealt, "beacon");
    const opened = cardBag(dealt);
    assert.equal(opened.filter((id) => id === "salt").length, 3);
    assert.equal(opened.filter((id) => id === "rust").length, 2);
    assert.equal(opened.filter((id) => id === "fog").length, 3);
    const seat = dealt.seats.find((item) => item.heroId === "poseidon");
    dealt.active = dealt.seats.indexOf(seat);
    dealt.phase = "act";
    dealt.pendingStory = null;
    const saltAt = dealt.deck.indexOf("salt");
    seat.hand = [dealt.deck.splice(saltAt, 1)[0]];
    assert.deepEqual(cardBag(dealt), opened);
    assert.equal(playCard(dealt, "salt", () => 0.2).ok, true);
    assert.deepEqual(cardBag(dealt), opened);
    assert.equal(sealAllows(southCurse(dealt), "s", seat), true);
    assert.equal(dealt.storyActive, true);
    assert.equal(dealt.storyId, "odyssey");
  }
});
