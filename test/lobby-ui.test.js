import assert from "node:assert/strict";
import test from "node:test";
import { heroById } from "../js/heroes.js";
import { createSession } from "../js/flow.js";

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
    this.style = {};
  }

  setAttribute(key, value) {
    this.attrs[key] = String(value);
    if (key === "class") this.className = String(value);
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

function texts(node, found = []) {
  if (typeof node?.text === "string") found.push(node.text);
  for (const child of node?.childNodes || []) texts(child, found);
  return found;
}

test("lobby, mode, select, and codex use the locked copy and portrait", async () => {
  assert.equal(heroById("zeus").name, "宙斯");
  assert.equal(heroById("zeus").blurb, "雷霆在手。比拼勝出時，對方這一回合的步數會停住。");
  assert.equal(heroById("hades").blurb, "冥府的主人。站在冥界時，勝出的差額會再多一點。");

  const root = new Element("div");
  installDom(root);
  const { render } = await import("../js/render.js");
  const session = createSession();
  session.steam = { name: "碼頭旅人", avatar: null, source: "mock" };
  session.profile = { played: 0, wins: 0, losses: 0, recent: [], displayName: "", title: "" };
  session.screen = "hub";
  render(session);

  const hubText = texts(root).join("\n");
  assert.match(hubText, /先選單人遊戲或多人連線，再選血脈同人物。/);
  assert.equal(hubText.includes("單一"), false);
  assert.equal(walk(root).some((node) => node.className.includes("bust-well")), true);
  assert.equal(walk(root).some((node) => node.className.includes("marble-bust")), true);
  assert.equal(walk(root).some((node) => node.attrs["data-action"] === "count"), false);
  for (const label of ["玩家", "人物圖鑑", "骰仔設定", "系統設定", "開始遊戲", "好友", "郵箱", "戰績", "教學", "活動", "商店"]) {
    assert.equal(hubText.includes(label), true, label);
  }

  session.screen = "mode";
  render(session);
  const modeText = texts(root);
  assert.equal(modeText.includes("單人遊戲"), true);
  assert.equal(modeText.includes("你對電腦。固定六席，空位自動補上。"), true);
  assert.equal(modeText.includes("返回主畫面"), true);
  assert.equal(modeText.includes("單一"), false);
  assert.equal(modeText.some((line) => line === "4 人" || line === "5 人" || line === "6 人"), false);
  assert.equal(walk(root).some((node) => node.attrs["data-action"] === "count"), false);

  session.mode = "solo";
  session.screen = "select";
  render(session);
  assert.equal(texts(root).includes("單人遊戲"), true);
  assert.equal(texts(root).includes("單一"), false);

  session.screen = "codex";
  session.codexHeroId = null;
  render(session);
  const cards = walk(root).filter((node) => node.className.includes("codex-card"));
  assert.equal(cards.length, 6);
  assert.equal(cards.every((card) => walk(card).some((node) => String(node.attrs.src || "").endsWith(".jpg"))), true);
  assert.equal(cards.some((card) => walk(card).some((node) => node.attrs["data-hero-mode"] === "bust")), false);
  const lobbyBack = walk(root).find((node) => node.attrs["data-action"] === "codex-lobby");
  assert.equal(texts(lobbyBack).join(""), "返回大廳");
  assert.equal(texts(root).includes("返回"), false);

  session.codexHeroId = "zeus";
  render(session);
  const back = walk(root).find((node) => node.attrs["data-action"] === "codex-back");
  assert.equal(texts(back).join(""), "返回");
  assert.equal(walk(root).some((node) => node.attrs["data-hero-mode"] === "showcase"), true);
  assert.equal(texts(root).includes("返回列表"), false);
  assert.equal(texts(root).includes("返回大廳"), false);
});
