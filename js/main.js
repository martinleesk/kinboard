import {
  beginMatch,
  beginSelect,
  browseHero,
  closeCodexHero,
  closeScreen,
  confirmMatch,
  confirmSelection,
  createSession,
  loginSession,
  openCodexHero,
  openScreen,
  openSettlement,
  praisePlayer,
  returnToSelect,
  selectHero,
  selectRace,
  setCodexFilter,
  setCodexSize,
  setMatchCount,
  toggleSetting,
} from "./flow.js";
import { playAiTurn } from "./table-ai.js";
import { browserStore, loadDossier, saveDossier, updateIdentity } from "./profile.js";
import {
  applyMapPans,
  nudgeMapPan,
  onMapPointerDown,
  onMapPointerMove,
  onMapPointerUp,
  resetMapPans,
} from "./map-pan.js";
import { render } from "./render.js";
import { addSteamFriend, inviteSteamFriend, loginSteam } from "./steam.js";
import {
  applyStory,
  attackSeat,
  cancelPlace,
  confirmPlace,
  armWalkRoll,
  continueHaunt,
  dismissRoll,
  endTurn,
  invokeGear,
  perform,
  rotatePlace,
  throwRoll,
  step,
} from "./table.js";

let app = createSession();
app.profile = loadDossier(browserStore());
app.voyages = app.profile.played;
app.wins = app.profile.wins;

function paint() {
  render(app);
  requestAnimationFrame(() => applyMapPans(document.querySelector("#app")));
}

function runAi() {
  let guard = 8;
  while (guard-- > 0 && app.table && app.screen === "play" && !app.table.winner && !app.table.pendingPlace && !app.table.haunt.pause && app.table.phase !== "story") {
    const seat = app.table.seats[app.table.active];
    if (!seat || seat.control !== "ai") break;
    playAiTurn(app.table);
  }
  if (app.table?.winner && app.screen === "play") settle();
}

function settle(outcome) {
  const first = app.screen !== "settle";
  const result = openSettlement(app, outcome);
  if (result.ok && first) saveDossier(browserStore(), app.profile);
  return result;
}

function apply(result) {
  if (result && result.ok === false) app.message = result.reason;
  else if (!result?.message) app.message = "";
  else app.message = result.message;
  runAi();
  paint();
}

function beginThrow(result) {
  if (!result || result.ok === false) return apply(result);
  const roll = app.table?.roll;
  if (!roll) return apply(result);
  roll.status = "rolling";
  paint();
  window.setTimeout(() => {
    if (app.table?.roll?.status === "rolling") {
      app.table.roll.status = "settled";
      paint();
    }
  }, 1200);
}

function onClick(event) {
  if (swallowClick) {
    swallowClick = false;
    return;
  }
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
  if (action === "codex-filter") return apply(setCodexFilter(app, trigger.dataset.filter));
  if (action === "codex-hero") return apply(openCodexHero(app, trigger.dataset.hero));
  if (action === "codex-back") return apply(closeCodexHero(app));
  if (action === "browse-hero") return apply(browseHero(app, trigger.dataset.hero));
  if (action === "codex-size-step") return apply(setCodexSize(app, trigger.dataset.size));
  if (action === "save-identity") {
    const name = document.querySelector("#display-name")?.value;
    const title = document.querySelector("#display-title")?.value;
    const result = updateIdentity(app.profile, name, title);
    if (!result.ok) return apply(result);
    app.profile = result.dossier;
    saveDossier(browserStore(), app.profile);
    app.message = "名稱同稱號已記低。";
    paint();
    return;
  }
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
    }).catch(() => {
      app.message = "Steam 邀請送唔出。";
      paint();
    });
    return;
  }
  if (action === "ready") {
    resetMapPans();
    apply(confirmMatch(app));
    document.documentElement.requestFullscreen?.().catch(() => {});
    return;
  }
  if (action === "settle") return apply(settle());
  if (action === "praise") return apply(praisePlayer(app, trigger.dataset.seat));
  if (action === "friend") {
    addSteamFriend(trigger.dataset.steam || app.steam?.steamid).then((result) => {
      app.friendNote = result.message || "已交俾 Steam 處理邀請。";
      paint();
    }).catch(() => {
      app.friendNote = "未偵測到 Steam。加好友會在 Steam 用戶端送出邀請。";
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
    const profile = app.profile;
    app = createSession();
    app.steam = steam;
    app.settings = settings;
    app.profile = profile;
    app.voyages = profile.played;
    app.wins = profile.wins;
    resetMapPans();
    paint();
    return;
  }
  if (action === "back-select") return apply(returnToSelect(app));

  if (app.screen !== "play" || !app.table) return;
  if (action === "continue") {
    apply(continueHaunt(app.table));
    return;
  }
  if (action === "dismiss-roll") {
    apply(dismissRoll(app.table));
    return;
  }
  const seat = app.table.seats[app.table.active];
  if (seat?.control !== "human") return;
  if (action === "rotate") apply(rotatePlace(app.table, Number(trigger.dataset.turns)));
  else if (action === "confirm") apply(confirmPlace(app.table, undefined, { arm: true }));
  else if (action === "cancel-place") apply(cancelPlace(app.table));
  else if (action === "roll" || action === "throw-roll") {
    if (app.table.roll?.status === "rolling") return;
    if (!app.table.roll && app.table.phase === "roll") armWalkRoll(app.table);
    beginThrow(throwRoll(app.table));
  }
  else if (action === "end") apply(endTurn(app.table));
  else if (action === "step") apply(step(app.table, trigger.dataset.realm, Number(trigger.dataset.x), Number(trigger.dataset.y)));
  else if (action === "attack") apply(attackSeat(app.table, trigger.dataset.seat));
  else if (action === "attack-foe") apply(perform(app.table, { type: "attack-foe", foeId: trigger.dataset.foe }));
  else if (action === "invoke-item") apply(invokeGear(app.table, "item"));
  else if (action === "invoke-curse") apply(invokeGear(app.table, "curse"));
  else if (action === "story") apply(applyStory(app.table, trigger.dataset.choice));
}

function syncFullscreen(on) {
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen?.();
}

let swallowClick = false;

document.addEventListener("click", onClick);
document.addEventListener("pointerdown", onMapPointerDown);
document.addEventListener("pointermove", onMapPointerMove);
document.addEventListener("pointerup", (event) => {
  if (onMapPointerUp(event)) swallowClick = true;
});
document.addEventListener("pointercancel", (event) => {
  onMapPointerUp(event);
});
document.addEventListener("keydown", (event) => {
  if (app.screen !== "play" || !app.table) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  const dx = event.key === "ArrowLeft" ? 56 : event.key === "ArrowRight" ? -56 : 0;
  const dy = event.key === "ArrowUp" ? 56 : event.key === "ArrowDown" ? -56 : 0;
  if (!dx && !dy) return;
  const realm = app.table.seats[app.table.active]?.realm || "heaven";
  nudgeMapPan(realm, dx, dy);
  applyMapPans(document.querySelector("#app"));
  event.preventDefault();
});
document.addEventListener("input", (event) => {
  const slider = event.target.closest("[data-action='codex-size']");
  if (!slider) return;
  const stage = document.querySelector(".codex-body");
  if (stage) stage.style.setProperty("--card-h", `${slider.value}px`);
  const read = document.querySelector(".size-read");
  if (read) read.textContent = slider.value;
  const portrait = document.querySelector(".hero-detail .portrait");
  if (portrait) portrait.style.height = `${Math.max(Number(slider.value), 420)}px`;
});
document.addEventListener("change", (event) => {
  const slider = event.target.closest("[data-action='codex-size']");
  if (!slider) return;
  apply(setCodexSize(app, slider.value));
});
paint();
