import assert from "node:assert/strict";
import test from "node:test";
import { createSession } from "../js/flow.js";
import { createTable, endTurn, findCell, perform, playerActions, step } from "../js/table.js";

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
    if (key === "class") this.className = String(value);
  }

  addEventListener() {}

  dispatchEvent() {
    return true;
  }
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

function walk(node, found = []) {
  if (node?.attrs) found.push(node);
  for (const child of node?.childNodes || []) walk(child, found);
  return found;
}

function texts(node, found = []) {
  if (typeof node?.text === "string") found.push(node.text);
  for (const child of node?.childNodes || []) texts(child, found);
  return found;
}

function buttonBy(root, action, label) {
  return walk(root).find((node) => {
    if (node.tagName !== "BUTTON" || node.attrs["data-action"] !== action) return false;
    return label ? texts(node).join("") === label : true;
  });
}

function buttons(root, action) {
  return walk(root).filter((node) => node.tagName === "BUTTON" && node.attrs["data-action"] === action);
}

function dockWalks(root) {
  return buttons(root, "step").filter((node) => node.attrs["data-dock"] === "walk");
}

function heraclesGame(story = "perseus") {
  return createTable({
    seats: [
      { control: "human", heroId: "heracles" },
      { control: "ai", heroId: "perseus" },
      { control: "ai", heroId: "zeus" },
      { control: "ai", heroId: "hades" },
      { control: "ai", heroId: "poseidon" },
      { control: "ai", heroId: "athena" },
    ],
    rng: () => 0.2,
    story,
  });
}

function zeusGame() {
  return createTable({
    seats: [
      { control: "human", heroId: "zeus" },
      { control: "ai", heroId: "heracles" },
      { control: "ai", heroId: "perseus" },
      { control: "ai", heroId: "hades" },
      { control: "ai", heroId: "poseidon" },
      { control: "ai", heroId: "athena" },
    ],
    rng: () => 0.2,
    story: "perseus",
  });
}

function paint(render, state) {
  const root = new Element("div");
  document.querySelector = (selector) => (selector === "#app" ? root : null);
  const session = createSession();
  session.screen = "play";
  session.steam = { name: "測試" };
  session.table = state;
  session.settings = { ...session.settings, turnSeconds: 30 };
  session.clock = { seatId: state.seats[state.active].id, turn: state.turn, left: 45000 };
  render(session);
  return root;
}

test("結束回合 is available before any move, and 擲骰 only when a roll is armed", async () => {
  const root = new Element("div");
  installDom(root);
  const { render } = await import("../js/render.js");
  const state = zeusGame();
  const zeus = state.seats[0];
  assert.equal(zeus.speed, zeus.axes.speed);
  assert.equal(zeus.speed, 4);

  const opening = paint(render, state);
  const end = buttonBy(opening, "end", "結束回合");
  const dice = buttonBy(opening, "throw-roll", "擲骰");
  assert.ok(end);
  assert.equal(end.attrs.disabled, undefined);
  assert.equal(end.attrs["aria-disabled"], undefined);
  assert.ok(dice);
  assert.equal(dice.attrs.disabled, "disabled");
  assert.equal(buttonBy(opening, "throw-roll", "擲睿智"), undefined);

  state.roll = { status: "armed", kind: "combat", dice: zeus.axes.might, title: "力量" };
  const armed = paint(render, state);
  assert.equal(buttonBy(armed, "end", "結束回合").attrs.disabled, "disabled");
  assert.equal(buttonBy(armed, "throw-roll", "擲骰").attrs.disabled, undefined);
  assert.equal(buttonBy(armed, "throw-roll", "擲睿智"), undefined);

  state.phase = "act";
  state.roll = { status: "settled", endsTurn: false, seatId: zeus.id, name: "鹽風", faces: [2], total: 2, effect: "咒封開了" };
  const held = paint(render, state);
  assert.equal(buttonBy(held, "end", "結束回合").attrs.disabled, "disabled");
  assert.equal(buttonBy(held, "throw-roll", "擲骰").attrs.disabled, "disabled");
  assert.equal(buttonBy(held, "dismiss-roll", "繼續").attrs.disabled, undefined);

  endTurn(state);
  const watching = paint(render, state);
  assert.equal(state.seats[state.active].control, "ai");
  assert.equal(buttonBy(watching, "end", "結束回合").attrs.disabled, "disabled");
  assert.equal(buttonBy(watching, "throw-roll", "擲骰").attrs.disabled, "disabled");
});

test("行棋 and 開箱 are offered on the human turn and refused otherwise", async () => {
  const root = new Element("div");
  installDom(root);
  const { render } = await import("../js/render.js");
  const state = heraclesGame();
  const heracles = state.seats[0];
  for (const cell of state.cells) cell.chest = false;
  const actions = playerActions(state);
  assert.equal(state.phase, "act");
  assert.equal(actions.act, true);
  assert.ok(actions.steps.length > 0);
  assert.equal(actions.chest, false);

  const opening = paint(render, state);
  const walks = dockWalks(opening).filter((node) => node.attrs.disabled !== "disabled");
  assert.equal(walks.length, actions.steps.length);
  const painted = texts(opening).join("");
  assert.ok(painted.includes("行棋"));
  assert.ok(painted.includes("這一格沒有寶箱。"));
  for (const move of actions.steps) {
    const button = walks.find((node) => node.attrs["data-realm"] === move.realm
      && Number(node.attrs["data-x"]) === move.x
      && Number(node.attrs["data-y"]) === move.y);
    assert.ok(button);
    assert.equal(button.attrs.disabled, undefined);
    assert.ok(texts(button).join("").length > 0);
  }
  const move = actions.steps.find((item) => item.type === "move");
  assert.ok(move);
  const way = move.x === heracles.x + 1 ? "往東"
    : move.x === heracles.x - 1 ? "往西"
    : move.y === heracles.y - 1 ? "往北"
    : "往南";
  assert.equal(texts(walks.find((node) => Number(node.attrs["data-x"]) === move.x && Number(node.attrs["data-y"]) === move.y)).join(""), way);
  const closed = buttonBy(opening, "open-chest", "開箱");
  assert.ok(closed);
  assert.equal(closed.attrs.disabled, "disabled");
  assert.match(closed.attrs.title, /寶箱/);
  assert.ok(buttonBy(opening, "end", "結束回合"));
  assert.equal(buttonBy(opening, "throw-roll", "擲骰").attrs.disabled, "disabled");

  const first = walks[0];
  const before = heracles.speed;
  const walked = step(state, first.attrs["data-realm"], Number(first.attrs["data-x"]), Number(first.attrs["data-y"]));
  assert.equal(walked.ok, true);
  assert.equal(walked.type, "move");
  assert.equal(heracles.speed, before - 1);
  assert.equal(state.seats[state.active].id, heracles.id);

  const here = findCell(state, heracles.realm, heracles.x, heracles.y);
  here.chest = true;
  state.deck.push("spear");
  const speed = heracles.speed;
  const onChest = paint(render, state);
  const open = buttonBy(onChest, "open-chest", "開箱");
  assert.equal(open.attrs.disabled, undefined);
  assert.equal(playerActions(state).chest, true);
  const opened = perform(state, { type: "open-chest" });
  assert.equal(opened.ok, true);
  assert.equal(opened.ended, false);
  assert.equal(opened.cardId, "spear");
  assert.equal(heracles.speed, speed);
  assert.equal(here.chest, false);

  heracles.speed = 0;
  const stuck = paint(render, state);
  assert.equal(dockWalks(stuck).filter((node) => node.attrs.disabled !== "disabled").length, 0);
  const stalled = buttonBy(stuck, "step", "行棋");
  assert.ok(stalled);
  assert.equal(stalled.attrs.disabled, "disabled");
  assert.match(stalled.attrs.title, /步數用完/);
  assert.equal(buttonBy(stuck, "open-chest", "開箱").attrs.disabled, "disabled");
  assert.equal(perform(state, { type: "move", realm: "mortal", x: 9, y: 9 }).ok, false);

  heracles.speed = heracles.axes.speed;
  endTurn(state);
  const watching = paint(render, state);
  assert.equal(state.seats[state.active].control, "ai");
  assert.equal(dockWalks(watching).length, 0);
  assert.equal(buttonBy(watching, "open-chest"), undefined);
  assert.equal(playerActions(state).act, false);

  const choosing = heraclesGame("odyssey");
  assert.equal(choosing.phase, "story");
  const storyView = paint(render, choosing);
  assert.equal(dockWalks(storyView).length, 0);
  assert.equal(buttonBy(storyView, "open-chest"), undefined);

  const fighting = heraclesGame();
  fighting.battle = { margin: 1 };
  const battleView = paint(render, fighting);
  assert.equal(dockWalks(battleView).length, 0);
  assert.equal(buttonBy(battleView, "open-chest"), undefined);
  fighting.battle = null;
  fighting.winner = "loyal";
  const ended = paint(render, fighting);
  assert.equal(dockWalks(ended).length, 0);
  assert.equal(buttonBy(ended, "open-chest"), undefined);
});
