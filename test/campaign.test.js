import assert from "node:assert/strict";
import test from "node:test";
import { HEROES, heroById, passiveForHero } from "../js/heroes.js";
import { isExpandable, moveHero, placeTile } from "../js/map.js";
import { RACES } from "../js/races.js";
import { createCampaign } from "../js/state.js";
import { STORIES } from "../js/stories.js";
import { TILE_LIST, TILES, realmAt } from "../js/tiles.js";
import { EXPLORE, EXPLORE_LIST, cardForSymbol } from "../js/explore.js";
import { freshSupply } from "../js/table.js";

function sailed(heroId, discover, explore = ["ration", "salt"]) {
  const state = createCampaign({ heroId, discover, explore, rng: () => 0 });
  state.phase = "act";
  state.mp = 3;
  return state;
}

test("tiles belong to heaven, the mortal world, or hell, and the voyage starts on mortal land", () => {
  assert.equal(TILE_LIST.length, 16);
  const realms = { heaven: 0, mortal: 0, hell: 0 };
  const terrain = { land: 0, sea: 0 };
  for (const tile of TILE_LIST) {
    assert.ok(tile.symbol);
    assert.ok(cardForSymbol(tile.symbol));
    realms[tile.realm] += 1;
    terrain[tile.terrain] += 1;
  }
  assert.ok(realms.heaven >= 3 && realms.mortal >= 3 && realms.hell >= 3);
  assert.ok(terrain.land >= 3 && terrain.sea >= 3);
  assert.equal(TILES.temple.realm, "heaven");
  assert.equal(TILES.aether.terrain, "sea");
  assert.equal(TILES.stronghold.realm, "mortal");
  assert.equal(TILES.ocean.terrain, "sea");
  assert.equal(TILES.underworld.realm, "hell");
  assert.equal(TILES.styx.terrain, "sea");
  assert.equal(EXPLORE.tide.symbol, "wave");
  assert.equal(EXPLORE.beacon.symbol, "flame");

  const state = createCampaign({ heroId: "heracles", rng: () => 0 });
  assert.equal(state.map["0,0"].typeId, "stronghold");
  assert.equal(state.map["1,0"].typeId, "coast");
  assert.equal(TILES[state.map["0,0"].typeId].terrain, "land");
  assert.equal(state.discover.mortal[0], "island");
  assert.equal(state.discover.heaven.length, 4);
  assert.equal(state.discover.mortal.length, 7);
  assert.equal(state.discover.hell.length, 4);
  assert.equal(realmAt(-1), "heaven");
  assert.equal(realmAt(0), "mortal");
  assert.equal(realmAt(1), "hell");
  assert.equal(isExpandable(state.map, 0, -1), true);
  assert.equal(isExpandable(state.map, 0, 1), true);
  assert.equal(isExpandable(state.map, 0, 2), false);
  assert.equal(isExpandable(state.map, 3, 3), false);
});

test("tiles can only be placed on cells touching revealed land, in that row's realm", () => {
  const state = sailed("heracles", { mortal: ["plain"], heaven: ["temple"], hell: ["labyrinth"] });
  assert.equal(placeTile(state, 4, 4).ok, false);
  assert.equal(placeTile(state, 2, 0).ok, true);
  assert.equal(state.map["2,0"].typeId, "plain");
  assert.equal(state.map["2,0"].realm, "mortal");
  assert.equal(placeTile(state, 0, -1).ok, false);
  state.expanded = false;
  assert.equal(placeTile(state, 0, -1).typeId, "temple");
  assert.equal(TILES.temple.realm, "heaven");
  state.expanded = false;
  assert.equal(placeTile(state, 0, 1).typeId, "labyrinth");
  assert.equal(state.map["0,1"].realm, "hell");
});

test("expanding a tile draws exploration loot, and only a story event opens the choice", () => {
  assert.equal(STORIES.odyssey.status, "playable");
  assert.deepEqual(
    ["perseus", "troy", "underworld", "fleece", "titan"].map((id) => STORIES[id].status),
    ["playable", "playable", "playable", "playable", "playable"],
  );
  assert.equal(STORIES.perseus.line, "monster");
  assert.equal(STORIES.troy.line, "siege");
  assert.equal(STORIES.underworld.line, "rescue");

  const kinds = { item: 0, event: 0, curse: 0 };
  for (const card of EXPLORE_LIST) kinds[card.kind] += 1;
  assert.ok(kinds.item >= 1 && kinds.event >= 1 && kinds.curse >= 1);

  const buried = sailed("heracles", ["island"], ["ration", "salt", "beacon"]);
  assert.equal(placeTile(buried, 2, 0).exploreId, "beacon");
  assert.equal(buried.pendingStory, null);
  assert.equal(buried.map["2,0"].typeId, "island");

  const plain = sailed("heracles", ["plain"], ["ration", "fog"]);
  assert.equal(placeTile(plain, 2, 0).exploreId, "fog");
  assert.equal(plain.pendingStory, null);
  assert.equal(EXPLORE.fog.symbol, "olive");

  const curse = sailed("heracles", ["temple"], ["salt", "beacon"]);
  curse.units.player.hp = 4;
  assert.equal(placeTile(curse, 0, -1).kind, "curse");
  assert.equal(curse.units.player.hp, 3);
  assert.equal(curse.pendingStory, null);

  const item = sailed("heracles", ["stronghold"], ["spearGift"]);
  const spears = item.hand.filter((id) => id === "spear").length;
  assert.equal(placeTile(item, 4, 4).ok, false);

  const gift = sailed("heracles", ["plain"], ["spearGift"]);
  assert.equal(placeTile(gift, 2, 0).exploreId, null);
  assert.equal(gift.hand.filter((id) => id === "spear").length, spears);

  const shield = sailed("heracles", ["stronghold"], ["spearGift"]);
  placeTile(shield, -1, 0);
  assert.equal(shield.lastExplore, "spearGift");
  assert.equal(shield.hand.filter((id) => id === "spear").length, spears + 1);

  const stub = sailed("heracles", ["city"], ["siegeDrum", "beacon"]);
  placeTile(stub, 2, 0);
  assert.equal(stub.pendingStory, null);
  assert.equal(stub.lastExplore, "siegeDrum");
  assert.ok(stub.log.some((entry) => entry.text.includes("開局就進入故事")));

  const state = sailed("zeus", ["island"], ["ration", "beacon"]);
  assert.equal(placeTile(state, 2, 0).ok, true);
  assert.equal(state.pendingStory, null);
  assert.equal(EXPLORE.beacon.kind, "event");
  assert.deepEqual(STORIES.odyssey.choices.map((choice) => choice.id), ["beacon", "strait"]);

  const recycled = sailed("heracles", ["plain"], []);
  recycled.exploreDiscard = ["fog"];
  recycled.mp = 2;
  assert.equal(placeTile(recycled, 2, 0).kind, "curse");
  assert.equal(recycled.mp, 1);
  assert.ok(recycled.log.some((entry) => entry.text.includes("洗回")));
});

test("each hero keeps a unique passive instead of a shared bloodline effect", () => {
  assert.deepEqual(["heracles", "perseus", "zeus", "hades", "poseidon", "athena"].map((id) => heroById(id).raceId), ["mortal", "demigod", "deity", "demon", "deity", "deity"]);
  assert.equal(passiveForHero(heroById("heracles")).id, "labors");
  assert.equal(passiveForHero(heroById("perseus")).id, "aegis-shield");
  assert.equal(passiveForHero(heroById("zeus")).id, "thunder");
  assert.equal(passiveForHero(heroById("hades")).id, "styx-shade");
  assert.equal(passiveForHero(heroById("poseidon")).id, "tide");
  assert.equal(passiveForHero(heroById("athena")).id, "gorgon");
  assert.equal(heroById("poseidon").realm, "heaven");
  assert.equal(heroById("athena").realm, "heaven");
  assert.deepEqual(heroById("poseidon").axes, { might: 5, guard: 4, speed: 3, spirit: 6, mind: 4 });
  assert.deepEqual(heroById("athena").axes, { might: 4, guard: 5, speed: 3, spirit: 4, mind: 6 });
  for (const race of Object.values(RACES)) assert.deepEqual(race.hooks, []);

  const heracles = createCampaign({ heroId: "heracles", rng: () => 0 });
  assert.equal(heracles.units.player.name, "赫拉克勒斯");
  assert.equal(heracles.units.player.raceId, "mortal");
});

test("the live table does not deal sea tiles", () => {
  const supply = freshSupply();
  for (const realm of ["heaven", "mortal", "hell"]) {
    assert.equal(supply[realm].some((tile) => tile.terrain === "sea"), false);
  }
});

test("legacy chart data can still list sea art, and land remains the expandable route", () => {
  const state = sailed("heracles", {
    heaven: ["temple"],
    mortal: ["ocean", "plain"],
    hell: ["styx"],
  }, ["tide", "fog", "salt"]);
  const sea = placeTile(state, 2, 0);
  assert.equal(sea.ok, true);
  assert.equal(sea.typeId, "ocean");
  assert.equal(sea.symbol, "wave");
  assert.equal(sea.exploreId, "tide");
  assert.equal(isExpandable(state.map, 3, 0), false);
  assert.equal(isExpandable(state.map, 1, -1), true);
  state.mp = 3;
  assert.equal(moveHero(state, 2, 0).ok, false);
  assert.equal(state.hero.x, 0);
  assert.equal(state.mp, 3);

  state.expanded = false;
  assert.equal(placeTile(state, 0, 1).typeId, "styx");
  assert.equal(isExpandable(state.map, 0, 2), false);
  state.mp = 3;
  assert.equal(moveHero(state, 0, 1).ok, false);

  state.expanded = false;
  assert.equal(placeTile(state, -1, 0).typeId, "plain");
  state.mp = 3;
  assert.equal(moveHero(state, -1, 0).ok, true);
  assert.equal(state.hero.x, -1);
  assert.equal(moveHero(state, 0, -1).ok, false);

  state.expanded = false;
  state.mp = 2;
  assert.equal(placeTile(state, 0, -1).typeId, "temple");
  assert.equal(moveHero(state, 0, 0).ok, true);
  assert.equal(moveHero(state, 0, -1).ok, true);
  assert.equal(state.hero.y, -1);
});

