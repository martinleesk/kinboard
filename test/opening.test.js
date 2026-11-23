import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { CHEST_RULE, chestCells, spawnTurnChest } from "../js/chests.js";
import {
  beginMode,
  chooseMode,
  confirmMatch,
  confirmSelection,
  createSession,
  drawStoryId,
  loginSession,
  readyStart,
  selectHero,
  selectRace,
  setStory,
} from "../js/flow.js";
import { heroById } from "../js/heroes.js";
import { canStandOn, layStoryMap, scatterOpeningSpots } from "../js/story-maps.js";
import { STORIES, STORY_LIST } from "../js/stories.js";
import {
  beginPlace,
  confirmPlace,
  createTable,
  endTurn,
  legalMoves,
  perform,
  resolveWisdom,
} from "../js/table.js";

const HERO_IDS = ["heracles", "perseus", "zeus", "hades", "poseidon", "athena"];

function seats() {
  return HERO_IDS.map((heroId) => ({ control: "human", heroId }));
}

function boot(mode, rng) {
  const session = createSession();
  loginSession(session, { name: "QA", steamid: "qa" });
  beginMode(session);
  chooseMode(session, mode);
  selectRace(session, "deity");
  selectHero(session, "zeus");
  confirmSelection(session);
  return readyStart(session, rng);
}

test("official 歸航 copy is unchanged, and 宙斯 stays 宙斯", () => {
  const story = STORIES.odyssey;
  assert.equal(story.title, "歸航（奧德修斯歸家）");
  assert.equal(story.kicker, "島上的烽火");
  assert.equal(story.text, "新島的高處有一座未熄的烽火。看守的人說，海的另一頭還有一扇沒關嚴的家門，也有一條專門吞船的海峽。");
  assert.deepEqual(story.choices.map((choice) => choice.label), ["點燃歸航烽火", "航向怪物海峽"]);
  assert.equal(story.openedLog, "事件牌掀開了歸航。");
  assert.equal(heroById("zeus").name, "宙斯");
  assert.equal(heroById("poseidon").epithet, "未定");
  assert.equal(heroById("athena").epithet, "未定");
  assert.equal(heroById("poseidon").skill, "本局一次，移除一個路障。");
  assert.equal(heroById("poseidon").skill.includes("已揭"), false);
  assert.equal(heroById("poseidon").epithet === "海王", false);
  assert.equal(heroById("athena").epithet === "智慧", false);
});

test("solo and online draw the same story, and a match cannot swap it", () => {
  assert.equal(CHEST_RULE, "one-per-turn");
  assert.equal(STORY_LIST.length, 6);
  for (let index = 0; index < STORY_LIST.length; index += 1) {
    const roll = (index + 0.1) / STORY_LIST.length;
    assert.equal(drawStoryId(() => roll), STORY_LIST[index].id);
  }
  assert.equal(boot("solo", () => 0.5).ok, true);
  assert.equal(boot("online", () => 0.5).ok, true);

  function started(mode) {
    const session = createSession();
    loginSession(session, { name: "QA", steamid: "qa" });
    beginMode(session);
    chooseMode(session, mode);
    selectRace(session, "mortal");
    selectHero(session, "heracles");
    confirmSelection(session);
    assert.equal(setStory(session, "troy").ok, false);
    const result = confirmMatch(session, () => 0.5);
    assert.equal(result.ok, true);
    return session;
  }
  const soloSession = started("solo");
  const onlineSession = started("online");
  assert.equal(soloSession.table.storyId, STORY_LIST[3].id);
  assert.equal(onlineSession.table.storyId, soloSession.table.storyId);
  assert.equal(soloSession.table.storyActive, true);
  soloSession.screen = "play";
  assert.equal(setStory(soloSession, "fleece").ok, false);
  assert.equal(soloSession.table.storyId, STORY_LIST[3].id);
});

test("each story map is shown at once, with preset blocks, seals, and demons", () => {
  for (const story of STORY_LIST) {
    const laid = layStoryMap(story.id);
    assert.ok(laid.cells.length > 3, story.id);
    assert.ok(laid.cells.every((cell) => cell.revealed), story.id);
    assert.ok(laid.cells.some((cell) => cell.roadblock), story.id);
    assert.ok(laid.cells.some((cell) => (cell.seals || []).length > 0), story.id);
    const state = createTable({ seats: seats(), story: story.id, traitorIds: ["s1"], rng: () => 0.1 });
    assert.equal(state.storyActive, true, story.id);
    assert.equal(state.storyId, story.id);
    assert.equal(resolveWisdom(state).ok, false);
    assert.equal(beginPlace(state).ok, false);
    assert.equal(confirmPlace(state).ok, false);
    assert.equal(legalMoves(state).some((move) => move.type === "develop"), false);
    if (!state.winner) {
      assert.equal(state.lesserDemons.units.length, 2, story.id);
      assert.equal(state.lesserDemons.count, story.lesserDemon.count);
      assert.deepEqual(state.lesserDemons.axes, story.lesserDemon.axes);
      assert.equal(state.cells.some((cell) => cell.chest), true, story.id);
    }
  }
});

test("a chest draws one match-deck card and can be placed again after it is opened", () => {
  const state = createTable({ seats: seats(), story: "perseus", traitorIds: ["s1"], rng: () => 0 });
  assert.equal(state.phase, "act");
  assert.equal(state.seats[0].traitor, true);
  assert.notEqual(state.seats[0].raceId, "demon");
  const hades = state.seats.find((seat) => seat.heroId === "hades");
  assert.equal(hades.raceId, "demon");
  assert.equal(hades.traitor, false);
  const zeus = state.seats.find((seat) => seat.heroId === "zeus");
  assert.equal(zeus.raceId, "deity");
  assert.equal(zeus.traitor, false);

  const seat = state.seats[0];
  const cell = state.cells.find((item) => item.chest);
  assert.ok(cell);
  seat.realm = cell.realm;
  seat.x = cell.x;
  seat.y = cell.y;
  state.active = 0;
  const top = state.deck[state.deck.length - 1];
  const before = state.deck.length;
  const opened = perform(state, { type: "open-chest" });
  assert.equal(opened.ok, true);
  assert.equal(opened.ended, false);
  assert.equal(opened.cardId, top);
  assert.equal(state.deck.length, before - 1);
  assert.equal(seat.hand.at(-1), top);
  assert.equal(cell.chest, false);
  assert.equal(state.seats[state.active].id, seat.id);
  assert.equal(legalMoves(state).some((move) => move.type === "develop"), false);

  for (const other of state.cells) {
    if (other !== cell && !other.roadblock) other.chest = true;
  }
  assert.deepEqual(chestCells(state), [cell]);
  endTurn(state);
  assert.equal(cell.chest, true);
  assert.ok(state.cells.filter((item) => item.chest).length >= 2);
});

function spotKey(spot) {
  return `${spot.realm}:${spot.x},${spot.y}`;
}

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

test("opening seats scatter onto starts, then other land, and skip invalid tiles", () => {
  const heavenHomes = ["zeus", "poseidon", "athena"];
  const blocked = [
    { realm: "heaven", x: 0, y: 0, role: "start", terrain: "land", revealed: true, roadblock: false },
    { realm: "mortal", x: 1, y: 0, role: "start", terrain: "land", revealed: true, roadblock: false },
    { realm: "mortal", x: 2, y: 0, role: "path", terrain: "land", revealed: true, roadblock: false },
    { realm: "mortal", x: 4, y: 0, role: "block", terrain: "land", revealed: true, roadblock: true },
    { realm: "mortal", x: 5, y: 0, role: "sea", terrain: "sea", revealed: true, roadblock: false },
    { realm: "hell", x: 9, y: 9, role: "path", terrain: "land", revealed: false, roadblock: false },
  ];
  const three = scatterOpeningSpots(blocked, 3, () => 0.5);
  assert.equal(three.length, 3);
  assert.equal(new Set(three.map(spotKey)).size, 3);
  assert.ok(three.some((spot) => spot.realm === "heaven" && spot.x === 0));
  assert.ok(three.some((spot) => spot.realm === "mortal" && spot.x === 1));
  assert.equal(three.some((spot) => spot.x === 4 || spot.x === 5 || spot.x === 9), false);
  const stacked = scatterOpeningSpots(blocked, 6, () => 0.5);
  assert.equal(stacked.length, 6);
  assert.equal(new Set(stacked.map(spotKey)).size, 3);
  assert.equal(stacked.some((spot) => spot.x === 4 || spot.x === 5 || spot.x === 9), false);

  for (const story of STORY_LIST) {
    const state = createTable({ seats: seats(), story: story.id, traitorIds: ["s1"], rng: () => 0.37 });
    assert.equal(state.seats.length, 6, story.id);
    const stand = state.cells.filter((cell) => canStandOn(cell));
    const keys = state.seats.map(spotKey);
    assert.equal(new Set(keys).size, Math.min(6, stand.length), story.id);
    for (const seat of state.seats) {
      const cell = state.cells.find((item) => item.realm === seat.realm && item.x === seat.x && item.y === seat.y);
      assert.ok(cell, story.id);
      assert.equal(canStandOn(cell), true, story.id);
      assert.equal(seat.home, heroById(seat.heroId).realm, story.id);
    }
    for (const start of state.cells.filter((cell) => cell.role === "start")) {
      assert.equal(keys.includes(spotKey(start)), true, story.id);
    }
    assert.equal(state.cells.filter((cell) => cell.roadblock).every((cell) => !keys.includes(spotKey(cell))), true, story.id);
  }

  const spread = createTable({ seats: seats(), story: "perseus", traitorIds: ["s6"], rng: () => 0.2 });
  const heavenHeroes = spread.seats.filter((seat) => heavenHomes.includes(seat.heroId));
  assert.equal(new Set(heavenHeroes.map(spotKey)).size, 3);
  const heavenStart = spread.cells.find((cell) => cell.role === "start" && cell.realm === "heaven");
  assert.equal(heavenHeroes.every((seat) => seat.realm === heavenStart.realm && seat.x === heavenStart.x && seat.y === heavenStart.y), false);
  const other = createTable({ seats: seats(), story: "perseus", traitorIds: ["s6"], rng: () => 0.8 });
  const layout = (state) => state.seats.map((seat) => `${seat.id}@${spotKey(seat)}`).join("|");
  assert.notEqual(layout(spread), layout(other));

  let titanHole = null;
  let siegeHole = null;
  for (let n = 1; n <= 80 && (!titanHole || !siegeHole); n += 1) {
    if (!titanHole) {
      const titan = createTable({ seats: seats(), story: "titan", traitorIds: ["s1", "s2"], rng: mulberry32(n) });
      const heaven = titan.goal.heaven;
      const traitorThere = titan.seats.some((seat) => seat.traitor && seat.realm === heaven.realm && seat.x === heaven.x && seat.y === heaven.y);
      if (traitorThere) titanHole = titan;
    }
    if (!siegeHole) {
      const troy = createTable({ seats: seats(), story: "troy", traitorIds: ["s5", "s6"], rng: mulberry32(1000 + n) });
      const gate = troy.goal.troyGate;
      const loyalThere = troy.seats.some((seat) => !seat.traitor && seat.realm === gate.realm && seat.x === gate.x && seat.y === gate.y);
      if (loyalThere) siegeHole = troy;
    }
  }
  assert.ok(titanHole);
  assert.equal(titanHole.winner, "traitor");
  assert.ok(siegeHole);
  assert.equal(siegeHole.winner, "loyal");
});

test("teaching copy no longer starts a story by omens or by uncovering a tile", () => {
  const render = readFileSync(new URL("../js/render.js", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const source of [render, readme, page]) {
    assert.equal(source.includes("預兆滿 6"), false);
    assert.equal(source.includes("揭開新板塊"), false);
    assert.equal(source.includes("已揭路障"), false);
  }
  assert.equal(STORIES.odyssey.openedLog.includes("作祟"), false);
  for (const story of STORY_LIST) {
    if (story.id === "odyssey") continue;
    assert.equal(story.openedLog.includes("作祟"), false, story.id);
  }
});
