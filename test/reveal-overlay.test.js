import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { dismissOwnContinue } from "../js/table-ai.js";
import { createSession, syncTurnClock } from "../js/flow.js";
import { HEX_STEP, HEX_TURN, OPPOSITE, exitsAt, rotationFacing, sealAllows } from "../js/paths.js";
import { confirmPlace, createTable, dismissRoll, legalMoves, playCard, rotatePlace, step } from "../js/table.js";

const HERO_IDS = ["heracles", "perseus", "zeus", "hades", "poseidon", "athena"];

function make() {
  return createTable({
    seats: HERO_IDS.map((heroId) => ({ control: "human", heroId })),
    rng: () => 0.4,
    supply: {
      heaven: [],
      mortal: [{ shape: "dead", symbol: "olive" }],
      hell: [],
    },
  });
}

function placeSalt(state) {
  state.deck.push("salt");
  const seat = state.seats[0];
  const start = state.cells.find((cell) => cell.role === "start" && cell.realm === "mortal");
  const dir = exitsAt(start.shape, start.rotation || 0).find((edge) => sealAllows(start, edge, seat));
  const [dx, dy] = HEX_STEP[dir];
  const slot = { x: start.x + dx, y: start.y + dy, back: OPPOSITE[dir] };
  assert.equal(step(state, "mortal", slot.x, slot.y).ok, true);
  const need = rotationFacing("dead", slot.back);
  const turns = ((need - state.pendingPlace.rotation + 360) % 360) / HEX_TURN;
  for (let i = 0; i < turns; i += 1) rotatePlace(state, 1);
  return { seat, slot };
}

class Node {
  constructor() {
    this.childNodes = [];
  }

  append(...kids) {
    for (const kid of kids) {
      if (kid == null) continue;
      this.childNodes.push(kid);
    }
  }

  replaceChildren(...kids) {
    this.childNodes = [];
    this.append(...kids.flat());
  }
}

class Element extends Node {
  constructor(tag) {
    super();
    this.tagName = String(tag).toUpperCase();
    this.attrs = {};
    this.className = "";
    this.style = { setProperty() {} };
    this.dataset = {};
    this.isConnected = false;
    this.classList = {
      add: (...names) => {
        const have = new Set(this.className.split(" ").filter(Boolean));
        for (const name of names) have.add(name);
        this.className = [...have].join(" ");
      },
    };
  }

  setAttribute(key, value) {
    this.attrs[key] = String(value);
  }

  dispatchEvent() {
    return true;
  }

  addEventListener() {}
}

function installDom(root) {
  globalThis.requestAnimationFrame = () => 0;
  globalThis.Node = Node;
  globalThis.document = {
    createElement(tag) {
      return new Element(tag);
    },
    createElementNS(_namespace, tag) {
      return new Element(tag);
    },
    createTextNode(text) {
      return { text: String(text), childNodes: [] };
    },
    querySelector(selector) {
      return selector === "#app" ? root : null;
    },
  };
}

function findClass(node, className, found = []) {
  if (typeof node?.className === "string" && node.className.split(" ").includes(className)) found.push(node);
  for (const child of node?.childNodes || []) findClass(child, className, found);
  return found;
}

function texts(node, found = []) {
  if (typeof node?.text === "string") found.push(node.text);
  for (const child of node?.childNodes || []) texts(child, found);
  return found;
}

test("繼續 stays on the revealing turn, and dismissing it does not refill the next clock", () => {
  const state = make();
  const { seat } = placeSalt(state);
  const turn = state.turn;
  const opened = confirmPlace(state, () => 0.95);
  assert.equal(opened.revealed, true);
  assert.equal(opened.ended, false);
  assert.equal(state.seats[state.active].id, seat.id);
  assert.equal(state.roll?.status, "settled");
  assert.equal(state.roll.endsTurn, true);
  assert.equal(state.roll.seatId, seat.id);
  assert.equal(state.roll.name, "鹽風");
  assert.equal(state.lastCardSeatId, seat.id);
  assert.ok(seat.hand.includes("salt"));
  assert.equal(seat.axes.guard, 4);

  const ticking = syncTurnClock(null, seat.id, turn, 45);
  ticking.left = 12000;
  assert.equal(syncTurnClock(ticking, seat.id, state.turn, 45, false).left, 12000);

  const dismissed = dismissRoll(state);
  assert.equal(dismissed.ended, true);
  assert.equal(state.roll, null);
  const next = state.seats[state.active];
  assert.equal(next.heroId, "perseus");
  assert.equal(next.hand.includes("salt"), false);
  assert.equal(seat.hand.includes("salt"), true);
  assert.notEqual(state.turn, turn);
  const nextClock = syncTurnClock(ticking, next.id, state.turn, 30, false);
  assert.equal(nextClock.left, 30000);
  assert.notEqual(nextClock, ticking);
  const still = { ...nextClock, left: 21000 };
  assert.equal(dismissRoll(state).ok, false);
  assert.equal(syncTurnClock(still, next.id, state.turn, 30, false).left, 21000);
  assert.equal(state.seats[state.active].id, next.id);
});

test("the hand bar attributes 剛抽出 to the seat who revealed it", async () => {
  const root = new Element("div");
  installDom(root);
  const { render } = await import("../js/render.js");
  const state = make();
  const { seat } = placeSalt(state);
  confirmPlace(state, () => 0.95);
  for (const item of state.seats) item.travel = null;
  const session = createSession();
  session.screen = "play";
  session.steam = { name: "測試" };
  session.table = state;
  session.settings = { ...session.settings, turnSeconds: 30 };
  session.clock = { seatId: seat.id, turn: state.turn, left: 20000 };

  const trayText = () => {
    root.childNodes = [];
    render(session);
    const tray = findClass(root, "card-tray")[0];
    assert.ok(tray);
    return texts(tray).join(" ");
  };

  const during = trayText();
  assert.match(during, /赫拉克勒斯的牌/);
  assert.match(during, /剛抽出 · 鹽風/);
  assert.doesNotMatch(during, /珀爾修斯/);

  const revealerClock = { seatId: seat.id, turn: state.turn, left: 12000 };
  dismissRoll(state);
  const next = state.seats[state.active];
  session.clock = syncTurnClock(revealerClock, next.id, state.turn, 30, false);
  const after = trayText();
  assert.match(after, /珀爾修斯的牌/);
  assert.doesNotMatch(after, /鹽風/);
  assert.doesNotMatch(after, /剛抽出/);
  assert.equal(session.clock.left, 30000);
  session.clock.left = 21000;
  session.clock = syncTurnClock(session.clock, next.id, state.turn, 30, false);
  assert.equal(session.clock.left, 21000);
});

test("a computer playing 鹽風 dismisses 繼續 and keeps the remaining steps and clock", () => {
  const state = make();
  const seat = state.seats[0];
  seat.control = "ai";
  seat.hand = ["salt"];
  seat.speed = 4;
  const turn = state.turn;
  const clock = syncTurnClock(null, seat.id, turn, 45);
  clock.left = 12000;

  const played = playCard(state, "salt", () => 0.2);
  assert.equal(played.ok, true);
  assert.equal(state.roll?.status, "settled");
  assert.equal(state.roll.name, "鹽風");
  assert.equal(state.roll.seatId, seat.id);
  assert.equal(Boolean(state.roll.endsTurn), false);
  assert.equal(seat.speed, 4);
  assert.equal(state.seats[state.active].id, seat.id);
  assert.equal(syncTurnClock(clock, seat.id, state.turn, 45, false).left, 12000);

  const dismissed = dismissOwnContinue(state);
  assert.equal(dismissed.ok, true);
  assert.equal(dismissed.ended, false);
  assert.equal(state.roll, null);
  assert.equal(state.turn, turn);
  assert.equal(state.seats[state.active].id, seat.id);
  assert.equal(seat.speed, 4);
  const kept = syncTurnClock(clock, seat.id, state.turn, 45, false);
  assert.equal(kept, clock);
  assert.equal(kept.left, 12000);
  assert.equal(legalMoves(state, seat).some((move) => move.type === "develop" || move.type === "move"), true);

  state.roll = {
    status: "settled",
    seatId: seat.id,
    title: "事件",
    name: "城牆鼓聲",
    endsTurn: false,
  };
  const eventDismiss = dismissOwnContinue(state);
  assert.equal(eventDismiss.ok, true);
  assert.equal(eventDismiss.ended, false);
  assert.equal(state.roll, null);
  assert.equal(state.turn, turn);
  assert.equal(seat.speed, 4);
  assert.equal(syncTurnClock(clock, seat.id, state.turn, 30, false), clock);
  assert.equal(clock.left, 12000);
});

test("a human 繼續 stays, and another seat's overlay is not taken", () => {
  const state = make();
  const seat = state.seats[0];
  seat.hand = ["salt"];
  assert.equal(seat.control, "human");
  assert.equal(playCard(state, "salt", () => 0.2).ok, true);
  assert.equal(dismissOwnContinue(state).ok, false);
  assert.equal(state.roll.status, "settled");
  assert.equal(Boolean(state.roll.endsTurn), false);
  assert.equal(state.seats[state.active].id, seat.id);

  const computer = make();
  const ai = computer.seats[0];
  ai.control = "ai";
  computer.roll = {
    status: "settled",
    seatId: computer.seats[1].id,
    title: "詛咒",
    name: "鹽風",
    endsTurn: false,
  };
  assert.equal(dismissOwnContinue(computer).ok, false);
  assert.equal(computer.roll.seatId, computer.seats[1].id);
  assert.equal(computer.seats[computer.active].id, ai.id);
});

test("a computer dismissing an endsTurn 繼續 still ends that turn without refilling early", () => {
  const state = make();
  const { seat } = placeSalt(state);
  seat.control = "ai";
  const turn = state.turn;
  const clock = syncTurnClock(null, seat.id, turn, 45);
  clock.left = 18000;
  const opened = confirmPlace(state, () => 0.95);
  assert.equal(opened.ended, false);
  assert.equal(state.roll.endsTurn, true);
  assert.equal(state.roll.seatId, seat.id);
  assert.equal(syncTurnClock(clock, seat.id, state.turn, 45, false).left, 18000);

  const dismissed = dismissOwnContinue(state);
  assert.equal(dismissed.ended, true);
  assert.equal(state.roll, null);
  assert.notEqual(state.turn, turn);
  const next = state.seats[state.active];
  assert.notEqual(next.id, seat.id);
  const nextClock = syncTurnClock(clock, next.id, state.turn, 30, false);
  assert.equal(nextClock.left, 30000);
  assert.notEqual(nextClock, clock);
  nextClock.left = 21000;
  assert.equal(syncTurnClock(nextClock, next.id, state.turn, 30, false).left, 21000);
});

test("the screen computer dismisses a settled 繼續 even when the card does not end the turn", () => {
  const src = readFileSync(new URL("../js/main.js", import.meta.url), "utf8");
  assert.match(src, /dismissOwnContinue\(app\.table\)/);
  assert.match(src, /syncClock\(false\)/);
  assert.doesNotMatch(src, /status === "settled" && app\.table\.roll\.endsTurn/);
  assert.doesNotMatch(src, /if \(app\.table\?\.roll\?\.endsTurn\) dismissRoll\(app\.table\)/);
  const checked = spawnSync(process.execPath, ["--check", new URL("../js/main.js", import.meta.url).pathname], { encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stderr);
});
