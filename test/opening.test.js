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
import { layStoryMap } from "../js/story-maps.js";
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
    }
    assert.equal(state.cells.some((cell) => cell.chest), true, story.id);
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
