import assert from "node:assert/strict";
import test from "node:test";
import { HEROES, heroById, passiveForHero } from "../js/heroes.js";
import { endCampaignTurn, isExpandable, placeTile } from "../js/map.js";
import { RACES } from "../js/races.js";
import { commitRoll, tryAttack } from "../js/rules.js";
import { createCampaign } from "../js/state.js";
import { STORIES, applyStoryChoice } from "../js/stories.js";
import { spawnFoe } from "../js/map.js";
import { TILE_LIST } from "../js/tiles.js";
import { EXPLORE, EXPLORE_LIST } from "../js/explore.js";

function sailed(heroId, discover, explore = ["ration", "salt"]) {
  const state = createCampaign({ heroId, discover, explore, rng: () => 0 });
  state.phase = "act";
  state.mp = 3;
  return state;
}

test("twelve tile types exist and the voyage starts from stronghold plus coast", () => {
  assert.equal(TILE_LIST.length, 12);
  const state = createCampaign({ heroId: "heracles", rng: () => 0 });
  assert.equal(state.map["0,0"].typeId, "stronghold");
  assert.equal(state.map["1,0"].typeId, "coast");
  assert.equal(state.explore[0], "beacon");
  assert.equal(state.discover.length, 11);
  assert.equal(isExpandable(state.map, 0, 1), true);
  assert.equal(isExpandable(state.map, 0, 2), false);
  assert.equal(isExpandable(state.map, 3, 3), false);
});

test("tiles can only be placed on cells touching the revealed map", () => {
  const state = sailed("heracles", ["plain", "temple"]);
  assert.equal(placeTile(state, 4, 4).ok, false);
  assert.equal(placeTile(state, 0, 1).ok, true);
  assert.equal(state.map["0,1"].typeId, "plain");
  assert.equal(isExpandable(state.map, 0, 2), true);
  assert.equal(placeTile(state, 0, 2).ok, false);
  state.expanded = false;
  assert.equal(placeTile(state, 0, 2).ok, true);
  assert.equal(state.map["0,2"].typeId, "temple");
});

test("expanding a tile draws exploration loot, and only a story event opens the choice", () => {
  assert.equal(STORIES.odyssey.status, "playable");
  assert.deepEqual(
    ["perseus", "troy", "underworld"].map((id) => STORIES[id].status),
    ["stub", "stub", "stub"],
  );
  assert.equal(STORIES.perseus.line, "monster");
  assert.equal(STORIES.troy.line, "siege");
  assert.equal(STORIES.underworld.line, "rescue");

  const kinds = { item: 0, event: 0, curse: 0 };
  for (const card of EXPLORE_LIST) kinds[card.kind] += 1;
  assert.ok(kinds.item >= 1 && kinds.event >= 1 && kinds.curse >= 1);

  const plain = sailed("heracles", ["plain"], ["ration"]);
  assert.equal(placeTile(plain, 0, 1).kind, "item");
  assert.equal(plain.pendingStory, null);
  assert.equal(plain.map["0,1"].typeId, "plain");

  const island = sailed("heracles", ["island"], ["ration"]);
  placeTile(island, 0, 1);
  assert.equal(island.pendingStory, null);

  const curse = sailed("heracles", ["grove"], ["salt"]);
  curse.units.player.hp = 4;
  assert.equal(placeTile(curse, 0, 1).kind, "curse");
  assert.equal(curse.units.player.hp, 3);

  const item = sailed("heracles", ["harbor"], ["spearGift"]);
  const spears = item.hand.filter((id) => id === "spear").length;
  placeTile(item, 0, 1);
  assert.equal(item.hand.filter((id) => id === "spear").length, spears + 1);

  const stub = sailed("heracles", ["city"], ["siegeDrum"]);
  placeTile(stub, 0, 1);
  assert.equal(stub.pendingStory, null);
  assert.ok(stub.log.some((entry) => entry.text.includes("還沒寫完")));

  const state = sailed("zeus", ["plain"], ["beacon"]);
  state.units.player.hp = 4;
  assert.equal(placeTile(state, 0, 1).ok, true);
  assert.equal(state.map["0,1"].typeId, "plain");
  assert.equal(state.pendingStory, "odyssey");
  assert.equal(state.phase, "story");
  assert.equal(EXPLORE.beacon.kind, "event");
  assert.equal(applyStoryChoice(state, "beacon", spawnFoe).ok, true);
  assert.equal(state.units.player.hp, 6);
  assert.ok(state.hand.includes("shield"));
  assert.equal(state.storiesResolved.odyssey, "beacon");
  assert.equal(state.phase, "act");

  const fight = sailed("heracles", ["plain"], ["beacon"]);
  placeTile(fight, 0, 1);
  applyStoryChoice(fight, "strait", spawnFoe);
  assert.equal(fight.units.enemy.name, "海峽巨影");
  assert.equal(fight.units.enemy.hp, 5);
  assert.equal(fight.pendingStory, null);

  const recycled = sailed("heracles", ["mountain"], []);
  recycled.exploreDiscard = ["fog"];
  recycled.mp = 2;
  assert.equal(placeTile(recycled, 0, 1).kind, "curse");
  assert.equal(recycled.mp, 1);
  assert.ok(recycled.log.some((entry) => entry.text.includes("洗回")));
});

test("each hero is bound to the existing bloodline passive", () => {
  assert.deepEqual(HEROES.map((hero) => hero.raceId), ["mortal", "demigod", "deity", "demon"]);
  assert.equal(passiveForHero(heroById("heracles")).healOnKill, 2);
  assert.equal(passiveForHero(heroById("perseus")).bonusMove, 1);
  assert.equal(passiveForHero(heroById("zeus")).id, "deity");
  assert.equal(passiveForHero(heroById("hades")).lifesteal, 1);

  const heracles = createCampaign({ heroId: "heracles", rng: () => 0 });
  assert.equal(heracles.units.player.name, "赫拉克勒斯");
  assert.equal(heracles.units.player.raceId, "mortal");
  assert.equal(RACES[heracles.units.player.raceId].hooks.includes("onKill"), true);

  const zeus = createCampaign({ heroId: "zeus", rng: () => 0 });
  assert.equal(zeus.units.player.aegis, true);
  const perseus = createCampaign({ heroId: "perseus", rng: () => 0 });
  assert.equal(perseus.units.player.extraMove, 1);
  commitRoll(perseus, 2);
  assert.equal(perseus.mp, 3);

  const hades = sailed("hades", ["ruins"]);
  placeTile(hades, 0, 1);
  hades.units.player.hp = 3;
  assert.equal(hades.units.enemy.name, "遺址殘影");
  tryAttack(hades, "player");
  assert.equal(hades.units.player.hp, 4);
});

test("a campaign turn can still attack and then end", () => {
  const state = sailed("heracles", ["plain"], ["beacon"]);
  placeTile(state, 0, 1);
  applyStoryChoice(state, "strait", spawnFoe);
  const before = state.units.enemy.hp;
  assert.equal(tryAttack(state, "player").ok, true);
  assert.equal(state.units.enemy.hp, before - 2);
  assert.equal(endCampaignTurn(state, () => 0).ok, true);
  assert.equal(state.phase === "roll" || state.phase === "over", true);
});
