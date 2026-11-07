import { CARD_LIST, CARDS } from "./cards.js";
import { RACE_LIST, RACES } from "./races.js";
import { cellView, recommendedStep, statusHint } from "./rules.js";
import { COLS, ROWS, coordLabel } from "./state.js";

const TERRAIN_LABEL = {
  plain: "沙地",
  ruin: "遺跡",
  grove: "林地",
};

const STEPS = [
  { id: "roll", label: "擲骰" },
  { id: "act", label: "移動／攻擊" },
  { id: "card", label: "出牌" },
  { id: "end", label: "結束回合" },
];

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function raceLine(unit) {
  const race = RACES[unit.raceId];
  return `${race.name}・被動「${race.passiveName}」尚未實作`;
}

function stepBucket(state) {
  const step = recommendedStep(state);
  if (step === "move" || step === "attack") return "act";
  return step;
}

function stepClass(id, state) {
  if (state.phase === "enemy" || state.phase === "over" || state.winner) return "done";
  if (stepBucket(state) === id) return "current";
  if (id === "roll" && state.phase === "act") return "done";
  if (id === "card" && state.cardPlayed) return "done";
  if (id === "act" && state.phase === "act" && state.attacked && state.mp === 0) return "done";
  return "todo";
}

function pipIndexes(value) {
  const map = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  return map[value] || [];
}

function dieFace(value) {
  if (!value) {
    return h("div", { class: "die die-empty", "aria-hidden": "true" }, ["？"]);
  }
  const on = new Set(pipIndexes(value));
  const pips = [];
  for (let i = 0; i < 9; i += 1) {
    pips.push(h("span", { class: on.has(i) ? "pip" : "pip off" }));
  }
  return h("div", { class: "die", "aria-hidden": "true" }, pips);
}

export function render(state) {
  renderSteps(state);
  renderBoard(state);
  renderHint(state);
  renderUnits(state);
  renderDice(state);
  renderActions(state);
  renderHand(state);
  renderLog(state);
  renderOverlay(state);
}

function renderSteps(state) {
  const list = document.querySelector("#steps");
  list.replaceChildren(
    ...STEPS.map((step, index) =>
      h("li", { class: stepClass(step.id, state) }, [`${index + 1}. ${step.label}`]),
    ),
  );
}

function renderBoard(state) {
  const board = document.querySelector("#board");
  const cells = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const view = cellView(state, row, col);
      const classes = ["cell", `terrain-${view.terrain}`];
      if (view.reachable) classes.push("is-reachable");
      if (view.target) classes.push("is-target");
      if (view.unit?.id === "player") classes.push("has-player");
      if (view.unit?.id === "enemy") classes.push("has-enemy");

      const labelParts = [coordLabel(row, col), TERRAIN_LABEL[view.terrain]];
      if (view.unit) labelParts.push(`${view.unit.name}，生命 ${view.unit.hp}`);
      if (view.reachable) labelParts.push("可移動");
      if (view.target) labelParts.push("可攻擊");

      const kids = [];
      if (view.unit) {
        kids.push(
          h("span", { class: `token ${view.unit.id}` }, [
            view.unit.token,
            h("span", { class: "hp-badge" }, [String(view.unit.hp)]),
          ]),
        );
      } else if (view.terrain !== "plain") {
        kids.push(h("span", { class: "terrain-mark" }, [view.terrain === "ruin" ? "址" : "林"]));
      }

      cells.push(
        h(
          "button",
          {
            type: "button",
            class: classes.join(" "),
            "data-row": row,
            "data-col": col,
            "data-unit": view.unit?.id || "",
            "aria-label": labelParts.join("，"),
          },
          kids,
        ),
      );
    }
  }
  board.replaceChildren(...cells);
}

function renderHint(state) {
  document.querySelector("#hint").textContent = statusHint(state);
}

function renderUnits(state) {
  const root = document.querySelector("#units");
  root.replaceChildren(unitCard(state, "player"), unitCard(state, "enemy"));
}

function unitCard(state, id) {
  const unit = state.units[id];
  const active = (state.side === id && state.phase !== "over") || (state.winner === id);
  const extras = [];
  if (id === "player" && state.phase === "act") extras.push(`移動 ${state.mp}`);
  if (unit.bonusAtk) extras.push(`攻擊加成 +${unit.bonusAtk}`);
  if (unit.guard) extras.push(`減傷 ${unit.guard}`);
  const ratio = Math.max(0, Math.round((unit.hp / unit.maxHp) * 100));

  return h("article", { class: `unit-card ${id}${active ? " is-active" : ""}` }, [
    h("div", { class: "unit-top" }, [
      h("span", { class: `token ${id}` }, [unit.token]),
      h("div", {}, [
        h("h2", {}, [unit.name]),
        h("p", {}, [raceLine(unit)]),
      ]),
    ]),
    h("div", { class: "hp", "aria-hidden": "true" }, [h("span", { style: `width:${ratio}%` })]),
    h("p", { class: "stats" }, [
      `生命 ${unit.hp}/${unit.maxHp}・攻擊 ${unit.atk}${extras.length ? `・${extras.join("・")}` : ""}`,
    ]),
  ]);
}

function renderDice(state) {
  const slot = document.querySelector("#dice-face");
  slot.replaceChildren(dieFace(state.dice));
  const caption = document.querySelector("#dice-caption");
  if (state.rolling) caption.textContent = "擲骰中";
  else if (state.phase === "enemy" && state.dice) caption.textContent = `哨衛擲出 ${state.dice}`;
  else if (state.dice) caption.textContent = `你擲出 ${state.dice}`;
  else caption.textContent = "尚未擲骰";
  slot.setAttribute("aria-label", caption.textContent);
}

function renderActions(state) {
  const player = state.units.player;
  const enemy = state.units.enemy;
  const canRoll = state.phase === "roll" && !state.busy && !state.winner;
  const canAttack =
    state.phase === "act" &&
    !state.busy &&
    !state.attacked &&
    !state.winner &&
    enemy.hp > 0 &&
    Math.abs(player.row - enemy.row) + Math.abs(player.col - enemy.col) === 1;
  const canEnd = state.phase === "act" && !state.busy && !state.winner;

  document.querySelector("#roll-btn").disabled = !canRoll;
  document.querySelector("#attack-btn").disabled = !canAttack;
  document.querySelector("#end-btn").disabled = !canEnd;
}

function renderHand(state) {
  const hand = document.querySelector("#hand");
  const note = document.querySelector("#discard-note");
  if (state.hand.length === 0) {
    hand.replaceChildren(h("p", { class: "empty-hand" }, ["手牌已空。抽牌尚未實作，打出的牌不會回來。"]));
  } else {
    hand.replaceChildren(
      ...state.hand.map((id) => {
        const card = CARDS[id];
        const disabled = state.phase !== "act" || state.busy || state.cardPlayed || Boolean(state.winner);
        return h(
          "button",
          {
            type: "button",
            class: `card type-${card.type}`,
            "data-action": "card",
            "data-card": card.id,
            disabled: disabled ? "disabled" : null,
          },
          [
            h("span", { class: "card-type" }, [card.typeLabel]),
            h("span", { class: "card-name" }, [card.name]),
            h("span", { class: "card-text" }, [card.text]),
          ],
        );
      }),
    );
  }

  if (state.discarded.length === 0) {
    note.textContent = "每回合限出一張。牌庫與抽牌還沒接上。";
  } else {
    const names = state.discarded.map((id) => CARDS[id].name).join("、");
    note.textContent = `已打出：${names}。這些牌本局不會回到手牌。`;
  }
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
    requestAnimationFrame(() => {
      list.scrollTop = list.scrollHeight;
    });
  }
}

function renderOverlay(state) {
  const overlay = document.querySelector("#overlay");
  if (!state.winner) {
    overlay.hidden = true;
    return;
  }
  overlay.hidden = false;
  document.querySelector("#overlay-title").textContent =
    state.winner === "player" ? "哨衛倒下了" : "旅者倒下了";
  document.querySelector("#overlay-text").textContent =
    state.winner === "player"
      ? "骨架回合是通的。神諭、牌庫與多人連線都還沒寫。"
      : "維瑞克先打到你。下一局可以先舉盾，再靠近。";
}

export function renderCodex() {
  const root = document.querySelector("#codex-body");
  const races = h("ul", {}, RACE_LIST.map((race) =>
    h("li", {}, [`${race.name}・${race.passiveName}（${race.hook}）：${race.hint}`]),
  ));
  const cards = h("ul", {}, CARD_LIST.map((card) =>
    h("li", {}, [`${card.typeLabel}・${card.name}：${card.text}`]),
  ));
  root.replaceChildren(
    h("h3", {}, ["四種種族"]),
    h("p", {}, ["這一局只用到半人神與惡魔。凡人與神留在資料裡，給之後的單位。"]),
    races,
    h("h3", {}, ["三種卡牌"]),
    h("p", {}, ["武器、防具、技能各一張樣卡。沒有牌庫。"]),
    cards,
  );
}
