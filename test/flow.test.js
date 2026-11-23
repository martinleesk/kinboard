import assert from "node:assert/strict";
import test from "node:test";
import {
  beginMatch,
  beginMode,
  beginSelect,
  buildMatchSeats,
  chooseMode,
  claimHero,
  closeScreen,
  confirmSelection,
  createSession,
  heroesForRace,
  loginSession,
  openScreen,
  openSettlement,
  praisePlayer,
  readyStart,
  returnToSelect,
  selectHero,
  selectRace,
  setMatchCount,
  setTurnSeconds,
  syncTurnClock,
  toggleSetting,
  turnBudgetSeconds,
} from "../js/flow.js";
import { RACES } from "../js/races.js";
import { HEROES, STAT_AXES, heroById } from "../js/heroes.js";
import {
  loadDossier,
  memoryStore,
  recordMatch,
  saveDossier,
  updateIdentity,
} from "../js/profile.js";
import {
  heroesForCodex,
  setCodexFilter,
  setCodexSize,
} from "../js/flow.js";
import { addSteamFriend, inviteSteamFriend, loginSteam } from "../js/steam.js";

test("login, hub, mode, character, then play stay in Martin's order", async () => {
  const session = createSession();
  assert.equal(session.screen, "start");
  assert.equal(session.settings.turnSeconds, 30);
  assert.equal(turnBudgetSeconds(1, 30), 45);
  assert.equal(turnBudgetSeconds(2, 30), 30);
  assert.equal(turnBudgetSeconds(1, 60), 60);
  const running = syncTurnClock({ seatId: "s2", turn: 2, left: 21000 }, "s2", 2, 30, false);
  assert.equal(running.left, 21000);
  assert.equal(syncTurnClock(running, "s2", 2, 30, false), running);
  assert.equal(syncTurnClock(running, "s3", 2, 30, false).left, 30000);
  assert.equal(syncTurnClock(running, "s2", 2, 30, true).left, 30000);
  assert.equal(beginSelect(session).ok, false);

  const login = await loginSteam();
  assert.equal(login.mock, true);
  assert.equal(loginSession(session, login.user).ok, true);
  assert.equal(session.screen, "hub");
  assert.equal(beginSelect(session).ok, false);
  assert.equal(beginMode(session).ok, true);
  assert.equal(session.screen, "mode");
  assert.equal(chooseMode(session, "solo").ok, true);
  assert.equal(session.screen, "select");
  assert.equal(session.mode, "solo");

  assert.equal(selectHero(session, "zeus").ok, false);
  assert.equal(selectRace(session, "deity").ok, true);
  assert.equal(selectHero(session, "hades").ok, false);
  assert.equal(selectHero(session, "zeus").ok, true);
  assert.equal(readyStart(session).ok, false);
  assert.equal(confirmSelection(session).ok, true);
  assert.equal(session.screen, "select");
  assert.deepEqual(heroesForRace("deity").map((hero) => hero.id).slice(0, 3), ["zeus", "poseidon", "athena"]);
  assert.equal(heroesForRace("deity").length, 10);

  assert.equal(readyStart(session, () => 0).ok, true);
  assert.equal(session.screen, "play");
  assert.equal(session.seats.filter((seat) => seat.control === "ai").length, 5);
  assert.equal(session.seats[0].heroId, "zeus");
  assert.equal(new Set(session.seats.map((seat) => seat.heroId)).size, session.seats.length);
  assert.equal(session.table.seats.length, 6);
  assert.equal(session.table.cells.filter((cell) => cell.role === "start").length, 3);
  assert.equal(session.table.storyActive, true);
  assert.equal(session.table.storyId, "odyssey");
  assert.ok(session.table.cells.length > 3);
  assert.ok(session.table.cells.every((cell) => cell.revealed));

  assert.equal(openSettlement(session).ok, true);
  assert.equal(session.screen, "settle");
  assert.equal(session.table.storyActive, true);
  assert.equal(praisePlayer(session, "s2").praised, true);
  assert.equal(praisePlayer(session, "s2").praised, false);
  assert.equal(session.profile.played, 1);
  assert.equal(session.profile.recent[0].result, "ended");
  assert.equal(session.profile.recent[0].heroName, "宙斯");
});

test("codex filters, pentagon, and a saved player name", () => {
  assert.deepEqual(STAT_AXES.map((axis) => axis.label), ["力量", "護體", "速度", "靈魄", "睿智"]);
  for (const hero of HEROES) {
    for (const axis of STAT_AXES) {
      const value = hero.axes[axis.key];
      assert.equal(Number.isInteger(value), true);
      assert.ok(value >= 2 && value <= 6);
    }
  }
  assert.ok(new Set(HEROES.map((hero) => hero.axes.might)).size > 1);

  const session = createSession();
  assert.equal(setCodexFilter(session, "mortal").ok, true);
  assert.equal(heroesForCodex(session)[0].id, "heracles");
  assert.equal(heroesForCodex(session).length, 10);
  assert.equal(setCodexFilter(session, "deity").ok, true);
  assert.deepEqual(heroesForCodex(session).map((hero) => hero.id).slice(0, 3), ["zeus", "poseidon", "athena"]);
  assert.equal(heroesForCodex(session).length, 10);
  assert.equal(setCodexFilter(session, "all").ok, true);
  assert.equal(heroesForCodex(session).length, 40);
  assert.equal(setCodexSize(session, 100).ok, false);
  assert.equal(setCodexSize(session, 240).size, 240);

  const blank = updateIdentity(session.profile, "  ", "拾火的人");
  assert.equal(blank.ok, false);
  const named = updateIdentity(session.profile, "亞特拉斯", "拾火的人");
  assert.equal(named.ok, true);
  const store = memoryStore();
  saveDossier(store, named.dossier);
  const loaded = loadDossier(store);
  assert.equal(loaded.displayName, "亞特拉斯");
  assert.equal(loaded.title, "拾火的人");

  const after = recordMatch(loaded, { heroId: "zeus", heroName: "宙斯", result: "win" });
  const lost = recordMatch(after, { heroId: "zeus", heroName: "宙斯", result: "loss" });
  assert.equal(lost.played, 2);
  assert.equal(lost.wins, 1);
  assert.equal(lost.losses, 1);
  assert.equal(lost.recent[0].label, "敗");
});

test("人類 rename, confirm gate, and menu screens", async () => {
  assert.equal(RACES.mortal.name, "人類");
  assert.equal(JSON.stringify(RACES).includes("凡人"), false);

  const hero = heroById("zeus");
  assert.equal(hero.axes.might, 5);
  assert.equal(hero.passive.id, "thunder");
  assert.ok(hero.skillName);
  assert.ok(hero.skill);

  const session = createSession();
  const login = await loginSteam();
  assert.equal(loginSession(session, login.user).ok, true);
  assert.equal(session.screen, "hub");
  beginMode(session);
  assert.equal(chooseMode(session, "online").ok, true);
  assert.match(session.message, /邀請好友/);
  assert.equal(selectRace(session, "deity").ok, true);
  assert.equal(selectHero(session, "zeus").ok, true);
  assert.equal(session.heroConfirmed, false);
  const blocked = beginMatch(session);
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /確定/);
  assert.equal(confirmSelection(session).ok, true);
  assert.equal(selectHero(session, "zeus").ok, true);
  assert.equal(session.heroConfirmed, false);
  assert.equal(readyStart(session).ok, false);
  assert.equal(confirmSelection(session).ok, true);
  assert.equal(session.screen, "select");

  assert.equal(openScreen(session, "profile").ok, true);
  assert.equal(session.screen, "profile");
  assert.equal(session.menuFrom, "select");
  assert.equal(openScreen(session, "codex").ok, true);
  assert.equal(session.menuFrom, "select");
  assert.equal(openScreen(session, "dice").ok, true);
  assert.equal(openScreen(session, "friends").ok, true);
  assert.equal(openScreen(session, "mail").ok, true);
  assert.equal(openScreen(session, "record").ok, true);
  assert.equal(openScreen(session, "tutorial").ok, true);
  assert.equal(openScreen(session, "events").ok, true);
  assert.equal(openScreen(session, "shop").ok, true);
  assert.equal(session.screen, "shop");
  assert.equal(openScreen(session, "settings").ok, true);
  assert.equal(closeScreen(session).ok, true);
  assert.equal(session.screen, "select");
  assert.equal(openScreen(session, "play").ok, false);
  assert.equal(setTurnSeconds(session, 45).value, 45);
  assert.equal(setTurnSeconds(session, 5).ok, false);

  assert.equal(toggleSetting(session, "audio").value, false);
  assert.equal(toggleSetting(session, "language").value, "en");
  assert.equal(toggleSetting(session, "fullscreen").value, true);

  const invite = await inviteSteamFriend();
  assert.equal(invite.mock, true);
  assert.match(invite.message, /未偵測到 Steam 用戶端/);
  assert.match(invite.message, /邀請好友會在 Steam 用戶端送出/);

  globalThis.KinboardSteam = {
    invite: async () => {
      throw new Error("overlay boom");
    },
  };
  try {
    const blown = await inviteSteamFriend();
    assert.equal(blown.ok, false);
    assert.match(blown.message, /送唔出/);
  } finally {
    delete globalThis.KinboardSteam;
  }
  const missing = await addSteamFriend(null);
  assert.equal(missing.ok, false);
  const added = await addSteamFriend("76561198000000000");
  assert.equal(added.ok, false);
  assert.match(added.message, /未偵測到 Steam/);
});

test("lobby fill skips heroes already seated, and leaving the match clears the table", async () => {
  for (const heroId of HEROES.map((hero) => hero.id)) {
    const session = createSession();
    session.heroId = heroId;
    session.count = 6;
    const seats = buildMatchSeats(session);
    assert.equal(seats.length, 6);
    assert.equal(new Set(seats.map((seat) => seat.heroId)).size, 6);
    assert.equal(seats.filter((seat) => seat.heroId === heroId).length, 1);
    assert.equal(setMatchCount(session, 4).ok, false);
    const six = buildMatchSeats(session);
    assert.equal(six.length, 6);
    assert.equal(new Set(six.map((seat) => seat.heroId)).size, 6);
    assert.equal(six.filter((seat) => seat.heroId === heroId).length, 1);
    const held = (session.roster || []).map((seat) => seat.heroId).filter(Boolean);
    assert.equal(held.filter((id) => id === heroId).length, 1);
    assert.equal(new Set(held).size, held.length);
  }

  const session = createSession();
  const login = await loginSteam();
  loginSession(session, login.user);
  assert.equal(session.screen, "hub");
  beginMode(session);
  chooseMode(session, "solo");
  selectRace(session, "mortal");
  selectHero(session, "heracles");
  confirmSelection(session);
  readyStart(session, () => 0);
  assert.ok(session.table);
  const blocked = returnToSelect(session);
  assert.equal(blocked.ok, false);
  assert.equal(session.screen, "play");
  assert.ok(session.table);
  session.screen = "match";
  assert.equal(returnToSelect(session).ok, true);
  assert.equal(session.screen, "select");
  assert.equal(session.table, null);
  assert.equal(session.outcome, null);
});

test("a claimed hero stays locked until that seat changes, in solo and online", async () => {
  const session = createSession();
  const login = await loginSteam();
  loginSession(session, login.user);

  const first = claimHero(session, "s2", "heracles");
  const duplicate = claimHero(session, "s3", "heracles");
  assert.equal(first.ok, true);
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.reason, /已被選走/);
  assert.equal(session.roster.filter((seat) => seat.heroId === "heracles").length, 1);

  assert.equal(claimHero(session, "s2", "perseus").ok, true);
  assert.equal(claimHero(session, "s3", "heracles").ok, true);
  assert.equal(session.roster.find((seat) => seat.id === "s2").heroId, "perseus");

  for (const mode of ["solo", "online"]) {
    const game = createSession();
    loginSession(game, login.user);
    beginMode(game);
    assert.equal(chooseMode(game, mode).ok, true);
    assert.equal(claimHero(game, "s2", "heracles").ok, true);
    assert.equal(selectRace(game, "mortal").ok, true);
    const blocked = selectHero(game, "heracles");
    assert.equal(blocked.ok, false);
    assert.match(blocked.reason, /已被選走/);
    assert.equal(game.heroId, null);
    assert.equal(confirmSelection(game).ok, false);

    assert.equal(selectRace(game, "deity").ok, true);
    assert.equal(selectHero(game, "zeus").ok, true);
    assert.equal(confirmSelection(game).ok, true);
    assert.equal(claimHero(game, "s3", "zeus").ok, false);
    assert.equal(game.roster.filter((seat) => seat.heroId === "zeus").length, 1);

    assert.equal(selectHero(game, "zeus").ok, true);
    assert.equal(game.heroConfirmed, false);
    assert.equal(selectRace(game, "demon").ok, true);
    assert.equal(game.heroId, null);
    assert.equal(claimHero(game, "s3", "zeus").ok, true);

    assert.equal(selectRace(game, "deity").ok, true);
    assert.equal(selectHero(game, "zeus").ok, false);
    assert.equal(selectRace(game, "demigod").ok, true);
    assert.equal(selectHero(game, "perseus").ok, true);
    assert.equal(confirmSelection(game).ok, true);
    const started = readyStart(game, () => 0);
    assert.equal(started.ok, true);
    const ids = game.seats.map((seat) => seat.heroId);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.length, 6);
    assert.equal(game.seats.find((seat) => seat.id === "s1").heroId, "perseus");
    assert.equal(game.seats.find((seat) => seat.id === "s1").control, "human");
    assert.equal(game.seats.find((seat) => seat.heroId === "heracles").control, "human");
    assert.equal(game.seats.find((seat) => seat.heroId === "zeus").control, "human");
    assert.equal(game.table.seats.length, 6);
  }
});

test("a six-seat match starts with six unique heroes, and a taken hero stays locked", async () => {
  const login = await loginSteam();
  const session = createSession();
  loginSession(session, login.user);
  beginMode(session);
  chooseMode(session, "solo");
  assert.equal(setMatchCount(session, 6).ok, true);
  assert.equal(selectRace(session, "deity").ok, true);
  assert.equal(selectHero(session, "poseidon").ok, true);
  assert.equal(confirmSelection(session).ok, true);
  const started = readyStart(session, () => 0);
  assert.equal(started.ok, true);
  assert.equal(session.screen, "play");
  const ids = session.seats.map((seat) => seat.heroId);
  assert.deepEqual(ids.slice().sort(), ["athena", "hades", "heracles", "perseus", "poseidon", "zeus"]);
  assert.equal(new Set(ids).size, 6);
  assert.equal(session.seats.find((seat) => seat.id === "s1").heroId, "poseidon");
  assert.equal(session.seats.find((seat) => seat.id === "s1").control, "human");
  assert.equal(session.seats.filter((seat) => seat.heroId === "poseidon").length, 1);
  assert.equal(session.table.seats.length, 6);
  assert.equal(session.seats.filter((seat) => seat.control === "ai").length, 5);

  const again = createSession();
  loginSession(again, login.user);
  beginMode(again);
  chooseMode(again, "solo");
  assert.equal(setMatchCount(again, 6).ok, true);
  assert.equal(claimHero(again, "s2", "athena").ok, true);
  assert.equal(selectRace(again, "deity").ok, true);
  const taken = selectHero(again, "athena");
  assert.equal(taken.ok, false);
  assert.match(taken.reason, /已被選走/);
  assert.equal(selectHero(again, "zeus").ok, true);
  assert.equal(confirmSelection(again).ok, true);
  const filled = readyStart(again, () => 0);
  assert.equal(filled.ok, true);
  const filledIds = again.seats.map((seat) => seat.heroId);
  assert.equal(new Set(filledIds).size, 6);
  assert.equal(again.seats.filter((seat) => seat.heroId === "athena").length, 1);
  assert.equal(again.seats.filter((seat) => seat.heroId === "zeus").length, 1);
  assert.equal(again.seats.find((seat) => seat.id === "s1").heroId, "zeus");
});
