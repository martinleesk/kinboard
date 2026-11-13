import assert from "node:assert/strict";
import test from "node:test";
import { createSession } from "../js/flow.js";
import { createTable, endTurn } from "../js/table.js";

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
  const wisdom = buttonBy(opening, "throw-roll", "擲睿智");
  const dice = buttonBy(opening, "throw-roll", "擲骰");
  assert.ok(end);
  assert.equal(end.attrs.disabled, undefined);
  assert.equal(end.attrs["aria-disabled"], undefined);
  assert.ok(wisdom);
  assert.equal(wisdom.attrs.disabled, "disabled");
  assert.equal(dice, undefined);

  state.phase = "omen";
  state.roll = { status: "armed", kind: "wisdom", dice: zeus.axes.mind, title: "睿智" };
  const armed = paint(render, state);
  assert.equal(buttonBy(armed, "end", "結束回合").attrs.disabled, "disabled");
  assert.equal(buttonBy(armed, "throw-roll", "擲睿智").attrs.disabled, undefined);
  assert.equal(buttonBy(armed, "throw-roll", "擲骰").attrs.disabled, undefined);

  state.phase = "act";
  state.roll = { status: "settled", endsTurn: false, seatId: zeus.id, name: "鹽風", faces: [2], total: 2, effect: "咒封開了" };
  const held = paint(render, state);
  assert.equal(buttonBy(held, "end", "結束回合").attrs.disabled, "disabled");
  assert.equal(buttonBy(held, "throw-roll", "擲睿智").attrs.disabled, "disabled");
  assert.equal(buttonBy(held, "dismiss-roll", "繼續").attrs.disabled, undefined);
  assert.equal(buttonBy(held, "throw-roll", "擲骰"), undefined);

  endTurn(state);
  const watching = paint(render, state);
  assert.equal(state.seats[state.active].control, "ai");
  assert.equal(buttonBy(watching, "end", "結束回合").attrs.disabled, "disabled");
  assert.equal(buttonBy(watching, "throw-roll", "擲睿智").attrs.disabled, "disabled");
  assert.equal(buttonBy(watching, "throw-roll", "擲骰"), undefined);
});
