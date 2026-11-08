import {
  beginMatch,
  beginSelect,
  confirmMatch,
  createSession,
  loginSession,
  openSettlement,
  praisePlayer,
  selectHero,
  selectRace,
  setMatchCount,
} from "./flow.js";
import { playAiTurn } from "./table-ai.js";
import { render } from "./render.js";
import { addSteamFriend, loginSteam } from "./steam.js";
import {
  applyStory,
  attackSeat,
  cancelPlace,
  confirmPlace,
  continueHaunt,
  endTurn,
  perform,
  rollSpeed,
  rotatePlace,
  step,
} from "./table.js";

let app = createSession();

function paint() {
  render(app);
}

function runAi() {
  let guard = 8;
  while (guard-- > 0 && app.table && app.screen === "play" && !app.table.winner && !app.table.pendingPlace && !app.table.haunt.pause && app.table.phase !== "story") {
    const seat = app.table.seats[app.table.active];
    if (!seat || seat.control !== "ai") break;
    playAiTurn(app.table);
  }
  if (app.table?.winner && app.screen === "play") openSettlement(app);
}

function apply(result) {
  if (result && result.ok === false) app.message = result.reason;
  else if (!result?.message) app.message = "";
  else app.message = result.message;
  runAi();
  paint();
}

function onClick(event) {
  const trigger = event.target.closest("[data-action]");
  if (!trigger || trigger.disabled) return;
  const action = trigger.dataset.action;

  if (action === "steam-login") {
    loginSteam().then((result) => {
      apply(loginSession(app, result.user));
      if (result.mock) app.message = "未偵測到 Steam 用戶端，已用本機登入。正式版會走 Steam。";
      paint();
    });
    return;
  }
  if (action === "begin-select") return apply(beginSelect(app));
  if (action === "race") return apply(selectRace(app, trigger.dataset.race));
  if (action === "hero") return apply(selectHero(app, trigger.dataset.hero));
  if (action === "begin-match") return apply(beginMatch(app));
  if (action === "count") return apply(setMatchCount(app, Number(trigger.dataset.count)));
  if (action === "invite") {
    app.message = "聯機席位尚未開放。單人會由電腦補上。";
    paint();
    return;
  }
  if (action === "ready") {
    apply(confirmMatch(app));
    document.documentElement.requestFullscreen?.().catch(() => {});
    return;
  }
  if (action === "settle") return apply(openSettlement(app));
  if (action === "praise") return apply(praisePlayer(app, trigger.dataset.seat));
  if (action === "friend") {
    addSteamFriend(trigger.dataset.steam || app.steam?.steamid).then((result) => {
      app.friendNote = result.message || "已交俾 Steam 處理邀請。";
      paint();
    });
    return;
  }
  if (action === "fullscreen") {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
    return;
  }
  if (action === "restart") {
    const steam = app.steam;
    app = createSession();
    app.steam = steam;
    paint();
    return;
  }
  if (action === "back-select") {
    app.screen = "select";
    paint();
    return;
  }

  if (app.screen !== "play" || !app.table) return;
  if (action === "continue") {
    apply(continueHaunt(app.table));
    return;
  }
  const seat = app.table.seats[app.table.active];
  if (seat?.control !== "human") return;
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
