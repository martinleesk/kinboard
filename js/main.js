import {
  beginMode,
  beginSelect,
  browseHero,
  closeCodexHero,
  closeScreen,
  confirmSelection,
  createSession,
  enterHub,
  loginSession,
  openCodexHero,
  openScreen,
  openSettlement,
  praisePlayer,
  previewMode,
  readyStart,
  returnToMode,
  returnToSelect,
  selectHero,
  selectRace,
  setSelectFilter,
  armSelectClock,
  tickSelectClock,
  selectSecondsLeft,
  setCodexFilter,
  setCodexSize,
  setMatchCount,
  setTurnSeconds,
  toggleSetting,
  syncTurnClock,
  turnBudgetSeconds,
} from "./flow.js";
import { dismissOwnContinue, pickAction } from "./table-ai.js";
import { browserStore, loadDossier, saveDossier, updateIdentity } from "./profile.js";
import { applyPortrait, portraitCatalog } from "./portraits.js";
import {
  applyMapPans,
  onMapPointerDown,
  onMapPointerMove,
  onMapPointerUp,
  resetMapPans,
} from "./map-pan.js";
import {
  applyCamera,
  nudgePan,
  nudgeYaw,
  nudgeZoom,
  onBoardContextMenu,
  onBoardPointerDown,
  onBoardPointerMove,
  onBoardPointerUp,
  onBoardWheel,
  resetCamera,
} from "./board-cam.js";
import { syncHeroStage } from "./hero-stage.js";
import { heroById } from "./heroes.js";
import { render } from "./render.js";
import { addSteamFriend, inviteSteamFriend, loginSteam } from "./steam.js";
import {
  TABLE_CARDS,
  applyStory,
  assignHarm,
  attackSeat,
  cancelPlace,
  castAiCouncilVotes,
  castCouncilVote,
  closeSurrender,
  commandLesserDemon,
  confirmPlace,
  continueHaunt,
  dismissBattle,
  dismissCouncil,
  dismissTrial,
  concedeTurn,
  dismissRoll,
  endTurn,
  invokeGear,
  legalMoves,
  perform,
  playCard,
  requestSurrender,
  resolveGear,
  rotatePlace,
  stageBoardReview,
  submitAiTrialCards,
  submitTrialCard,
  throwRoll,
  step,
} from "./table.js";

let app = createSession();
app.profile = loadDossier(browserStore());
app.voyages = app.profile.played;
app.wins = app.profile.wins;

function paint() {
  if (app.screen === "select" && !app.selectClock) armSelectClock(app);
  if (app.screen !== "select") app.hoverHeroId = null;
  const scroller = document.querySelector(".select-07 .roster-scroll");
  const scrollTop = scroller ? scroller.scrollTop : null;
  render(app);
  if (scrollTop != null) {
    const next = document.querySelector(".select-07 .roster-scroll");
    if (next) next.scrollTop = scrollTop;
  }
  fitSelectStage();
  syncHeroStage(document);
  requestAnimationFrame(() => {
    fitSelectStage();
    applyMapPans(document.querySelector("#app"));
  });
}

function fitSelectStage() {
  const fit = document.querySelector(".select-07 .select-fit");
  const screen = fit?.querySelector(":scope > .screen") || fit?.querySelector(".screen");
  if (!fit || !screen) return;
  const scale = Math.min(1, fit.clientWidth / 1920, fit.clientHeight / 1080);
  if (!Number.isFinite(scale) || scale <= 0) return;
  screen.style.transform = `scale(${scale})`;
}

let aiLock = false;

function syncClock(force) {
  const table = app.table;
  const seat = table?.seats?.[table.active];
  if (!table || !seat || table.winner || table.phase === "over") return;
  const seconds = turnBudgetSeconds(table.turn, app.settings?.turnSeconds);
  app.clock = syncTurnClock(app.clock, seat.id, table.turn, seconds, force);
}

function canAiAct() {
  const table = app.table;
  if (aiLock || !table || app.screen !== "play" || table.winner || table.phase === "over") return false;
  if (table.pendingPlace || table.phase === "story" || table.pendingStory || table.surrender?.open || table.trial || table.council) return false;
  if (table.pendingHarm) {
    const loser = table.seats.find((seat) => seat.id === table.pendingHarm.seatId)
      || table.foes?.find((foe) => foe.id === table.pendingHarm.seatId);
    return loser?.control === "ai";
  }
  if (table.roll?.status === "armed") return table.seats[table.active]?.control === "ai";
  if (table.roll?.status === "rolling" || table.roll?.status === "settled") return false;
  if (table.battle && table.seats[table.active]?.control !== "ai") return false;
  if (table.pendingGear) {
    const owner = table.seats.find((seat) => seat.id === table.pendingGear.seatId);
    return owner?.control === "ai";
  }
  const seat = table.seats[table.active];
  return Boolean(seat && seat.control === "ai");
}

function gearScore(card) {
  return (card?.bonusAtk || 0) + (card?.guard || 0);
}

function kickAi() {
  const table = app.table;
  if (table?.trial?.status === "collect") {
    const submitted = submitAiTrialCards(table);
    if (submitted.ok && submitted.count > 0) paint();
    return;
  }
  if (table?.council?.status === "voting") {
    const voted = castAiCouncilVotes(table);
    if (voted.ok && voted.count > 0) paint();
    return;
  }
  if (table?.trial || table?.council) return;
  const roll = table?.roll;
  if (roll?.status === "settled") {
    const seat = table.seats?.[table.active];
    const ownAi = Boolean(
      seat
      && seat.control === "ai"
      && (!roll.seatId || roll.seatId === seat.id)
      && table.phase !== "story"
      && !table.pendingStory,
    );
    if (ownAi && !aiLock) {
      aiLock = true;
      window.setTimeout(() => {
        dismissOwnContinue(app.table);
        aiLock = false;
        syncClock(false);
        paint();
        kickAi();
      }, 700);
    }
    return;
  }
  if (!canAiAct()) {
    if (app.table?.winner && app.screen === "play") settle();
    return;
  }
  if (table.pendingGear) {
    const pending = table.pendingGear;
    const holder = table.seats.find((seat) => seat.id === pending.seatId);
    const incoming = TABLE_CARDS[pending.cardId];
    const current = TABLE_CARDS[holder?.gear?.[pending.slot]];
    resolveGear(table, gearScore(incoming) >= gearScore(current) ? "replace" : "discard");
    paint();
    kickAi();
    return;
  }
  const seat = table.seats[table.active];
  if (table.pendingHarm) {
    const loser = table.seats.find((item) => item.id === table.pendingHarm.seatId)
      || table.foes?.find((foe) => foe.id === table.pendingHarm.seatId);
    const keys = ["might", "guard", "speed", "spirit", "mind"];
    const key = keys.filter((item) => loser.axes[item] > 1).sort((a, b) => loser.axes[b] - loser.axes[a])[0] || "guard";
    assignHarm(table, key);
    paint();
    kickAi();
    return;
  }
  if (table.roll?.status === "armed") {
    throwRoll(table);
    presentRollAnimation(() => kickAi());
    return;
  }
  if (table.phase === "story") {
    applyStory(table, "beacon");
    paint();
    kickAi();
    return;
  }
  const options = legalMoves(table, seat);
  if (!seat || seat.defeated || (seat.speed <= 0 && !options.some((move) => move.type !== "move" && move.type !== "develop" && move.type !== "cross"))) {
    endTurn(table);
    syncClock(true);
    paint();
    kickAi();
    return;
  }
  const action = pickAction(table, seat);
  if (!action || action.type === "end") {
    seat.aiPlayedCard = false;
    endTurn(table);
    syncClock(true);
    paint();
    kickAi();
    return;
  }
  const result = action.type === "play-card"
    ? (seat.aiPlayedCard = true, playCard(table, action.cardId))
    : perform(table, action);
  if (!result?.ok) {
    seat.aiPlayedCard = false;
    endTurn(table);
    syncClock(true);
  }
  paint();
  if (table.battle) {
    aiLock = true;
    window.setTimeout(() => {
      dismissBattle(app.table);
      aiLock = false;
      paint();
      kickAi();
    }, 900);
    return;
  }
  aiLock = true;
  const stride = result?.type === "move" || result?.type === "cross";
  window.setTimeout(() => {
    aiLock = false;
    kickAi();
  }, stride ? 720 : 280);
}

function presentRollAnimation(done) {
  const roll = app.table?.roll;
  if (!roll) {
    done();
    return;
  }
  roll.status = "rolling";
  aiLock = true;
  paint();
  window.setTimeout(() => {
    if (app.table?.roll) app.table.roll.status = "settled";
    paint();
    window.setTimeout(() => {
      if (app.table?.roll?.status === "settled") dismissRoll(app.table);
      aiLock = false;
      paint();
      done();
    }, 900);
  }, 1200);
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
  syncClock(false);
  paint();
  kickAi();
}

function beginThrow(result) {
  if (!result || result.ok === false) return apply(result);
  const roll = app.table?.roll;
  if (!roll) return apply(result);
  presentRollAnimation(() => kickAi());
}

function expireTurn() {
  const table = app.table;
  if (!table || table.winner || aiLock || app.screen !== "play") return;
  if (table.surrender?.open || table.phase === "story" || table.pendingStory) return;
  const beforeId = table.seats[table.active]?.id;
  const beforeTurn = table.turn;
  const result = concedeTurn(table);
  const advanced = Boolean(result?.ok) && (table.turn !== beforeTurn || table.seats[table.active]?.id !== beforeId);
  if (!advanced) {
    app.message = "回合時間到。";
    if (app.clock) app.clock.left = 1000;
    paint();
    return;
  }
  app.message = "";
  app.clock = null;
  syncClock(true);
  paint();
  kickAi();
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
  if (action === "enter-hub") return apply(enterHub(app));
  if (action === "begin-mode") return apply(beginMode(app));
  if (action === "choose-mode") return apply(previewMode(app, trigger.dataset.mode));
  if (action === "confirm-mode") return apply(beginSelect(app));
  if (action === "back-mode") return apply(returnToMode(app));
  if (action === "race") return apply(selectRace(app, trigger.dataset.race));
  if (action === "roster-filter") return apply(setSelectFilter(app, trigger.dataset.filter));
  if (action === "hero") {
    const hero = heroById(trigger.dataset.hero);
    if (!hero) return apply({ ok: false, reason: "沒有這人物。" });
    if (app.raceId !== hero.raceId) {
      const raced = selectRace(app, hero.raceId);
      if (!raced.ok) return apply(raced);
    }
    app.hoverHeroId = null;
    return apply(selectHero(app, hero.id));
  }
  if (action === "confirm-hero") return apply(confirmSelection(app));
  if (action === "turn-seconds") return apply(setTurnSeconds(app, trigger.dataset.seconds));
  if (action === "menu") return apply(openScreen(app, trigger.dataset.screen));
  if (action === "menu-back") return apply(closeScreen(app));
  if (action === "codex-filter") return apply(setCodexFilter(app, trigger.dataset.filter));
  if (action === "codex-hero") return apply(openCodexHero(app, trigger.dataset.hero));
  if (action === "codex-back") return apply(closeCodexHero(app));
  if (action === "codex-lobby") {
    closeCodexHero(app);
    return apply(enterHub(app));
  }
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
  if (action === "portrait-open") {
    app.portraitOpen = !app.portraitOpen;
    paint();
    return;
  }
  if (action === "portrait-close") {
    app.portraitOpen = false;
    paint();
    return;
  }
  if (action === "portrait-pick") {
    const catalog = portraitCatalog(app.steam?.avatar);
    const result = applyPortrait(app.profile, trigger.dataset.portrait, catalog);
    if (!result.ok) return apply(result);
    app.profile = result.dossier;
    saveDossier(browserStore(), app.profile);
    app.portraitOpen = false;
    app.message = "";
    paint();
    return;
  }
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
    resetCamera();
    app.clock = null;
    apply(readyStart(app));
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
    if (steam) app.screen = "hub";
    app.clock = null;
    resetMapPans();
    resetCamera();
    paint();
    return;
  }
  if (action === "back-select") return apply(returnToSelect(app));

  if (app.screen !== "play" || !app.table) return;
  if (action === "cam-yaw") {
    nudgeYaw(Number(trigger.dataset.turns) || 45);
    applyCamera(document.querySelector(".glass-stage"));
    paint();
    return;
  }
  if (action === "cam-zoom") {
    nudgeZoom(Number(trigger.dataset.factor) || 1.1);
    applyCamera(document.querySelector(".glass-stage"));
    paint();
    return;
  }
  if (action === "cam-reset") {
    resetCamera();
    applyCamera(document.querySelector(".glass-stage"));
    paint();
    return;
  }
  if (action === "surrender") {
    const result = requestSurrender(app.table);
    if (result?.ok === false) app.message = result.reason;
    paint();
    return;
  }
  if (action === "surrender-close") {
    const result = closeSurrender(app.table);
    if (result?.passed) return apply(settle("ended"));
    paint();
    return;
  }
  if (action === "dismiss-battle") {
    apply(dismissBattle(app.table));
    return;
  }
  if (action === "trial-submit") {
    const human = app.table.seats.find((item) => item.control === "human");
    if (!human) return;
    const cardId = trigger.dataset.card || null;
    apply(submitTrialCard(app.table, human.id, cardId));
    return;
  }
  if (action === "trial-dismiss") {
    apply(dismissTrial(app.table));
    return;
  }
  if (action === "council-vote") {
    const human = app.table.seats.find((item) => item.control === "human");
    if (!human) return;
    apply(castCouncilVote(app.table, human.id, trigger.dataset.choice));
    return;
  }
  if (action === "council-dismiss") {
    apply(dismissCouncil(app.table));
    return;
  }
  if (action === "assign") {
    apply(assignHarm(app.table, trigger.dataset.axis));
    return;
  }
  if (action === "play-card") {
    const seat = app.table.seats[app.table.active];
    if (seat?.control !== "human") return;
    apply(playCard(app.table, trigger.dataset.card));
    return;
  }
  if (action === "continue") {
    apply(continueHaunt(app.table));
    return;
  }
  if (action === "dismiss-roll") {
    apply(dismissRoll(app.table));
    return;
  }
  if (action === "gear-replace") return apply(resolveGear(app.table, "replace"));
  if (action === "gear-discard") return apply(resolveGear(app.table, "discard"));
  const seat = app.table.seats[app.table.active];
  if (seat?.control !== "human") return;
  if (action === "council-picker") {
    app.councilPickerOpen = !app.councilPickerOpen;
    paint();
    return;
  }
  if (action === "reveal-traitor") apply(perform(app.table, { type: "reveal-traitor" }));
  else if (action === "call-council") {
    app.councilPickerOpen = false;
    apply(perform(app.table, { type: "call-council", targetId: trigger.dataset.seat }));
  }
  else if (action === "attack-boss") apply(perform(app.table, { type: "attack-boss", bossId: trigger.dataset.boss }));
  else if (action === "rotate") apply(rotatePlace(app.table, Number(trigger.dataset.turns)));
  else if (action === "confirm") apply(confirmPlace(app.table, undefined, { arm: true }));
  else if (action === "cancel-place") apply(cancelPlace(app.table));
  else if (action === "roll" || action === "throw-roll") {
    if (app.table.roll?.status === "rolling") return;
    if (app.table.roll?.status !== "armed") return;
    beginThrow(throwRoll(app.table));
  }
  else if (action === "end") apply(endTurn(app.table));
  else if (action === "step") {
    const realm = trigger.dataset.realm;
    const x = Number(trigger.dataset.x);
    const y = Number(trigger.dataset.y);
    const kind = trigger.dataset.type;
    // 行棋 names the walk. Perform that step even when a minion order shares the cell.
    if (kind === "move" || kind === "cross" || kind === "breach") {
      apply(perform(app.table, { type: kind, realm, x, y }));
    } else {
      apply(step(app.table, realm, x, y));
    }
  }
  else if (action === "open-chest") apply(perform(app.table, { type: "open-chest" }));
  else if (action === "skill") apply(perform(app.table, {
    type: trigger.dataset.type,
    targetId: trigger.dataset.seat || undefined,
    realm: trigger.dataset.realm || undefined,
    x: trigger.dataset.x == null ? undefined : Number(trigger.dataset.x),
    y: trigger.dataset.y == null ? undefined : Number(trigger.dataset.y),
  }));
  else if (action === "attack") apply(attackSeat(app.table, trigger.dataset.seat));
  else if (action === "attack-foe") apply(perform(app.table, { type: "attack-foe", foeId: trigger.dataset.foe }));
  else if (action === "demon-attack") apply(commandLesserDemon(app.table, trigger.dataset.demon, { type: "attack", targetId: trigger.dataset.seat }));
  else if (action === "demon-move") apply(commandLesserDemon(app.table, trigger.dataset.demon, { type: "move", realm: trigger.dataset.realm, x: Number(trigger.dataset.x), y: Number(trigger.dataset.y) }));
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
document.addEventListener("pointerdown", onBoardPointerDown);
document.addEventListener("pointermove", onMapPointerMove);
document.addEventListener("pointermove", onBoardPointerMove);
document.addEventListener("pointerup", (event) => {
  if (onMapPointerUp(event) || onBoardPointerUp(event)) swallowClick = true;
});
document.addEventListener("pointercancel", (event) => {
  onMapPointerUp(event);
  onBoardPointerUp(event);
});
document.addEventListener("wheel", onBoardWheel, { passive: false });
document.addEventListener("contextmenu", onBoardContextMenu);
document.addEventListener("keydown", (event) => {
  if (app.screen !== "play" || !app.table) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.key === "q" || event.key === "Q") {
    nudgeYaw(-15);
  } else if (event.key === "e" || event.key === "E") {
    nudgeYaw(15);
  } else if (event.key === "+" || event.key === "=") {
    nudgeZoom(1.08);
  } else if (event.key === "-" || event.key === "_") {
    nudgeZoom(0.92);
  } else {
    const dx = event.key === "ArrowLeft" ? -48 : event.key === "ArrowRight" ? 48 : 0;
    const dy = event.key === "ArrowUp" ? -48 : event.key === "ArrowDown" ? 48 : 0;
    if (!dx && !dy) return;
    nudgePan(dx, dy);
  }
  applyCamera(document.querySelector(".glass-stage"));
  event.preventDefault();
});
document.addEventListener("input", (event) => {
  const slider = event.target.closest("[data-action='codex-size']");
  if (!slider) return;
  const stage = document.querySelector(".codex-body");
  if (stage) stage.style.setProperty("--card-h", `${slider.value}px`);
  const read = document.querySelector(".size-read");
  if (read) read.textContent = slider.value;
  const figure = document.querySelector(".codex-stage-view");
  if (figure) figure.style.height = `${Math.max(Number(slider.value), 420)}px`;
});
document.addEventListener("change", (event) => {
  const slider = event.target.closest("[data-action='codex-size']");
  if (!slider) return;
  apply(setCodexSize(app, slider.value));
});
document.addEventListener("pointermove", (event) => {
  const hall = document.querySelector(".depth-hall");
  if (!hall) return;
  const x = (event.clientX / window.innerWidth - 0.5) * 28;
  hall.style.setProperty("--lx", `${x.toFixed(1)}px`);
});
window.addEventListener("resize", () => fitSelectStage());

let hoverLock = false;
function cardFrom(node) {
  if (!node || typeof node.closest !== "function") return null;
  return node.closest(".select-07 [data-hero]");
}
function showHover(id) {
  if (app.screen !== "select") return;
  const nextId = id || null;
  if (app.hoverHeroId === nextId) return;
  app.hoverHeroId = nextId;
  if (hoverLock) return;
  hoverLock = true;
  paint();
  hoverLock = false;
}
document.addEventListener("pointerover", (event) => {
  if (hoverLock || app.screen !== "select") return;
  const card = cardFrom(event.target);
  if (!card) return;
  showHover(card.dataset.hero || null);
});
document.addEventListener("pointerout", (event) => {
  if (hoverLock || app.screen !== "select" || !app.hoverHeroId) return;
  const card = cardFrom(event.target);
  if (!card || card.isConnected === false || !event.relatedTarget) return;
  if (cardFrom(event.relatedTarget)) return;
  showHover(null);
});
window.setInterval(() => {
  if (app.screen === "select") {
    if (!app.selectClock || app.selectClock.left <= 0) return;
    const before = app.heroConfirmed;
    const result = tickSelectClock(app, 250);
    const node = document.querySelector("[data-select-clock]");
    if (node) node.textContent = String(selectSecondsLeft(app));
    if (result?.expired && app.heroConfirmed && !before) paint();
    return;
  }
  if (!app.clock || app.screen !== "play" || !app.table || app.table.winner || aiLock) return;
  const table = app.table;
  if (table.phase === "story" || table.pendingStory || table.roll?.status === "rolling" || table.surrender?.open || table.trial || table.council) return;
  app.clock.left -= 250;
  const node = document.querySelector("[data-clock]");
  if (node) node.textContent = String(Math.max(0, Math.ceil(app.clock.left / 1000)));
  if (app.clock.left <= 0) expireTurn();
}, 250);
paint();

if (location.hash === "#board-review") {
  app.steam = { name: "審閱", steamid: "local" };
  app.screen = "play";
  app.mode = "solo";
  app.heroId = "heracles";
  app.heroConfirmed = true;
  app.table = stageBoardReview();
  app.settings.turnSeconds = 600;
  app.clock = { seatId: app.table.seats[0].id, turn: app.table.turn, left: 600000 };
  paint();
}
