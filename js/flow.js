import { HEROES, heroById } from "./heroes.js";
import { emptyDossier, recordMatch } from "./profile.js";
import { RACES, RACE_LIST } from "./races.js";
import { STORIES, STORY_LIST } from "./stories.js";
import { createTable } from "./table.js";

export const SCREEN_ORDER = ["start", "hub", "mode", "select", "match", "play", "settle"];
export const MENU_SCREENS = ["profile", "codex", "dice", "settings", "friends", "mail", "record", "tutorial", "events", "shop"];
export const TURN_SECONDS_DEFAULT = 30;
/** Select-screen lock timer. It confirms the current hero at zero and does not start the match. */
export const SELECT_SECONDS = 60;

/** First look at the board gets a little longer than the later-turn setting. */
export function turnBudgetSeconds(turn, settingsSeconds = TURN_SECONDS_DEFAULT) {
  const base = Math.round(Number(settingsSeconds));
  const seconds = Number.isFinite(base) && base >= 10 ? base : TURN_SECONDS_DEFAULT;
  if (turn === 1) return Math.max(seconds, 45);
  return seconds;
}

/** Keep the running clock unless the seat or the turn actually changed. */
export function syncTurnClock(clock, seatId, turn, seconds, force = false) {
  if (!seatId || turn == null) return clock || null;
  if (!force && clock && clock.seatId === seatId && clock.turn === turn) return clock;
  const budget = Math.max(0, Number(seconds) || 0);
  return { seatId, turn, left: budget * 1000 };
}

export function defaultSettings() {
  return { audio: true, language: "zh-Hant", fullscreen: false, turnSeconds: TURN_SECONDS_DEFAULT };
}

export function createSession() {
  return {
    screen: "start",
    steam: null,
    mode: null,
    raceId: null,
    heroId: null,
    heroConfirmed: false,
    menuFrom: "start",
    count: 6,
    storyId: "odyssey",
    localSeatId: "s1",
    roster: [],
    seats: [],
    table: null,
    outcome: null,
    praises: {},
    friendNote: "",
    message: "",
    settings: defaultSettings(),
    voyages: 0,
    wins: 0,
    profile: emptyDossier(),
    codexFilter: "all",
    codexSize: 220,
    codexHeroId: null,
    selectFilter: "all",
    selectClock: null,
  };
}

export const SELECT_FILTERS = [
  { id: "all", name: "全部" },
  ...RACE_LIST.map((race) => ({ id: race.id, name: race.name })),
];

export function heroesForSelect(session) {
  const filter = session?.selectFilter || "all";
  if (filter === "all") return HEROES.slice();
  return heroesForRace(filter);
}

export function setSelectFilter(session, filterId) {
  if (filterId !== "all" && !RACES[filterId]) return { ok: false, reason: "沒有這個分類。" };
  session.selectFilter = filterId;
  return { ok: true, filterId };
}

export function armSelectClock(session, seconds = SELECT_SECONDS) {
  const budget = Math.round(Number(seconds));
  const span = Number.isFinite(budget) && budget > 0 ? budget : SELECT_SECONDS;
  session.selectClock = { left: span * 1000 };
  return session.selectClock;
}

export function selectSecondsLeft(session) {
  const left = session?.selectClock?.left;
  if (!Number.isFinite(left)) return SELECT_SECONDS;
  return Math.max(0, Math.ceil(left / 1000));
}

/**
 * Advance the select countdown. Reaching zero locks the picked hero.
 * It does not fill the other seats or enter the match.
 */
export function tickSelectClock(session, ms = 250) {
  if (session.screen !== "select" || !session.selectClock) return { ok: false, reason: "不在選人。" };
  const step = Math.max(0, Number(ms) || 0);
  session.selectClock.left = Math.max(0, session.selectClock.left - step);
  const expired = session.selectClock.left === 0;
  if (expired && session.heroId && !session.heroConfirmed) {
    const locked = confirmSelection(session);
    return { ...locked, left: 0, expired: true };
  }
  return { ok: true, left: session.selectClock.left, expired };
}

export const CODEX_FILTERS = [
  { id: "all", name: "全部" },
  ...RACE_LIST.map((race) => ({ id: race.id, name: race.name })),
];

export function heroesForRace(raceId) {
  return HEROES.filter((hero) => hero.raceId === raceId);
}

export function heroesForCodex(session) {
  if (!session.codexFilter || session.codexFilter === "all") return HEROES.slice();
  return heroesForRace(session.codexFilter);
}

export function setCodexFilter(session, filterId) {
  if (filterId !== "all" && !RACES[filterId]) return { ok: false, reason: "沒有呢個分類。" };
  session.codexFilter = filterId;
  session.codexHeroId = null;
  return { ok: true };
}

export function setCodexSize(session, px) {
  const size = Math.round(Number(px));
  if (!Number.isFinite(size) || size < 160 || size > 340) return { ok: false, reason: "圖像大小要喺 160 至 340。" };
  session.codexSize = size;
  return { ok: true, size };
}

export function openCodexHero(session, heroId) {
  const hero = heroById(heroId);
  if (!hero) return { ok: false, reason: "沒有這人物。" };
  session.codexHeroId = hero.id;
  return { ok: true };
}

export function closeCodexHero(session) {
  session.codexHeroId = null;
  return { ok: true };
}

export function browseHero(session, heroId) {
  const hero = heroById(heroId);
  if (!hero) return { ok: false, reason: "沒有這人物。" };
  if (!MENU_SCREENS.includes(session.screen)) session.menuFrom = session.screen;
  session.codexFilter = hero.raceId;
  session.codexHeroId = hero.id;
  session.screen = "codex";
  session.message = "";
  return { ok: true };
}

export function loginSession(session, user) {
  if (!user?.name) return { ok: false, reason: "沒有 Steam 名稱。" };
  session.steam = user;
  session.screen = "hub";
  session.message = "";
  return { ok: true };
}

export function enterHub(session) {
  if (!session.steam) return { ok: false, reason: "先以 Steam 登入。" };
  session.screen = "hub";
  session.message = "";
  return { ok: true };
}

export function beginMode(session) {
  if (!session.steam) return { ok: false, reason: "先以 Steam 登入。" };
  session.screen = "mode";
  session.message = "";
  return { ok: true };
}

export function chooseMode(session, mode) {
  if (!session.steam) return { ok: false, reason: "先以 Steam 登入。" };
  if (mode !== "solo" && mode !== "online") return { ok: false, reason: "先選單人遊戲或多人連線。" };
  session.mode = mode;
  session.screen = "select";
  session.heroConfirmed = false;
  session.selectFilter = session.selectFilter || "all";
  ensureRoster(session);
  armSelectClock(session);
  const message = mode === "solo"
    ? "單人對局，空位由電腦補上。邀請好友只在多人連線開放。"
    : "多人連線。可以邀請好友；未入席的位子仍由電腦補上。";
  session.message = message;
  return { ok: true, message };
}

/** Highlight a mode and stay on the mode page. 確定 calls beginSelect. */
export function previewMode(session, mode) {
  if (!session.steam) return { ok: false, reason: "先以 Steam 登入。" };
  if (mode !== "solo" && mode !== "online") return { ok: false, reason: "先選單人遊戲或多人連線。" };
  session.mode = mode;
  session.screen = "mode";
  session.heroConfirmed = false;
  session.message = "";
  return { ok: true, mode };
}

export function beginSelect(session) {
  if (!session.steam) return { ok: false, reason: "先以 Steam 登入。" };
  if (session.mode !== "solo" && session.mode !== "online") return { ok: false, reason: "先選對局模式。" };
  session.screen = "select";
  session.selectFilter = session.selectFilter || "all";
  ensureRoster(session);
  armSelectClock(session);
  session.message = "";
  return { ok: true };
}

function playerSeatId(session) {
  return session.localSeatId || "s1";
}

/** Shared seat table. Claims live here so two clients cannot both keep the same hero. */
export function ensureRoster(session) {
  const count = 6;
  session.count = 6;
  if (!Array.isArray(session.roster)) session.roster = [];
  while (session.roster.length < count) {
    const index = session.roster.length;
    session.roster.push({
      id: `s${index + 1}`,
      control: index === 0 ? "human" : "ai",
      heroId: null,
    });
  }
  if (session.roster.length > count) session.roster.length = count;
  const local = session.roster.find((seat) => seat.id === playerSeatId(session));
  if (local) {
    local.control = "human";
    const taken = Boolean(session.heroId)
      && session.roster.some((seat) => seat.id !== local.id && seat.heroId === session.heroId);
    if (local.heroId) session.heroId = local.heroId;
    else if (session.heroId && !taken) local.heroId = session.heroId;
    else if (taken) session.heroId = null;
  }
  return session.roster;
}

export function takenHeroIds(session, seatId = playerSeatId(session)) {
  const roster = Array.isArray(session.roster) ? session.roster : [];
  return roster.filter((seat) => seat.heroId && seat.id !== seatId).map((seat) => seat.heroId);
}

/**
 * Lock `heroId` onto one seat. The check and the write happen together, so a
 * second seat that asks for the same hero is rejected and the first claim stays.
 * Replacing this seat's hero frees the previous one.
 */
export function claimHero(session, seatId, heroId) {
  const hero = heroById(heroId);
  if (!hero) return { ok: false, reason: "沒有這人物。" };
  const roster = ensureRoster(session);
  const seat = roster.find((item) => item.id === seatId);
  if (!seat) return { ok: false, reason: "沒有這席。" };
  if (seat.heroId === heroId) {
    if (seat.id === playerSeatId(session)) session.heroId = heroId;
    return { ok: true, heroId, seatId };
  }
  const holder = roster.find((item) => item.heroId === heroId);
  if (holder) return { ok: false, reason: "這位已被選走。" };
  seat.heroId = heroId;
  seat.control = "human";
  if (seat.id === playerSeatId(session)) session.heroId = heroId;
  return { ok: true, heroId, seatId };
}

export function selectRace(session, raceId) {
  if (!RACES[raceId]) return { ok: false, reason: "沒有這血脈。" };
  session.raceId = raceId;
  session.heroConfirmed = false;
  const roster = ensureRoster(session);
  const local = roster.find((seat) => seat.id === playerSeatId(session));
  if (local?.heroId && heroById(local.heroId)?.raceId !== raceId) {
    local.heroId = null;
    session.heroId = null;
  }
  return { ok: true };
}

export function selectHero(session, heroId) {
  if (!session.raceId) return { ok: false, reason: "先選血脈。" };
  const hero = heroById(heroId);
  if (!hero || hero.raceId !== session.raceId) return { ok: false, reason: "這位不屬於所選血脈。" };
  const result = claimHero(session, playerSeatId(session), heroId);
  if (!result.ok) return result;
  session.heroConfirmed = false;
  return result;
}

export function confirmSelection(session) {
  if (!session.raceId) return { ok: false, reason: "先選血脈。" };
  const roster = ensureRoster(session);
  const local = roster.find((seat) => seat.id === playerSeatId(session));
  const heroId = local?.heroId || null;
  if (!heroId) return { ok: false, reason: "先選人物。" };
  if (heroById(heroId)?.raceId !== session.raceId) return { ok: false, reason: "人物與血脈不符。" };
  if (roster.some((seat) => seat.id !== local.id && seat.heroId === heroId)) {
    return { ok: false, reason: "這位已被選走。" };
  }
  local.heroId = heroId;
  local.control = "human";
  session.heroId = heroId;
  session.heroConfirmed = true;
  return { ok: true };
}

function draftSeats(session) {
  return ensureRoster(session).map((seat) => ({ ...seat }));
}

/** Fill empty seats from heroes nobody has claimed. Never repeats a hero. */
export function fillRoster(session, { commit = false } = {}) {
  const draft = draftSeats(session);
  const used = new Set();
  for (const seat of draft) {
    if (!seat.heroId) continue;
    if (used.has(seat.heroId) || !heroById(seat.heroId)) return { ok: false, reason: "這位已被選走。" };
    used.add(seat.heroId);
  }
  const pool = HEROES.map((hero) => hero.id).filter((id) => !used.has(id));
  for (const seat of draft) {
    if (seat.heroId) continue;
    const next = pool.shift();
    if (!next) return { ok: false, reason: "人物不夠，空位不能重複英雄。" };
    seat.heroId = next;
    seat.control = "ai";
    used.add(next);
  }
  const seats = draft.map((seat) => ({
    id: seat.id,
    control: seat.control === "human" ? "human" : "ai",
    heroId: seat.heroId,
  }));
  if (new Set(seats.map((seat) => seat.heroId)).size !== seats.length) {
    return { ok: false, reason: "這位已被選走。" };
  }
  if (commit) {
    session.roster = draft.map((seat) => ({ id: seat.id, control: seat.control, heroId: seat.heroId }));
    session.seats = seats.map((seat) => ({ ...seat }));
    const local = session.roster.find((seat) => seat.id === playerSeatId(session));
    if (local?.heroId) session.heroId = local.heroId;
  }
  return { ok: true, seats };
}

export function buildMatchSeats(session) {
  const filled = fillRoster(session, { commit: false });
  return filled.ok ? filled.seats : [];
}

export function beginMatch(session) {
  if (!session.heroConfirmed) return { ok: false, reason: "先按確定。" };
  if (!session.heroId) return { ok: false, reason: "先選人物。" };
  if (heroById(session.heroId)?.raceId !== session.raceId) return { ok: false, reason: "人物與血脈不符。" };
  const filled = fillRoster(session, { commit: true });
  if (!filled.ok) return filled;
  session.seats = filled.seats;
  session.message = "";
  return { ok: true };
}

/** Equal draw across every story in the catalog. New stories join by being added there. */
export function drawStoryId(rng = Math.random) {
  const list = STORY_LIST;
  if (!list.length) return "odyssey";
  const index = Math.min(list.length - 1, Math.floor(Number(rng()) * list.length));
  return list[index].id;
}

export function setStory(session, storyId) {
  if (!STORIES[storyId]) return { ok: false, reason: "沒有這則故事。" };
  if (session.table || session.screen === "play") return { ok: false, reason: "這一局的故事不能換。" };
  return { ok: false, reason: "故事在開局均等抽出，不能自選。" };
}

export function setMatchCount(session, count) {
  if (count !== 6) return { ok: false, reason: "每場固定六席。" };
  const previous = session.count;
  session.count = count;
  if (session.screen === "match") {
    const filled = fillRoster(session, { commit: true });
    if (!filled.ok) {
      session.count = previous;
      ensureRoster(session);
      return filled;
    }
    session.seats = filled.seats;
  } else {
    ensureRoster(session);
  }
  return { ok: true };
}

export function readyStart(session, rng) {
  if (session.screen !== "select") return { ok: false, reason: "先選好人物。" };
  if (!session.heroConfirmed) return { ok: false, reason: "先按確定。" };
  return confirmMatch(session, rng);
}

export function confirmMatch(session, rng) {
  if (session.screen !== "match" && session.screen !== "select") return { ok: false, reason: "還未到對局。" };
  if (!session.heroConfirmed) return { ok: false, reason: "先按確定。" };
  if (!session.heroId) return { ok: false, reason: "先選人物。" };
  if (heroById(session.heroId)?.raceId !== session.raceId) return { ok: false, reason: "人物與血脈不符。" };
  if (!session.mode) session.mode = "solo";
  const filled = fillRoster(session, { commit: true });
  if (!filled.ok) return filled;
  if (filled.seats.length !== 6) return { ok: false, reason: "每場固定六席。" };
  if (!filled.seats.some((seat) => seat.control === "human")) return { ok: false, reason: "至少一位人手。" };
  const heroIds = filled.seats.map((seat) => seat.heroId);
  if (heroIds.some((heroId) => !heroById(heroId)) || new Set(heroIds).size !== heroIds.length) {
    return { ok: false, reason: "有席位選了同一位英雄。" };
  }
  session.seats = filled.seats;
  const storyId = drawStoryId(rng);
  session.storyId = storyId;
  session.table = createTable({
    seats: filled.seats.map((seat) => ({ control: seat.control, heroId: seat.heroId })),
    story: storyId,
    hiddenRoles: true,
    tacticalCombat: true,
    rng,
  });
  session.voyages += 1;
  session.screen = "play";
  session.outcome = null;
  session.message = "";
  return { ok: true };
}

export function returnToMode(session) {
  if (session.screen === "play") return { ok: false, reason: "對局進行中，先結束對局。" };
  session.screen = "mode";
  session.heroConfirmed = false;
  session.table = null;
  session.message = "";
  return { ok: true };
}

export function returnToSelect(session) {
  if (session.screen === "play") return { ok: false, reason: "對局進行中，先結束對局。" };
  session.screen = "select";
  session.heroConfirmed = false;
  session.selectFilter = session.selectFilter || "all";
  armSelectClock(session);
  session.table = null;
  session.outcome = null;
  session.praises = {};
  session.friendNote = "";
  session.seats = [];
  if (Array.isArray(session.roster)) {
    for (const seat of session.roster) {
      if (seat.control !== "human") seat.heroId = null;
    }
  }
  session.message = "";
  return { ok: true };
}

export function openScreen(session, screen) {
  if (!MENU_SCREENS.includes(screen)) return { ok: false, reason: "沒有這個畫面。" };
  if (!MENU_SCREENS.includes(session.screen)) session.menuFrom = session.screen;
  session.screen = screen;
  session.message = "";
  return { ok: true };
}

export function closeScreen(session) {
  session.screen = SCREEN_ORDER.includes(session.menuFrom) ? session.menuFrom : "start";
  session.message = "";
  return { ok: true };
}

export function toggleSetting(session, key) {
  if (!session.settings) session.settings = defaultSettings();
  if (key === "audio" || key === "fullscreen") {
    session.settings[key] = !session.settings[key];
    return { ok: true, key, value: session.settings[key] };
  }
  if (key === "language") {
    session.settings.language = session.settings.language === "zh-Hant" ? "en" : "zh-Hant";
    return { ok: true, key, value: session.settings.language };
  }
  return { ok: false, reason: "沒有這項設定。" };
}

export function setTurnSeconds(session, seconds) {
  if (!session.settings) session.settings = defaultSettings();
  const value = Math.round(Number(seconds));
  if (!Number.isFinite(value) || value < 10 || value > 120) {
    return { ok: false, reason: "回合時間要喺 10 至 120 秒。" };
  }
  session.settings.turnSeconds = value;
  return { ok: true, value };
}

export function openSettlement(session, outcome) {
  if (!session.table) return { ok: false, reason: "未有對局。" };
  const first = session.screen !== "settle";
  session.outcome = outcome || session.table.winner || "ended";
  if (first) {
    const human = session.table.seats.find((seat) => seat.control === "human");
    const result = !session.table.winner ? "ended" : playerWon(session) ? "win" : "loss";
    session.profile = recordMatch(session.profile || emptyDossier(), {
      heroId: human?.heroId || session.heroId,
      heroName: human?.name || "",
      result,
      traitors: session.table.seats.filter((seat) => seat.traitor).map((seat) => seat.name),
    });
    session.voyages = session.profile.played;
    session.wins = session.profile.wins;
  }
  session.screen = "settle";
  return { ok: true };
}

export function playerWon(session) {
  const human = session.table?.seats.find((seat) => seat.control === "human");
  if (!human || !session.table?.winner) return false;
  const side = human.traitor ? "traitor" : "loyal";
  return session.table.winner === side;
}

export function praisePlayer(session, seatId) {
  session.praises[seatId] = !session.praises[seatId];
  return { ok: true, praised: Boolean(session.praises[seatId]) };
}
