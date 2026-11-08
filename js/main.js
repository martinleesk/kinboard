import {
  beginMatch,
  beginSelect,
  closeScreen,
  confirmMatch,
  confirmSelection,
  createSession,
  loginSession,
  openScreen,
  openSettlement,
  praisePlayer,
  returnToSelect,
  selectHero,
  selectRace,
  setMatchCount,
  toggleSetting,
} from "./flow.js";
import { playAiTurn } from "./table-ai.js";
import { render } from "./render.js";
import { addSteamFriend, inviteSteamFriend, loginSteam } from "./steam.js";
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
  if (action === "confirm-hero") {
    const confirmed = confirmSelection(app);
    if (!confirmed.ok) return apply(confirmed);
    return apply(beginMatch(app));
  }
  if (action === "menu") return apply(openScreen(app, trigger.dataset.screen));
  if (action === "menu-back") return apply(closeScreen(app));
  if (action === "setting") {
    const result = toggleSetting(app, trigger.dataset.setting);
    if (result.ok && trigger.dataset.setting === "fullscreen") syncFullscreen(app.settings.fullscreen);
    return apply(result);
  }
  if (action === "count") return apply(setMatchCount(app, Number(trigger.dataset.count)));
  if (action === "invite-friend" || action === "invite") {
    inviteSteamFriend().then((result) => {
      app.message = result.message;
      paint();
    });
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
    const next = !document.fullscreenElement;
    app.settings.fullscreen = next;
    syncFullscreen(next);
    paint();
    return;
  }
  if (action === "restart") {
    const steam = app.steam;
    const settings = app.settings;
    const voyages = app.voyages;
    const wins = app.wins;
    app = createSession();
    app.steam = steam;
    app.settings = settings;
    app.voyages = voyages;
    app.wins = wins;
    paint();
    return;
  }
  if (action === "back-select") return apply(returnToSelect(app));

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

function syncFullscreen(on) {
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen?.();
}

document.addEventListener("click", onClick);
paint();
