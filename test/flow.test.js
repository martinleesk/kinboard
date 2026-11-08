import assert from "node:assert/strict";
import test from "node:test";
import {
  beginMatch,
  beginSelect,
  confirmMatch,
  createSession,
  heroesForRace,
  loginSession,
  openSettlement,
  praisePlayer,
  selectHero,
  selectRace,
  setMatchCount,
} from "../js/flow.js";
import { loginSteam } from "../js/steam.js";

test("start, race, hero, match, play, and settlement stay in order", async () => {
  const session = createSession();
  assert.equal(session.screen, "start");
  assert.equal(beginSelect(session).ok, false);

  const login = await loginSteam();
  assert.equal(login.mock, true);
  assert.equal(loginSession(session, login.user).ok, true);
  assert.equal(beginSelect(session).ok, true);
  assert.equal(session.screen, "select");

  assert.equal(selectHero(session, "zeus").ok, false);
  assert.equal(selectRace(session, "deity").ok, true);
  assert.equal(selectHero(session, "hades").ok, false);
  assert.equal(selectHero(session, "zeus").ok, true);
  assert.deepEqual(heroesForRace("deity").map((hero) => hero.id), ["zeus"]);

  assert.equal(beginMatch(session).ok, true);
  assert.equal(session.screen, "match");
  assert.equal(session.seats.filter((seat) => seat.control === "ai").length, 3);
  assert.equal(setMatchCount(session, 6).ok, true);
  assert.equal(session.seats.length, 6);
  assert.equal(session.seats[0].heroId, "zeus");

  assert.equal(confirmMatch(session, () => 0).ok, true);
  assert.equal(session.screen, "play");
  assert.equal(session.table.seats.length, 6);
  assert.equal(session.table.cells.filter((cell) => cell.role === "start").length, 3);

  assert.equal(openSettlement(session).ok, true);
  assert.equal(session.screen, "settle");
  assert.equal(session.table.haunt.revealed, true);
  assert.equal(praisePlayer(session, "s2").praised, true);
  assert.equal(praisePlayer(session, "s2").praised, false);
});
