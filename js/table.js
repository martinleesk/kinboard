import { heroById } from "./heroes.js";
import { RACES } from "./races.js";
import { showcaseStandees } from "./standees.js";
import { shuffle } from "./cards.js";
import {
  HEX_STEP,
  HEX_TURN,
  OPPOSITE,
  edgeDir,
  exitsAt,
  hasExit,
  normalizeRotation,
  pathArt,
  pathsConnect,
  rotationFacing,
  sealAllows,
  turnDir,
  CURSE_ROAD,
} from "./paths.js";

const STEP = HEX_STEP;
const SEA_ART = {
  heaven: "./assets/tiles/aether.jpg",
  mortal: "./assets/tiles/ocean.jpg",
  hell: "./assets/tiles/styx.jpg",
};

function supplyTile(realm, tile) {
  if (tile.terrain === "sea") {
    return { role: "sea", symbol: "wave", terrain: "sea", art: SEA_ART[realm], ...tile };
  }
  return {
    terrain: "land",
    role: "explore",
    rotation: 0,
    art: pathArt(realm, tile.shape),
    ...tile,
  };
}

export function freshSupply() {
  return {
    heaven: [
      supplyTile("heaven", { role: "gate", gateId: "sky", shape: "straight", symbol: "column" }),
      supplyTile("heaven", { shape: "dead", symbol: "bolt" }),
      supplyTile("heaven", { shape: "corner", symbol: "laurel" }),
      supplyTile("heaven", { terrain: "sea" }),
      supplyTile("heaven", { shape: "cross", symbol: "shield" }),
      supplyTile("heaven", { shape: "fork", symbol: "bolt", seals: [{ dir: "e", kind: "curse", flag: CURSE_ROAD }] }),
    ],
    mortal: [
      supplyTile("mortal", { role: "gate", gateId: "sky", shape: "straight", symbol: "column" }),
      supplyTile("mortal", { shape: "dead", symbol: "flame" }),
      supplyTile("mortal", { role: "gate", gateId: "abyss", shape: "fork", symbol: "trident" }),
      supplyTile("mortal", { terrain: "sea" }),
      supplyTile("mortal", { shape: "corner", symbol: "helm" }),
      supplyTile("mortal", { shape: "cross", symbol: "olive" }),
    ],
    hell: [
      supplyTile("hell", { role: "gate", gateId: "abyss", shape: "straight", symbol: "trident" }),
      supplyTile("hell", { shape: "corner", symbol: "maze" }),
      supplyTile("hell", { shape: "dead", symbol: "shield" }),
      supplyTile("hell", { terrain: "sea" }),
      supplyTile("hell", { shape: "cross", symbol: "bolt" }),
    ],
  };
}

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 6;
export const OMEN_THRESHOLD = 3;

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SEAT_COLORS = ["#e15a3a", "#3d8fd4", "#e6c56a", "#9b6ad6", "#3eaa78", "#d4783a"];

/** Future ship or skill sets seat.ship. This slice never grants it. */
export function canCrossSea(seat) {
  return Boolean(seat?.ship);
}

export function traitorCount(playerCount) {
  return playerCount >= 6 ? 2 : 1;
}

export const TABLE_CARDS = {
  spear: {
    id: "spear",
    kind: "item",
    symbol: "shield",
    typeLabel: "道具",
    name: "青銅短矛",
    text: "武器。攻擊 +2。",
    art: "./assets/cards/card-item.jpg",
    slot: "weapon",
    bonusAtk: 2,
  },
  aegis: {
    id: "aegis",
    kind: "item",
    symbol: "laurel",
    typeLabel: "道具",
    name: "橄欖木圓盾",
    text: "防具。減傷 +2。",
    art: "./assets/cards/card-item.jpg",
    slot: "armor",
    guard: 2,
  },
  linen: {
    id: "linen",
    kind: "item",
    symbol: "olive",
    typeLabel: "道具",
    name: "亞麻胸甲",
    text: "防具。減傷 +1。",
    art: "./assets/cards/card-item.jpg",
    slot: "armor",
    guard: 1,
  },
  beacon: {
    id: "beacon",
    kind: "event",
    symbol: "flame",
    typeLabel: "事件",
    name: "未熄的烽火",
    text: "擲骰。2 或以上，揭開歸航。",
    art: "./assets/cards/card-event.jpg",
    storyId: "odyssey",
    successOn: 2,
    dice: 1,
  },
  drums: {
    id: "drums",
    kind: "event",
    symbol: "helm",
    typeLabel: "事件",
    name: "城牆鼓聲",
    text: "擲骰。擲出 6 時，本回合速度 +1。",
    art: "./assets/cards/card-event.jpg",
    successOn: 6,
    bonusSpeed: 1,
    dice: 1,
  },
  whisper: {
    id: "whisper",
    kind: "event",
    symbol: "maze",
    typeLabel: "事件",
    name: "迷宮低語",
    text: "擲骰。單數失去 1 點生命，雙數無事。",
    art: "./assets/cards/card-event.jpg",
    dice: 1,
  },
  salt: {
    id: "salt",
    kind: "curse",
    symbol: "column",
    typeLabel: "詛咒",
    name: "鹽風",
    text: "預兆 +1。雙數回復 1 點生命，單數失去 1 點生命。",
    art: "./assets/cards/card-curse.jpg",
    even: "heal",
    odd: "hurt",
    dice: 1,
  },
  rust: {
    id: "rust",
    kind: "curse",
    symbol: "bolt",
    typeLabel: "詛咒",
    name: "鏽蝕",
    text: "預兆 +1。雙數攻擊 +1，單數失去 1 點生命。",
    art: "./assets/cards/card-curse.jpg",
    even: "atk",
    odd: "hurt",
    dice: 1,
  },
  fog: {
    id: "fog",
    kind: "curse",
    symbol: "trident",
    typeLabel: "詛咒",
    name: "冥霧",
    text: "預兆 +1。雙數速度 +1，單數失去 1 點速度。",
    art: "./assets/cards/card-curse.jpg",
    even: "speed",
    odd: "slow",
    dice: 1,
  },
};

const DECK_IDS = [
  "spear", "spear", "aegis", "linen",
  "beacon", "beacon", "drums", "whisper",
  "salt", "salt", "salt", "rust", "rust", "fog", "fog", "fog",
];

/**
 * Square cells. Heaven sits between mortal (east) and hell (south).
 * Local seals spin with rotation: heaven's east is a skill gate toward mortal,
 * heaven's south is a wall toward hell, and hell's north answers that wall.
 */
const START_SPEC = {
  heaven: {
    x: 0,
    y: 0,
    shape: "fork",
    rotation: 90,
    symbol: "laurel",
    seals: [
      { dir: "n", kind: "skill", flag: "unseal" },
      { dir: "e", kind: "wall", flag: "break-wall" },
    ],
  },
  mortal: {
    x: 1,
    y: 0,
    shape: "fork",
    rotation: 180,
    symbol: "shield",
    seals: [
      { dir: "n", kind: "curse", flag: CURSE_ROAD },
      { dir: "e", kind: "skill", flag: "unseal" },
    ],
  },
  hell: {
    x: 0,
    y: 1,
    shape: "fork",
    rotation: 0,
    symbol: "trident",
    seals: [
      { dir: "n", kind: "wall", flag: "break-wall" },
      { dir: "e", kind: "curse", flag: CURSE_ROAD },
    ],
  },
};

function startCell(realm) {
  const spec = START_SPEC[realm];
  return {
    realm,
    x: spec.x,
    y: spec.y,
    role: "start",
    terrain: "land",
    symbol: spec.symbol,
    shape: spec.shape,
    rotation: spec.rotation,
    seals: spec.seals.map((seal) => ({ ...seal })),
    art: pathArt(realm, spec.shape),
    revealed: true,
    locked: true,
  };
}

export const REALM_META = {
  heaven: { id: "heaven", name: "天界", boardName: "天界" },
  mortal: { id: "mortal", name: "人界", boardName: "凡人" },
  hell: { id: "hell", name: "地獄", boardName: "冥界" },
};

function log(state, text) {
  state.log.push({ text });
}

export function cellKey(realm, x, y) {
  return `${realm}:${x},${y}`;
}

export function findAt(state, x, y) {
  return state.cells.find((cell) => cell.x === x && cell.y === y) || null;
}

export function findCell(state, realm, x, y) {
  return state.cells.find((cell) => cell.realm === realm && cell.x === x && cell.y === y) || null;
}

/** Skill / curse / wall hook. Full skill cards stay stubbed; this flag opens the edge. */
export function grantPassage(seat, flag) {
  if (!seat || !flag) return { ok: false, reason: "沒有可開的路。" };
  if (!seat.passage) seat.passage = [];
  if (!seat.passage.includes(flag)) seat.passage.push(flag);
  return { ok: true, flag };
}

export function clearSeal(state, x, y, dir) {
  const cell = findAt(state, x, y);
  if (!cell) return { ok: false, reason: "那裡沒有板塊。" };
  const before = cell.seals?.length || 0;
  cell.seals = (cell.seals || []).filter((seal) => turnDir(seal.dir, cell.rotation || 0) !== dir);
  return { ok: true, cleared: before - cell.seals.length };
}

function currentSeat(state) {
  return state.seats[state.active] || null;
}

function die(rng) {
  return 1 + Math.floor(rng() * 6);
}

/** How many dice a card asks for. Events and curses are one die unless dice says otherwise. */
export function cardDiceCount(card) {
  const count = Number(card?.dice);
  if (Number.isInteger(count) && count > 0) return count;
  if (card && (card.kind === "event" || card.kind === "curse")) return 1;
  return 0;
}

/**
 * Which pentagon axis sets the dice count.
 * Walk uses 速度. Events and curses use 精神. Combat uses 力量 against 防禦.
 */
export const ROLL_ATTRIBUTES = {
  walk: { axis: "speed", label: "速度" },
  event: { axis: "spirit", label: "精神" },
  curse: { axis: "spirit", label: "精神" },
  combat: { axis: "might", label: "力量", oppose: "guard" },
};

export function attributeDiceCount(seat, kind) {
  const axis = ROLL_ATTRIBUTES[kind]?.axis;
  const raw = Number(seat?.axes?.[axis]);
  if (!Number.isInteger(raw) || raw < 1) return 1;
  return Math.min(raw, 10);
}

export function contestTotal(faces) {
  return (faces || []).reduce((sum, face) => sum + face, 0);
}

/** Event gate: old single-die success face, multiplied by the spirit dice count. */
export function eventThreshold(card, dice) {
  if (!card?.successOn) return null;
  const count = Math.max(1, Number(dice) || 1);
  return card.successOn * count;
}

export function presentRoll(rng, count) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  const faces = [];
  for (let i = 0; i < n; i += 1) faces.push(die(rng));
  return faces;
}

function showRoll(state, seat, roll) {
  state.roll = { status: "settled", seatId: seat?.id || null, ...roll };
}

export function armWalkRoll(state) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "這局已經結束。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  if (state.phase !== "roll") return { ok: false, reason: "這一回合已經擲過骰。" };
  const seat = currentSeat(state);
  if (!seat || seat.defeated) return { ok: false, reason: "這一位已經倒下。" };
  if (seat.control !== "human") return { ok: false, reason: "而家不是你的回合。" };
  const bonus = seat.raceId === "demigod";
  const dice = attributeDiceCount(seat, "walk");
  state.roll = {
    status: "armed",
    title: "速度",
    name: bonus ? "混血" : "步行",
    summary: bonus
      ? `按速度擲 ${dice} 顆骰。點數和再加混血的 1 點，就是本回合步數。`
      : `按速度擲 ${dice} 顆骰。點數和就是本回合步數。`,
    dice,
    faces: null,
    effect: "",
    axis: "speed",
  };
  return { ok: true };
}

export function throwRoll(state, rng = Math.random) {
  if (!state.roll || state.roll.status !== "armed") return { ok: false, reason: "而家不是擲骰。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  if (state.armedCard) {
    const seat = currentSeat(state);
    const cardId = state.armedCard.cardId;
    state.armedCard = null;
    return { ok: true, card: resolveCard(state, seat, cardId, rng) };
  }
  return rollSpeed(state, rng);
}

export function dismissRoll(state) {
  if (!state?.roll) return { ok: false, reason: "而家沒有骰面。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.roll.status === "armed") return { ok: false, reason: "先擲骰。" };
  if (state.roll.status === "rolling") return { ok: false, reason: "骰子還在轉。" };
  state.roll = null;
  state.armedCard = null;
  return { ok: true };
}

function endWalk(state, seat) {
  seat.speed = 0;
  log(state, "揭開事件或詛咒，餘下腳步作廢。");
}

function drawBySymbol(state, symbol, rng) {
  const matches = (id) => TABLE_CARDS[id]?.symbol === symbol;
  let index = state.deck.findIndex(matches);
  if (index < 0 && state.discard.length > 0) {
    // Keep cards still in the live deck. Only the discard is shuffled back in.
    state.deck = state.deck.concat(shuffle(state.discard, rng));
    state.discard = [];
    log(state, "棄掉的牌洗回了。");
    index = state.deck.findIndex(matches);
  }
  if (index < 0) return null;
  const [id] = state.deck.splice(index, 1);
  state.discard.push(id);
  return id;
}

function heal(seat, amount) {
  const before = seat.hp;
  seat.hp = Math.min(seat.maxHp, seat.hp + amount);
  return seat.hp - before;
}

const AXIS_LABEL = { might: "力量", guard: "防禦", speed: "速度", spirit: "精神", mind: "智力" };

/** Live pentagon values can fall below the base of 2. Zero on any axis is death. */
export function adjustAxis(state, seat, key, delta) {
  if (!seat?.axes || !AXIS_LABEL[key]) return { ok: false, reason: "沒有這項屬性。" };
  const next = Math.max(0, (Number(seat.axes[key]) || 0) + delta);
  seat.axes[key] = next;
  if (next > 0) return { ok: true, dead: false, value: next };
  if (!seat.defeated) {
    seat.hp = 0;
    seat.defeated = true;
    seat.speed = 0;
    log(state, `${seat.name}的${AXIS_LABEL[key]}歸零，倒下了。`);
    checkWin(state);
  }
  return { ok: true, dead: true, value: 0 };
}

function hurt(state, seat, amount, sourceName) {
  if (seat.defeated || amount <= 0) return 0;
  const damage = Math.max(0, amount - (seat.guard || 0));
  if (damage <= 0) {
    log(state, `${seat.name}的防具擋下了${sourceName}。`);
    return 0;
  }
  if (seat.aegis) {
    seat.aegis = false;
    seat.aegisSpent = true;
    log(state, `${seat.name}的神威抵消了${sourceName}的傷害。`);
    return 0;
  }
  seat.hp = Math.max(0, seat.hp - damage);
  if (damage > 0) log(state, `${seat.name}受到 ${damage} 點傷害。`);
  if (seat.hp <= 0) {
    seat.defeated = true;
    log(state, `${seat.name}倒下了。`);
  }
  return damage;
}

function gearSlot(card) {
  return card?.slot === "armor" ? "armor" : "weapon";
}

function ensureGear(seat) {
  if (!seat.gear) seat.gear = { weapon: null, armor: null };
  return seat.gear;
}

function syncItemList(seat) {
  const gear = ensureGear(seat);
  seat.items = [gear.weapon, gear.armor].filter(Boolean);
}

function applyGearDelta(seat, card, sign) {
  if (!card) return;
  if (card.bonusAtk) seat.atk += sign * card.bonusAtk;
  if (card.guard) seat.guard += sign * card.guard;
}

function grantItem(state, seat, card) {
  const gear = ensureGear(seat);
  const slot = gearSlot(card);
  if (gear[slot]) {
    state.pendingGear = { seatId: seat.id, cardId: card.id, slot };
    const held = TABLE_CARDS[gear[slot]];
    log(state, `${seat.name}抽到${slot === "weapon" ? "武器" : "防具"}「${card.name}」。身上已有「${held?.name || "一件"}」，要替換或棄置。`);
    return { pending: true, slot };
  }
  gear[slot] = card.id;
  applyGearDelta(seat, card, 1);
  syncItemList(seat);
  log(state, `${seat.name}裝備${slot === "weapon" ? "武器" : "防具"}「${card.name}」。${card.text}`);
  return { equipped: true, slot };
}

export function giveItem(state, seat, cardId) {
  const card = TABLE_CARDS[cardId];
  if (!card || card.kind !== "item") return { ok: false, reason: "不是道具。" };
  return { ok: true, ...grantItem(state, seat, card) };
}

export function resolveGear(state, choice) {
  const pending = state.pendingGear;
  if (!pending) return { ok: false, reason: "沒有待決定的道具。" };
  const seat = state.seats.find((item) => item.id === pending.seatId) || currentSeat(state);
  const card = TABLE_CARDS[pending.cardId];
  if (!seat || !card) {
    state.pendingGear = null;
    return { ok: false, reason: "這件道具已經不在。" };
  }
  const gear = ensureGear(seat);
  if (choice === "replace") {
    const prev = TABLE_CARDS[gear[pending.slot]];
    if (prev) applyGearDelta(seat, prev, -1);
    gear[pending.slot] = card.id;
    applyGearDelta(seat, card, 1);
    log(state, `${seat.name}以「${card.name}」替換了「${prev?.name || "舊裝備"}」。`);
  } else if (choice === "discard") {
    log(state, `${seat.name}棄置了「${card.name}」，原有裝備留在身上。`);
  } else {
    return { ok: false, reason: "要選替換或棄置。" };
  }
  syncItemList(seat);
  state.lastCard = card.id;
  state.pendingGear = null;
  return { ok: true, choice: choice === "replace" ? "replace" : "discard" };
}

function checkWin(state) {
  if (!state.haunt.revealed || state.winner) return;
  const alive = state.seats.filter((seat) => !seat.defeated);
  const traitors = alive.filter((seat) => seat.traitor);
  const loyal = alive.filter((seat) => !seat.traitor);
  if (traitors.length === 0) {
    state.winner = "loyal";
    state.phase = "over";
    log(state, "忠魂擊倒了所有叛徒。");
    return;
  }
  if (loyal.length === 0) {
    state.winner = "traitor";
    state.phase = "over";
    log(state, "叛徒清掉了所有忠魂。");
    return;
  }
  if (traitors.some((seat) => seat.heavenClaim)) {
    state.winner = "traitor";
    state.phase = "over";
    log(state, "叛徒站上天界起點。");
  }
}

function markHeavenClaim(state, seat) {
  if (!state.haunt.revealed || !seat?.traitor) return;
  if (seat.realm === "heaven" && seat.x === 0 && seat.y === 0) seat.heavenClaim = true;
}

function beginHaunt(state) {
  if (state.haunt.revealed) return;
  state.haunt.revealed = true;
  const names = state.seats.filter((seat) => seat.traitor).map((seat) => seat.name);
  log(state, `作祟爆發。叛徒是${names.join("、")}。`);
  log(state, "忠魂要擊倒所有叛徒。叛徒要擊倒所有忠魂，或站上天界起點。");
  checkWin(state);
  if (!state.winner) state.haunt.pause = true;
}

function resolveCard(state, seat, cardId, rng) {
  const card = TABLE_CARDS[cardId];
  state.lastCard = cardId;
  state.inspect = null;
  if (!card) return { kind: null };
  if (card.kind === "item") {
    const placed = grantItem(state, seat, card);
    return { kind: "item", cardId, pending: Boolean(placed.pending) };
  }
  if (card.kind === "event") {
    const faces = presentRoll(rng, attributeDiceCount(seat, "event"));
    const roll = contestTotal(faces);
    state.lastRoll = roll;
    const gate = eventThreshold(card, faces.length);
    log(state, `${seat.name}翻開事件「${card.name}」，精神骰 ${faces.join("、")}，總點 ${roll}${gate ? `／${gate}` : ""}。`);
    let effect = "";
    let story = false;
    let keptSpeed = 0;
    if (card.storyId && gate != null && roll >= gate && !state.storiesResolved[card.storyId]) {
      state.pendingStory = card.storyId;
      state.phase = "story";
      story = true;
      effect = `精神對抗 ${roll}／${gate}。故事啟動：歸航。`;
      log(state, effect);
    } else if (card.bonusSpeed && gate != null && roll >= gate) {
      keptSpeed = card.bonusSpeed;
      effect = `精神對抗 ${roll}／${gate}。${card.name}讓本回合速度 +${card.bonusSpeed}。`;
      log(state, effect);
    } else if (!card.storyId && !card.bonusSpeed) {
      if (roll % 2 === 1) {
        hurt(state, seat, 1, card.name);
        effect = `精神點數和 ${roll}（單）。失去 1 點生命。`;
      } else {
        effect = `精神點數和 ${roll}（雙）。${card.name}掠過，沒有傷到人。`;
        log(state, effect);
      }
    } else {
      effect = gate != null
        ? `精神對抗 ${roll}／${gate}。${card.name}這次沒有揭開故事。`
        : `${card.name}這次沒有揭開故事。`;
      log(state, effect);
    }
    endWalk(state, seat);
    if (keptSpeed > 0) seat.speed += keptSpeed;
    effect = keptSpeed > 0
      ? `${effect} 餘下腳步作廢，速度加成留下 ${keptSpeed} 步。`
      : `${effect} 餘下腳步作廢。`;
    showRoll(state, seat, {
      title: "事件",
      name: card.name,
      summary: card.text,
      dice: faces.length,
      faces,
      effect,
    });
    checkWin(state);
    return { kind: "event", cardId, roll, faces, story, stopped: true };
  }
  state.omen += 1;
  if (!seat.curses) seat.curses = [];
  seat.curses.push(cardId);
  // The card id (salt / rust / fog) is not the seal flag. Curse seals read open-road.
  const roadAlready = seat.passage?.includes(CURSE_ROAD);
  grantPassage(seat, CURSE_ROAD);
  if (!roadAlready) log(state, `${seat.name}持有詛咒，咒封開了。`);
  const faces = presentRoll(rng, attributeDiceCount(seat, "curse"));
  const roll = contestTotal(faces);
  state.lastRoll = roll;
  log(state, `${seat.name}揭開詛咒「${card.name}」。預兆 ${state.omen}/${OMEN_THRESHOLD}，精神骰 ${faces.join("、")}，總點 ${roll}。`);
  const branch = roll % 2 === 0 ? card.even : card.odd;
  let effect = "";
  let keptSpeed = 0;
  if (branch === "heal") {
    const healed = heal(seat, 1);
    effect = healed > 0 ? `${card.name}回復了 1 點生命。` : `${card.name}沒有再回復。`;
    log(state, effect);
  } else if (branch === "hurt") {
    hurt(state, seat, 1, card.name);
    const drained = adjustAxis(state, seat, "spirit", -1);
    effect = drained.dead ? "精神歸零，倒下了。" : "失去 1 點生命，精神 -1。";
  } else if (branch === "atk") {
    seat.atk += 1;
    effect = `${card.name}讓攻擊 +1。`;
    log(state, effect);
  } else if (branch === "speed") {
    keptSpeed = 1;
    effect = `${card.name}讓速度 +1。`;
    log(state, effect);
  } else if (branch === "slow") {
    seat.speed = Math.max(0, seat.speed - 1);
    const drained = adjustAxis(state, seat, "speed", -1);
    effect = drained.dead ? `${card.name}把速度歸零。` : `${card.name}散掉 1 點速度。`;
    log(state, effect);
  }
  endWalk(state, seat);
  if (keptSpeed > 0) seat.speed += keptSpeed;
  effect = keptSpeed > 0
    ? `${effect} 餘下腳步作廢，速度加成留下 ${keptSpeed} 步。`
    : `${effect} 餘下腳步作廢。`;
  showRoll(state, seat, {
    title: "詛咒",
    name: card.name,
    summary: card.text,
    dice: faces.length,
    faces,
    effect,
  });
  if (state.omen >= OMEN_THRESHOLD) beginHaunt(state);
  else checkWin(state);
  return { kind: "curse", cardId, roll, faces, omen: state.omen, stopped: true };
}

/** Show a held item or a curse this seat already revealed. Equipment stays as granted. */
export function invokeGear(state, kind) {
  const seat = currentSeat(state);
  if (!seat || state.winner) return { ok: false, reason: "這局已經結束。" };
  if (seat.control !== "human") return { ok: false, reason: "而家不是你的回合。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  if (state.pendingPlace) return { ok: false, reason: "先確認或取消手上呢塊板。" };
  if (state.phase !== "roll" && state.phase !== "act") return { ok: false, reason: "而家不能發動。" };
  const ids = kind === "curse" ? seat.curses : seat.items;
  const card = TABLE_CARDS[ids?.[ids.length - 1]];
  if (!card) return { ok: false, reason: kind === "curse" ? "沒有可發動的詛咒。" : "手上沒有道具。" };
  state.inspect = card.id;
  if (kind === "curse") {
    return { ok: true, message: `${card.name}在揭開時已經結算。${card.text}` };
  }
  return { ok: true, message: `${card.name}已在身上。${card.text}` };
}

function linkedGate(state, cell) {
  if (!cell?.gateId) return null;
  return state.cells.find((other) => other.gateId === cell.gateId && other !== cell) || null;
}

function linkedByPath(state, seat, realm, x, y) {
  if (seat.x === x && seat.y === y && seat.realm === realm) return true;
  return pathsConnect(findAt(state, seat.x, seat.y), findAt(state, x, y), seat);
}

export function legalMoves(state, seat = currentSeat(state)) {
  if (state.haunt?.pause || state.pendingStory || state.pendingGear || state.surrender?.open) return [];
  if (state.armedCard || state.roll?.status === "armed" || state.roll?.status === "rolling") return [];
  if (!seat || seat.defeated || state.winner || state.pendingPlace || state.phase === "story" || state.phase === "roll" || state.phase === "over") return [];
  if (seat.speed <= 0) return [];
  const here = findCell(state, seat.realm, seat.x, seat.y);
  if (!here) return [];
  const moves = [];
  for (const dir of exitsAt(here.shape, here.rotation || 0)) {
    if (!sealAllows(here, dir, seat)) continue;
    const [dx, dy] = STEP[dir];
    const x = here.x + dx;
    const y = here.y + dy;
    const next = findAt(state, x, y);
    if (!next) {
      if ((state.supply?.[here.realm] || []).length > 0) moves.push({ type: "develop", realm: here.realm, x, y });
      continue;
    }
    if (next.terrain === "sea") {
      if (canCrossSea(seat)) moves.push({ type: "move", realm: next.realm, x: next.x, y: next.y });
      continue;
    }
    if (pathsConnect(here, next, seat)) moves.push({ type: "move", realm: next.realm, x: next.x, y: next.y });
  }
  if (here.role === "gate" && here.revealed && (seat.gateCrosses || 0) < 1) {
    const other = linkedGate(state, here);
    if (other?.revealed) moves.push({ type: "cross", realm: other.realm, x: other.x, y: other.y });
  }
  for (const foe of state.foes) {
    if (foe.hp <= 0 || foe.realm !== seat.realm) continue;
    if (linkedByPath(state, seat, foe.realm, foe.x, foe.y)) {
      moves.push({ type: "attack-foe", foeId: foe.id });
    }
  }
  if (state.haunt.revealed) {
    for (const other of state.seats) {
      if (other.defeated || other.id === seat.id || other.traitor === seat.traitor) continue;
      if (linkedByPath(state, seat, other.realm, other.x, other.y)) {
        moves.push({ type: "attack", targetId: other.id });
      }
    }
  }
  return moves;
}

function strike(state, attacker, damage, target) {
  const dealt = hurt(state, target, damage, attacker.name);
  if (dealt > 0 && target.axes) adjustAxis(state, target, "guard", -1);
  if (dealt > 0 && attacker.raceId === "demon") {
    const healed = heal(attacker, RACES.demon.lifesteal);
    if (healed > 0) log(state, `${attacker.name}的飢噬回復了 ${healed} 點生命。`);
  }
  if (target.defeated && attacker.raceId === "mortal") {
    const healed = heal(attacker, RACES.mortal.healOnKill);
    if (healed > 0) log(state, `${attacker.name}的堅韌回復了 ${healed} 點生命。`);
  }
  return dealt;
}

function rememberTravel(seat, realm, x, y) {
  seat.travel = {
    dx: seat.realm === realm ? seat.x - x : 0,
    dy: seat.realm === realm ? seat.y - y : 0,
    cross: seat.realm !== realm,
  };
}

function openBattle(state, attacker, target, rng, foe = false) {
  const faces = presentRoll(rng, attributeDiceCount(attacker, "combat"));
  const total = contestTotal(faces);
  const oppose = foe ? (target?.guard ?? 4) : (target?.axes?.guard ?? 0);
  const battle = {
    attackerId: attacker.id,
    defenderId: target.id,
    attackerName: attacker.name,
    defenderName: target.name,
    faces,
    total,
    oppose,
    hit: total > oppose,
    foe: Boolean(foe),
  };
  state.battle = battle;
  return battle;
}

export function dismissBattle(state) {
  if (!state) return { ok: false, reason: "未有對局。" };
  state.battle = null;
  return { ok: true };
}

export function requestSurrender(state) {
  if (!state || state.winner || state.phase === "over") return { ok: false, reason: "這局已經結束。" };
  if (state.surrender?.open) return { ok: false, reason: "投降表決還在進行。" };
  const votes = {};
  for (const seat of state.seats) {
    if (seat.defeated || seat.control === "human") votes[seat.id] = true;
    else votes[seat.id] = Boolean(seat.hp <= 4 || state.haunt?.revealed || state.omen >= 1);
  }
  const yes = Object.values(votes).filter(Boolean).length;
  const need = Math.floor(state.seats.length / 2) + 1;
  const passed = yes >= need;
  state.surrender = { open: true, votes, yes, need, passed };
  if (passed) {
    state.phase = "over";
    log(state, `投降通過（${yes}/${need}）。`);
  } else {
    log(state, `投降未通過（${yes}/${need}）。`);
  }
  return { ok: true, passed, yes, need };
}

export function closeSurrender(state) {
  if (!state?.surrender) return { ok: false, reason: "沒有投降表決。" };
  const passed = Boolean(state.surrender.passed);
  state.surrender = { ...state.surrender, open: false };
  return { ok: true, passed };
}

export function perform(state, action, rng = Math.random) {
  const seat = currentSeat(state);
  if (!seat || state.winner) return { ok: false, reason: "這局已經結束。" };
  if (seat.defeated) return { ok: false, reason: "這一位已經倒下。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  if (state.phase !== "act") return { ok: false, reason: "先擲骰。" };
  if (action.type === "end") return endTurn(state);

  const allowed = legalMoves(state, seat).find((move) => {
    if (action.type === "attack") return move.type === "attack" && move.targetId === action.targetId;
    if (action.type === "attack-foe") return move.type === "attack-foe" && move.foeId === action.foeId;
    return move.type === action.type && move.realm === action.realm && move.x === action.x && move.y === action.y;
  });
  if (!allowed) return { ok: false, reason: "那裡走不過去。海洋擋路，跨界只能從門上過去。" };

  if (allowed.type === "attack") {
    const target = state.seats.find((item) => item.id === allowed.targetId);
    seat.speed -= 1;
    const clash = openBattle(state, seat, target, rng);
    log(state, `${seat.name}攻擊${target.name}。力量總點 ${clash.total}／防禦 ${clash.oppose}。`);
    if (clash.hit) strike(state, seat, seat.atk, target);
    else log(state, `${seat.name}的力量對抗沒有壓過${target.name}的防禦。`);
    checkWin(state);
    return { ok: true, type: "attack", battle: clash };
  }
  if (allowed.type === "attack-foe") {
    const foe = state.foes.find((item) => item.id === allowed.foeId);
    seat.speed -= 1;
    const clash = openBattle(state, seat, foe, rng, true);
    const dealt = clash.hit ? Math.max(0, seat.atk - 0) : 0;
    foe.hp = Math.max(0, foe.hp - dealt);
    log(state, clash.hit
      ? `${seat.name}攻擊${foe.name}，力量總點 ${clash.total}／${clash.oppose}，造成 ${dealt} 點傷害。`
      : `${seat.name}攻擊${foe.name}，力量總點 ${clash.total}／${clash.oppose}，沒有打中。`);
    if (foe.hp <= 0) {
      log(state, `${foe.name}散掉了。`);
      if (seat.raceId === "mortal") {
        const healed = heal(seat, RACES.mortal.healOnKill);
        if (healed > 0) log(state, `${seat.name}的堅韌回復了 ${healed} 點生命。`);
      }
    }
    return { ok: true, type: "attack-foe" };
  }

  const cell = findCell(state, allowed.realm, allowed.x, allowed.y);
  if (allowed.type === "develop") return settleDevelop(state, allowed, rng);

  const hauntAlready = state.haunt.revealed;
  seat.speed -= 1;
  if (allowed.type === "cross") {
    seat.cameFromRealm = seat.realm;
    seat.gateCrosses = (seat.gateCrosses || 0) + 1;
  }
  rememberTravel(seat, cell.realm, cell.x, cell.y);
  seat.realm = cell.realm;
  seat.x = cell.x;
  seat.y = cell.y;
  if (hauntAlready) markHeavenClaim(state, seat);
  log(state, allowed.type === "cross"
    ? `${seat.name}穿過門，進入${REALM_META[cell.realm].name}。`
    : `${seat.name}走到相鄰的陸地。`);
  checkWin(state);
  return { ok: true, type: allowed.type };
}

function entryFits(state, rotation) {
  const pending = state.pendingPlace;
  const tile = pending?.tile;
  if (!pending || !tile || tile.terrain === "sea") return false;
  const seat = currentSeat(state);
  const from = findAt(state, seat.x, seat.y);
  const dir = edgeDir(from, { x: pending.x, y: pending.y });
  if (!dir || !hasExit(from, dir) || !sealAllows(from, dir, seat)) return false;
  const back = OPPOSITE[dir];
  if (!exitsAt(tile.shape, rotation).includes(back)) return false;
  return sealAllows(tile, back, seat, rotation);
}

export function exploreSlots(state, realm, seat = null) {
  const slots = [];
  const seen = new Set();
  for (const cell of state.cells) {
    if (cell.realm !== realm || !cell.revealed || cell.terrain === "sea" || !cell.shape) continue;
    for (const dir of exitsAt(cell.shape, cell.rotation || 0)) {
      if (!sealAllows(cell, dir, seat)) continue;
      const [dx, dy] = STEP[dir];
      const x = cell.x + dx;
      const y = cell.y + dy;
      const id = cellKey(realm, x, y);
      if (seen.has(id) || findAt(state, x, y)) continue;
      seen.add(id);
      slots.push({ realm, x, y });
    }
  }
  return slots;
}

export function beginPlace(state, realm, x, y) {
  if (state.pendingPlace) return { ok: false, reason: "先確認或取消手上呢塊板。" };
  const seat = currentSeat(state);
  if (!seat || state.phase !== "act" || state.winner) return { ok: false, reason: "而家不能放板。" };
  if (seat.defeated) return { ok: false, reason: "這一位已經倒下。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  if (findAt(state, x, y)) return { ok: false, reason: "那裡已經有板塊。" };
  const legal = legalMoves(state, seat).some((move) => move.type === "develop" && move.realm === realm && move.x === x && move.y === y);
  if (!legal) return { ok: false, reason: "路沒有指向那裡。" };
  const deck = state.supply[realm];
  if (!deck || deck.length === 0) return { ok: false, reason: "這一界已經沒有新板塊。" };
  const tile = deck.shift();
  if (tile.terrain === "sea") {
    state.cells.push({ ...tile, realm, x, y, revealed: true, rotation: 0, fresh: true });
    seat.speed -= 1;
    log(state, `${seat.name}翻開海洋。這條路被擋住，人沒有走上去。`);
    return { ok: true, sea: true };
  }
  state.pendingPlace = { realm, x, y, rotation: 0, via: "edge", tile };
  log(state, `翻出${tile.role === "gate" ? "一道門" : "一塊路"}。轉好方向，再確認落地。`);
  return { ok: true, pending: true, rotation: 0, role: tile.role };
}

export function rotatePlace(state, turns = 1) {
  if (!state.pendingPlace) return { ok: false, reason: "未有待放的板塊。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  state.pendingPlace.rotation = normalizeRotation(state.pendingPlace.rotation + turns * HEX_TURN);
  return { ok: true, rotation: state.pendingPlace.rotation };
}

export function cancelPlace(state) {
  if (!state.pendingPlace) return { ok: false, reason: "未有待放的板塊。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  const pending = state.pendingPlace;
  state.supply[pending.realm].unshift(pending.tile);
  state.pendingPlace = null;
  log(state, "你收起了未落地的板塊。");
  return { ok: true };
}

export function placementConnects(state) {
  const pending = state.pendingPlace;
  if (!pending) return false;
  return entryFits(state, pending.rotation);
}

export function confirmPlace(state, rng = Math.random, options = {}) {
  const pending = state.pendingPlace;
  if (!pending?.tile) return { ok: false, reason: "未有待放的板塊。" };
  const seat = currentSeat(state);
  if (!seat || state.phase !== "act" || state.winner) return { ok: false, reason: "而家不能放板。" };
  if (seat.defeated) return { ok: false, reason: "這一位已經倒下。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  if (seat.speed <= 0) return { ok: false, reason: "速度已用完。" };
  if (!entryFits(state, pending.rotation)) {
    return { ok: false, reason: "呢個方向嘅路冇接上你嚟嗰邊。" };
  }
  const cell = {
    ...pending.tile,
    realm: pending.realm,
    x: pending.x,
    y: pending.y,
    rotation: pending.rotation,
    seals: (pending.tile.seals || []).map((seal) => ({ ...seal })),
    revealed: true,
    fresh: true,
    glow: null,
  };
  state.cells.push(cell);
  state.pendingPlace = null;
  const hauntAlready = state.haunt.revealed;
  seat.speed -= 1;
  rememberTravel(seat, cell.realm, cell.x, cell.y);
  seat.realm = cell.realm;
  seat.x = cell.x;
  seat.y = cell.y;
  log(state, `${seat.name}把${cell.role === "gate" ? "門" : "路"}轉到 ${cell.rotation}° 後落地。`);
  if (hauntAlready) markHeavenClaim(state, seat);
  const cardId = drawBySymbol(state, cell.symbol, rng);
  const card = cardId ? TABLE_CARDS[cardId] : null;
  cell.glow = card?.kind || null;
  const needsDice = card && (card.kind === "event" || card.kind === "curse");
  if (options.arm && needsDice && seat.control === "human") {
    state.armedCard = { cardId };
    const kind = card.kind === "curse" ? "curse" : "event";
    state.roll = {
      status: "armed",
      title: card.typeLabel,
      name: card.name,
      summary: card.text,
      dice: attributeDiceCount(seat, kind),
      faces: null,
      effect: "",
      axis: "spirit",
    };
    checkWin(state);
    return {
      ok: true,
      type: "develop",
      cardId,
      rotation: cell.rotation,
      role: cell.role,
      armed: true,
      stopped: false,
    };
  }
  const resolved = cardId ? resolveCard(state, seat, cardId, rng) : null;
  if (!cardId) log(state, "這個印記的牌已經不在牌堆裡。");
  checkWin(state);
  return {
    ok: true,
    type: "develop",
    cardId: cardId || null,
    rotation: cell.rotation,
    role: cell.role,
    stopped: Boolean(resolved?.stopped),
  };
}

function settleDevelop(state, move, rng) {
  const begun = beginPlace(state, move.realm, move.x, move.y);
  if (!begun.ok || begun.sea) return begun;
  let chosen = null;
  for (const rotation of [0, 90, 180, 270]) {
    if (!entryFits(state, rotation)) continue;
    chosen = rotation;
    break;
  }
  if (chosen == null) {
    state.supply[state.pendingPlace.realm].unshift(state.pendingPlace.tile);
    state.pendingPlace = null;
    return { ok: false, reason: "沒有接得上的方向。" };
  }
  state.pendingPlace.rotation = chosen;
  return confirmPlace(state, rng);
}

export function step(state, realm, x, y, rng = Math.random) {
  const matches = legalMoves(state).filter((move) => move.realm === realm && move.x === x && move.y === y);
  const move = matches.find((item) => item.type === "cross")
    || matches.find((item) => item.type === "develop")
    || matches[0]
    || { type: "move", realm, x, y };
  if (move.type === "develop") return beginPlace(state, realm, x, y);
  return perform(state, move, rng);
}

export function attackSeat(state, targetId) {
  return perform(state, { type: "attack", targetId });
}

export function rollSpeed(state, rng = Math.random) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "這局已經結束。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  if (state.phase !== "roll") return { ok: false, reason: "這一回合已經擲過骰。" };
  const seat = currentSeat(state);
  if (!seat || seat.defeated) return { ok: false, reason: "這一位已經倒下。" };
  const faces = presentRoll(rng, attributeDiceCount(seat, "walk"));
  const face = faces[0];
  const total = contestTotal(faces);
  const bonus = seat.raceId === "demigod" ? RACES.demigod.bonusMove : 0;
  seat.speed = total + bonus;
  state.dice = total;
  state.phase = "act";
  const effect = bonus
    ? `速度對抗總點 ${total}。骰面 ${faces.join("、")}，混血另給 ${bonus}。步數 ${seat.speed}。`
    : `速度對抗總點 ${total}。骰面 ${faces.join("、")}。步數等於這份總點。`;
  log(state, `${seat.name}擲出 ${faces.join("、")}，總點 ${total}。${effect}`);
  showRoll(state, seat, {
    title: "速度",
    name: bonus ? "混血" : "步行",
    summary: bonus
      ? "按速度擲骰。點數和再加混血的 1 點，就是本回合步數。"
      : "按速度擲骰。點數和就是本回合步數。",
    dice: faces.length,
    faces,
    total,
    effect,
    axis: "speed",
  });
  return { ok: true, face, total, faces, dice: faces.length, speed: seat.speed };
}

export function endTurn(state) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "這局已經結束。" };
  if (state.haunt?.pause) return { ok: false, reason: "先看完作祟。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.pendingPlace) {
    const stalled = currentSeat(state);
    if (stalled?.defeated) {
      const pending = state.pendingPlace;
      state.supply[pending.realm].unshift(pending.tile);
      state.pendingPlace = null;
      log(state, "倒下的人收起了未落地的板塊。");
    } else {
      return { ok: false, reason: "先把板塊轉好並確認，或取消。" };
    }
  }
  if (state.pendingGear) return { ok: false, reason: "先決定替換或棄置這件道具。" };
  if (state.surrender?.open) return { ok: false, reason: "先看完投降表決。" };
  if (state.armedCard || state.roll?.status === "armed" || state.roll?.status === "rolling") {
    return { ok: false, reason: "先擲骰。" };
  }
  if (state.phase === "roll") return { ok: false, reason: "先擲骰。" };
  const count = state.seats.length;
  for (let hop = 1; hop <= count; hop += 1) {
    const index = (state.active + hop) % count;
    if (!state.seats[index].defeated) {
      state.active = index;
      state.phase = "roll";
      state.dice = null;
      state.seats[index].speed = 0;
      state.seats[index].gateCrosses = 0;
      state.turn += hop === 1 ? 1 : 1;
      log(state, `輪到${state.seats[index].name}。`);
      return { ok: true };
    }
  }
  state.phase = "over";
  return { ok: false, reason: "沒有人還站著。" };
}

export function applyStory(state, choiceId) {
  if (state.phase !== "story" || state.pendingStory !== "odyssey") return { ok: false, reason: "現在沒有待選的故事。" };
  const seat = currentSeat(state);
  if (choiceId === "beacon") {
    const healed = heal(seat, 2);
    grantItem(state, seat, TABLE_CARDS.aegis);
    log(state, healed > 0
      ? `${seat.name}點燃烽火，回復 ${healed} 點生命，圓盾入手。`
      : `${seat.name}點燃烽火。生命已滿，圓盾入手。`);
  } else if (choiceId === "strait") {
    state.foes.push({
      id: `foe-${state.foes.length + 1}`,
      name: "海峽巨影",
      hp: 5,
      maxHp: 5,
      atk: 2,
      realm: seat.realm,
      x: seat.x,
      y: seat.y,
      token: "峽",
    });
    log(state, "海峽巨影出現在這塊陸地上。");
  } else return { ok: false, reason: "沒有這個選擇。" };
  state.storiesResolved.odyssey = choiceId;
  state.pendingStory = null;
  state.phase = state.winner ? "over" : "act";
  return { ok: true, choiceId };
}

export function continueHaunt(state) {
  if (!state.haunt.pause) return { ok: false, reason: "現在沒有待揭曉的作祟。" };
  state.haunt.pause = false;
  return { ok: true };
}

export function publicTraitor(state, seat) {
  if (!state.haunt.revealed) return null;
  return seat.traitor;
}

export function createTable(options = {}) {
  const seatsIn = options.seats || [];
  if (seatsIn.length < MIN_PLAYERS || seatsIn.length > MAX_PLAYERS) {
    throw new Error("需要 4 到 6 位。");
  }
  const rng = options.rng || Math.random;
  const realms = [...new Set(seatsIn.map((seat) => (heroById(seat.heroId) || heroById("heracles")).realm))];
  const cells = realms.map((realm) => startCell(realm));
  const baseSupply = options.supply || freshSupply();
  const takeSupply = (realm) => {
    const list = baseSupply[realm] || [];
    const ordered = options.supply ? list : shuffle(list, rng);
    return ordered.map((tile) => supplyTile(realm, tile));
  };
  const supply = { heaven: takeSupply("heaven"), mortal: takeSupply("mortal"), hell: takeSupply("hell") };
  const seats = seatsIn.map((seat, index) => {
    const hero = heroById(seat.heroId) || heroById("heracles");
    const race = RACES[hero.raceId];
    const start = cells.find((cell) => cell.realm === hero.realm && cell.role === "start");
    return {
      id: `s${index + 1}`,
      control: seat.control === "human" ? "human" : "ai",
      heroId: hero.id,
      name: hero.name,
      token: hero.token,
      portrait: hero.portrait,
      pawn: hero.pawn || hero.portrait,
      raceId: hero.raceId,
      home: hero.realm,
      realm: start.realm,
      x: start.x,
      y: start.y,
      color: SEAT_COLORS[index],
      hp: 6,
      maxHp: 6,
      atk: 2,
      guard: 0,
      speed: 0,
      items: [],
      curses: [],
      traitor: false,
      defeated: false,
      aegis: race.id === "deity",
      aegisSpent: false,
      ship: false,
      axes: { ...hero.axes },
      gear: { weapon: null, armor: null },
    };
  });
  const order = shuffle(seats.map((_, index) => index), rng);
  for (const index of order.slice(0, traitorCount(seats.length))) seats[index].traitor = true;

  const state = {
    seats,
    cells,
    supply,
    foes: [],
    ...showcaseStandees(),
    active: 0,
    turn: 1,
    phase: "roll",
    dice: null,
    omen: 0,
    haunt: { revealed: false, pause: false },
    winner: null,
    deck: shuffle([...DECK_IDS], rng),
    discard: [],
    lastCard: null,
    lastRoll: null,
    pendingStory: null,
    storiesResolved: {},
    log: [],
    pendingPlace: null,
  };
  log(state, "開局按在席的界揭開並鎖住起點。起點可以交錯封路，之後靠技能或詛咒再開。沿相連的網格翻板。身份未明。");
  log(state, `輪到${seats[0].name}。`);
  return state;
}

function openFacing(cell, seat) {
  const dir = exitsAt(cell.shape, cell.rotation || 0).find((edge) => sealAllows(cell, edge, seat));
  if (!dir) return null;
  const [dx, dy] = STEP[dir];
  return { dir, x: cell.x + dx, y: cell.y + dy, back: OPPOSITE[dir] };
}

/** Fixed board for review: locked starts, item + curse glow, a dead end, and a 90° rotate. */
export function stageBoardReview() {
  const state = createTable({
    seats: [
      { control: "human", heroId: "heracles" },
      { control: "ai", heroId: "perseus" },
      { control: "ai", heroId: "zeus" },
      { control: "ai", heroId: "hades" },
    ],
    rng: () => 0,
    supply: {
      heaven: [{ shape: "dead", symbol: "laurel" }],
      mortal: [
        { shape: "cross", symbol: "olive" },
        { shape: "dead", symbol: "flame" },
      ],
      hell: [{ shape: "corner", symbol: "trident" }],
    },
  });
  const mortal = state.seats[0];
  state.active = 0;
  state.phase = "act";
  mortal.speed = 6;
  const front = openFacing(findCell(state, "mortal", mortal.x, mortal.y), mortal);
  const facing = rotationFacing("cross", front.back);
  beginPlace(state, "mortal", front.x, front.y);
  const turns = facing / HEX_TURN;
  for (let i = 0; i < turns; i += 1) rotatePlace(state, 1);
  confirmPlace(state, () => 0.2);
  const placed = findCell(state, "mortal", front.x, front.y);
  const openings = exitsAt(placed.shape, placed.rotation).flatMap((dir) => {
    if (!sealAllows(placed, dir, mortal)) return [];
    const [dx, dy] = STEP[dir];
    const x = placed.x + dx;
    const y = placed.y + dy;
    if (findAt(state, x, y)) return [];
    return [{ dir, x, y, back: OPPOSITE[dir] }];
  });
  const deadSlot = openings[0];
  const pendingSlot = openings[1];
  state.cells.push({
    realm: "mortal",
    x: deadSlot.x,
    y: deadSlot.y,
    role: "explore",
    terrain: "land",
    symbol: "column",
    shape: "dead",
    rotation: rotationFacing("dead", deadSlot.back),
    seals: [{ dir: "e", kind: "wall", flag: "break-wall" }],
    revealed: true,
    glow: "curse",
  });
  state.roll = null;
  state.phase = "act";
  mortal.speed = 4;
  beginPlace(state, "mortal", pendingSlot.x, pendingSlot.y);
  rotatePlace(state, 1);
  return state;
}
