import { planEnemyActions } from "./ai.js";
import { render, renderCodex, renderRacePicker } from "./render.js";
import {
  beginRoll,
  commitRoll,
  endPlayerTurn,
  finishEnemyPhase,
  performAttack,
  tryAttack,
  tryMove,
  tryPlayCard,
} from "./rules.js";
import { coordLabel, createInitialState, pushLog } from "./state.js";

let state = { phase: "setup" };
let epoch = 0;
let timers = [];

function later(fn, ms) {
  const token = epoch;
  const id = setTimeout(() => {
    if (token !== epoch) return;
    fn();
  }, ms);
  timers.push(id);
}

function invalidate() {
  epoch += 1;
  for (const id of timers) clearTimeout(id);
  timers = [];
}

function paint() {
  render(state);
}

function applyResult(result) {
  if (!result.ok) state.message = result.reason;
  paint();
}

function onRoll() {
  const started = beginRoll(state);
  if (!started.ok) {
    applyResult(started);
    return;
  }
  const face = 1 + Math.floor(Math.random() * 6);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    commitRoll(state, face);
    paint();
    return;
  }

  let ticks = 0;
  const spin = () => {
    ticks += 1;
    state.dice = 1 + Math.floor(Math.random() * 6);
    paint();
    if (ticks < 8) later(spin, 70);
    else {
      commitRoll(state, face);
      paint();
    }
  };
  spin();
}

function onAttack() {
  applyResult(tryAttack(state, "player"));
}

function onCard(cardId) {
  applyResult(tryPlayCard(state, cardId));
}

function onEnd() {
  const result = endPlayerTurn(state);
  if (!result.ok) {
    applyResult(result);
    return;
  }
  paint();
  const actions = planEnemyActions(state);
  actions.forEach((action, index) => {
    later(() => {
      applyEnemyAction(action);
      paint();
    }, 420 + index * 480);
  });
}

function applyEnemyAction(action) {
  if (action.type === "roll") {
    const bonus = action.bonus || 0;
    state.dice = action.value;
    state.mp = action.value + bonus;
    state.units.enemy.extraMove = 0;
    pushLog(
      state,
      "enemy",
      bonus > 0
        ? `哨衛・維瑞克擲出 ${action.value}，混血另給 ${bonus} 點，共 ${state.mp}。`
        : `哨衛・維瑞克擲出 ${action.value}。`,
    );
    return;
  }
  if (action.type === "move") {
    state.units.enemy.row = action.row;
    state.units.enemy.col = action.col;
    state.mp = Math.max(0, state.mp - 1);
    pushLog(state, "enemy", `哨衛・維瑞克走到${coordLabel(action.row, action.col)}。`);
    return;
  }
  if (action.type === "attack") {
    const result = performAttack(state, "enemy");
    if (!result.ok) pushLog(state, "system", result.reason);
    return;
  }
  if (action.type === "end") finishEnemyPhase(state);
}

function resetLog() {
  const log = document.querySelector("#log");
  log.replaceChildren();
  log.dataset.count = "0";
}

function startMatch(raceId) {
  invalidate();
  state = createInitialState({ raceId });
  resetLog();
  paint();
}

function onRestart() {
  invalidate();
  state = { phase: "setup" };
  resetLog();
  paint();
}

function onCell(button) {
  if (state.busy || state.phase === "enemy" || state.winner) return;
  const row = Number(button.dataset.row);
  const col = Number(button.dataset.col);
  const result = button.dataset.unit === "enemy" ? tryAttack(state, "player") : tryMove(state, row, col);
  applyResult(result);
}

function onClick(event) {
  const trigger = event.target.closest("[data-action]");
  if (state.phase === "setup") {
    if (trigger?.dataset.action === "pick") startMatch(trigger.dataset.race);
    return;
  }
  const cell = event.target.closest("#board [data-row]");
  if (cell) {
    onCell(cell);
    return;
  }
  if (!trigger || trigger.disabled) return;
  const action = trigger.dataset.action;
  if (action === "roll") onRoll();
  else if (action === "attack") onAttack();
  else if (action === "end") onEnd();
  else if (action === "restart") onRestart();
  else if (action === "card") onCard(trigger.dataset.card);
}

document.addEventListener("click", onClick);
renderRacePicker();
renderCodex();
paint();
