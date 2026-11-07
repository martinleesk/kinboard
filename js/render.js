import { CARDS } from "./cards.js";
import { EXPLORE } from "./explore.js";
import { HEROES, passiveForHero } from "./heroes.js";
import { expandableSlots } from "./map.js";
import { inFightRange } from "./rules.js";
import { STORIES } from "./stories.js";
import { SYMBOLS, symbolSrc } from "./symbols.js";
import { REALMS, TILES, discoverCount, realmAt } from "./tiles.js";

const SIGIL_INK = { heaven: "#a07820", mortal: "#6e8b4a", hell: "#8c3a32" };

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function pipIndexes(value) {
  return { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[value] || [];
}

function dieFace(value) {
  if (!value) return h("div", { class: "die die-empty", "aria-hidden": "true" }, ["·"]);
  const on = new Set(pipIndexes(value));
  const pips = [];
  for (let i = 0; i < 9; i += 1) pips.push(h("span", { class: on.has(i) ? "pip" : "pip off" }));
  return h("div", { class: "die", "aria-hidden": "true" }, pips);
}

function hintFor(state) {
  if (state.message) return state.message;
  if (state.winner === "player") return "對手倒下了。海圖還在，人已經不擋路。";
  if (state.winner === "enemy") return "你倒下了。換一位英雄，可以再出航。";
  if (state.phase === "story") return "這座島要你選一條路。";
  if (state.phase === "roll" || state.rolling) return state.rolling ? "骰子還在海上轉。" : "先擲骰。點數是腳程。每回合可沿相連陸地揭開一塊。";
  if (!state.expanded && discoverCount(state.discover)) return "點陸地邊緣的空格。上方是天界，下方是地獄，印記決定抽到哪張牌。";
  if (state.units.enemy?.hp > 0) return "敵人與你相鄰時可以攻擊，也可以先打出一張牌。";
  if (state.mp > 0 && !state.moveLocked) return "點相鄰的陸地走過去。海洋不能踏。";
  return "可以出牌，或結束這一回合。";
}

export function render(state) {
  const heroScreen = document.querySelector("#hero-screen");
  const match = document.querySelector("#match");
  if (!state || state.phase === "hero") {
    heroScreen.hidden = false;
    match.hidden = true;
    document.querySelector("#story").hidden = true;
    document.querySelector("#overlay").hidden = true;
    renderHeroes();
    return;
  }
  heroScreen.hidden = true;
  match.hidden = false;
  renderMap(state);
  renderRoster(state);
  renderPreview(state);
  renderExplore(state);
  renderDie(state);
  renderActions(state);
  renderHand(state);
  renderHint(state);
  renderLog(state);
  renderStory(state);
  renderOverlay(state);
}

function renderHeroes() {
  const root = document.querySelector("#hero-screen");
  if (root.dataset.ready === "yes") return;
  root.dataset.ready = "yes";
  const grid = h("div", { class: "hero-grid" }, HEROES.map((hero) => {
    const passive = passiveForHero(hero);
    return h("button", {
      type: "button",
      class: `hero-card race-${hero.raceId}`,
      "data-action": "pick",
      "data-hero": hero.id,
    }, [
      h("img", { src: hero.portrait, alt: "" }),
      h("span", { class: "hero-kicker" }, [`${passive.name} · ${hero.epithet}`]),
      h("span", { class: "hero-name" }, [hero.name]),
      h("span", { class: "hero-en" }, [hero.english]),
      h("span", { class: "hero-passive" }, [`${passive.passiveName} · ${passive.hint}`]),
      h("span", { class: "hero-blurb" }, [hero.blurb]),
    ]);
  }));
  root.append(
    h("p", { class: "eyebrow" }, ["KINBOARD"]),
    h("h1", {}, ["神裔棋盤"]),
    h("p", { class: "lede" }, ["選一位英雄出航。故事不會在碼頭上決定，它會在你揭開海圖的時候自己找上門。"]),
    grid,
  );
}

function renderMap(state) {
  const board = document.querySelector("#map");
  const slots = expandableSlots(state.map, state.discover);
  const placed = Object.values(state.map);
  const xs = [...placed.map((tile) => tile.x), ...slots.map((slot) => slot.x)];
  const ys = [...placed.map((tile) => tile.y), ...slots.map((slot) => slot.y)];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const cols = maxX - minX + 1;
  board.style.gridTemplateColumns = `repeat(${cols}, minmax(128px, 1fr))`;
  board.style.gridTemplateRows = `repeat(${maxY - minY + 1}, minmax(128px, 1fr))`;

  const cells = [];
  for (const tile of placed) {
    const info = TILES[tile.typeId];
    const here = state.hero.x === tile.x && state.hero.y === tile.y;
    const foeHere = state.units.enemy?.hp > 0 && state.units.enemy.col === tile.x && state.units.enemy.row === tile.y;
    const sea = info.terrain === "sea";
    const realmName = REALMS[info.realm].name;
    cells.push(h("button", {
      type: "button",
      class: `tile realm-${info.realm}${sea ? " is-sea" : " is-land"}${here ? " is-hero" : ""}${foeHere ? " has-foe" : ""}`,
      style: `grid-column:${tile.x - minX + 1};grid-row:${tile.y - minY + 1}`,
      "data-action": "move",
      "data-x": tile.x,
      "data-y": tile.y,
      "aria-label": `${realmName}${sea ? "海洋，不能通行" : "陸地"}，印記${SYMBOLS[info.symbol].name}${here ? "，英雄在此" : ""}`,
    }, [
      h("img", { class: "tile-art", src: info.art, alt: "" }),
      h("img", { class: "tile-sigil", src: symbolSrc(info.symbol, SIGIL_INK[info.realm]), alt: "" }),
      here ? h("span", { class: "pawn hero-pawn" }, [state.units.player.token]) : null,
      foeHere ? h("span", { class: "pawn foe-pawn" }, [state.units.enemy.token]) : null,
    ]));
  }
  for (const slot of slots) {
    const realm = realmAt(slot.y);
    cells.push(h("button", {
      type: "button",
      class: `uncharted realm-${realm}`,
      style: `grid-column:${slot.x - minX + 1};grid-row:${slot.y - minY + 1}`,
      "data-action": "expand",
      "data-x": slot.x,
      "data-y": slot.y,
      "aria-label": `沿陸地揭開${REALMS[realm].name}`,
    }, [h("span", { class: "uncharted-mark" }, [REALMS[realm].name])]));
  }
  board.replaceChildren(...cells);
}

function sheet(unit, kicker) {
  const ratio = Math.max(0, Math.round((unit.hp / unit.maxHp) * 100));
  const extras = [];
  if (unit.bonusAtk) extras.push(`攻擊 +${unit.bonusAtk}`);
  if (unit.guard) extras.push(`減傷 ${unit.guard}`);
  if (unit.aegis) extras.push("第一擊抵消");
  if (unit.reflect) extras.push(`反彈 ${unit.reflect}`);
  return h("article", { class: `sheet ${unit.id}` }, [
    h("span", { class: `pawn ${unit.id === "player" ? "hero-pawn" : "foe-pawn"}` }, [unit.token]),
    h("div", {}, [
      h("p", { class: "sheet-kicker" }, [kicker]),
      h("h2", {}, [unit.name]),
      h("p", { class: "sheet-stats" }, [`生命 ${unit.hp}/${unit.maxHp} · 攻擊 ${unit.atk}${extras.length ? ` · ${extras.join(" · ")}` : ""}`]),
      h("div", { class: "hp", "aria-hidden": "true" }, [h("span", { style: `width:${ratio}%` })]),
    ]),
  ]);
}

function renderRoster(state) {
  const hero = HEROES.find((item) => item.id === state.hero.id);
  const passive = passiveForHero(hero);
  const cards = [
    sheet(state.units.player, `${passive.name} · ${passive.passiveName}`),
  ];
  if (state.units.enemy?.hp > 0) cards.push(sheet(state.units.enemy, "眼前的對手"));
  const root = document.querySelector("#roster");
  root.replaceChildren(
    h("div", { class: "roster-hero" }, [
      h("img", { src: hero.portrait, alt: "" }),
      h("div", {}, cards),
    ]),
  );
}

function exploreCard(card, kicker) {
  if (!card) return h("p", { class: "empty-hand" }, ["探索牌已經抽完。"]);
  return h("article", { class: `card explore-card kind-${card.kind}` }, [
    h("img", { class: "card-sigil", src: symbolSrc(card.symbol), alt: "" }),
    h("span", { class: "card-type" }, [kicker]),
    h("span", { class: "card-kicker" }, [card.typeLabel]),
    h("span", { class: "card-name" }, [card.name]),
    h("span", { class: "card-text" }, [card.text]),
  ]);
}

function renderExplore(state) {
  const slot = document.querySelector("#explore-stage");
  if (state.lastExplore && EXPLORE[state.lastExplore]) {
    slot.replaceChildren(exploreCard(EXPLORE[state.lastExplore], "印記對上的牌"));
    return;
  }
  slot.replaceChildren(h("p", { class: "empty-hand" }, ["揭開板塊時，抽與左下角印記相同的探索牌。"]));
}

function renderPreview(state) {
  const slot = document.querySelector("#next-tile");
  const cards = ["heaven", "mortal", "hell"].map((realm) => {
    const nextId = state.discover[realm]?.[0];
    const tile = nextId ? TILES[nextId] : null;
    return h("div", { class: `next-land realm-${realm}` }, [
      tile ? h("img", { src: tile.art, alt: "" }) : h("span", { class: "next-empty" }, ["—"]),
      h("div", {}, [
        h("p", { class: "sheet-kicker" }, [REALMS[realm].name]),
        h("p", { class: "next-name" }, [tile ? (tile.terrain === "sea" ? "海洋" : "陸地") : "這一界已揭完"]),
        h("p", {}, [tile ? `印記 ${SYMBOLS[tile.symbol].name}` : "不能再向這裡揭開"]),
      ]),
    ]);
  });
  slot.replaceChildren(...cards);
}

function renderDie(state) {
  document.querySelector("#dice-face").replaceChildren(dieFace(state.dice));
  const caption = document.querySelector("#dice-caption");
  if (state.rolling) caption.textContent = "擲骰中";
  else if (state.dice) caption.textContent = `你擲出 ${state.dice}${state.phase === "act" ? ` · 剩餘移動 ${state.mp}` : ""}`;
  else caption.textContent = "尚未擲骰";
}

function renderActions(state) {
  const foe = state.units.enemy;
  const canRoll = state.phase === "roll" && !state.busy && !state.winner;
  const canAttack = state.phase === "act" && !state.busy && !state.attacked && !state.winner
    && foe?.hp > 0 && inFightRange(state.units.player, foe);
  const canEnd = state.phase === "act" && !state.busy && !state.winner;
  document.querySelector("#roll-btn").disabled = !canRoll;
  document.querySelector("#attack-btn").disabled = !canAttack;
  document.querySelector("#end-btn").disabled = !canEnd;
}

function renderHand(state) {
  const hand = document.querySelector("#hand");
  if (state.hand.length === 0) {
    hand.replaceChildren(h("p", { class: "empty-hand" }, ["手牌已空。下回合會再抽。"]));
  } else {
    hand.replaceChildren(...state.hand.map((id) => {
      const card = CARDS[id];
      const disabled = state.phase !== "act" || state.busy || state.cardPlayed || state.winner;
      return h("button", {
        type: "button",
        class: `card type-${card.type}`,
        "data-action": "card",
        "data-card": card.id,
        disabled: disabled ? "disabled" : null,
      }, [
        h("img", { class: "card-sigil", src: symbolSrc(card.symbol), alt: "" }),
        h("span", { class: "card-type" }, [card.typeLabel]),
        h("span", { class: "card-name" }, [card.name]),
        h("span", { class: "card-text" }, [card.text]),
      ]);
    }));
  }
  document.querySelector("#discard-note").textContent =
    `牌庫 ${state.deck.length} · 棄牌 ${state.discarded.length} · 未揭板塊 ${discoverCount(state.discover)} · 探索 ${state.explore.length}`;
}

function renderHint(state) {
  document.querySelector("#hint").textContent = hintFor(state);
  document.querySelector("#turn-label").textContent = state.winner
    ? "旅程中止"
    : `第 ${state.turn} 回合 · ${state.phase === "roll" ? "擲骰" : state.phase === "story" ? "故事" : "行動"}`;
}

function renderLog(state) {
  const list = document.querySelector("#log");
  const seen = Number(list.dataset.count || 0);
  if (state.log.length < seen) {
    list.replaceChildren();
    list.dataset.count = "0";
  }
  const start = Number(list.dataset.count || 0);
  for (let i = start; i < state.log.length; i += 1) {
    const entry = state.log[i];
    list.append(h("li", { class: entry.kind }, [entry.text]));
  }
  list.dataset.count = String(state.log.length);
  if (state.log.length > start) {
    list.scrollTop = list.scrollHeight;
  }
}

function renderStory(state) {
  const modal = document.querySelector("#story");
  if (state.phase !== "story" || !state.pendingStory) {
    modal.hidden = true;
    return;
  }
  const story = STORIES[state.pendingStory];
  modal.hidden = false;
  modal.replaceChildren(h("div", { class: "story-card", role: "dialog", "aria-modal": "true" }, [
    h("img", { class: "story-banner", src: "./assets/ui/story-beacon.jpg", alt: "" }),
    h("img", { class: "meander-rule", src: "./assets/ui/meander.svg", alt: "" }),
    h("p", { class: "eyebrow" }, [story.myth]),
    h("h2", {}, [story.title]),
    h("p", { class: "story-text" }, [story.text]),
    h("div", { class: "choice-row" }, story.choices.map((choice) => h("button", {
      type: "button",
      class: "choice",
      "data-action": "story",
      "data-choice": choice.id,
    }, [
      h("span", { class: "card-name" }, [choice.label]),
      h("span", { class: "card-text" }, [choice.detail]),
    ]))),
  ]));
}

function renderOverlay(state) {
  const overlay = document.querySelector("#overlay");
  if (!state.winner) {
    overlay.hidden = true;
    return;
  }
  overlay.hidden = false;
  document.querySelector("#overlay-title").textContent = state.winner === "player" ? "航路清了" : "英雄倒下了";
  document.querySelector("#overlay-text").textContent = state.winner === "player"
    ? "這一戰打完了。海圖上還有沒寫完的神話。"
    : "可以回到碼頭，換一位英雄再試。";
}
