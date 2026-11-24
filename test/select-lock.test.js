import assert from "node:assert/strict";
import test from "node:test";
import { claimHero, createSession, selectRace, setSelectFilter } from "../js/flow.js";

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
  }

  setAttribute(key, value) {
    this.attrs[key] = String(value);
  }
}

function installDom(root) {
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

test("the select screen shows a taken hero as unselectable", async () => {
  const root = new Element("div");
  installDom(root);
  const { render } = await import("../js/render.js");
  const session = createSession();
  session.steam = { name: "測試" };
  session.mode = "online";
  session.screen = "select";
  selectRace(session, "deity");
  assert.equal(claimHero(session, "s2", "zeus").ok, true);
  assert.equal(setSelectFilter(session, "deity").ok, true);

  render(session);
  const buttons = walk(root).filter((node) => node.className.split(" ").includes("hero-pick"));
  assert.deepEqual(buttons.map((node) => node.attrs["data-hero"]), [
    "zeus", "poseidon", "athena", "hera", "apollo", "artemis", "aphrodite", "ares", "hermes", "demeter",
  ]);
  const zeus = buttons.find((node) => node.attrs["data-hero"] === "zeus");
  assert.ok(zeus);
  const athena = buttons.find((node) => node.attrs["data-hero"] === "athena");
  assert.equal(athena.attrs.disabled, undefined);
  assert.equal(athena.className.includes("is-taken"), false);
  assert.equal(zeus.attrs.disabled, "disabled");
  assert.equal(zeus.attrs["aria-disabled"], "true");
  assert.equal(zeus.attrs["data-taken"], "1");
  assert.equal(zeus.className.includes("is-taken"), true);
  assert.equal(zeus.className.includes("is-on"), false);
  assert.equal(walk(zeus).some((node) => node.className === "taken-flag"), true);

  const confirm = walk(root).find((node) => node.attrs["data-action"] === "confirm-hero");
  assert.equal(confirm.attrs.disabled, "disabled");

  selectRace(session, "mortal");
  assert.equal(claimHero(session, "s1", "heracles").ok, true);
  session.heroId = "heracles";
  session.raceId = "deity";
  render(session);
  const stillTaken = walk(root).find((node) => node.attrs["data-hero"] === "zeus");
  assert.equal(stillTaken.className.includes("is-taken"), true);
  assert.equal(stillTaken.attrs.disabled, "disabled");
  const own = walk(root).filter((node) => node.className.split(" ").includes("hero-pick"));
  assert.equal(own.some((node) => node.className.includes("is-on")), false);
});
