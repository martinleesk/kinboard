import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  armSelectClock,
  createSession,
  heroesForRace,
  selectHero,
  selectRace,
  selectSecondsLeft,
  setSelectFilter,
  tickSelectClock,
} from "../js/flow.js";
import { heroById } from "../js/heroes.js";

class Node {
  constructor() {
    this.childNodes = [];
  }

  append(...kids) {
    for (const kid of kids) {
      if (kid == null || kid === false) continue;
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

function texts(node, found = []) {
  if (typeof node?.text === "string") found.push(node.text);
  for (const child of node?.childNodes || []) texts(child, found);
  return found;
}

function picks(root) {
  return walk(root).filter((node) => node.className.split(" ").includes("hero-pick"));
}

test("select tabs filter the roster and the scroll list is the only roster scroller", async () => {
  const css = readFileSync(new URL("../css/styles.css", import.meta.url), "utf8");
  assert.match(css, /\.select-07 \.roster-40 \{[^}]*top:\s*160px/);
  assert.match(css, /\.select-07 \.hero-stage img[\s\S]*?bottom:\s*8px;[\s\S]*?height:\s*76%/);
  assert.match(css, /\.select-07 \.hero-stage\.from-left \{[^}]*left:\s*360px;\s*right:\s*400px;/);
  assert.match(css, /\.select-07 \.hero-glow \{[^}]*top:\s*26%;[^}]*width:\s*400px;\s*height:\s*400px;/);
  assert.match(css, /\.select-07 \.roster-scroll \{[^}]*overflow-y:\s*auto/);
  assert.match(css, /\.select-07 \.screen \{[^}]*overflow:\s*hidden/);

  const root = new Element("div");
  installDom(root);
  const { render } = await import("../js/render.js");
  const session = createSession();
  session.steam = { name: "測試" };
  session.mode = "online";
  session.screen = "select";
  session.profile = { played: 0, wins: 0, losses: 0, recent: [], displayName: "", title: "" };
  render(session);

  assert.deepEqual(
    walk(root).filter((node) => node.className.split(" ").includes("tab")).map((node) => texts(node).join("")),
    ["全部", "人類", "半人神", "神", "惡魔"],
  );
  assert.equal(picks(root).length, 40);
  const scroll = walk(root).find((node) => node.className.includes("roster-scroll"));
  assert.equal(scroll.attrs["data-scroll"], "roster");
  assert.equal(walk(scroll).filter((node) => node.className.split(" ").includes("hero-pick")).length, 40);
  const seats = walk(root).find((node) => node.className === "seats");
  assert.equal(walk(seats).filter((node) => node.className === "seat" || node.className.startsWith("seat ")).length, 6);
  assert.equal(walk(seats).some((node) => node.className.split(" ").includes("hero-pick")), false);
  assert.equal(walk(root).filter((node) => node.className === "seat" || node.className.startsWith("seat ")).length, 6);

  const odysseus = picks(root).find((node) => node.attrs["data-hero"] === "odysseus");
  assert.equal(walk(odysseus).some((node) => node.tagName === "B"), false);
  assert.equal(texts(odysseus).includes(heroById("odysseus").token), false);
  assert.match(texts(odysseus).join("\n"), /歸航者 · 智計/);
  assert.match(texts(odysseus).join("\n"), /3／3／4／3／6/);

  assert.equal(setSelectFilter(session, "deity").ok, true);
  render(session);
  assert.deepEqual(picks(root).map((node) => node.attrs["data-hero"]), heroesForRace("deity").map((hero) => hero.id));
  assert.equal(setSelectFilter(session, "nope").ok, false);
  assert.equal(session.selectFilter, "deity");
  assert.equal(session.heroId, null);

  session.profile = {
    played: 2,
    wins: 1,
    losses: 0,
    recent: [{ heroName: "珀爾修斯", label: "勝", result: "win" }],
  };
  render(session);
  const record = texts(walk(root).find((node) => node.className.includes("record-bar"))).join("");
  assert.match(record, /場數/);
  assert.match(record, /2/);
  assert.match(record, /勝率/);
  assert.match(record, /50%/);
  assert.match(record, /上局　珀爾修斯/);
  assert.match(record, /勝/);
});

test("poseidon and athena previews show only their unique skills", async () => {
  const root = new Element("div");
  installDom(root);
  const { render } = await import("../js/render.js");
  const session = createSession();
  session.steam = { name: "測試" };
  session.mode = "solo";
  session.screen = "select";
  session.profile = { played: 0, wins: 0, losses: 0, recent: [] };
  selectRace(session, "deity");
  assert.equal(selectHero(session, "poseidon").ok, true);
  render(session);

  const meta = walk(root).find((node) => node.className.includes("hero-meta") && !node.className.includes("is-empty"));
  const metaText = texts(meta).join("\n");
  assert.match(metaText, /波塞冬/);
  assert.match(metaText, /潮湧/);
  assert.match(metaText, /本局一次，移除一個路障。/);
  assert.equal(metaText.includes("海王"), false);
  assert.equal(metaText.includes("智慧"), false);
  assert.equal(metaText.includes("未定"), false);
  assert.equal(walk(root).find((node) => node.className.includes("select-portrait")).attrs.src.endsWith("poseidon-cut.png"), true);
  const confirm = walk(root).find((node) => node.attrs["data-action"] === "confirm-hero");
  assert.equal(confirm.attrs.disabled, undefined);
  assert.equal(texts(confirm).join(""), "確定");
  assert.equal(walk(root).find((node) => node.attrs["data-select-clock"]).childNodes[0].text, "60");

  selectHero(session, "athena");
  render(session);
  const athena = texts(walk(root).find((node) => node.className.includes("hero-meta") && !node.className.includes("is-empty"))).join("\n");
  assert.match(athena, /戈耳工/);
  assert.match(athena, /其本回合不能移動或發起對戰。/);
  assert.equal(athena.includes("智慧"), false);
  assert.equal(athena.includes("未定"), false);

  session.heroId = "odysseus";
  session.raceId = "mortal";
  render(session);
  const home = texts(walk(root).find((node) => node.className.includes("hero-meta"))).join("\n");
  assert.match(home, /家門還未關嚴。這一擊，他先用腦子。/);
  assert.equal(walk(root).some((node) => node.className.includes("select-portrait")), false);
});

test("the select countdown locks the current hero and does not start the match", () => {
  const session = createSession();
  session.steam = { name: "測試" };
  session.mode = "solo";
  session.screen = "select";
  selectRace(session, "deity");
  selectHero(session, "poseidon");
  armSelectClock(session);
  assert.equal(selectSecondsLeft(session), 60);
  assert.equal(tickSelectClock(session, 2000).expired, false);
  assert.equal(selectSecondsLeft(session), 58);
  assert.equal(session.heroConfirmed, false);
  const done = tickSelectClock(session, 58000);
  assert.equal(done.expired, true);
  assert.equal(done.ok, true);
  assert.equal(session.heroConfirmed, true);
  assert.equal(session.screen, "select");
  assert.equal(session.table, null);

  const empty = createSession();
  empty.steam = { name: "測試" };
  empty.screen = "select";
  armSelectClock(empty);
  tickSelectClock(empty, 60000);
  assert.equal(empty.heroConfirmed, false);
  assert.equal(empty.heroId, null);
});
