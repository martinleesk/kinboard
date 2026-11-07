import { endCampaignTurn, moveHero, placeTile, spawnFoe } from "./map.js";
import { render } from "./render.js";
import { beginRoll, commitRoll, tryAttack, tryPlayCard } from "./rules.js";
import { createCampaign } from "./state.js";
import { applyStoryChoice } from "./stories.js";

let state = { phase: "hero" };
let epoch = 0;
const timers = [];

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
  timers.length = 0;
}

function resetLog() {
  const log = document.querySelector("#log");
  if (!log) return;
  log.replaceChildren();
  log.dataset.count = "0";
}

function paint() {
  render(state);
}

function applyResult(result) {
  if (result && !result.ok) state.message = result.reason;
  paint();
}

function onPick(heroId) {
  invalidate();
  state = createCampaign({ heroId });
  resetLog();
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

function onRestart() {
  invalidate();
  state = { phase: "hero" };
  resetLog();
  paint();
}

function onStory(choiceId) {
  applyResult(applyStoryChoice(state, choiceId, spawnFoe));
}

function onClick(event) {
  const trigger = event.target.closest("[data-action]");
  if (!trigger || trigger.disabled) return;
  const action = trigger.dataset.action;
  if (state.phase === "hero") {
    if (action === "pick") onPick(trigger.dataset.hero);
    return;
  }
  if (action === "pick") return;
  if (action === "roll") onRoll();
  else if (action === "attack") applyResult(tryAttack(state, "player"));
  else if (action === "end") applyResult(endCampaignTurn(state));
  else if (action === "restart") onRestart();
  else if (action === "card") applyResult(tryPlayCard(state, trigger.dataset.card));
  else if (action === "expand") applyResult(placeTile(state, Number(trigger.dataset.x), Number(trigger.dataset.y)));
  else if (action === "move") applyResult(moveHero(state, Number(trigger.dataset.x), Number(trigger.dataset.y)));
  else if (action === "story") onStory(trigger.dataset.choice);
}

document.addEventListener("click", onClick);
paint();
