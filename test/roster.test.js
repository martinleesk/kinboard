import assert from "node:assert/strict";
import test from "node:test";
import { spawnUnboundLesser, refreshControlledDemons } from "../js/demons.js";
import { claimHero, createSession } from "../js/flow.js";
import { HEROES, heroById, realmCaption } from "../js/heroes.js";
import { RACES } from "../js/races.js";
import { STORIES, UNBOUND_LESSER_DEMONS } from "../js/stories.js";
import { applyStory, assignHarm, attackSeat, createTable, legalMoves, perform } from "../js/table.js";

const LOCKED = ["heracles", "perseus", "zeus", "hades", "poseidon", "athena"];

function table(ids, extra = {}) {
  const state = createTable({
    seats: ids.map((heroId) => ({ control: "human", heroId })),
    rng: () => 0,
    ...extra,
  });
  if (state.phase === "story") applyStory(state, "beacon");
  return state;
}

function ready(state, index, spot) {
  const seat = state.seats[index];
  state.active = index;
  state.phase = "act";
  state.storyActive = true;
  state.pendingStory = null;
  state.roll = null;
  state.pendingHarm = null;
  seat.defeated = false;
  seat.gorgon = false;
  seat.realm = spot.realm;
  seat.x = spot.x;
  seat.y = spot.y;
  seat.speed = seat.axes.speed;
  return seat;
}

test("the roster is forty heroes, ten to a race, and seats stay six and unique", () => {
  assert.equal(HEROES.length, 40);
  assert.equal(new Set(HEROES.map((hero) => hero.id)).size, 40);
  assert.equal(new Set(HEROES.map((hero) => hero.name)).size, 40);
  for (const raceId of ["mortal", "demigod", "deity", "demon"]) {
    assert.equal(HEROES.filter((hero) => hero.raceId === raceId).length, 10, raceId);
    assert.deepEqual(RACES[raceId].hooks, []);
  }
  assert.deepEqual(LOCKED.map((id) => heroById(id).passive.timing), [
    "每回合一趟", "每回合一趟", "每回合一趟", "常駐，限冥界", "每局一次", "每局一次",
  ]);
  assert.equal(heroById("heracles").blurb, "披著獅皮，把試煉當成回家的路。");
  assert.equal(heroById("perseus").skill, "本回合比拼若勝出，反傷 1 點（對方自選五維扣除）。");
  assert.equal(heroById("zeus").skill, "比拼勝出時，目標本回合剩餘步數歸零。");
  assert.equal(heroById("hades").skill, "站在冥界時，比拼勝出的差額多 1 點。");
  assert.equal(heroById("poseidon").skill, "本局一次，移除一個路障。");
  assert.equal(heroById("poseidon").passive.hint, "本局一次，移除一個路障。");
  assert.equal(heroById("athena").skill, "對同一板塊上的一名敵人發動：其本回合不能移動或發起對戰。");
  assert.equal(heroById("poseidon").epithet, "未定");
  assert.equal(heroById("athena").epithet, "未定");
  assert.equal(heroById("poseidon").realm, "heaven");
  assert.equal(heroById("athena").realm, "heaven");
  assert.equal(heroById("poseidon").realmStatus, "unsettled");
  assert.equal(heroById("athena").realmStatus, "unsettled");
  assert.equal(realmCaption(heroById("poseidon")), "未定");
  assert.equal(realmCaption(heroById("heracles")), "人界");
  assert.equal(HEROES.filter((hero) => hero.mesh).length, 6);
  assert.equal(HEROES.filter((hero) => hero.fallback).length, 34);
  assert.equal(HEROES.some((hero) => hero.epithet === "海王" || hero.epithet === "智慧"), false);

  const session = createSession();
  assert.equal(claimHero(session, "s1", "atalanta").ok, true);
  assert.equal(claimHero(session, "s2", "atalanta").ok, false);
  assert.throws(() => table(["heracles", "heracles", "zeus", "hades", "poseidon", "athena"]), /不可重複/);
  const mortals = HEROES.filter((hero) => hero.raceId === "mortal").slice(0, 6).map((hero) => hero.id);
  assert.equal(table(mortals).cells.filter((cell) => cell.role === "start").length, 3);
});

test("new passives cover a once-a-match act, a substituted stat, a realm bonus, and extra movement", () => {
  const cast = table(["odysseus", "heracles", "perseus", "zeus", "hades", "poseidon"]);
  const spot = cast.cells.find((cell) => cell.role === "start" && cell.realm === "mortal");
  const foe = ready(cast, 1, spot);
  const odysseus = ready(cast, 0, spot);
  foe.axes.might = 6;
  const first = attackSeat(cast, foe.id, "might", () => 0);
  assert.equal(first.margin, 0);
  assert.equal(cast.battle.attackerFaces.length, odysseus.axes.mind);
  const follow = table(["odysseus", "heracles", "perseus", "zeus", "hades", "poseidon"]);
  const foeAgain = ready(follow, 1, follow.cells.find((cell) => cell.role === "start" && cell.realm === "mortal"));
  const later = ready(follow, 0, foeAgain);
  later.contestsThisTurn = 1;
  foeAgain.axes.might = 1;
  const second = attackSeat(follow, foeAgain.id, "might", () => 0);
  assert.equal(follow.battle.attackerFaces.length, 3);
  assert.equal(second.margin, 2);

  const gate = table(["hector", "heracles", "perseus", "zeus", "hades", "poseidon"], { traitorIds: ["s2"] });
  const mortal = gate.cells.find((cell) => cell.role === "start" && cell.realm === "mortal");
  const heaven = gate.cells.find((cell) => cell.role === "start" && cell.realm === "heaven");
  const inland = ready(gate, 1, mortal);
  ready(gate, 0, mortal);
  inland.axes.guard = 1;
  inland.traitor = true;
  gate.seats[0].traitor = false;
  const held = attackSeat(gate, inland.id, "guard", () => 0);
  assert.equal(held.margin, 6);
  ready(gate, 1, heaven);
  ready(gate, 0, heaven);
  inland.axes.guard = 1;
  inland.traitor = true;
  const away = attackSeat(gate, inland.id, "guard", () => 0);
  assert.equal(away.margin, 5);

  const hunt = table(["atalanta", "heracles", "perseus", "zeus", "hades", "poseidon"]);
  assert.equal(hunt.seats[0].speed, hunt.seats[0].axes.speed + 1);
  assert.equal(hunt.seats[0].axes.speed, 6);

  const heel = table(["achilles", "heracles", "perseus", "zeus", "hades", "poseidon"]);
  const achilles = heel.seats[0];
  achilles.axes.might = 1;
  assert.equal(perform(heel, { type: "rally" }).ok, true);
  assert.equal(achilles.axes.might, 2);
  achilles.axes.guard = 1;
  assert.equal(perform(heel, { type: "rally" }).ok, false);
});

test("story copy is the official homecoming text, and the other five keep their win lines", () => {
  const home = STORIES.odyssey;
  assert.equal(home.title, "歸航（奧德修斯歸家）");
  assert.equal(home.kicker, "島上的烽火");
  assert.equal(home.text, "新島的高處有一座未熄的烽火。看守的人說，海的另一頭還有一扇沒關嚴的家門，也有一條專門吞船的海峽。");
  assert.equal(home.openedLog, "事件牌掀開了歸航。");
  assert.deepEqual(home.choices.map((choice) => choice.label), ["點燃歸航烽火", "航向怪物海峽"]);
  assert.deepEqual(home.choices.map((choice) => choice.id), ["beacon", "strait"]);
  assert.equal(STORIES.perseus.flavor, "迷宮轉角有一具未被點名的影子。看守的人說，被記住的怪物還在更裡面，而求救的人未必走得出來。");
  assert.match(STORIES.perseus.text, /擊倒當局指定的怪物/);
  assert.equal(STORIES.troy.flavor, "城牆外是十年未撤的營火。門還關著。有人說，踏進城門那一格，圍困才算結束。");
  assert.match(STORIES.troy.text, /特洛伊城門格/);
  assert.equal(STORIES.underworld.flavor, "冥界門後有一條把人帶回地面的路。被救的人還在門裡。有人說，要先走到指定的人界格，這趟救援才算完成。");
  assert.equal(STORIES.fleece.flavor, "指定的格子上有一層未取走的金光。看守還在附近。有人說，羊毛要離境或回到船上，這趟才算得手。");
  assert.equal(STORIES.titan.flavor, "天界起點的遠處有一格還未合上。殘軍在旁邊等候。有人說，要封印那一格並守住起點。");
  assert.match(STORIES.titan.text, /天界起點/);
  const names = HEROES.map((hero) => `${hero.name}${hero.blurb}`).join("\n");
  for (const word of ["宙斯", "飛翼涼鞋", "阿塔蘭忒", "忒修斯", "阿耳忒彌斯", "阿佛洛狄忒", "德墨忒耳", "赫卡忒", "俄耳甫斯", "堤豐"]) {
    assert.equal(names.includes(word) || home.text.includes(word) || home.openedLog.includes(word) || home.choices.some((choice) => choice.label.includes(word)), true, word);
  }
});

test("the first six lesser demons stay locked, and the later four can be spawned without a story win", () => {
  assert.deepEqual(STORIES.odyssey.lesserDemon.axes, { might: 4, guard: 3, speed: 3, spirit: 2, mind: 1 });
  assert.equal(STORIES.odyssey.lesserDemon.spawn, "homecoming");
  assert.deepEqual(STORIES.perseus.lesserDemon.axes, { might: 3, guard: 2, speed: 4, spirit: 3, mind: 2 });
  assert.deepEqual(STORIES.troy.lesserDemon.axes, { might: 3, guard: 4, speed: 2, spirit: 2, mind: 1 });
  assert.deepEqual(STORIES.underworld.lesserDemon.axes, { might: 2, guard: 2, speed: 3, spirit: 5, mind: 3 });
  assert.deepEqual(STORIES.fleece.lesserDemon.axes, { might: 4, guard: 4, speed: 2, spirit: 3, mind: 1 });
  assert.deepEqual(STORIES.titan.lesserDemon.axes, { might: 5, guard: 4, speed: 2, spirit: 3, mind: 2 });
  assert.equal(UNBOUND_LESSER_DEMONS.length, 4);
  assert.ok(UNBOUND_LESSER_DEMONS.every((kind) => kind.storyId == null && kind.storyNote === "出場故事未定"));

  const state = table(LOCKED, { traitorIds: ["s6"] });
  state.storyActive = true;
  const spot = state.cells.find((cell) => cell.role === "start" && cell.realm === "mortal");
  const hydra = spawnUnboundLesser(state, "hydra", spot);
  assert.equal(hydra.ok, true);
  assert.equal(hydra.unit.storyNote, "出場故事未定");
  assert.equal(state.lesserDemons.units.length, 2);
  const hero = ready(state, 0, spot);
  hero.axes.might = 2;
  hero.traitor = false;
  hydra.unit.axes.might = 1;
  hydra.unit.control = "human";
  hydra.unit.realm = spot.realm;
  hydra.unit.x = spot.x;
  hydra.unit.y = spot.y;
  perform(state, { type: "attack-foe", foeId: hydra.unit.id, axis: "might" }, () => 0);
  assert.equal(assignHarm(state, "might").ok, true);
  assert.equal(hydra.unit.defeated, false);
  assert.equal(hydra.unit.clung, true);
  assert.equal(hydra.unit.axes.might, 1);

  const harpy = spawnUnboundLesser(state, "harpy", spot).unit;
  const cyclops = spawnUnboundLesser(state, "cyclops", spot).unit;
  refreshControlledDemons(state, state.seats[5]);
  assert.equal(harpy.speed, harpy.axes.speed + 1);
  assert.equal(cyclops.speed, 0);
  state.active = 5;
  state.phase = "act";
  state.pendingHarm = null;
  state.winner = null;
  assert.equal(legalMoves(state, state.seats[5]).some((move) => move.type === "demon-move" && move.demonId === cyclops.id), false);
});
