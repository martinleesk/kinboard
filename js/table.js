import { heroById } from "./heroes.js";
import {
  SKILL_MOVES,
  applyPassiveAction,
  breachMoves,
  extraMargin,
  finishSeatEffects,
  grantCommand,
  grantKillStep,
  grantReap,
  grantStride,
  noteLoss,
  passiveMoves,
  redirectLoser,
  sideAxis,
  sideDice,
  tieWinner,
  veiled,
  wantsBulwark,
} from "./passives.js";
import { showcaseStandees } from "./standees.js";
import { shuffle } from "./cards.js";
import { applyGoalMove, createGoal, evaluateGoal, goalMoves, onSeatDied, onSeatMoved } from "./goals.js";
import { commandLesserDemon as prepareDemonCommand, demonOrders, refreshControlledDemons, spawnLesserDemons } from "./demons.js";
import { spawnTurnChest } from "./chests.js";
import { layStoryMap, scatterOpeningSpots } from "./story-maps.js";
import { STORIES, lesserDemonPack, storyById } from "./stories.js";
import {
  BOSS_SPECS,
  damageBoss,
  executeBossIntent,
  interruptBoss,
  planBossIntent,
  planDemonIntents,
  spawnStoryBoss,
  telegraphedWarnings,
} from "./boss.js";
import {
  TACTICAL_CARDS,
  TACTICAL_DECK_IDS,
  applyShieldAndDamage,
  resolveTacticalCard,
} from "./tactics.js";
import { cardTrialPower, dismissTrial, resolveTrial, startTrial, submitAiTrialCards, submitTrialCard } from "./trials.js";
import { callCouncil, castAiCouncilVotes, castCouncilVote, dismissCouncil } from "./vote.js";
import { projectTableForSeat } from "./view.js";

export {
  BOSS_SPECS,
  TACTICAL_CARDS,
  cardTrialPower,
  damageBoss,
  dismissTrial,
  executeBossIntent,
  interruptBoss,
  planBossIntent,
  resolveTrial,
  startTrial,
  submitAiTrialCards,
  submitTrialCard,
  telegraphedWarnings,
  callCouncil,
  castAiCouncilVotes,
  castCouncilVote,
  dismissCouncil,
  projectTableForSeat,
};
import {
  HEX_STEP,
  OPPOSITE,
  edgeDir,
  exitsAt,
  hasExit,
  pathArt,
  pathsConnect,
  sealAllows,
  turnDir,
  CURSE_ROAD,
  curseOpensRoad,
} from "./paths.js";

const STEP = HEX_STEP;

function supplyTile(realm, tile) {
  if (tile.terrain === "sea") return null;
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
      supplyTile("heaven", { shape: "cross", symbol: "shield" }),
      supplyTile("heaven", { shape: "fork", symbol: "bolt", seals: [{ dir: "e", kind: "curse", flag: CURSE_ROAD }] }),
    ],
    mortal: [
      supplyTile("mortal", { role: "gate", gateId: "sky", shape: "straight", symbol: "column" }),
      supplyTile("mortal", { shape: "dead", symbol: "flame" }),
      supplyTile("mortal", { role: "gate", gateId: "abyss", shape: "fork", symbol: "trident" }),
      supplyTile("mortal", { shape: "corner", symbol: "helm" }),
      supplyTile("mortal", { shape: "cross", symbol: "olive" }),
    ],
    hell: [
      supplyTile("hell", { role: "gate", gateId: "abyss", shape: "straight", symbol: "trident" }),
      supplyTile("hell", { shape: "corner", symbol: "maze" }),
      supplyTile("hell", { shape: "dead", symbol: "shield" }),
      supplyTile("hell", { shape: "cross", symbol: "bolt" }),
    ],
  };
}

export const SEAT_COUNT = 6;
export const MIN_PLAYERS = SEAT_COUNT;
export const MAX_PLAYERS = SEAT_COUNT;
/** Retired. Roadblocks are drawn on the story map, not rolled when a tile opens. */
export const ROADBLOCK_CHANCE = 0;

const SEAT_COLORS = ["#e15a3a", "#3d8fd4", "#e6c56a", "#9b6ad6", "#3eaa78", "#d4783a"];
const AXIS_KEYS = ["might", "guard", "speed", "spirit", "mind"];
const AXIS_LABEL = { might: "力量", guard: "護體", speed: "速度", spirit: "靈魄", mind: "睿智" };

export const TABLE_CARDS = {
  spear: {
    id: "spear",
    kind: "item",
    symbol: "shield",
    typeLabel: "道具",
    name: "青銅短矛",
    text: "力量 +1。",
    art: "./assets/cards/card-item.jpg",
    axis: "might",
    delta: 1,
  },
  aegis: {
    id: "aegis",
    kind: "item",
    symbol: "laurel",
    typeLabel: "道具",
    name: "橄欖木圓盾",
    text: "護體 +1。",
    art: "./assets/cards/card-item.jpg",
    axis: "guard",
    delta: 1,
  },
  linen: {
    id: "linen",
    kind: "item",
    symbol: "olive",
    typeLabel: "道具",
    name: "亞麻胸甲",
    text: "清除一個路障。",
    art: "./assets/cards/card-item.jpg",
    clearRoadblock: true,
  },
  beacon: {
    id: "beacon",
    kind: "event",
    symbol: "flame",
    typeLabel: "事件",
    name: "未熄的烽火",
    text: "下一次擲骰的總點 +2。",
    art: "./assets/cards/card-event.jpg",
    rollMod: 2,
    dice: 0,
  },
  drums: {
    id: "drums",
    kind: "event",
    symbol: "helm",
    typeLabel: "事件",
    name: "城牆鼓聲",
    text: "下一場比拼改以護體擲骰。",
    art: "./assets/cards/card-event.jpg",
    contestAxis: "guard",
    dice: 0,
  },
  whisper: {
    id: "whisper",
    kind: "event",
    symbol: "maze",
    typeLabel: "事件",
    name: "迷宮低語",
    text: "靈魄 +1。",
    art: "./assets/cards/card-event.jpg",
    axis: "spirit",
    delta: 1,
    dice: 0,
  },
  salt: {
    id: "salt",
    kind: "curse",
    symbol: "column",
    typeLabel: "詛咒",
    name: "鹽風",
    text: "擲一顆骰：雙數護體 +1，單數力量 -1。",
    art: "./assets/cards/card-curse.jpg",
    dice: 1,
    even: { axis: "guard", delta: 1 },
    odd: { axis: "might", delta: -1 },
  },
  rust: {
    id: "rust",
    kind: "curse",
    symbol: "bolt",
    typeLabel: "詛咒",
    name: "鏽蝕",
    text: "力量 -1。",
    art: "./assets/cards/card-curse.jpg",
    axis: "might",
    delta: -1,
    dice: 0,
  },
  fog: {
    id: "fog",
    kind: "curse",
    symbol: "trident",
    typeLabel: "詛咒",
    name: "冥霧",
    text: "下一次擲骰的總點 -1。",
    art: "./assets/cards/card-curse.jpg",
    rollMod: -1,
    dice: 0,
  },
  ...TACTICAL_CARDS,
};

const DECK_IDS = [
  "spear", "spear", "aegis", "linen", "linen",
  "beacon", "beacon", "drums", "whisper",
  "salt", "salt", "salt", "rust", "rust", "fog", "fog", "fog",
];

export const REALM_META = {
  heaven: { id: "heaven", name: "天界", boardName: "天界", sense: "朝光落在池邊，雲還沒散。" },
  mortal: { id: "mortal", name: "人界", boardName: "凡人", sense: "潮聲貼著石岸。" },
  hell: { id: "hell", name: "地獄", boardName: "冥界", sense: "門後有燭，門前有煙。" },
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

export function cardDiceCount(card) {
  const count = Number(card?.dice);
  if (Number.isInteger(count) && count > 0) return count;
  if (card && (card.kind === "event" || card.kind === "curse") && card.dice == null) return 1;
  return 0;
}

export const ROLL_ATTRIBUTES = {
  wisdom: { axis: "mind", label: "睿智" },
  event: { axis: "mind", label: "睿智" },
  curse: { axis: "mind", label: "睿智" },
  combat: { axis: "might", label: "力量" },
};

export function attributeDiceCount(seat, kind, axis) {
  const key = axis || ROLL_ATTRIBUTES[kind]?.axis;
  const raw = Number(seat?.axes?.[key]);
  if (!Number.isInteger(raw) || raw < 1) return 0;
  return raw;
}

export function contestTotal(faces) {
  return (faces || []).reduce((sum, face) => sum + face, 0);
}

export function eventThreshold(card, dice) {
  if (!card?.successOn) return null;
  const count = Math.max(1, Number(dice) || 1);
  return card.successOn * count;
}

export function presentRoll(rng, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const faces = [];
  for (let i = 0; i < n; i += 1) faces.push(die(rng));
  return faces;
}

export function traitorCount(storyId) {
  const story = storyById(storyId) || STORIES.odyssey;
  return story.traitor;
}

function showRoll(state, seat, roll) {
  state.roll = { status: "settled", seatId: seat?.id || null, ...roll };
}

export function armWalkRoll() {
  return { ok: false, reason: "步數等於速度，不用擲骰。" };
}

/**
 * Turn HUD. The human may end their own act even with steps left and no move
 * yet. Dice is offered only while a roll is armed. An overlay that has to be
 * dismissed first (繼續, placement, battle, story) keeps both off. Countdown
 * expiry still goes through concedeTurn and does not read these flags.
 */
export function turnControls(state) {
  const seat = state?.seats?.[state.active];
  const human = Boolean(
    seat
    && seat.control === "human"
    && !seat.defeated
    && !state.winner
    && state.phase !== "over",
  );
  const blocking = Boolean(
    state?.pendingPlace
    || state?.pendingStory
    || state?.pendingGear
    || state?.pendingHarm
    || state?.battle
    || state?.trial
    || state?.council
    || state?.haunt?.pause
    || state?.surrender?.open
    || state?.phase === "story"
    || state?.roll?.status === "settled"
    || state?.roll?.status === "rolling",
  );
  const armed = state?.roll?.status === "armed";
  return {
    roll: Boolean(human && !blocking && armed),
    end: Boolean(human && !blocking && state?.phase === "act" && !armed),
  };
}

/**
 * Dock actions for the acting human. `steps` are the legal one-tile walks
 * (adjacent move, gate cross, breach). A chest can be opened only while that
 * human is standing on one. Spectators, a story choice, placement, battle,
 * and a finished match get nothing to press. Opening does not spend a step.
 */
export function playerActions(state) {
  const seat = state?.seats?.[state.active];
  const acting = Boolean(turnControls(state).end);
  if (!acting || !seat) {
    return { act: false, steps: [], chest: false, walkReason: "", chestReason: "" };
  }
  const moves = legalMoves(state, seat);
  const steps = moves.filter((move) => move.type === "move" || move.type === "cross" || move.type === "breach");
  const chest = moves.some((move) => move.type === "open-chest");
  let walkReason = "";
  if (!steps.length) {
    if (seat.gorgon) walkReason = "現在不能移動。";
    else if (seat.speed <= 0) walkReason = "步數用完了。";
    else walkReason = "沒有可走的格子。";
  }
  return {
    act: true,
    steps,
    chest,
    walkReason,
    chestReason: chest ? "" : "這一格沒有寶箱。",
  };
}

export function throwRoll(state) {
  if (!state.roll || state.roll.status !== "armed") return { ok: false, reason: "而家不是擲骰。" };
  if (state.roll.kind === "wisdom") return resolveWisdom(state);
  return { ok: false, reason: "這次擲骰沒有對上規則。" };
}

export function dismissRoll(state) {
  if (!state?.roll) return { ok: false, reason: "而家沒有骰面。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.roll.status === "armed") return { ok: false, reason: "先擲骰。" };
  if (state.roll.status === "rolling") return { ok: false, reason: "骰子還在轉。" };
  const endsTurn = Boolean(state.roll.endsTurn);
  state.roll = null;
  if (!endsTurn) return { ok: true, ended: false };
  const ended = endTurn(state);
  return { ok: true, ended: Boolean(ended?.ok), turn: state.turn };
}

export function rollSpeed(state) {
  const seat = currentSeat(state);
  if (!seat || state.winner) return { ok: false, reason: "這局已經結束。" };
  if (seat.gorgon || seat.zeroSteps) seat.speed = 0;
  else seat.speed = Math.max(0, seat.axes.speed || 0);
  if (state.phase === "roll") state.phase = "act";
  return { ok: true, speed: seat.speed, dice: 0, faces: [], total: seat.speed };
}

function drawToHand(state, seat, rng) {
  if (state.deck.length === 0 && state.discard.length > 0) {
    state.deck = shuffle(state.discard, rng);
    state.discard = [];
    log(state, "棄掉的牌洗回了。");
  }
  if (state.deck.length === 0) return null;
  const id = state.deck.pop();
  if (!seat.hand) seat.hand = [];
  seat.hand.push(id);
  state.lastCard = id;
  state.lastCardSeatId = seat.id;
  return id;
}

export function adjustAxis(state, seat, key, delta) {
  if (!seat?.axes || !AXIS_LABEL[key]) return { ok: false, reason: "沒有這項屬性。" };
  const next = Math.max(0, (Number(seat.axes[key]) || 0) + delta);
  seat.axes[key] = next;
  if (next > 0) return { ok: true, dead: false, value: next };
  markDefeated(state, seat, `${seat.name}的${AXIS_LABEL[key]}歸零，倒下了。`);
  if (seat.clung && !seat.defeated && seat.axes[key] <= 0) {
    seat.axes[key] = 1;
    return { ok: true, dead: false, value: 1, clung: true };
  }
  return { ok: true, dead: seat.defeated, value: seat.axes[key] };
}

function markDefeated(state, seat, why) {
  if (!seat || seat.defeated) return;
  if (seat.kind === "lesser-demon" && seat.demonKind === "hydra" && !seat.clung) {
    seat.clung = true;
    seat.hp = 1;
    seat.defeated = false;
    log(state, `${seat.name}被擊之後仍佔著這一格。`);
    return;
  }
  seat.defeated = true;
  seat.speed = 0;
  if (seat.kind === "lesser-demon") seat.hp = 0;
  const cards = seat.hand || [];
  if (cards.length) {
    state.discard.push(...cards);
    seat.hand = [];
    log(state, `${seat.name}倒下，手上的牌進了棄牌區。`);
  }
  onSeatDied(state, seat);
  if (why) log(state, why);
  const battle = state.battle;
  const killerId = battle?.attackerId === seat.id ? battle.defenderId : battle?.defenderId === seat.id ? battle.attackerId : null;
  const killer = killerId ? unitById(state, killerId) : null;
  if (killer && killer.id !== seat.id) grantReap(state, killer);
  checkWin(state);
}

function checkWin(state) {
  if (state.winner) return;
  const result = evaluateGoal(state);
  if (!result) return;
  state.winner = result.winner;
  state.phase = "over";
  log(state, result.text);
}

function takeMod(seat) {
  const mod = Number(seat?.rollMod) || 0;
  if (seat) seat.rollMod = 0;
  return mod;
}

export function resolveWisdom() {
  return { ok: false, reason: "預兆已經取消。故事在開局啟動。" };
}

function openMark(state, realm) {
  const start = state.cells.find((cell) => cell.role === "start" && cell.realm === realm);
  if (!start) return { realm, x: 0, y: 0 };
  for (const dir of exitsAt(start.shape, start.rotation || 0)) {
    if (!sealAllows(start, dir, null)) continue;
    const [dx, dy] = STEP[dir];
    const x = start.x + dx;
    const y = start.y + dy;
    if (!findAt(state, x, y)) return { realm, x, y };
  }
  return { realm, x: start.x, y: start.y };
}

function spotOf(cell) {
  return { realm: cell.realm, x: cell.x, y: cell.y };
}

function activateStory(state) {
  if (state.storyActive || state.winner) return;
  const story = storyById(state.storyId) || STORIES.odyssey;
  state.storyActive = true;
  const anchors = state.mapAnchors || {};
  const heaven = state.cells.find((cell) => cell.role === "start" && cell.realm === "heaven");
  const mortal = state.cells.find((cell) => cell.role === "start" && cell.realm === "mortal");
  state.goal = createGoal(story.id, {
    mark: anchors.mark || openMark(state, "mortal"),
    heavenMark: anchors.heavenMark || openMark(state, "heaven"),
    heavenStart: anchors.heavenStart || (heaven ? spotOf(heaven) : { realm: "heaven", x: 0, y: 0 }),
    mortalStart: anchors.mortalStart || (mortal ? spotOf(mortal) : { realm: "mortal", x: 1, y: 0 }),
  }, state.seats);
  if (anchors.beacon) state.goal.beacon = { ...anchors.beacon };
  if (anchors.strait) state.goal.strait = { ...anchors.strait };
  log(state, story.openedLog);
  log(state, story.text);
  if (story.choices.length > 0) {
    state.pendingStory = story.id;
    state.phase = "story";
  } else {
    state.pendingStory = null;
    state.phase = "act";
  }
  for (const note of spawnLesserDemons(state)) log(state, note);
  checkWin(state);
}

function unitById(state, id) {
  return state.seats.find((seat) => seat.id === id)
    || (state.foes || []).find((foe) => foe.id === id)
    || null;
}

export function applyStory(state, choiceId) {
  const story = storyById(state.pendingStory);
  if (state.phase !== "story" || !story) return { ok: false, reason: "現在沒有待選的故事。" };
  const choice = story.choices.find((item) => item.id === choiceId);
  if (!choice) return { ok: false, reason: "沒有這個選擇。" };
  state.goal.choice = choiceId;
  state.storiesResolved[story.id] = choiceId;
  state.pendingStory = null;
  state.phase = state.winner ? "over" : "act";
  log(state, `${story.title}：${choice.label}。`);
  checkWin(state);
  return { ok: true, choiceId };
}

export function continueHaunt() {
  return { ok: false, reason: "作祟已經取消。" };
}

export function publicTraitor(state, seat) {
  if (!state.storyActive) return null;
  if (state.hiddenRoles && !state.winner && state.phase !== "over") {
    return seat?.revealedTraitor ? true : null;
  }
  return Boolean(seat?.traitor);
}

export function revealTraitor(state, seatId = currentSeat(state)?.id) {
  if (!state || state.winner || state.phase === "over") return { ok: false, reason: "這局已經結束。" };
  const seat = state.seats.find((item) => item.id === seatId);
  if (!seat || seat.defeated) return { ok: false, reason: "找不到該席角色。" };
  if (!seat.traitor) return { ok: false, reason: "好人不能跳反。" };
  if (seat.revealedTraitor) return { ok: false, reason: "這位已經公開叛徒身分。" };
  seat.revealedTraitor = true;
  const brokeOut = Boolean(seat.exiled);
  seat.exiled = false;
  seat.speed = (seat.speed || 0) + 1;
  refreshControlledDemons(state, seat);
  log(state, brokeOut
    ? `${seat.name}撕破偽裝、衝破放逐並公開叛徒身分！獲得額外 1 步，小惡魔開始聽候差遣。`
    : `${seat.name}撕破偽裝，公開叛徒身分！獲得額外 1 步，小惡魔開始聽候差遣。`);
  return { ok: true, type: "reveal-traitor", seatId: seat.id, brokeOut };
}

function applyAxisChange(state, seat, axis, delta) {
  if (!axis || !delta) return "";
  const changed = adjustAxis(state, seat, axis, delta);
  if (!changed.ok) return "";
  return `${AXIS_LABEL[axis]} ${delta > 0 ? "+" : ""}${delta}`;
}

export function playCard(state, cardId, rng = Math.random) {
  const seat = currentSeat(state);
  if (!seat || state.winner) return { ok: false, reason: "這局已經結束。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.trial || state.council) return { ok: false, reason: "先完成眼前的試煉或公審。" };
  if (state.pendingPlace) return { ok: false, reason: "先確認或取消手上呢塊板。" };
  if (state.roll?.endsTurn) return { ok: false, reason: "先看完打出的牌。" };
  if (state.phase !== "act" && state.phase !== "omen" && !state.pendingHarm && !state.battle) {
    return { ok: false, reason: "而家不能出牌。" };
  }
  const card = TABLE_CARDS[cardId];
  const hand = seat.hand || [];
  if (!card || !hand.includes(cardId)) return { ok: false, reason: "手牌裡沒有這張牌。" };
  if (card.clearRoadblock && !state.cells.some((cell) => cell.roadblock)) {
    return { ok: false, reason: "沒有路障。" };
  }
  if (card.tactical) {
    const resolved = resolveTacticalCard(state, seat, card, {
      drawCard: (s, who) => drawToHand(s, who, rng),
      adjustAxis,
      checkWin,
    });
    if (!resolved.ok) return resolved;
    const idx = hand.indexOf(cardId);
    if (idx >= 0) hand.splice(idx, 1);
    state.discard.push(cardId);
    state.lastCard = cardId;
    state.lastCardSeatId = seat.id;
    state.lastCardHidden = false;
    checkWin(state);
    return resolved;
  }
  const index = hand.indexOf(cardId);
  hand.splice(index, 1);
  state.discard.push(cardId);
  state.lastCard = cardId;
  state.lastCardSeatId = seat.id;
  state.lastCardHidden = false;
  const notes = [];
  if (curseOpensRoad(cardId)) {
    if (!seat.curses) seat.curses = [];
    seat.curses.push(cardId);
    const roadAlready = seat.passage?.includes(CURSE_ROAD);
    grantPassage(seat, CURSE_ROAD);
    if (!roadAlready) notes.push("咒封開了");
  }
  if (card.clearRoadblock) {
    const cell = state.cells.find((item) => item.roadblock);
    cell.roadblock = false;
    notes.push(`清除了路障`);
    for (const note of spawnLesserDemons(state)) notes.push(note);
  }
  if (card.rollMod) {
    seat.rollMod = (seat.rollMod || 0) + card.rollMod;
    notes.push(`下一次擲骰總點 ${card.rollMod > 0 ? "+" : ""}${card.rollMod}`);
  }
  if (card.contestAxis) {
    seat.contestAxis = card.contestAxis;
    notes.push(`下一場比拼用${AXIS_LABEL[card.contestAxis]}`);
  }
  if (card.dice > 0) {
    const faces = presentRoll(rng, card.dice);
    const total = contestTotal(faces) + takeMod(seat);
    const branch = total % 2 === 0 ? card.even : card.odd;
    const changed = branch ? applyAxisChange(state, seat, branch.axis, branch.delta) : "";
    notes.push(`骰面 ${faces.join("、")}，總點 ${total}${changed ? `，${changed}` : ""}`);
    showRoll(state, seat, {
      title: card.typeLabel,
      name: card.name,
      summary: card.text,
      dice: faces.length,
      faces,
      total,
      effect: notes.join("，"),
    });
  } else if (card.axis) {
    const changed = applyAxisChange(state, seat, card.axis, card.delta);
    if (changed) notes.push(changed);
  }
  log(state, `${seat.name}打出${card.name}。${notes.join("，") || card.text}`);
  checkWin(state);
  return { ok: true, cardId };
}

export function giveItem(state, seat, cardId) {
  const card = TABLE_CARDS[cardId];
  if (!card) return { ok: false, reason: "沒有這張牌。" };
  if (!seat.hand) seat.hand = [];
  seat.hand.push(cardId);
  return { ok: true, hand: seat.hand.length };
}

export function resolveGear() {
  return { ok: false, reason: "沒有裝備欄上限。" };
}

export function invokeGear(state, kind) {
  const seat = currentSeat(state);
  if (!seat || state.winner) return { ok: false, reason: "這局已經結束。" };
  const wanted = kind === "curse" ? "curse" : "item";
  const cardId = [...(seat.hand || [])].reverse().find((id) => TABLE_CARDS[id]?.kind === wanted);
  if (!cardId) return { ok: false, reason: wanted === "curse" ? "手牌沒有詛咒。" : "手牌沒有道具。" };
  return playCard(state, cardId);
}

function sameCell(seat, other) {
  return seat.realm === other.realm && seat.x === other.x && seat.y === other.y;
}

export function legalMoves(state, seat = currentSeat(state)) {
  if (!seat || seat.defeated || state.winner || state.pendingPlace || state.pendingHarm) return [];
  if (state.phase === "story" || state.phase === "omen" || state.phase === "over" || state.phase === "roll") return [];
  if (state.haunt?.pause || state.pendingStory || state.surrender?.open || state.trial || state.council) return [];
  if (state.roll?.status === "armed" || state.roll?.status === "rolling") return [];
  const moves = [];
  if (state.hiddenRoles && seat.traitor && !seat.revealedTraitor) {
    moves.push({ type: "reveal-traitor" });
  }
  if (state.hiddenRoles && !seat.exiled && !seat.councilCalled) {
    for (const other of state.seats) {
      if (other.defeated || other.exiled || other.id === seat.id) continue;
      moves.push({ type: "call-council", targetId: other.id });
    }
  }
  if (!seat.gorgon && !seat.revealedThisTurn && state.storyActive) {
    for (const other of state.seats) {
      if (other.defeated || other.id === seat.id) continue;
      if (!state.hiddenRoles && other.traitor === seat.traitor) continue;
      if (seat.truceTarget === other.id) continue;
      if (sameCell(seat, other)) moves.push({ type: "attack", targetId: other.id });
    }
    for (const foe of state.foes || []) {
      if (foe.defeated || foe.hp <= 0) continue;
      if ((!state.hiddenRoles || seat.revealedTraitor) && foe.traitor === seat.traitor) continue;
      if (sameCell(seat, foe)) moves.push({ type: "attack-foe", foeId: foe.id });
    }
    const maxBossStrikes = seat.heroId === "heracles" && !seat.silenced ? 2 : 1;
    if (state.boss && !state.boss.defeated && sameCell(seat, state.boss) && (seat.attacksThisTurn || 0) < maxBossStrikes) {
      moves.push({ type: "attack-boss", bossId: state.boss.id });
    }
  }
  if (!seat.gorgon) moves.push(...demonOrders(state, seat));
  if (!seat.silenced && seat.heroId === "poseidon" && !seat.tideUsed && state.cells.some((cell) => cell.roadblock)) {
    const cell = state.cells.find((item) => item.roadblock);
    moves.push({ type: "tide", realm: cell.realm, x: cell.x, y: cell.y });
  }
  if (!seat.silenced && seat.heroId === "athena" && !seat.gorgonUsed && state.storyActive) {
    for (const other of state.seats) {
      if (other.defeated || other.id === seat.id) continue;
      if (!state.hiddenRoles && other.traitor === seat.traitor) continue;
      if (sameCell(seat, other)) moves.push({ type: "gorgon", targetId: other.id });
    }
  }
  if (!seat.exiled) moves.push(...goalMoves(state, seat));
  moves.push(...passiveMoves(state, seat));
  const here = findCell(state, seat.realm, seat.x, seat.y);
  if (here?.chest) moves.push({ type: "open-chest", realm: here.realm, x: here.x, y: here.y });
  if (seat.gorgon || seat.speed <= 0) return moves;
  if (!here) return moves;
  for (const dir of exitsAt(here.shape, here.rotation || 0)) {
    if (!sealAllows(here, dir, seat)) continue;
    const [dx, dy] = STEP[dir];
    const x = here.x + dx;
    const y = here.y + dy;
    const next = findAt(state, x, y);
    if (!next) continue;
    if (next.terrain === "sea" || next.roadblock || veiled(state, next.realm, next.x, next.y)) continue;
    if (pathsConnect(here, next, seat)) moves.push({ type: "move", realm: next.realm, x: next.x, y: next.y });
  }
  if (!here.roadblock && here.role === "gate" && here.revealed && (seat.gateCrosses || 0) < 1) {
    const other = linkedGate(state, here);
    if (other?.revealed && other.terrain !== "sea" && !other.roadblock) {
      moves.push({ type: "cross", realm: other.realm, x: other.x, y: other.y });
    }
  }
  moves.push(...breachMoves(state, seat, here));
  return moves;
}

function linkedGate(state, cell) {
  if (!cell?.gateId) return null;
  return state.cells.find((other) => other.gateId === cell.gateId && other !== cell) || null;
}

function autoAssign(state) {
  let guard = 40;
  while (state.pendingHarm && state.pendingHarm.left > 0 && guard-- > 0) {
    const seat = unitById(state, state.pendingHarm.seatId);
    if (!seat || seat.defeated) break;
    const safe = AXIS_KEYS.filter((key) => seat.axes[key] > 1).sort((a, b) => seat.axes[b] - seat.axes[a]);
    const key = safe[0] || AXIS_KEYS.slice().sort((a, b) => seat.axes[b] - seat.axes[a])[0];
    assignHarm(state, key);
  }
}

export function assignHarm(state, axis) {
  const harm = state.pendingHarm;
  if (!harm || harm.left <= 0) return { ok: false, reason: "沒有待分配的傷害。" };
  if (!AXIS_LABEL[axis]) return { ok: false, reason: "沒有這項屬性。" };
  const seat = unitById(state, harm.seatId);
  if (!seat) return { ok: false, reason: "找不到敗方。" };
  adjustAxis(state, seat, axis, -1);
  if (!state.pendingHarm) return { ok: true, left: 0 };
  state.pendingHarm.left -= 1;
  log(state, `${seat.name}把 1 點分到${AXIS_LABEL[axis]}。`);
  if (seat.defeated || state.pendingHarm.left <= 0) concludeCombat(state);
  return { ok: true, left: state.pendingHarm?.left || 0 };
}

function concludeCombat(state) {
  const battle = state.battle;
  state.pendingHarm = null;
  checkWin(state);
  if (state.winner) {
    state.phase = "over";
    return;
  }
  const attacker = unitById(state, battle?.attackerId);
  const defender = unitById(state, battle?.defenderId);
  if (!attacker?.silenced && attacker?.heroId === "heracles" && !attacker.laborsUsed && attacker.attacksThisTurn === 1 && defender && !defender.defeated) {
    attacker.laborsUsed = true;
    log(state, `${attacker.name}的十二試煉：這一擊沒有擊倒，可以再攻一次。`);
    if (state.battle) state.battle.followup = true;
    return;
  }
  if (grantKillStep(attacker, defender)) {
    log(state, `${attacker.name}的再踏：擊倒之後，還可以再走一步。`);
    if (state.battle) state.battle.followup = false;
    return;
  }
  if (state.battle) state.battle.followup = false;
  endTurn(state);
}

function beginContest(state, attacker, defender, axis, rng) {
  const attackAxis = sideAxis(attacker, axis);
  const defendAxis = sideAxis(defender, axis);
  const attackRoll = presentRoll(rng, sideDice(attacker, axis));
  const defendRoll = presentRoll(rng, sideDice(defender, axis));
  attacker.contestsThisTurn = (attacker.contestsThisTurn || 0) + 1;
  defender.contestsThisTurn = (defender.contestsThisTurn || 0) + 1;
  const attackTotal = contestTotal(attackRoll) + takeMod(attacker);
  const defendTotal = contestTotal(defendRoll) + takeMod(defender);
  attacker.attacksThisTurn = (attacker.attacksThisTurn || 0) + 1;
  let winner = null;
  let loser = null;
  let margin = 0;
  if (attackTotal !== defendTotal) {
    winner = attackTotal > defendTotal ? attacker : defender;
    loser = winner === attacker ? defender : attacker;
    margin = Math.abs(attackTotal - defendTotal);
  } else {
    winner = tieWinner(attacker, defender);
    if (winner) {
      loser = winner === attacker ? defender : attacker;
      margin = 1;
      log(state, `${winner.name}的破平把平手視作勝出。`);
    }
  }
  if (winner && loser) {
    const shown = winner === attacker ? attackAxis : defendAxis;
    if (!winner.silenced && winner.heroId === "hades" && winner.realm === "hell") margin += 1;
    if (!winner.silenced && winner.heroId === "perseus" && !winner.reflectUsed) {
      margin += 1;
      winner.reflectUsed = true;
      log(state, `${winner.name}的美杜莎之盾反傷 1 點。`);
    }
    if (!winner.silenced && winner.heroId === "zeus" && !winner.thunderUsed) {
      loser.speed = 0;
      loser.zeroSteps = true;
      winner.thunderUsed = true;
      log(state, `${winner.name}的雷霆讓${loser.name}本回合剩餘步數歸零。`);
    }
    const bonus = extraMargin(state, winner, shown);
    if (bonus) margin += bonus;
    grantCommand(state, winner);
    noteLoss(loser);
    const cover = redirectLoser(state, loser);
    if (cover) {
      cover.onceUsed = true;
      log(state, `${cover.name}的替傷替${loser.name}承受差額。`);
      loser = cover;
    }
    axis = shown;
  }
  state.battle = {
    attackerId: attacker.id,
    defenderId: defender.id,
    attackerName: attacker.name,
    defenderName: defender.name,
    axis,
    axisLabel: AXIS_LABEL[axis],
    attackerFaces: attackRoll,
    defenderFaces: defendRoll,
    attackerTotal: attackTotal,
    defenderTotal: defendTotal,
    faces: attackRoll,
    total: attackTotal,
    oppose: defendTotal,
    margin,
    loserId: loser?.id || null,
    hit: Boolean(winner && winner.id === attacker.id),
    followup: false,
  };
  log(state, `${attacker.name}與${defender.name}以${AXIS_LABEL[axis]}比拼。${attackTotal} 對 ${defendTotal}。`);
  if (!loser || margin <= 0) {
    log(state, "比拼沒有差額。");
    concludeCombat(state);
    return { ok: true, type: "attack", margin: 0 };
  }
  log(state, `${loser.name}要分配 ${margin} 點到五維。`);
  state.pendingHarm = { seatId: loser.id, left: margin };
  if (wantsBulwark(loser)) {
    loser.turnUsed = true;
    log(state, `${loser.name}的扛盾把差額改由護體結算。`);
    while (state.pendingHarm?.left > 0 && !loser.defeated) assignHarm(state, "guard");
    return { ok: true, type: "attack", margin, pending: Boolean(state.pendingHarm) };
  }
  if (loser.control !== "human") autoAssign(state);
  return { ok: true, type: "attack", margin, pending: Boolean(state.pendingHarm) };
}

export function dismissBattle(state) {
  if (!state) return { ok: false, reason: "未有對局。" };
  if (state.pendingHarm) return { ok: false, reason: "先把差額分到五維。" };
  state.battle = null;
  return { ok: true };
}

export function requestSurrender(state) {
  if (!state || state.winner || state.phase === "over") return { ok: false, reason: "這局已經結束。" };
  if (state.surrender?.open) return { ok: false, reason: "投降表決還在進行。" };
  const votes = {};
  for (const seat of state.seats) {
    if (seat.defeated || seat.control === "human") votes[seat.id] = true;
    else votes[seat.id] = Boolean(state.storyActive);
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

function rememberTravel(seat, realm, x, y) {
  seat.travel = {
    dx: seat.realm === realm ? seat.x - x : 0,
    dy: seat.realm === realm ? seat.y - y : 0,
    cross: seat.realm !== realm,
  };
}

function relocate(state, seat, realm, x, y) {
  rememberTravel(seat, realm, x, y);
  seat.realm = realm;
  seat.x = x;
  seat.y = y;
  onSeatMoved(state, seat);
  checkWin(state);
}

export function perform(state, action, rng = Math.random) {
  const seat = currentSeat(state);
  if (!seat || state.winner) return { ok: false, reason: "這局已經結束。" };
  if (seat.defeated) return { ok: false, reason: "這一位已經倒下。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.trial || state.council) return { ok: false, reason: "先完成眼前的試煉或公審。" };
  if (state.phase === "omen" || state.roll?.status === "armed") return { ok: false, reason: "先擲骰。" };
  if (state.pendingHarm) return { ok: false, reason: "先把差額分到五維。" };
  if (state.phase !== "act") return { ok: false, reason: "而家不能行動。" };
  if (action.type === "end") return endTurn(state);

  const allowed = legalMoves(state, seat).find((move) => {
    if (action.type === "reveal-traitor") return move.type === "reveal-traitor";
    if (action.type === "call-council") return move.type === "call-council" && move.targetId === action.targetId;
    if (action.type === "attack") return move.type === "attack" && move.targetId === action.targetId;
    if (action.type === "attack-foe") return move.type === "attack-foe" && move.foeId === action.foeId;
    if (action.type === "attack-boss") return move.type === "attack-boss";
    if (action.type === "demon-attack") return move.type === "demon-attack" && move.demonId === action.demonId && move.targetId === action.targetId;
    if (action.type === "demon-move") return move.type === "demon-move" && move.demonId === action.demonId && move.realm === action.realm && move.x === action.x && move.y === action.y;
    if (action.type === "gorgon") return move.type === "gorgon" && move.targetId === action.targetId;
    if (action.type === "tide") return move.type === "tide";
    if (action.type === "open-chest") return move.type === "open-chest";
    if (SKILL_MOVES.has(action.type)) {
      if (move.type !== action.type) return false;
      if (move.targetId && action.targetId && move.targetId !== action.targetId) return false;
      if (move.realm != null && action.realm != null && (move.realm !== action.realm || move.x !== Number(action.x) || move.y !== Number(action.y))) return false;
      return true;
    }
    if (move.type === "ignite" || move.type === "defeat-monster" || move.type === "take-fleece" || move.type === "return-fleece" || move.type === "seal-titan") {
      return move.type === action.type;
    }
    return move.type === action.type && move.realm === action.realm && move.x === action.x && move.y === action.y;
  });
  if (!allowed) return { ok: false, reason: "現在不能這樣走。" };

  if (allowed.type === "reveal-traitor") return revealTraitor(state, seat.id);
  if (allowed.type === "call-council") return callCouncil(state, seat.id, allowed.targetId);

  if (allowed.type === "attack-boss") {
    const axis = action.axis || seat.contestAxis || "might";
    seat.contestAxis = null;
    const faces = presentRoll(rng, Math.max(1, sideDice(seat, axis)));
    const total = contestTotal(faces) + takeMod(seat);
    const damage = Math.max(1, Math.ceil(total / 4)) + (seat.warCry || 0);
    const breakPower = 1 + (seat.warCryBreak || 0);
    seat.warCry = 0;
    seat.warCryBreak = 0;
    seat.attacksThisTurn = (seat.attacksThisTurn || 0) + 1;
    const hit = damageBoss(state, damage, { breakPower, source: seat });
    if (hit.reflected > 0) {
      applyShieldAndDamage(state, seat, hit.reflected, {
        sourceName: `${state.boss?.name || "首領"}反傷`,
        boss: state.boss,
        adjustAxisFn: adjustAxis,
      });
    }
    checkWin(state);
    return { ok: true, type: "attack-boss", faces, total, ...hit };
  }

  if (allowed.type === "attack") {
    const target = state.seats.find((item) => item.id === allowed.targetId);
    const axis = action.axis || seat.contestAxis || "might";
    seat.contestAxis = null;
    return beginContest(state, seat, target, axis, rng);
  }
  if (allowed.type === "attack-foe") {
    const target = unitById(state, allowed.foeId);
    const axis = action.axis || seat.contestAxis || "might";
    seat.contestAxis = null;
    return beginContest(state, seat, target, axis, rng);
  }
  if (allowed.type === "demon-attack") {
    const demon = unitById(state, allowed.demonId);
    const target = unitById(state, allowed.targetId);
    return beginContest(state, demon, target, "might", rng);
  }
  if (allowed.type === "demon-move") {
    const demon = unitById(state, allowed.demonId);
    demon.speed -= 1;
    demon.realm = allowed.realm;
    demon.x = allowed.x;
    demon.y = allowed.y;
    log(state, `${seat.name}令${demon.name}走到鄰格。剩餘 ${demon.speed} 步。`);
    return { ok: true, type: "demon-move" };
  }
  if (allowed.type === "gorgon") {
    const target = state.seats.find((item) => item.id === allowed.targetId);
    seat.gorgonUsed = true;
    target.gorgonPending = true;
    target.speed = 0;
    log(state, `${seat.name}的戈耳工盯上${target.name}。對方本回合不能移動，也不能發起對戰。`);
    return { ok: true, type: "gorgon" };
  }
  if (allowed.type === "tide") {
    const cell = state.cells.find((item) => item.roadblock && (!action.x && action.x !== 0 ? true : item.x === action.x && item.y === action.y && item.realm === action.realm))
      || state.cells.find((item) => item.roadblock);
    if (!cell) return { ok: false, reason: "沒有路障。" };
    cell.roadblock = false;
    seat.tideUsed = true;
    log(state, `${seat.name}的潮湧清掉了一個路障。`);
    for (const note of spawnLesserDemons(state)) log(state, note);
    return { ok: true, type: "tide" };
  }
  if (SKILL_MOVES.has(allowed.type)) {
    const done = applyPassiveAction(state, seat, { ...allowed, ...action, type: allowed.type });
    if (!done.ok) return done;
    if (done.speedCost) seat.speed = Math.max(0, seat.speed - done.speedCost);
    if (done.also) {
      const other = state.seats.find((item) => item.id === done.also.id);
      if (other) relocate(state, other, done.also.realm, done.also.x, done.also.y);
    }
    if (done.relocate) {
      const who = state.seats.find((item) => item.id === (done.whoId || seat.id)) || seat;
      relocate(state, who, done.relocate.realm, done.relocate.x, done.relocate.y);
    }
    if (done.type === "open-way") {
      for (const note of spawnLesserDemons(state)) log(state, note);
    }
    return done;
  }
  if (goalMoves(state, seat).some((move) => move.type === allowed.type)) {
    const done = applyGoalMove(state, seat, allowed);
    if (!done.ok) return done;
    const names = {
      ignite: `${seat.name}點燃了指定烽火。`,
      "defeat-monster": `${seat.name}擊倒了指定的怪物。`,
      "take-fleece": `${seat.name}取得金羊毛。`,
      "return-fleece": `${seat.name}把羊毛奪回原位。`,
      "seal-titan": `${seat.name}封印了泰坦格。`,
    };
    log(state, names[done.type] || `${seat.name}完成了故事行動。`);
    checkWin(state);
    return done;
  }

  if (allowed.type === "open-chest") return openChest(state, seat, rng);
  if (allowed.type === "develop") return { ok: false, reason: "不再揭開板塊。牌從寶箱抽。" };
  const cell = findCell(state, allowed.realm, allowed.x, allowed.y);
  seat.speed -= 1;
  if (allowed.type === "cross") seat.gateCrosses = (seat.gateCrosses || 0) + 1;
  relocate(state, seat, cell.realm, cell.x, cell.y);
  log(state, allowed.type === "cross"
    ? `${seat.name}穿過門，進入${REALM_META[cell.realm].name}。`
    : `${seat.name}沿已開的路走了一步。剩餘 ${seat.speed} 步。`);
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
    if (cell.realm !== realm || !cell.revealed || cell.terrain === "sea" || cell.roadblock || !cell.shape) continue;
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

export function beginPlace() {
  return { ok: false, reason: "不再揭開板塊。牌從寶箱抽。" };
}

export function rotatePlace() {
  return { ok: false, reason: "不再揭開板塊。" };
}

export function cancelPlace() {
  return { ok: false, reason: "不再揭開板塊。" };
}

export function placementConnects(state) {
  const pending = state.pendingPlace;
  if (!pending) return false;
  return entryFits(state, pending.rotation);
}

export function confirmPlace() {
  return { ok: false, reason: "不再揭開板塊。牌從寶箱抽。" };
}

function openChest(state, seat, rng) {
  const cell = findCell(state, seat.realm, seat.x, seat.y);
  if (!cell?.chest) return { ok: false, reason: "這一格沒有寶箱。" };
  if (state.deck.length === 0 && state.discard.length === 0) {
    return { ok: false, reason: "牌堆已經空了。" };
  }
  cell.chest = false;
  const cardId = drawToHand(state, seat, rng);
  const card = cardId ? TABLE_CARDS[cardId] : null;
  if (!card) {
    cell.chest = true;
    return { ok: false, reason: "牌堆已經空了。" };
  }
  state.lastCardHidden = Boolean(state.hiddenRoles);
  log(state, state.hiddenRoles
    ? `${seat.name}打開寶箱，暗中收起一張牌。`
    : `${seat.name}打開寶箱，抽到${card.typeLabel}「${card.name}」。`);
  return { ok: true, type: "open-chest", cardId, ended: false, stopped: false };
}

/**
 * Action a cell step should run. Cross, then develop, stay ahead of whatever
 * was listed first. Demon orders are listed before walks, so the first match
 * on a shared cell is often a minion command. A character step wins that tie.
 * A minion order still runs when it is the only action on the cell.
 */
export function chooseStepAction(matches, realm, x, y) {
  const list = matches || [];
  const cross = list.find((item) => item.type === "cross");
  if (cross) return cross;
  const develop = list.find((item) => item.type === "develop");
  if (develop) return develop;
  const first = list[0];
  const walk = list.find((item) => item.type === "move" || item.type === "breach");
  if (walk && (first?.type === "demon-move" || first?.type === "demon-attack")) return walk;
  return first || { type: "move", realm, x, y };
}

export function step(state, realm, x, y, rng = Math.random) {
  const matches = legalMoves(state).filter((move) => move.realm === realm && move.x === x && move.y === y);
  const move = chooseStepAction(matches, realm, x, y);
  if (move.type === "develop") return beginPlace(state, realm, x, y);
  return perform(state, move, rng);
}

export function attackSeat(state, targetId, axis, rng = Math.random) {
  return perform(state, { type: "attack", targetId, axis }, rng);
}

export function settleScore(state) {
  checkWin(state);
  return state.winner;
}

function beginSeatTurn(state, index) {
  const seat = state.seats[index];
  if (state.tacticalCombat && index === 0 && state.turn >= 1 && state.boss && !state.boss.defeated && !state.winner) {
    executeBossIntent(state, (s, victim, dmg, meta) => applyShieldAndDamage(s, victim, dmg, {
      ...meta,
      adjustAxisFn: adjustAxis,
    }));
    checkWin(state);
    if (state.winner) return;
  }
  state.active = index;
  state.phase = "act";
  state.dice = null;
  seat.laborsUsed = false;
  seat.reflectUsed = false;
  seat.thunderUsed = false;
  seat.attacksThisTurn = 0;
  seat.contestsThisTurn = 0;
  seat.turnUsed = false;
  seat.revealedThisTurn = false;
  seat.contestAxis = null;
  seat.gateCrosses = 0;
  seat.councilCalled = false;
  seat.shield = 0;
  seat.reflect = 0;
  seat.warCry = 0;
  seat.warCryBreak = 0;
  if (seat.gorgonPending) {
    seat.gorgon = true;
    seat.gorgonPending = false;
  } else {
    seat.gorgon = false;
  }
  let held = false;
  if (seat.zeroSteps || seat.gorgon) {
    seat.speed = 0;
    seat.zeroSteps = false;
    held = true;
  } else {
    seat.speed = Math.max(0, seat.axes.speed || 0);
  }
  if (seat.sleepMove) {
    seat.speed = 0;
    seat.sleepMove = false;
    held = true;
    log(state, `${seat.name}還在眠中，這一步沒有走出去。`);
  } else if (!held) {
    grantStride(seat);
  }
  if (seat.exiled && seat.speed > 0) {
    seat.speed = Math.max(1, Math.floor(seat.speed / 2));
  }
  state.turn += 1;
  refreshControlledDemons(state, seat);
  if (state.tacticalCombat && !seat.defeated && !state.winner) {
    drawToHand(state, seat, state.rng || Math.random);
    planDemonIntents(state);
  }
  const chest = spawnTurnChest(state, state.rng || Math.random);
  if (chest) log(state, `寶箱出現在${REALM_META[chest.realm].name}。`);
  log(state, `輪到${seat.name}。步數 ${seat.speed}${seat.exiled ? "（放逐中）" : ""}。`);
  if (state.hiddenRoles && index === 0 && state.turn > 1 && !state.trial && !state.council && !state.winner) {
    startTrial(state, {}, state.rng || Math.random);
  }
}

export function endTurn(state) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "這局已經結束。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.trial || state.council) return { ok: false, reason: "先完成眼前的試煉或公審。" };
  if (state.roll?.status === "armed") return { ok: false, reason: "先擲骰。" };
  if (state.pendingHarm) return { ok: false, reason: "先把差額分到五維。" };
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
  if (state.surrender?.open) return { ok: false, reason: "先看完投降表決。" };
  finishSeatEffects(state, currentSeat(state));
  const count = state.seats.length;
  for (let hop = 1; hop <= count; hop += 1) {
    const index = (state.active + hop) % count;
    if (!state.seats[index].defeated) {
      if (state.roll?.status === "settled") state.roll = null;
      beginSeatTurn(state, index);
      return { ok: true };
    }
  }
  state.phase = "over";
  return { ok: false, reason: "沒有人還站著。" };
}

function drainHarm(state) {
  let guard = 8;
  while (state.pendingHarm && guard-- > 0) {
    const loser = state.seats.find((seat) => seat.id === state.pendingHarm.seatId)
      || state.foes?.find((foe) => foe.id === state.pendingHarm.seatId);
    if (!loser?.axes) {
      state.pendingHarm = null;
      break;
    }
    const keys = ["might", "guard", "speed", "spirit", "mind"];
    const key = keys.filter((item) => (loser.axes[item] || 0) > 1).sort((a, b) => loser.axes[b] - loser.axes[a])[0] || "guard";
    const result = assignHarm(state, key);
    if (!result?.ok) break;
  }
}

/**
 * Turn timer. Drop a half-placed tile or an armed roll, then hand the seat
 * to the next player. A failed handoff must not look like a fresh turn.
 */
export function concedeTurn(state) {
  if (!state || state.winner || state.phase === "over") return { ok: false, reason: "這局已經結束。" };
  if (state.phase === "story" || state.pendingStory || state.haunt?.pause || state.surrender?.open || state.trial || state.council) {
    return { ok: false, reason: "先看完眼前這一幕。" };
  }
  if (state.pendingPlace) state.pendingPlace = null;
  if (state.battle && !state.pendingHarm) state.battle = null;
  if (state.roll?.status === "rolling") return { ok: false, reason: "骰子還在轉。" };
  if (state.roll?.kind === "wisdom") state.roll = null;
  if (state.roll?.status === "armed") {
    state.roll = null;
    if (state.phase === "omen" || state.phase === "roll") state.phase = "act";
  }
  if (state.roll?.status === "settled") state.roll = null;
  const beforeTurn = state.turn;
  const beforeId = state.seats[state.active]?.id;
  drainHarm(state);
  if (state.winner || state.phase === "over") return { ok: true, turn: state.turn };
  if (state.turn !== beforeTurn || state.seats[state.active]?.id !== beforeId) {
    return { ok: true, turn: state.turn };
  }
  const result = endTurn(state);
  if (!result?.ok) return result;
  if (state.turn === beforeTurn && state.seats[state.active]?.id === beforeId) {
    return { ok: false, reason: "回合沒有交出。" };
  }
  return { ok: true, turn: state.turn };
}

export function commandLesserDemon(state, demonId, order = {}, rng = Math.random) {
  const ready = prepareDemonCommand(state, demonId, order);
  if (!ready.ok) return ready;
  return perform(state, ready.order, rng);
}

export function createTable(options = {}) {
  const seatsIn = options.seats || [];
  const heroIds = seatsIn.map((seat) => seat.heroId);
  if (seatsIn.length !== SEAT_COUNT || new Set(heroIds).size !== SEAT_COUNT || heroIds.some((id) => !heroById(id))) {
    throw new Error("需要 6 位，且英雄不可重複。");
  }
  const rng = options.rng || Math.random;
  const story = storyById(options.story || options.storyId || "odyssey") || STORIES.odyssey;
  const laid = layStoryMap(story.id);
  const cells = laid.cells;
  const supply = { heaven: [], mortal: [], hell: [] };
  const spots = scatterOpeningSpots(cells, seatsIn.length, rng);
  const seats = seatsIn.map((seat, index) => {
    const hero = heroById(seat.heroId);
    const spot = spots[index] || { realm: hero.realm, x: 0, y: 0 };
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
      realm: spot.realm,
      x: spot.x,
      y: spot.y,
      color: SEAT_COLORS[index % SEAT_COLORS.length],
      speed: 0,
      hand: [],
      items: [],
      passage: [],
      traitor: false,
      revealedTraitor: false,
      exiled: false,
      councilCalled: false,
      defeated: false,
      axes: { ...hero.axes },
      baseAxes: { ...hero.axes },
      rollMod: 0,
      tideUsed: false,
      gorgonUsed: false,
      laborsUsed: false,
      reflectUsed: false,
      thunderUsed: false,
      attacksThisTurn: 0,
      contestsThisTurn: 0,
      onceUsed: false,
      turnUsed: false,
      silenced: false,
      silenceArmed: false,
      grudge: false,
      truceTarget: null,
      sleepMove: false,
      revealedThisTurn: false,
      gorgon: false,
      zeroSteps: false,
      shield: 0,
      reflect: 0,
      warCry: 0,
      warCryBreak: 0,
    };
  });
  const hiddenRoles = Boolean(options.hiddenRoles);
  const tacticalCombat = Boolean(options.tacticalCombat);
  if (Array.isArray(options.traitorIds)) {
    for (const seat of seats) seat.traitor = options.traitorIds.includes(seat.id);
  } else {
    const order = shuffle(seats.map((_, index) => index), rng);
    for (const index of order.slice(0, story.traitor)) seats[index].traitor = true;
  }
  for (const seat of seats) {
    seat.revealedTraitor = Boolean(!hiddenRoles && seat.traitor);
  }
  const opener = seats[0];
  opener.speed = Math.max(0, opener.axes.speed || 0);
  grantStride(opener);

  const state = {
    seats,
    cells,
    supply,
    foes: [],
    ...showcaseStandees(),
    active: 0,
    turn: 1,
    phase: "act",
    dice: null,
    mapAnchors: laid.anchors,
    rng,
    hiddenRoles,
    tacticalCombat,
    boss: null,
    storyId: story.id,
    storyActive: false,
    goal: null,
    lesserDemons: lesserDemonPack(story),
    winner: null,
    deck: shuffle(tacticalCombat ? [...TACTICAL_DECK_IDS] : [...DECK_IDS], rng),
    discard: [],
    lastCard: null,
    lastCardSeatId: null,
    lastCardHidden: false,
    lastRoll: null,
    pendingStory: null,
    storiesResolved: {},
    log: [],
    pendingPlace: null,
    pendingHarm: null,
    battle: null,
    trial: null,
    trialCount: 0,
    council: null,
    wisdomPending: false,
    roll: null,
  };
  log(state, hiddenRoles
    ? "六席開局，陣營身分已暗中分派。專用地圖已經攤開，叛徒潛伏其中，每輪將爆發神諭暗牌試煉。"
    : "六席開局。專用地圖已經攤開，角色散落在起始點。路障和封印都在上面。步數等於速度。故事立刻開始。");
  log(state, `這一局的故事是${story.title}。小惡魔「${story.lesserDemon.name}」共 ${story.lesserDemon.count} 隻，五維 ${story.lesserDemon.axes.might}/${story.lesserDemon.axes.guard}/${story.lesserDemon.axes.speed}/${story.lesserDemon.axes.spirit}/${story.lesserDemon.axes.mind}。`);
  activateStory(state);
  if (tacticalCombat) {
    spawnStoryBoss(state);
    for (const seat of seats) {
      for (let i = 0; i < 3; i += 1) {
        const idx = state.deck.findLastIndex((id) => TABLE_CARDS[id]?.kind !== "curse");
        if (idx < 0) break;
        const [cardId] = state.deck.splice(idx, 1);
        seat.hand.push(cardId);
      }
    }
    state.lastCard = null;
    state.lastCardSeatId = null;
  }
  if (!state.winner) {
    const chest = spawnTurnChest(state, rng);
    if (chest) log(state, `寶箱出現在${REALM_META[chest.realm].name}。`);
  }
  log(state, `輪到${opener.name}。步數 ${opener.speed}。`);
  return state;
}

/** Fixed board for review. The story map is already open; two cells keep a glow. */
export function stageBoardReview() {
  const state = createTable({
    seats: [
      { control: "human", heroId: "heracles" },
      { control: "ai", heroId: "perseus" },
      { control: "ai", heroId: "zeus" },
      { control: "ai", heroId: "hades" },
      { control: "ai", heroId: "poseidon" },
      { control: "ai", heroId: "athena" },
    ],
    rng: () => 0,
    story: "odyssey",
  });
  if (state.phase === "story") applyStory(state, "beacon");
  const beacon = state.cells.find((cell) => cell.role === "beacon");
  const blocked = state.cells.find((cell) => cell.roadblock);
  if (beacon) beacon.glow = "item";
  if (blocked) blocked.glow = "curse";
  state.roll = null;
  state.pendingPlace = null;
  state.phase = state.winner ? "over" : "act";
  state.active = 0;
  return state;
}
