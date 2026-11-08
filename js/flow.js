import { HEROES, heroById } from "./heroes.js";
import { RACES } from "./races.js";
import { createTable } from "./table.js";

export const SCREEN_ORDER = ["start", "select", "match", "play", "settle"];

const FILL = ["heracles", "perseus", "zeus", "hades"];

export function createSession() {
  return {
    screen: "start",
    steam: null,
    raceId: null,
    heroId: null,
    count: 4,
    seats: [],
    table: null,
    outcome: null,
    praises: {},
    friendNote: "",
    message: "",
  };
}

export function heroesForRace(raceId) {
  return HEROES.filter((hero) => hero.raceId === raceId);
}

export function loginSession(session, user) {
  if (!user?.name) return { ok: false, reason: "沒有 Steam 名稱。" };
  session.steam = user;
  session.screen = "start";
  return { ok: true };
}

export function beginSelect(session) {
  if (!session.steam) return { ok: false, reason: "先以 Steam 登入。" };
  session.screen = "select";
  session.message = "";
  return { ok: true };
}

export function selectRace(session, raceId) {
  if (!RACES[raceId]) return { ok: false, reason: "沒有這血脈。" };
  session.raceId = raceId;
  if (session.heroId && heroById(session.heroId)?.raceId !== raceId) session.heroId = null;
  return { ok: true };
}

export function selectHero(session, heroId) {
  if (!session.raceId) return { ok: false, reason: "先選血脈。" };
  const hero = heroById(heroId);
  if (!hero || hero.raceId !== session.raceId) return { ok: false, reason: "這位不屬於所選血脈。" };
  session.heroId = heroId;
  return { ok: true };
}

export function buildMatchSeats(session) {
  const seats = [{ control: "human", heroId: session.heroId }];
  let cursor = 0;
  while (seats.length < session.count) {
    seats.push({ control: "ai", heroId: FILL[cursor % FILL.length] });
    cursor += 1;
  }
  return seats;
}

export function beginMatch(session) {
  if (!session.heroId) return { ok: false, reason: "先選人物。" };
  if (heroById(session.heroId)?.raceId !== session.raceId) return { ok: false, reason: "人物與血脈不符。" };
  session.seats = buildMatchSeats(session);
  session.screen = "match";
  session.message = "";
  return { ok: true };
}

export function setMatchCount(session, count) {
  if (count < 4 || count > 6) return { ok: false, reason: "人數要係 4 至 6。" };
  session.count = count;
  if (session.screen === "match") session.seats = buildMatchSeats(session);
  return { ok: true };
}

export function confirmMatch(session, rng) {
  if (session.screen !== "match") return { ok: false, reason: "還未到對局。" };
  if (session.seats.length < 4 || session.seats.length > 6) return { ok: false, reason: "人數要係 4 至 6。" };
  if (!session.seats.some((seat) => seat.control === "human")) return { ok: false, reason: "至少一位人手。" };
  session.table = createTable({
    seats: session.seats.map((seat) => ({ control: seat.control, heroId: seat.heroId })),
    rng,
  });
  session.screen = "play";
  session.outcome = null;
  session.message = "";
  return { ok: true };
}

export function openSettlement(session, outcome) {
  if (!session.table) return { ok: false, reason: "未有對局。" };
  session.table.haunt.revealed = true;
  session.outcome = outcome || session.table.winner || "ended";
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
