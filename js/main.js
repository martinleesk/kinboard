import { playAiTurn } from "./table-ai.js";
import { render } from "./render.js";
import {
  applyStory,
  attackSeat,
  cancelPlace,
  confirmPlace,
  continueHaunt,
  createTable,
  endTurn,
  perform,
  rollSpeed,
  rotatePlace,
  step,
} from "./table.js";

const HERO_CYCLE = ["heracles", "perseus", "zeus", "hades"];

let app = freshLobby();

function freshLobby() {
  return {
    screen: "lobby",
    count: 4,
    selected: 0,
    message: "",
    seats: [
      { control: "human", heroId: "heracles" },
      { control: "ai", heroId: "perseus" },
      { control: "ai", heroId: "zeus" },
      { control: "ai", heroId: "hades" },
    ],
    table: null,
  };
}

function paint() {
  render(app);
}

function runAi() {
  let guard = 8;
  while (guard-- > 0 && app.table && !app.table.winner && !app.table.pendingPlace && !app.table.haunt.pause && app.table.phase !== "story") {
    const seat = app.table.seats[app.table.active];
    if (!seat || seat.control !== "ai") break;
    playAiTurn(app.table);
  }
}

function apply(result) {
  if (result && result.ok === false) app.message = result.reason;
  else app.message = "";
  runAi();
  paint();
}

function onClick(event) {
  const trigger = event.target.closest("[data-action]");
  if (!trigger || trigger.disabled) return;
  const action = trigger.dataset.action;
  if (action === "count") {
    const count = Number(trigger.dataset.count);
    app.count = count;
    while (app.seats.length < count) {
      app.seats.push({ control: "ai", heroId: HERO_CYCLE[app.seats.length % HERO_CYCLE.length] });
    }
    app.seats = app.seats.slice(0, count);
    if (app.selected >= count) app.selected = count - 1;
    paint();
    return;
  }
  if (action === "select-seat") {
    app.selected = Number(trigger.dataset.seat);
    paint();
    return;
  }
  if (action === "control") {
    const seat = app.seats[Number(trigger.dataset.seat)];
    seat.control = seat.control === "human" ? "ai" : "human";
    paint();
    return;
  }
  if (action === "pick") {
    app.seats[app.selected].heroId = trigger.dataset.hero;
    paint();
    return;
  }
  if (action === "start") {
    if (!app.seats.some((seat) => seat.control === "human")) {
      app.message = "至少留一位人手。其餘由電腦補上。";
      paint();
      return;
    }
    app.table = createTable({ seats: app.seats });
    app.screen = "table";
    app.message = "";
    document.documentElement.requestFullscreen?.().catch(() => {});
    runAi();
    paint();
    return;
  }
  if (action === "fullscreen") {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
    return;
  }
  if (action === "restart") {
    app = freshLobby();
    paint();
    return;
  }
  if (!app.table) return;
  if (action === "continue") {
    apply(continueHaunt(app.table));
    return;
  }
  const seat = app.table.seats[app.table.active];
  if (seat?.control !== "human" && action !== "restart") return;
  if (action === "rotate") apply(rotatePlace(app.table, Number(trigger.dataset.turns)));
  else if (action === "confirm") apply(confirmPlace(app.table));
  else if (action === "cancel-place") apply(cancelPlace(app.table));
  else if (action === "roll") apply(rollSpeed(app.table));
  else if (action === "end") apply(endTurn(app.table));
  else if (action === "step") apply(step(app.table, trigger.dataset.realm, Number(trigger.dataset.x), Number(trigger.dataset.y)));
  else if (action === "attack") apply(attackSeat(app.table, trigger.dataset.seat));
  else if (action === "attack-foe") apply(perform(app.table, { type: "attack-foe", foeId: trigger.dataset.foe }));
  else if (action === "story") apply(applyStory(app.table, trigger.dataset.choice));
}

document.addEventListener("click", onClick);
paint();
