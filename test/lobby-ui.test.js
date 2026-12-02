import assert from "node:assert/strict";
import test from "node:test";
import { heroById } from "../js/heroes.js";
import { beginSelect, createSession, previewMode } from "../js/flow.js";
import { applyPortrait, portraitCatalog } from "../js/portraits.js";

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
  assert.equal(heroById("zeus").blurb, "雷霆在手。比拼勝出時，對方這一回合再也走不動。");
  assert.equal(heroById("hades").blurb, "冥府的主人。站在冥界時，比拼的差額更沉。");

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
  const portrait = walk(root).find((node) => node.className.includes("hub-portrait"));
  const portraitImg = walk(portrait).find((node) => node.tagName === "IMG");
  assert.match(portraitImg.attrs.src, /heroes\/zeus\.jpg$/);
  session.portraitOpen = true;
  render(session);
  assert.equal(walk(root).some((node) => node.className.includes("portrait-drop")), true);
  assert.equal(walk(root).some((node) => node.className.includes("portrait-picker")), false);
  const menuText = texts(root).join("\n");
  assert.match(menuText, /大理石·宙斯/);
  assert.match(menuText, /神諭/);
  const picked = applyPortrait(session.profile, "heracles", portraitCatalog(null));
  assert.equal(picked.ok, true);
  assert.equal(picked.dossier.portraitId, "heracles");
  assert.equal(applyPortrait(session.profile, "nope", portraitCatalog(null)).ok, false);
  session.portraitOpen = false;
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
  assert.equal(walk(root).some((node) => node.attrs["data-action"] === "story-pick"), false);
  assert.equal(walk(root).filter((node) => node.className.includes("poster-card")).length, 2);
  assert.equal(modeText.includes("確定"), true);
  assert.equal(modeText.includes("邀請好友"), true);
  assert.equal(modeText.includes("神裔棋盤"), false);
  assert.equal(modeText.includes("Kinboard"), false);
  assert.equal(walk(root).find((node) => node.attrs["data-action"] === "confirm-mode").attrs.disabled, "disabled");

  session.mode = "solo";
  render(session);
  assert.equal(walk(root).find((node) => node.attrs["data-action"] === "confirm-mode").attrs.disabled, undefined);
  assert.equal(walk(root).find((node) => node.attrs["data-action"] === "invite-friend").attrs.disabled, "disabled");
  assert.match(texts(root).join("\n"), /邀請好友先不開放/);

  const routed = createSession();
  routed.steam = { name: "甲" };
  assert.equal(previewMode(routed, "solo").ok, true);
  assert.equal(routed.screen, "mode");
  assert.equal(routed.mode, "solo");
  assert.equal(routed.storyId || "odyssey", "odyssey");
  assert.equal(beginSelect(routed).ok, true);
  assert.equal(routed.screen, "select");

  session.screen = "select";
  session.raceId = "deity";
  session.heroId = "zeus";
  render(session);
  assert.equal(texts(root).includes("單人遊戲"), true);
  assert.equal(texts(root).includes("單一"), false);
  assert.equal(texts(root).includes("神裔棋盤"), false);
  const stage = walk(root).find((node) => node.className.includes("select-portrait"));
  assert.match(stage.attrs.src, /select\/zeus-cut\.png$/);
  assert.equal(walk(root).some((node) => node.className.includes("select-stage")), false);
  assert.equal(texts(root).includes("可以遊玩角色"), true);

  session.screen = "codex";
  session.codexHeroId = null;
  render(session);
  const cards = walk(root).filter((node) => node.className.includes("codex-card"));
  assert.equal(cards.length, 40);
  const painted = cards.filter((card) => walk(card).some((node) => String(node.attrs.src || "").endsWith(".jpg")));
  assert.equal(painted.length, 6);
  assert.equal(walk(root).some((node) => node.attrs["data-hero-mode"] === "showcase"), true);
  const lobbyBack = walk(root).find((node) => node.attrs["data-action"] === "codex-lobby");
  assert.equal(texts(lobbyBack).join(""), "返回大廳");
  assert.equal(walk(root).some((node) => node.attrs["data-action"] === "codex-back"), false);

  session.codexHeroId = "zeus";
  render(session);
  assert.equal(walk(root).filter((node) => node.className.includes("codex-card")).length, 40);
  const mesh = walk(root).find((node) => node.attrs["data-hero-mode"] === "showcase");
  assert.equal(mesh.attrs["data-hero-view"], "zeus");
  assert.equal(mesh.attrs["data-hero-poster"], undefined);
  assert.match(mesh.attrs["data-hero-src"], /zeus\.glb/);
  assert.equal(mesh.attrs["data-hero-orbit"], "1");
  assert.match(walk(root).find((node) => node.className.includes("codex-backdrop")).attrs.src, /board-heaven\.jpg$/);
  assert.equal(walk(root).some((node) => node.className.includes("stage-scene")), false);
  assert.equal(texts(root).includes("返回大廳"), true);
  assert.equal(texts(root).includes("神裔棋盤"), false);
  const faces = walk(root).filter((node) => node.className.includes("codex-art"));
  assert.equal(faces.length, 40);
  const paintedFaces = faces.filter((node) => node.attrs.style);
  assert.equal(paintedFaces.length, 6);
  assert.equal(new Set(paintedFaces.map((node) => node.attrs.style)).size, 6);

  session.codexHeroId = "hades";
  render(session);
  assert.match(walk(root).find((node) => node.className.includes("codex-backdrop")).attrs.src, /board-hell\.jpg$/);
  session.codexHeroId = "poseidon";
  render(session);
  assert.match(walk(root).find((node) => node.className.includes("codex-backdrop")).attrs.src, /board-sea\.jpg$/);

  session.screen = "start";
  render(session);
  assert.equal(texts(root).includes("神裔棋盤"), true);
  assert.equal(texts(root).includes("Kinboard"), true);
});
