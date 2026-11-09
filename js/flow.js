import { HEROES, heroById } from "./heroes.js";
import { emptyDossier, recordMatch } from "./profile.js";
import { RACES, RACE_LIST } from "./races.js";
import { createTable } from "./table.js";

export const SCREEN_ORDER = ["start", "hub", "mode", "select", "match", "play", "settle"];
export const MENU_SCREENS = ["profile", "codex", "dice", "settings", "friends", "mail", "record", "tutorial", "events", "shop"];
export const TURN_SECONDS_DEFAULT = 30;

const FILL = ["heracles", "perseus", "zeus", "hades"];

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
    count: 4,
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
  };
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
  if (mode !== "solo" && mode !== "online") return { ok: false, reason: "先選單一或多人連線。" };
  session.mode = mode;
  session.screen = "select";
  session.heroConfirmed = false;
  const message = mode === "solo"
    ? "單人對局，空位由電腦補上。邀請好友只在多人連線開放。"
    : "多人連線。可以邀請好友；未入席的位子仍由電腦補上。";
  session.message = message;
  return { ok: true, message };
}

export function beginSelect(session) {
  if (!session.steam) return { ok: false, reason: "先以 Steam 登入。" };
  if (session.mode !== "solo" && session.mode !== "online") return { ok: false, reason: "先選對局模式。" };
  session.screen = "select";
  session.message = "";
  return { ok: true };
}

export function selectRace(session, raceId) {
  if (!RACES[raceId]) return { ok: false, reason: "沒有這血脈。" };
  session.raceId = raceId;
  session.heroConfirmed = false;
  if (session.heroId && heroById(session.heroId)?.raceId !== raceId) session.heroId = null;
  return { ok: true };
}

export function selectHero(session, heroId) {
  if (!session.raceId) return { ok: false, reason: "先選血脈。" };
  const hero = heroById(heroId);
  if (!hero || hero.raceId !== session.raceId) return { ok: false, reason: "這位不屬於所選血脈。" };
  session.heroId = heroId;
  session.heroConfirmed = false;
  return { ok: true };
}

export function confirmSelection(session) {
  if (!session.raceId) return { ok: false, reason: "先選血脈。" };
  if (!session.heroId) return { ok: false, reason: "先選人物。" };
  if (heroById(session.heroId)?.raceId !== session.raceId) return { ok: false, reason: "人物與血脈不符。" };
  session.heroConfirmed = true;
  return { ok: true };
}

export function buildMatchSeats(session) {
  const seats = [{ control: "human", heroId: session.heroId }];
  const used = new Set(seats.map((seat) => seat.heroId));
  for (const heroId of FILL) {
    if (seats.length >= session.count) break;
    if (used.has(heroId)) continue;
    seats.push({ control: "ai", heroId });
    used.add(heroId);
  }
  const overflow = FILL.filter((heroId) => heroId !== session.heroId);
  const pool = overflow.length > 0 ? overflow : FILL;
  let cursor = 0;
  while (seats.length < session.count) {
    seats.push({ control: "ai", heroId: pool[cursor % pool.length] });
    cursor += 1;
  }
  return seats;
}

export function beginMatch(session) {
  if (!session.heroConfirmed) return { ok: false, reason: "先按確定。" };
  if (!session.heroId) return { ok: false, reason: "先選人物。" };
  if (heroById(session.heroId)?.raceId !== session.raceId) return { ok: false, reason: "人物與血脈不符。" };
  session.seats = buildMatchSeats(session);
  session.message = "";
  return { ok: true };
}

export function setMatchCount(session, count) {
  if (count < 4 || count > 6) return { ok: false, reason: "人數要係 4 至 6。" };
  session.count = count;
  if (session.screen === "match") session.seats = buildMatchSeats(session);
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
  if (!session.mode) session.mode = "solo";
  session.seats = buildMatchSeats(session);
  if (session.seats.length < 4 || session.seats.length > 6) return { ok: false, reason: "人數要係 4 至 6。" };
  if (!session.seats.some((seat) => seat.control === "human")) return { ok: false, reason: "至少一位人手。" };
  session.table = createTable({
    seats: session.seats.map((seat) => ({ control: seat.control, heroId: seat.heroId })),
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
  session.table = null;
  session.outcome = null;
  session.praises = {};
  session.friendNote = "";
  session.seats = [];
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
  session.table.haunt.revealed = true;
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
