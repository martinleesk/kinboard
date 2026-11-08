import assert from "node:assert/strict";
import test from "node:test";
import {
  beginMatch,
  beginSelect,
  closeScreen,
  confirmMatch,
  confirmSelection,
  createSession,
  heroesForRace,
  loginSession,
  openScreen,
  openSettlement,
  praisePlayer,
  selectHero,
  selectRace,
  setMatchCount,
  toggleSetting,
} from "../js/flow.js";
import { RACES } from "../js/races.js";
import { heroById } from "../js/heroes.js";
import { inviteSteamFriend, loginSteam } from "../js/steam.js";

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
  assert.equal(beginMatch(session).ok, false);
  assert.equal(confirmSelection(session).ok, true);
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

test("人類 rename, confirm gate, and menu screens", async () => {
  assert.equal(RACES.mortal.name, "人類");
  assert.equal(JSON.stringify(RACES).includes("凡人"), false);

  const hero = heroById("zeus");
  assert.equal(hero.stats.hp, 6);
  assert.equal(hero.stats.atk, 2);
  assert.ok(hero.skillName);
  assert.ok(hero.skill);

  const session = createSession();
  const login = await loginSteam();
  assert.equal(loginSession(session, login.user).ok, true);
  assert.equal(beginSelect(session).ok, true);
  assert.equal(selectRace(session, "deity").ok, true);
  assert.equal(selectHero(session, "zeus").ok, true);
  assert.equal(session.heroConfirmed, false);
  const blocked = beginMatch(session);
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /確定/);
  assert.equal(confirmSelection(session).ok, true);
  assert.equal(selectHero(session, "zeus").ok, true);
  assert.equal(session.heroConfirmed, false);
  assert.equal(beginMatch(session).ok, false);
  assert.equal(confirmSelection(session).ok, true);
  assert.equal(beginMatch(session).ok, true);
  assert.equal(session.screen, "match");

  assert.equal(openScreen(session, "profile").ok, true);
  assert.equal(session.screen, "profile");
  assert.equal(session.menuFrom, "match");
  assert.equal(openScreen(session, "codex").ok, true);
  assert.equal(session.menuFrom, "match");
  assert.equal(openScreen(session, "settings").ok, true);
  assert.equal(closeScreen(session).ok, true);
  assert.equal(session.screen, "match");
  assert.equal(openScreen(session, "play").ok, false);

  assert.equal(toggleSetting(session, "audio").value, false);
  assert.equal(toggleSetting(session, "language").value, "en");
  assert.equal(toggleSetting(session, "fullscreen").value, true);

  const invite = await inviteSteamFriend();
  assert.equal(invite.mock, true);
  assert.match(invite.message, /未偵測到 Steam 用戶端/);
  assert.match(invite.message, /邀請好友會在 Steam 用戶端送出/);
});
