import { CARDS, HAND_SIZE, freshDeck, shuffle } from "./cards.js";
import { heroById } from "./heroes.js";
import { RACES, invokePassive } from "./races.js";
import { buildExploreDeck } from "./explore.js";
import { DISCOVER_POOLS, TILES } from "./tiles.js";

export const COLS = 6;
export const ROWS = 6;

const TERRAIN = {
  "0,5": "grove",
  "2,0": "ruin",
  "2,4": "grove",
  "3,1": "ruin",
  "5,3": "grove",
};

export function pushLog(state, kind, text) {
  state.log.push({ kind, text });
}

export function triggerPassive(state, unit, hook, context) {
  const entry = invokePassive(state, unit, hook, context);
  if (entry.note) pushLog(state, "system", entry.note);
  return entry;
}

export function drawCards(state, count, rng = Math.random) {
  const drawn = [];
  for (let i = 0; i < count; i += 1) {
    if (state.deck.length === 0) {
      if (state.discarded.length === 0) break;
      state.deck = shuffle(state.discarded, rng);
      state.discarded = [];
      pushLog(state, "system", "棄牌已洗回牌庫。");
    }
    const id = state.deck.pop();
    state.hand.push(id);
    drawn.push(id);
  }
  return drawn;
}

export function refillHand(state, rng = Math.random) {
  const need = HAND_SIZE - state.hand.length;
  if (need <= 0) return [];
  const drawn = drawCards(state, need, rng);
  if (drawn.length > 0) {
    const names = drawn.map((id) => CARDS[id].name).join("、");
    pushLog(state, "system", `抽牌：${names}。`);
  }
  return drawn;
}

function makeUnit(partial) {
  return {
    hp: 6,
    maxHp: 6,
    atk: 2,
    bonusAtk: 0,
    guard: 0,
    extraMove: 0,
    aegis: false,
    reflect: 0,
    ...partial,
  };
}

export function createInitialState(options = {}) {
  const raceId = RACES[options.raceId] ? options.raceId : "demigod";
  const rng = options.rng || Math.random;
  const race = RACES[raceId];
  const state = {
    turn: 1,
    side: "player",
    phase: "roll",
    winner: null,
    dice: null,
    rolling: false,
    busy: false,
    mp: 0,
    attacked: false,
    cardPlayed: false,
    moveLocked: false,
    message: "",
    log: [],
    passiveLog: [],
    deck: freshDeck(rng),
    hand: [],
    discarded: [],
    terrain: { ...TERRAIN },
    units: {
      player: makeUnit({
        id: "player",
        name: "旅者・阿斯托",
        token: "阿",
        raceId,
        row: 4,
        col: 2,
      }),
      enemy: makeUnit({
        id: "enemy",
        name: "哨衛・維瑞克",
        token: "維",
        raceId: "demon",
        row: 2,
        col: 2,
      }),
    },
  };

  pushLog(
    state,
    "system",
    `對局開始。你是旅者・阿斯托（${race.name}・${race.passiveName}）。對面是哨衛・維瑞克（惡魔・飢噬）。`,
  );
  triggerPassive(state, state.units.player, "onTurnStart");
  triggerPassive(state, state.units.enemy, "onTurnStart");
  const opening = drawCards(state, HAND_SIZE, rng);
  pushLog(state, "system", `起始手牌：${opening.map((id) => CARDS[id].name).join("、")}。`);
  pushLog(state, "system", "第 1 回合。先擲骰。");
  return state;
}

export function coordLabel(row, col) {
  return `第 ${row + 1} 行第 ${col + 1} 列`;
}

function emptyDiscover() {
  return { heaven: [], mortal: [], hell: [] };
}

function defaultDiscover(rng) {
  const mortal = DISCOVER_POOLS.mortal.filter((id) => id !== "island");
  return {
    heaven: shuffle([...DISCOVER_POOLS.heaven], rng),
    mortal: ["island", ...shuffle(mortal, rng)],
    hell: shuffle([...DISCOVER_POOLS.hell], rng),
  };
}

function normalizeDiscover(discover, rng) {
  if (!discover) return defaultDiscover(rng);
  if (Array.isArray(discover)) {
    const decks = emptyDiscover();
    for (const id of discover) {
      const tile = TILES[id];
      if (tile) decks[tile.realm].push(id);
    }
    return decks;
  }
  return {
    heaven: [...(discover.heaven || [])],
    mortal: [...(discover.mortal || [])],
    hell: [...(discover.hell || [])],
  };
}

export function createCampaign(options = {}) {
  const hero = heroById(options.heroId) || heroById("heracles");
  const race = RACES[hero.raceId];
  const rng = options.rng || Math.random;
  const state = {
    mode: "campaign",
    turn: 1,
    side: "player",
    phase: "roll",
    winner: null,
    dice: null,
    rolling: false,
    busy: false,
    mp: 0,
    attacked: false,
    cardPlayed: false,
    moveLocked: false,
    expanded: false,
    message: "",
    log: [],
    passiveLog: [],
    deck: freshDeck(rng),
    hand: [],
    discarded: [],
    discover: normalizeDiscover(options.discover, rng),
    explore: options.explore ? [...options.explore] : buildExploreDeck(rng),
    exploreDiscard: [],
    lastExplore: null,
    map: {
      "0,0": { typeId: "stronghold", x: 0, y: 0 },
      "1,0": { typeId: "coast", x: 1, y: 0 },
    },
    hero: { x: 0, y: 0, id: hero.id },
    pendingStory: null,
    storyTile: null,
    storiesResolved: {},
    units: {
      player: makeUnit({
        id: "player",
        name: hero.name,
        token: hero.token,
        raceId: hero.raceId,
        row: 0,
        col: 0,
      }),
    },
  };

  pushLog(state, "system", `你以${hero.name}（${race.name}・${race.passiveName}）從人界的要塞出航。海岸與要塞相連，可以走。`);
  triggerPassive(state, state.units.player, "onTurnStart");
  const opening = drawCards(state, HAND_SIZE, rng);
  pushLog(state, "system", `起始手牌：${opening.map((id) => CARDS[id].name).join("、")}。`);
  pushLog(state, "system", "第 1 回合。先擲骰。向上是天界，向下是地獄。海洋不能當路。");
  return state;
}
