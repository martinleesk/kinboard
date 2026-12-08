/**
 * Kinboard Duel — JP/KR Flagship Minimalist Luxury 16:9 Tabletop UI.
 * Features:
 * - Full-bleed textless character cards (85%+ pure illustration, crisp Cost / Attack / HP crests).
 * - Long-Press (300ms) & Right-Click HD Card Inspector across Hand, Both Boards, History Rail & Mulligan.
 * - Zero-conflict Pointer-Events Drag-and-Drop (drag >= 8px cancels long-press immediately).
 * - Zero emojis: 100% handcrafted SVG crests & chamfered obsidian-gold frames.
 * - 3-Phase Cinematic Winner Showcase (shatter -> 60fps Canvas celebration -> interactive 3D Foil MVP card).
 */

import { DUEL_CARDS, DUEL_LEADERS, DUEL_LEADER_LIST, getCardInspectInfo } from "./duel-cards.js";
import {
  MAX_BOARD,
  MAX_MANA,
  attackWithMinion,
  cardNeedsTarget,
  confirmMulligan,
  createDuelState,
  drainEvents,
  endTurn,
  getMatchMvp,
  hasAnyPlayableAction,
  playCard,
  toggleMulliganMark,
  validAttackTargets,
  validTargetList,
} from "./duel-engine.js";
import { stepDuelAi } from "./duel-ai.js";
import {
  isMuted,
  playSfx,
  setBgmEnabled,
  setBgmScene,
  setBgmVolume,
  setMuted,
  setVolume,
  toggleMute,
  unlockAudioOnGesture,
} from "./duel-audio.js";
import { svgIcon } from "./duel-icons.js";
import {
  animateMinionLunge,
  attachFoilTilt,
  spawnAttackSlash,
  spawnDeathBurst,
  spawnFloater,
  spawnShatterShards,
  spawnShieldDeflect,
  spawnShockwave,
  startVictoryCanvas,
  triggerShake,
} from "./duel-fx.js";
import {
  PRESET_DECKS,
  addCardToCustomDeck,
  addFriendByUid,
  clonePresetToCustom,
  createCustomDeck,
  createDefaultMeta,
  deleteCustomDeck,
  exportDeckCode,
  getDeckById,
  getTurnTimerWarningThreshold,
  importDeckCode,
  loadMeta,
  recordDuelResult,
  removeCardFromCustomDeck,
  removeFriendByUid,
  saveMeta,
  validateDeck,
} from "./duel-meta.js";
import { renderMetaHub } from "./duel-hub.js";
import { clearFirebaseConfig, loadFirebaseConfig, saveFirebaseConfig } from "./firebase-config.js";
import {
  closeOnlineRoom,
  connectFirebaseOnline,
  createOnlineRoom,
  deserializeDuelState,
  getOnlineStatus,
  joinOnlineRoom,
  lookupCloudFriend,
  pushOnlineRoomState,
  saveCloudFriend,
  subscribeOnlineRoom,
  swapDuelPerspective,
  unsubscribeOnlineRoom,
} from "./duel-online.js";

const root = document.getElementById("duel-app");
const LONG_PRESS_MS = 300;
const DRAG_THRESHOLD_PX = 8;

let meta = loadMeta();
setMuted(meta.settings.muted);
setVolume((meta.settings.sfxVolume ?? 85) / 100);
setBgmEnabled(meta.settings.bgmEnabled !== false);
setBgmVolume((meta.settings.bgmVolume ?? 48) / 100);
setBgmScene("lobby");

let screen = "home"; // "home" | "decks" | "codex" | "profile" | "friends" | "settings" | "duel"
let activePlayerDeckId = meta.selectedDeckId;
let activeEnemyPresetId = meta.selectedEnemyPresetId;
let activePlayerDeckName = getDeckById(meta, meta.selectedDeckId).name;
let hubUi = {
  quoteIndex: 0,
  editingDeckId: meta.selectedDeckId,
  deckFaction: "all",
  deckCost: "all",
  codexFilter: "all",
  showImportBox: false,
  confirmReset: false,
  waitingRoomCode: "",
};
let metaBannerMsg = "";
let metaBannerTimer = null;

let state = null;
let onlineRoom = null; // { code, role: "host" | "guest", turnSeq }
let pending = null; // { kind: "card-target", index, cardId, insertIndex } | { kind: "minion-attack", uid }
let drag = null;    // active pointer drag session
let aiTimer = null;
let victoryTimer = null;
let stopVictoryCanvas = null;
let victoryOverlayVisible = false;
let portraitDismissed = !meta.settings.portraitPrompt;
let toastText = "";
let toastTimer = null;

// Per-Round Countdown Timer & Burning Fuse State
const turnClock = {
  total: 45,
  remaining: 45,
  warningAt: 15,
  turnKey: "",
  lastTickSec: -1,
  intervalId: null,
};

// Long-Press / Right-Click Inspector State
let longPressTimer = null;
let longPressStart = null;
let inspectSession = null; // { mode: "hold" | "pinned", info }
let suppressNextClick = false;

// Persistent overlay layers (survive board re-renders for 60fps drag, inspector & floating FX)
let stageHost = null;
let fxLayer = null;
let dragLayer = null;
let aimSvg = null;
let inspectLayer = null;

function showMetaToast(msg, ms = 2400) {
  metaBannerMsg = msg;
  if (metaBannerTimer) clearTimeout(metaBannerTimer);
  render();
  metaBannerTimer = setTimeout(() => {
    metaBannerMsg = "";
    if (screen !== "duel") render();
  }, ms);
}

function copyTextSafe(text) {
  if (navigator?.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
}

function stopTurnTimer() {
  if (turnClock.intervalId) {
    clearInterval(turnClock.intervalId);
    turnClock.intervalId = null;
  }
  turnClock.turnKey = "";
  turnClock.lastTickSec = -1;
}

function clearTimers() {
  if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
  if (victoryTimer) { clearTimeout(victoryTimer); victoryTimer = null; }
  if (stopVictoryCanvas) { stopVictoryCanvas(); stopVictoryCanvas = null; }
  stopTurnTimer();
  cancelLongPress();
}

function cancelLongPress() {
  if (longPressTimer) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
  longPressStart = null;
}

function showToast(msg, duration = 2200) {
  toastText = msg;
  if (toastTimer) clearTimeout(toastTimer);
  const el = root.querySelector(".battle-callout");
  if (el) {
    el.textContent = msg;
    el.classList.add("is-visible");
  }
  toastTimer = setTimeout(() => {
    toastText = "";
    const cur = root.querySelector(".battle-callout");
    if (cur) cur.classList.remove("is-visible");
  }, duration);
}

function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.setAttribute("style", v);
    else el.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child == null || child === false) continue;
    el.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return el;
}

function ensurePersistentShell() {
  if (stageHost && root.contains(stageHost)) return;
  root.innerHTML = "";
  stageHost = h("div", { class: "stage-host" });
  fxLayer = h("div", { class: "fx-layer", "aria-hidden": "true" });
  dragLayer = h("div", { class: "drag-layer", "aria-hidden": "true" });
  aimSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  aimSvg.setAttribute("class", "aim-svg");
  aimSvg.setAttribute("aria-hidden", "true");
  inspectLayer = h("div", { class: "inspect-layer", "aria-live": "polite" });
  root.append(stageHost, fxLayer, dragLayer, aimSvg, inspectLayer);
}

// --- Long-Press / Right-Click Luxury Card Inspector ---

function resolveInspectTarget(el) {
  const host = el?.closest?.("[data-inspect-card]");
  if (!host) return null;
  const cardId = host.getAttribute("data-inspect-card");
  if (!cardId) return null;
  const sideKey = host.getAttribute("data-inspect-side");
  const uid = host.getAttribute("data-inspect-uid");
  let liveMinion = null;
  if (state && sideKey && uid && state[sideKey]) {
    liveMinion = state[sideKey].board.find((m) => m.uid === uid) || null;
  }
  return getCardInspectInfo(cardId, liveMinion);
}

function openInspector(info, mode = "hold") {
  if (!info || !inspectLayer) return;
  inspectSession = { mode, info };
  playSfx("card");
  renderInspector();
}

function closeInspector() {
  if (!inspectSession) return;
  inspectSession = null;
  if (inspectLayer) {
    inspectLayer.innerHTML = "";
    inspectLayer.classList.remove("is-open", "is-pinned");
  }
}

function renderInspector() {
  if (!inspectLayer) return;
  if (!inspectSession) {
    inspectLayer.innerHTML = "";
    inspectLayer.classList.remove("is-open", "is-pinned");
    return;
  }
  const { info, mode } = inspectSession;
  inspectLayer.innerHTML = "";
  inspectLayer.classList.add("is-open");
  inspectLayer.classList.toggle("is-pinned", mode === "pinned");

  const atkMod = info.isLive && info.atk !== info.baseAtk
    ? (info.atk < info.baseAtk ? " is-nerfed" : " is-buffed")
    : "";
  const hpMod = info.isLive && info.hp !== info.baseHp
    ? (info.hp < info.maxHp ? " is-hurt" : " is-buffed")
    : "";

  const modal = h("div", {
    class: `inspect-card-panel is-${info.faction}${info.legendary ? " is-legendary" : ""}`,
    role: "dialog",
    "aria-label": `${info.name} 技能詳情`,
  }, [
    h("div", { class: "inspect-art-col" }, [
      h("div", { class: "inspect-art-frame" }, [
        h("img", { src: info.art, alt: info.name, draggable: "false" }),
        h("div", { class: "inspect-art-sheen" }),
        h("span", { class: "inspect-faction-chip" }, [info.factionLabel]),
        h("span", { class: "inspect-rarity-chip" }, [info.rarityLabel]),
      ]),
    ]),
    h("div", { class: "inspect-detail-col" }, [
      h("div", { class: "inspect-title-row" }, [
        h("div", {}, [
          h("span", { class: "inspect-kicker" }, ["CARD DOSSIER · 技能檢視"]),
          h("h3", {}, [info.name]),
        ]),
        mode === "pinned" ? h("button", {
          type: "button",
          class: "inspect-close-btn",
          "data-action": "close-inspect",
          "aria-label": "關閉檢視",
        }, ["×"]) : null,
      ]),

      h("div", { class: "inspect-stats-strip" }, [
        h("div", { class: "istat is-cost" }, [
          svgIcon("crystal", "ist-ico"),
          h("div", {}, [h("strong", {}, [String(info.cost)]), h("span", {}, ["神力費用"])]),
        ]),
        info.atk != null ? h("div", { class: `istat is-atk${atkMod}` }, [
          svgIcon("sword", "ist-ico"),
          h("div", {}, [
            h("strong", {}, [info.isLive && info.atk !== info.baseAtk ? `${info.atk} (${info.baseAtk})` : String(info.atk)]),
            h("span", {}, ["力量"]),
          ]),
        ]) : null,
        info.hp != null ? h("div", { class: `istat is-hp${hpMod}` }, [
          svgIcon("heart", "ist-ico"),
          h("div", {}, [
            h("strong", {}, [info.isLive && info.hp !== info.maxHp ? `${info.hp}/${info.maxHp}` : String(info.hp)]),
            h("span", {}, ["血量"]),
          ]),
        ]) : null,
      ]),

      info.hasSkill ? h("div", { class: "inspect-skill-block" }, [
        h("div", { class: "inspect-skill-head" }, [
          svgIcon("skill", "isk-ico"),
          h("span", {}, [info.skillName ? `一次性入場特技 · ${info.skillName}` : "卡牌效果"]),
        ]),
        h("p", {}, [info.skillText]),
      ]) : null,

      ...info.keywords.map((kw) => h("div", { class: "inspect-kw-block" }, [
        h("div", { class: "inspect-kw-head" }, [
          svgIcon("shield", "ikw-ico"),
          h("strong", {}, [`【${kw.label}】`]),
        ]),
        h("p", {}, [kw.desc]),
      ])),

      h("div", { class: "inspect-foot" }, [
        mode === "hold" ? "放開手指即關閉檢視 · 拖曳卡牌即可直接上場" : "點擊任意空白處或按 ESC 關閉",
      ]),
    ]),
  ]);

  inspectLayer.appendChild(modal);
}

// --- Online PvP Room Sync Helpers ---

function leaveOnlineRoomIfAny() {
  if (hubUi.waitingRoomCode && onlineRoom?.role === "host") {
    closeOnlineRoom(hubUi.waitingRoomCode);
  } else {
    unsubscribeOnlineRoom();
  }
  hubUi.waitingRoomCode = "";
  onlineRoom = null;
}

function syncOnlineStateAfterAction() {
  if (!onlineRoom || !state) return;
  onlineRoom.turnSeq = (onlineRoom.turnSeq || 0) + 1;
  const canonical = onlineRoom.role === "guest" ? swapDuelPerspective(state) : state;
  pushOnlineRoomState(onlineRoom.code, canonical, onlineRoom.turnSeq);
}

function handleRemoteRoomSnapshot(room) {
  if (!onlineRoom || !room) return;
  if (room.status === "waiting") return;
  if (room.turnSeq <= (onlineRoom.turnSeq || 0) && screen === "duel" && state) return;

  try {
    const canonical = deserializeDuelState(room.gameStateJson);
    const localState = onlineRoom.role === "guest" ? swapDuelPerspective(canonical) : canonical;
    const wasWaiting = Boolean(hubUi.waitingRoomCode);
    onlineRoom.turnSeq = room.turnSeq;
    hubUi.waitingRoomCode = "";
    state = localState;
    pending = null;
    clearDragVisuals();
    if (screen !== "duel") {
      screen = "duel";
      victoryOverlayVisible = false;
      playSfx("skill");
    } else {
      playSfx("card");
    }
    if (wasWaiting && room.guestName) {
      toastText = `對手「${room.guestName}」已加入神殿開戰！`;
    }
    render();
    if (state.winner && !victoryOverlayVisible) {
      triggerVictorySequence(state.winner);
    }
  } catch {
    // Ignore malformed transient snapshot
  }
}

// --- Duel Flow Management ---

function startNewDuel(playerDeckId = null, enemyDeckId = null) {
  leaveOnlineRoomIfAny();
  clearTimers();
  closeInspector();
  const pDeck = getDeckById(meta, playerDeckId || meta.selectedDeckId);
  const eDeck = getDeckById(meta, enemyDeckId || meta.selectedEnemyPresetId);
  const pCheck = validateDeck(pDeck.cards);
  if (!pCheck.valid) {
    showMetaToast(`「${pDeck.name}」尚未滿 20 張，請先補齊卡牌`);
    return;
  }
  activePlayerDeckId = pDeck.id;
  activeEnemyPresetId = eDeck.id;
  activePlayerDeckName = pDeck.name;
  state = createDuelState({
    playerLeader: pDeck.leaderId,
    enemyLeader: eDeck.leaderId,
    playerDeck: pDeck.cards,
    enemyDeck: eDeck.cards,
    seed: Date.now(),
  });
  pending = null;
  drag = null;
  victoryOverlayVisible = false;
  toastText = "";
  screen = "duel";
  playSfx("card");
  render();
}

function activeTargets() {
  if (!state || state.phase !== "play" || state.active !== "player") return [];
  if (pending?.kind === "card-target") {
    const need = cardNeedsTarget(state, "player", pending.cardId);
    return need ? validTargetList(state, "player", need) : [];
  }
  if (pending?.kind === "minion-attack") {
    return validAttackTargets(state, "player");
  }
  if (drag?.kind === "attack") {
    return validAttackTargets(state, "player");
  }
  if (drag?.kind === "card") {
    const need = cardNeedsTarget(state, "player", drag.cardId);
    return need ? validTargetList(state, "player", need) : [];
  }
  return [];
}

function isTargetMatch(list, side, type, uid = null) {
  return list.some((t) => t.side === side && t.type === type && (t.uid || null) === (uid || null));
}

function getElementCenter(selector) {
  const el = stageHost?.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
}

/**
 * Snapshots screen centers of every minion & hero BEFORE state mutations/re-renders,
 * so attack lunges, slash beams, and death shatters spawn at exact pre-death coordinates.
 */
function captureBoardCoords() {
  const coords = { minions: {}, heroes: {} };
  if (!stageHost) return coords;
  stageHost.querySelectorAll("[data-minion-uid]").forEach((el) => {
    const uid = el.getAttribute("data-minion-uid");
    const r = el.getBoundingClientRect();
    coords.minions[uid] = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  stageHost.querySelectorAll("[data-hero-side]").forEach((el) => {
    const side = el.getAttribute("data-hero-side");
    const r = el.getBoundingClientRect();
    coords.heroes[side] = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  return coords;
}

function flushEngineEvents(preCoords = null) {
  if (!state) return;
  const events = drainEvents(state);
  if (!events.length) return;

  const hasAttackEvent = events.some((e) => e.kind === "attack");
  const fxOn = meta.settings.fxEnabled !== false;

  for (const ev of events) {
    if (ev.kind === "summon") {
      playSfx("slam");
      if (fxOn) {
        requestAnimationFrame(() => {
          const pt = getElementCenter(`[data-minion-uid="${ev.uid}"]`);
          if (pt) spawnShockwave(fxLayer, pt.x, pt.y, ev.side === "player" ? "gold" : "crimson");
        });
      }
    } else if (ev.kind === "attack") {
      const isHeavy = (ev.amount || 0) >= 4;
      playSfx(ev.targetTaunt ? "attack-shield" : isHeavy ? "attack-heavy" : "attack-light");
      if (fxOn) {
        triggerShake(stageHost, isHeavy ? "heavy" : "normal");
        requestAnimationFrame(() => {
          const src = preCoords?.minions?.[ev.attackerUid]
            || getElementCenter(`[data-minion-uid="${ev.attackerUid}"]`)
            || { x: window.innerWidth * 0.5, y: ev.side === "player" ? window.innerHeight * 0.62 : window.innerHeight * 0.34 };
          const dst = ev.targetType === "hero"
            ? (preCoords?.heroes?.[ev.targetSide] || getElementCenter(`[data-hero-side="${ev.targetSide}"]`) || { x: window.innerWidth * 0.5, y: ev.targetSide === "enemy" ? window.innerHeight * 0.14 : window.innerHeight * 0.84 })
            : (preCoords?.minions?.[ev.targetUid] || getElementCenter(`[data-minion-uid="${ev.targetUid}"]`) || { x: window.innerWidth * 0.5, y: window.innerHeight * 0.44 });

          // Physical lunge on surviving attacker token
          const atkEl = stageHost?.querySelector(`[data-minion-uid="${ev.attackerUid}"]`);
          if (atkEl) animateMinionLunge(atkEl, dst.x - src.x, dst.y - src.y);

          // Directional faction blade/lightning/tide slash + hit sparks
          spawnAttackSlash(fxLayer, src.x, src.y, dst.x, dst.y, ev.attackerFaction || "olympus", isHeavy);
          if (ev.targetTaunt) {
            spawnShieldDeflect(fxLayer, dst.x, dst.y);
          }
          // Brief white impact recoil on target
          const targetSel = ev.targetType === "hero"
            ? `[data-hero-side="${ev.targetSide}"]`
            : `[data-minion-uid="${ev.targetUid}"]`;
          const targetEl = stageHost?.querySelector(targetSel);
          if (targetEl) {
            targetEl.classList.remove("is-hit-flash");
            void targetEl.offsetWidth;
            targetEl.classList.add("is-hit-flash");
            setTimeout(() => targetEl.classList.remove("is-hit-flash"), 260);
          }
        });
      }
    } else if (ev.kind === "skill") {
      playSfx("skill");
      if (ev.skillName) {
        requestAnimationFrame(() => {
          const pt = getElementCenter(`[data-minion-uid="${ev.uid}"]`) || { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };
          spawnFloater(fxLayer, pt.x, pt.y - 28, `【${ev.skillName}】`, "skill");
        });
      }
    } else if (ev.kind === "damage") {
      if (!hasAttackEvent) {
        playSfx(ev.amount >= 4 ? "attack-heavy" : "attack-light");
        if (fxOn) triggerShake(stageHost, ev.amount >= 5 ? "heavy" : "normal");
      }
      requestAnimationFrame(() => {
        const sel = ev.targetType === "hero"
          ? `[data-hero-side="${ev.side}"]`
          : `[data-minion-uid="${ev.uid}"]`;
        const fallback = ev.side === "enemy"
          ? { x: window.innerWidth * 0.5, y: window.innerHeight * 0.34 }
          : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.62 };
        const pt = (ev.targetType === "hero" ? preCoords?.heroes?.[ev.side] : preCoords?.minions?.[ev.uid])
          || getElementCenter(sel)
          || fallback;
        spawnFloater(fxLayer, pt.x, pt.y - 10, `-${ev.amount}`, "damage");
        if (fxOn && !hasAttackEvent) spawnShockwave(fxLayer, pt.x, pt.y, "crimson");
      });
    } else if (ev.kind === "death") {
      playSfx("death-shatter");
      if (fxOn) {
        requestAnimationFrame(() => {
          const pt = preCoords?.minions?.[ev.uid];
          if (pt) spawnDeathBurst(fxLayer, pt.x, pt.y, ev.faction || "olympus");
        });
      }
    } else if (ev.kind === "heal") {
      playSfx("heal");
      requestAnimationFrame(() => {
        const pt = getElementCenter(`[data-hero-side="${ev.side}"]`);
        if (pt) spawnFloater(fxLayer, pt.x, pt.y - 16, `+${ev.amount}`, "heal");
      });
    } else if (ev.kind === "buff") {
      playSfx("shield");
      requestAnimationFrame(() => {
        const pt = getElementCenter(`[data-minion-uid="${ev.uid}"]`);
        if (pt) spawnFloater(fxLayer, pt.x, pt.y - 14, `+${ev.atk}/+${ev.hp}`, "buff");
      });
    } else if (ev.kind === "debuff") {
      playSfx("break");
      requestAnimationFrame(() => {
        const pt = getElementCenter(`[data-minion-uid="${ev.uid}"]`);
        if (pt) spawnFloater(fxLayer, pt.x, pt.y - 14, `力量→${ev.newAtk}`, "debuff");
      });
    } else if (ev.kind === "victory") {
      triggerVictorySequence(ev.winner);
    }
  }
}

function triggerVictorySequence(winner) {
  clearTimers();
  closeInspector();
  pending = null;
  clearDragVisuals();
  setBgmScene("silent");

  // Persist match stats & MVP into Player Profile
  recordDuelResult(meta, state, activePlayerDeckName);
  saveMeta(meta);

  // Phase 1: Lethal Shatter & Heavy Shake on the board
  playSfx("shatter");
  if (meta.settings.fxEnabled) {
    triggerShake(stageHost, "heavy");
  }
  const defeatedSide = winner === "player" ? "enemy" : "player";
  const heroEl = stageHost?.querySelector(`[data-hero-side="${defeatedSide}"]`);
  if (heroEl) {
    heroEl.classList.add("is-shattered");
    if (meta.settings.fxEnabled) {
      const r = heroEl.getBoundingClientRect();
      spawnShatterShards(fxLayer, r.left + r.width / 2, r.top + r.height / 2, state[defeatedSide].accent);
    }
  }

  // Phase 2 & 3: Reveal full-screen Canvas celebration + 4.5s Grand Orchestral Fanfare + 3D Foil MVP
  victoryTimer = setTimeout(() => {
    victoryOverlayVisible = true;
    playSfx(winner === "player" ? "victory-fanfare" : "defeat-elegy");
    render();
  }, meta.settings.fxEnabled ? 860 : 300);
}

// --- Per-Round 45s Countdown Timer & Last-15s Burning Fuse ("Rope") ---

function updateTurnTimerDom() {
  if (!stageHost) return;
  const total = Math.max(1, turnClock.total);
  const rem = Math.max(0, turnClock.remaining);
  const ratio = rem / total;
  const ceilSec = Math.ceil(rem);
  const isWarning = turnClock.warningAt > 0 && rem <= turnClock.warningAt && rem > 0;

  const arc = stageHost.querySelector(".et-timer-arc");
  if (arc) {
    const circumference = 251.33; // 2 * PI * 40
    arc.style.strokeDashoffset = `${(circumference * (1 - ratio)).toFixed(2)}`;
    arc.classList.toggle("is-urgent", isWarning);
  }
  const numEl = stageHost.querySelector(".et-timer-num");
  if (numEl) {
    numEl.textContent = `${ceilSec}s`;
    numEl.classList.toggle("is-urgent", isWarning);
  }
  const rope = stageHost.querySelector(".turn-rope-bar");
  if (rope) {
    rope.classList.toggle("is-burning", isWarning);
    const fill = rope.querySelector(".turn-rope-fill");
    if (fill && isWarning) {
      const ropePct = Math.max(0, Math.min(100, (rem / Math.max(1, turnClock.warningAt)) * 100));
      fill.style.width = `${ropePct.toFixed(1)}%`;
    }
  }
}

function performEndTurn(isAutoTimeout = false) {
  if (!state || state.winner || state.phase !== "play" || state.active !== "player") return;
  stopTurnTimer();
  pending = null;
  closeInspector();
  clearDragVisuals();
  if (isAutoTimeout) {
    toastText = "回合倒數結束，自動切換回合！";
  }
  const pre = captureBoardCoords();
  endTurn(state);
  playSfx("card");
  render();
  flushEngineEvents(pre);
  if (onlineRoom) {
    syncOnlineStateAfterAction();
  } else {
    scheduleAiTurn();
  }
}

function syncTurnTimer() {
  const configured = Number(meta.settings.turnTimerSeconds ?? 45);
  const activePlayerTurn = screen === "duel"
    && state
    && state.phase === "play"
    && !state.winner
    && state.active === "player"
    && configured > 0;

  if (!activePlayerTurn) {
    stopTurnTimer();
    return;
  }

  const key = `${state.turn}:${state.active}:${configured}`;
  if (turnClock.turnKey !== key) {
    stopTurnTimer();
    turnClock.total = configured;
    turnClock.remaining = configured;
    turnClock.warningAt = getTurnTimerWarningThreshold(configured);
    turnClock.turnKey = key;
    turnClock.lastTickSec = Math.ceil(configured);
    const startedAt = performance.now();

    turnClock.intervalId = setInterval(() => {
      if (!state || state.winner || state.phase !== "play" || state.active !== "player" || screen !== "duel") {
        stopTurnTimer();
        return;
      }
      const elapsed = (performance.now() - startedAt) / 1000;
      turnClock.remaining = Math.max(0, turnClock.total - elapsed);
      const secInt = Math.ceil(turnClock.remaining);

      if (secInt !== turnClock.lastTickSec && secInt > 0) {
        turnClock.lastTickSec = secInt;
        if (secInt <= 5) {
          playSfx("rope-urgent");
        } else if (secInt <= turnClock.warningAt) {
          playSfx("rope-tick");
        }
      }
      updateTurnTimerDom();

      if (turnClock.remaining <= 0) {
        performEndTurn(true);
      }
    }, 120);
  }
  updateTurnTimerDom();
}

function scheduleAiTurn() {
  if (onlineRoom) return;
  if (!state || state.winner || state.active !== "enemy") return;
  if (aiTimer) clearTimeout(aiTimer);
  const delay = meta.settings.battleSpeed === "fast" ? 360 : 760;
  aiTimer = setTimeout(() => {
    aiTimer = null;
    if (onlineRoom || !state || state.winner || state.active !== "enemy") return;
    const pre = captureBoardCoords();
    const res = stepDuelAi(state, "enemy");
    render();
    flushEngineEvents(pre);
    if (!state.winner && state.active === "enemy" && !res.done) {
      scheduleAiTurn();
    }
  }, delay);
}

// --- Full-Bleed Textless Luxury Cards & Board Tokens ---

function renderHandCard(card, { index, playable, selected, mulliganSwap, isGhost = false }) {
  const isCoin = card.type === "coin";
  return h("div", {
    class: `lux-card is-faction-${card.faction || "neutral"}${playable ? " is-playable" : ""}${selected ? " is-selected" : ""}${mulliganSwap ? " is-swap" : ""}${card.taunt ? " is-taunt-card" : ""}${card.legendary ? " is-legendary" : ""}${isGhost ? " is-drag-ghost" : ""}`,
    "data-hand-index": index,
    "data-card-id": card.id,
    "data-inspect-card": isGhost ? null : card.id,
    "data-action": state?.phase === "mulligan" ? "toggle-mulligan" : "hand-card",
    role: isGhost ? null : "button",
    tabindex: isGhost ? null : (playable || state?.phase === "mulligan" ? "0" : "-1"),
  }, [
    card.legendary ? h("span", { class: "lux-legend-crown", "aria-hidden": "true" }) : null,
    // 100% Full-Bleed Character Art
    h("div", { class: "lux-card-art" }, [
      h("img", { src: card.art, alt: card.name, draggable: "false" }),
      h("div", { class: "lux-card-scrim" }),
      h("div", { class: "lux-card-inner-frame" }),
    ]),

    // Top-Left Faceted Mana Cost Diamond
    h("div", { class: "lux-cost-gem" }, [
      h("span", {}, [String(card.cost)]),
    ]),

    // Top-Right Compact Badges (Taunt Shield & Subtle On-Play Skill Spark)
    h("div", { class: "lux-top-badges" }, [
      card.taunt ? h("span", { class: "lux-badge is-taunt", title: "守護" }, [svgIcon("shield", "lb-ico")]) : null,
      card.skillName ? h("span", { class: "lux-badge is-skill", title: `長按檢視入場技：${card.skillName}` }, [svgIcon("skill", "lb-ico")]) : null,
    ]),

    // Bottom Clean Overlay: Card Name + Pure Attack/Health Diamonds (NO cramped text box!)
    h("div", { class: "lux-card-footer" }, [
      h("div", { class: "lux-card-name" }, [card.name]),
      !isCoin ? h("div", { class: "lux-stat-pair" }, [
        h("div", { class: "lux-crest is-atk" }, [
          svgIcon("sword", "lc-ico"),
          h("span", {}, [String(card.atk)]),
        ]),
        h("div", { class: "lux-crest is-hp" }, [
          svgIcon("heart", "lc-ico"),
          h("span", {}, [String(card.hp)]),
        ]),
      ]) : h("div", { class: "lux-coin-tag" }, ["+1 神力"]),
    ]),

    mulliganSwap ? h("div", { class: "swap-seal" }, ["更換此牌"]) : null,
  ]);
}

function renderMinionToken(minion, sideKey, targets) {
  const isMyTurn = state.active === "player" && state.phase === "play" && !state.winner;
  const readyToAttack = sideKey === "player" && isMyTurn && !minion.summoningSick && !minion.attacked && minion.atk > 0;
  const selected = pending?.kind === "minion-attack" && pending.uid === minion.uid;
  const targetable = isTargetMatch(targets, sideKey, "minion", minion.uid);

  return h("div", {
    class: `lux-token is-faction-${minion.faction || "neutral"}${minion.taunt ? " has-taunt" : ""}${readyToAttack && !pending ? " is-ready" : ""}${selected ? " is-selected" : ""}${targetable ? " is-targetable" : ""}${minion.summoningSick ? " is-sick" : ""}${minion.legendary ? " is-legendary" : ""}`,
    "data-minion-uid": minion.uid,
    "data-side": sideKey,
    "data-target-side": sideKey,
    "data-target-type": "minion",
    "data-target-uid": minion.uid,
    "data-inspect-card": minion.cardId,
    "data-inspect-side": sideKey,
    "data-inspect-uid": minion.uid,
    role: "button",
    tabindex: readyToAttack || targetable ? "0" : "-1",
  }, [
    minion.legendary && !minion.taunt ? h("span", { class: "lux-legend-crown is-sm", "aria-hidden": "true" }) : null,
    minion.taunt ? h("div", { class: "taunt-crown" }, [
      svgIcon("shield", "taunt-rim-ico"),
    ]) : null,
    h("div", { class: "token-art-wrap" }, [
      h("img", { src: minion.art, alt: minion.name, draggable: "false" }),
      h("div", { class: "token-lux-shade" }),
      h("div", { class: "token-inner-rim" }),
      h("div", { class: "token-name" }, [minion.name]),
    ]),
    h("div", { class: `token-stat is-atk${minion.atk < minion.baseAtk ? " is-nerfed" : minion.atk > minion.baseAtk ? " is-buffed" : ""}` }, [
      svgIcon("sword", "ts-ico"),
      h("span", {}, [String(minion.atk)]),
    ]),
    h("div", { class: `token-stat is-hp${minion.hp < minion.maxHp ? " is-hurt" : minion.hp > (DUEL_CARDS[minion.cardId]?.hp || minion.maxHp) ? " is-buffed" : ""}` }, [
      svgIcon("heart", "ts-ico"),
      h("span", {}, [String(minion.hp)]),
    ]),
  ]);
}

function renderHeroMedallion(side, sideKey, targetable) {
  const isShattered = Boolean(state.winner && state.winner !== "draw" && state.winner !== sideKey);
  return h("div", {
    class: `hero-medallion is-${sideKey}${targetable ? " is-targetable" : ""}${isShattered ? " is-shattered" : ""}`,
    "data-hero-side": sideKey,
    "data-target-side": sideKey,
    "data-target-type": "hero",
    role: targetable ? "button" : null,
  }, [
    h("div", { class: "hero-portrait-frame" }, [
      h("img", { src: side.art, alt: side.name, draggable: "false" }),
    ]),
    h("div", { class: "hero-info-plate" }, [
      h("strong", {}, [side.name]),
      h("span", { class: "hero-deck-label" }, [side.deckTitle]),
    ]),
    h("div", { class: `hero-hp-crest${side.hp <= 10 ? " is-critical" : ""}` }, [
      svgIcon("heart", "hp-ico"),
      h("span", {}, [String(side.hp)]),
    ]),
  ]);
}

function renderManaTray(side) {
  return h("div", { class: "mana-tray", title: `神力水晶 ${side.mana} / ${side.maxMana}` }, [
    h("div", { class: "mana-readout" }, [
      svgIcon("crystal", "mr-ico"),
      h("strong", {}, [`${side.mana}/${side.maxMana}`]),
    ]),
    h("div", { class: "mana-sockets" }, Array.from({ length: MAX_MANA }, (_, i) => {
      const unlocked = i < side.maxMana;
      const full = i < side.mana;
      return h("span", {
        class: `mana-gem${full ? " is-full" : unlocked ? " is-spent" : " is-locked"}`,
      }, [svgIcon("crystal", "gem-ico")]);
    })),
  ]);
}

function renderDeckStack(side, label) {
  const count = side.deck.length;
  return h("div", { class: "deck-stack", title: `${label}剩餘 ${count} 張` }, [
    h("div", { class: "deck-pile" }, [
      svgIcon("deck", "deck-ico"),
      h("span", { class: "deck-count" }, [String(count)]),
    ]),
    h("small", {}, [label]),
  ]);
}

function renderHistoryRail() {
  const recent = state.history.slice(-6).reverse();
  return h("aside", { class: "history-rail", "aria-label": "近期出牌紀錄" }, [
    h("span", { class: "rail-title" }, ["戰紀"]),
    ...recent.map((item) => {
      const def = DUEL_CARDS[item.cardId];
      return h("div", {
        class: `history-tile is-${item.side}`,
        "data-inspect-card": item.cardId,
        title: `第 ${item.turn} 回合・${def?.name || ""}：${item.summary}（長按／右鍵檢視）`,
      }, [
        def ? h("img", { src: def.art, alt: def.name, draggable: "false" }) : null,
      ]);
    }),
  ]);
}

// --- Screen 1: JP/KR Minimalist Luxury Leader Lobby ---

function renderLobby() {
  const activeLeader = DUEL_LEADERS[selectedLeader];
  return h("div", { class: "lobby-hall" }, [
    h("div", { class: "lobby-bg" }),
    h("div", { class: "lobby-scrim" }),
    h("div", { class: "lobby-frame" }, [
      h("header", { class: "lobby-header" }, [
        h("div", { class: "brand-block" }, [
          h("span", { class: "brand-kicker" }, ["KINBOARD DUEL · MYTHIC TACTICAL CCG"]),
          h("h1", {}, ["神裔對決"]),
        ]),
        h("div", { class: "lobby-tools" }, [
          h("button", { type: "button", class: "lux-btn", "data-action": "toggle-mute" }, [
            svgIcon(isMuted() ? "soundOff" : "soundOn", "btn-ico"),
            h("span", {}, [isMuted() ? "靜音" : "音效"]),
          ]),
          h("a", { class: "lux-btn", href: "./index.html" }, [
            svgIcon("exit", "btn-ico"),
            h("span", {}, ["返回棋盤"]),
          ]),
        ]),
      ]),

      h("section", { class: "leader-showcase" }, DUEL_LEADER_LIST.map((leader) => {
        const isSel = leader.id === selectedLeader;
        return h("button", {
          type: "button",
          class: `leader-banner${isSel ? " is-selected" : ""}`,
          style: `--accent:${leader.accent}`,
          "data-action": "pick-leader",
          "data-leader": leader.id,
        }, [
          h("div", { class: "banner-art" }, [
            h("img", { src: leader.art, alt: leader.name, draggable: "false" }),
            h("div", { class: "banner-fade" }),
          ]),
          h("div", { class: "banner-copy" }, [
            h("span", { class: "banner-faction" }, [leader.factionName]),
            h("h2", {}, [leader.name]),
            h("strong", { class: "banner-deck" }, [`預設牌組 · ${leader.deckTitle}`]),
            h("p", {}, [leader.blurb]),
          ]),
          isSel ? h("span", { class: "selected-seal" }, ["SELECTED"]) : null,
        ]);
      })),

      h("footer", { class: "lobby-footer" }, [
        h("div", { class: "rule-strip" }, [
          h("span", {}, [svgIcon("sword", "rs-ico"), "拖曳滿版卡牌上場・純攻血對撞"]),
          h("span", {}, [svgIcon("skill", "rs-ico"), "長按或右鍵檢視一次性入場特技"]),
          h("span", {}, [svgIcon("shield", "rs-ico"), "守護盾衛優先承傷"]),
        ]),
        h("button", { type: "button", class: "cta-seal", "data-action": "start-duel" }, [
          svgIcon("laurel", "cta-ico"),
          h("span", {}, [`以「${activeLeader.name}」進入神殿開戰`]),
        ]),
      ]),
    ]),
  ]);
}

// --- Screen 2: 16:9 Landscape Luxury Tabletop Duel ---

function renderMulliganOverlay() {
  const count = state.mulliganMarks.length;
  return h("div", { class: "mulligan-curtain" }, [
    h("div", { class: "mulligan-plaque" }, [
      h("span", { class: "brand-kicker" }, ["OPENING HAND · 開局換牌"]),
      h("h2", {}, ["檢視起手陣容"]),
      h("p", {}, ["輕點標記欲替換之卡牌；長按或右鍵可預覽該單位的【入場特技】。"]),
      h("div", { class: "mulligan-cards" }, state.player.hand.map((entry, idx) => {
        const card = DUEL_CARDS[entry.cardId];
        return renderHandCard(card, {
          index: idx,
          playable: true,
          selected: false,
          mulliganSwap: state.mulliganMarks.includes(idx),
        });
      })),
      h("button", { type: "button", class: "cta-seal", "data-action": "confirm-mulligan" }, [
        svgIcon("sword", "cta-ico"),
        h("span", {}, [count ? `更換 ${count} 張並開戰` : "保留起手並開戰"]),
      ]),
    ]),
  ]);
}

function renderWinnerShowcase() {
  const winKey = state.winner === "enemy" ? "enemy" : "player";
  const winSide = state[winKey];
  const isPlayerWin = state.winner === "player";
  const isDraw = state.winner === "draw";
  const mvp = getMatchMvp(state);
  const myStats = state.player.stats;

  return h("div", { class: `victory-curtain is-${isPlayerWin ? "win" : isDraw ? "draw" : "loss"}` }, [
    h("canvas", { class: "victory-canvas" }),
    h("div", { class: "victory-stage" }, [
      h("div", { class: "victory-hero-col" }, [
        h("div", { class: "victory-portrait-wrap", style: `--accent:${winSide.accent}` }, [
          h("img", { src: winSide.art, alt: winSide.name, draggable: "false" }),
          h("div", { class: "victory-portrait-rim" }),
        ]),
        h("div", { class: "victory-banner" }, [
          h("div", { class: "victory-crest-row" }, [
            svgIcon("laurel", "vc-ico"),
            h("span", { class: "victory-kicker" }, [isPlayerWin ? "VICTORY" : isDraw ? "DRAW" : "DEFEAT"]),
            svgIcon("laurel", "vc-ico"),
          ]),
          h("h2", {}, [isPlayerWin ? `${state.player.name}・神域制霸` : isDraw ? "雙神同隕・平手" : `${state.enemy.name}・冥府稱雄`]),
          h("p", {}, [isPlayerWin ? "敵方神殿已然碎裂，你的戰術改寫了神話！" : "重整陣勢，再次向神殿發起挑戰！"]),
        ]),
      ]),

      h("div", { class: "victory-mvp-col" }, [
        h("div", { class: "mvp-header" }, [
          svgIcon("skill", "mvp-ico"),
          h("span", {}, ["本場功臣 · MVP"]),
        ]),
        h("div", { class: "mvp-foil-wrap" }, [
          h("div", { class: "mvp-foil-card", "data-foil-card": "true" }, [
            h("div", { class: "mvp-foil-glare" }),
            h("div", { class: "mvp-art" }, [
              h("img", { src: mvp.card.art, alt: mvp.card.name, draggable: "false" }),
            ]),
            h("div", { class: "mvp-meta" }, [
              h("strong", {}, [mvp.card.name]),
              h("span", { class: "mvp-reason" }, [mvp.reason]),
              h("div", { class: "mvp-stats-mini" }, [
                h("span", {}, [svgIcon("sword", "ms-ico"), String(mvp.card.atk ?? 0)]),
                h("span", {}, [svgIcon("heart", "ms-ico"), String(mvp.card.hp ?? 0)]),
              ]),
            ]),
          ]),
        ]),
        h("div", { class: "match-stats-bar" }, [
          h("div", { class: "stat-cell" }, [h("strong", {}, [String(state.turn)]), h("span", {}, ["經歷回合"])]),
          h("div", { class: "stat-cell" }, [h("strong", {}, [String(myStats.damageDealt)]), h("span", {}, ["造成總傷"])]),
          h("div", { class: "stat-cell" }, [h("strong", {}, [String(myStats.skillsTriggered)]), h("span", {}, ["入場特技"])]),
        ]),
        h("div", { class: "victory-actions" }, [
          h("button", { type: "button", class: "cta-seal", "data-action": "rematch" }, [
            svgIcon("sword", "cta-ico"),
            h("span", {}, ["再戰一局"]),
          ]),
          h("button", { type: "button", class: "lux-btn", "data-action": "back-lobby" }, [
            svgIcon("exit", "btn-ico"),
            h("span", {}, ["更換領袖"]),
          ]),
        ]),
      ]),
    ]),
  ]);
}

function renderPortraitNotice() {
  if (portraitDismissed) return null;
  return h("div", { class: "portrait-guard" }, [
    h("div", { class: "portrait-box" }, [
      svgIcon("rotate", "rotate-ico"),
      h("h2", {}, ["請橫轉裝置開戰"]),
      h("p", {}, ["《神裔對決》採 16:9 橫向神殿戰場設計，橫持手機可獲得最佳拖曳手感與卡牌視野。"]),
      h("button", { type: "button", class: "lux-btn", "data-action": "dismiss-portrait" }, [
        h("span", {}, ["仍以直向精簡模式遊玩"]),
      ]),
    ]),
  ]);
}

function renderDuelTable() {
  const { player, enemy } = state;
  const targets = activeTargets();
  const isMyTurn = state.active === "player" && state.phase === "play" && !state.winner;
  const enemyHeroTarget = isTargetMatch(targets, "enemy", "hero");
  const endTurnHighlight = isMyTurn && !hasAnyPlayableAction(state, "player");

  const statusPrompt = toastText
    || (pending?.kind === "card-target" ? `點選目標施放「${DUEL_CARDS[pending.cardId]?.skillName || DUEL_CARDS[pending.cardId]?.name}」（點空白取消）`
      : pending?.kind === "minion-attack" ? "點選敵方目標發動撞擊（有【守護】必須先擊破）"
      : state.active === "enemy" ? (onlineRoom ? `等待對手「${enemy.name}」行動（線上即時同步）…` : `${enemy.name} 正在調遣大軍…`)
      : "");

  return h("div", { class: "tabletop-viewport" }, [
    h("div", { class: "tabletop-frame" }, [
      h("div", { class: "board-surface" }),

      // Left Rail: Compact Visual History (Long-press / Right-click inspectable)
      renderHistoryRail(),

      // Center Arena Column
      h("div", { class: "arena-column" }, [
        h("header", { class: "enemy-bar" }, [
          h("div", { class: "enemy-hand-cluster", title: `敵方手牌 ${enemy.hand.length} 張` }, [
            h("div", { class: "card-backs" }, Array.from({ length: Math.min(6, enemy.hand.length) }, () => h("span", { class: "card-back-mini" }))),
            h("span", { class: "enemy-stat-pill" }, [
              svgIcon("crystal", "es-ico"),
              `${enemy.mana}/${enemy.maxMana}`,
            ]),
          ]),
          renderHeroMedallion(enemy, "enemy", enemyHeroTarget),
          h("div", { class: "top-utility" }, [
            onlineRoom ? h("span", { class: "turn-badge is-online-room", title: "Firebase 即時 1v1 房間" }, [`ROOM ${onlineRoom.code}`]) : null,
            h("span", { class: "turn-badge" }, [`TURN ${Math.max(1, state.turn)}`]),
            h("button", { type: "button", class: "icon-seal", "data-action": "toggle-mute", title: isMuted() ? "開啟音效" : "靜音" }, [
              svgIcon(isMuted() ? "soundOff" : "soundOn", "is-ico"),
            ]),
            h("button", { type: "button", class: "icon-seal", "data-action": "back-lobby", title: "返回主頁" }, [
              svgIcon("exit", "is-ico"),
            ]),
          ]),
        ]),

        h("main", { class: "arena-stage" }, [
          h("section", { class: "minion-lane is-enemy-lane" }, enemy.board.length
            ? enemy.board.map((m) => renderMinionToken(m, "enemy", targets))
            : [h("span", { class: "lane-watermark" }, [`${enemy.name} 陣線`])]),

          h("div", { class: "turn-rope-bar", "aria-hidden": "true" }, [
            h("div", { class: "turn-rope-fill" }, [
              h("span", { class: "turn-rope-ember" }),
            ]),
          ]),

          h("div", { class: `battle-callout${statusPrompt ? " is-visible" : ""}` }, [statusPrompt || ""]),

          h("section", { class: "minion-lane is-player-lane", "data-drop-lane": "player" }, player.board.length
            ? player.board.map((m) => renderMinionToken(m, "player", targets))
            : [h("span", { class: "lane-watermark" }, ["拖曳下方卡牌入場 · 長按或右鍵檢視技能"])]),
        ]),

        h("footer", { class: "player-console" }, [
          renderHeroMedallion(player, "player", false),

          h("div", { class: "hand-tray" }, player.hand.map((entry, idx) => {
            const card = DUEL_CARDS[entry.cardId];
            if (!card) return null;
            const canPlay = isMyTurn && player.mana >= card.cost && (card.type !== "minion" || player.board.length < MAX_BOARD);
            const selected = pending?.kind === "card-target" && pending.index === idx;
            return renderHandCard(card, {
              index: idx,
              playable: canPlay,
              selected,
              mulliganSwap: false,
            });
          })),

          renderManaTray(player),
        ]),
      ]),

      // Right Rail: Physical Decks & Sleek Metallic End Turn Ring with 45s Countdown Arc
      h("aside", { class: "right-rail" }, [
        renderDeckStack(enemy, "敵方牌庫"),
        (() => {
          const timerSecs = Number(meta.settings.turnTimerSeconds ?? 45);
          const showTimer = isMyTurn && timerSecs > 0;
          const ringSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          ringSvg.setAttribute("class", "et-timer-ring");
          ringSvg.setAttribute("viewBox", "0 0 92 92");
          ringSvg.setAttribute("aria-hidden", "true");
          ringSvg.innerHTML = `
            <circle class="et-timer-track" cx="46" cy="46" r="40" />
            <circle class="et-timer-arc" cx="46" cy="46" r="40" stroke-dasharray="251.33" stroke-dashoffset="0" />
          `;
          return h("button", {
            type: "button",
            class: `end-turn-medallion${endTurnHighlight ? " is-ready-end" : ""}${!isMyTurn ? " is-enemy-turn" : ""}`,
            "data-action": "end-turn",
            disabled: !isMyTurn ? "disabled" : null,
          }, [
            showTimer ? ringSvg : null,
            h("span", { class: "et-main" }, [isMyTurn ? "結束回合" : "敵方回合"]),
            showTimer
              ? h("span", { class: "et-timer-num" }, [`${Math.ceil(turnClock.remaining || timerSecs)}s`])
              : h("span", { class: "et-sub" }, [isMyTurn ? (endTurnHighlight ? "READY" : "END TURN") : "WAIT"]),
          ]);
        })(),
        renderDeckStack(player, "我方牌庫"),
      ]),
    ]),

    state.phase === "mulligan" ? renderMulliganOverlay() : null,
    state.winner && victoryOverlayVisible ? renderWinnerShowcase() : null,
    renderPortraitNotice(),
  ]);
}

function render() {
  ensurePersistentShell();
  if (stopVictoryCanvas) {
    stopVictoryCanvas();
    stopVictoryCanvas = null;
  }
  stageHost.innerHTML = "";
  if (screen === "duel" && state) {
    setBgmScene(state.winner ? "silent" : "battle");
    stageHost.appendChild(renderDuelTable());
  } else {
    setBgmScene("lobby");
    stageHost.appendChild(renderMetaHub({
      meta,
      screen,
      hubUi,
      isMuted: isMuted(),
      bannerMsg: metaBannerMsg,
      onlineStatus: getOnlineStatus(),
    }));
  }

  syncTurnTimer();

  if (screen === "duel" && state?.winner && victoryOverlayVisible) {
    const canvas = stageHost.querySelector(".victory-canvas");
    const winSide = state[state.winner === "enemy" ? "enemy" : "player"];
    if (canvas && meta.settings.fxEnabled) {
      stopVictoryCanvas = startVictoryCanvas(canvas, winSide.theme, state.winner === "player");
    }
    const foil = stageHost.querySelector('[data-foil-card="true"]');
    if (foil) attachFoilTilt(foil);
  }
}

// --- Live Curved SVG Targeting Arrow ---

function drawAimArrow(x0, y0, x1, y1, color = "#e8cfa0") {
  if (!aimSvg) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 16) {
    aimSvg.innerHTML = "";
    return;
  }
  const mx = (x0 + x1) / 2;
  const my = Math.min(y0, y1) - Math.min(90, dist * 0.24);
  const angle = Math.atan2(y1 - my, x1 - mx) * (180 / Math.PI);

  aimSvg.innerHTML = `
    <path d="M ${x0} ${y0} Q ${mx} ${my} ${x1} ${y1}" fill="none" stroke="rgba(7,10,18,0.85)" stroke-width="10" stroke-linecap="round"/>
    <path d="M ${x0} ${y0} Q ${mx} ${my} ${x1} ${y1}" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="12 8"/>
    <g transform="translate(${x1}, ${y1}) rotate(${angle})">
      <polygon points="14,0 -11,-9 -5,0 -11,9" fill="${color}" stroke="#0b0f18" stroke-width="2" stroke-linejoin="round"/>
    </g>
    <g transform="translate(${x1}, ${y1})">
      <circle r="22" fill="none" stroke="${color}" stroke-width="1.8" stroke-dasharray="6 5" opacity="0.9"/>
      <circle r="4" fill="${color}"/>
    </g>
  `;
}

function clearDragVisuals() {
  drag = null;
  if (dragLayer) dragLayer.innerHTML = "";
  if (aimSvg) aimSvg.innerHTML = "";
  stageHost?.querySelectorAll(".is-dragging-source").forEach((el) => el.classList.remove("is-dragging-source"));
  const lane = stageHost?.querySelector('[data-drop-lane="player"]');
  if (lane) {
    lane.classList.remove("is-drop-active");
  }
}

function computeInsertIndex(laneEl, clientX) {
  const tokens = Array.from(laneEl.querySelectorAll(".lux-token"));
  if (!tokens.length) return 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const r = tokens[i].getBoundingClientRect();
    if (clientX < r.left + r.width / 2) return i;
  }
  return tokens.length;
}

function findTargetUnderPointer(clientX, clientY, validList) {
  const els = document.elementsFromPoint(clientX, clientY);
  for (const el of els) {
    const targetEl = el.closest?.("[data-target-side]");
    if (!targetEl) continue;
    const side = targetEl.getAttribute("data-target-side");
    const type = targetEl.getAttribute("data-target-type");
    const uid = targetEl.getAttribute("data-target-uid") || null;
    if (isTargetMatch(validList, side, type, uid)) {
      return { side, type, uid };
    }
  }
  return null;
}

function isOverBattlefield(clientX, clientY) {
  const arena = stageHost?.querySelector(".arena-stage");
  if (!arena) return false;
  const r = arena.getBoundingClientRect();
  return clientX >= r.left - 24 && clientX <= r.right + 24 && clientY >= r.top - 24 && clientY <= r.bottom + 36;
}

// --- Pointer Events: Zero-Conflict Long-Press Inspector + Drag-and-Drop ---

root.addEventListener("pointerdown", (ev) => {
  if (ev.button === 2) return; // Handled by contextmenu for right-click inspect / cancel

  // Close pinned inspector if tapping outside it
  if (inspectSession?.mode === "pinned" && !ev.target.closest(".inspect-card-panel")) {
    closeInspector();
    suppressNextClick = true;
    return;
  }

  // Arm Long-Press (300ms) on ANY inspectable card across Duel, Deck Builder, Codex & Profile
  const inspectInfo = resolveInspectTarget(ev.target);
  if (inspectInfo) {
    cancelLongPress();
    longPressStart = { x: ev.clientX, y: ev.clientY };
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      clearDragVisuals();
      suppressNextClick = true;
      openInspector(inspectInfo, "hold");
    }, LONG_PRESS_MS);
  }

  if (screen !== "duel" || !state) return;

  if (state.phase !== "play" || state.active !== "player" || state.winner) return;

  // 1. Start dragging a playable Hand Card
  const cardEl = ev.target.closest(".lux-card.is-playable");
  if (cardEl && !cardEl.closest(".mulligan-curtain")) {
    const index = Number(cardEl.getAttribute("data-hand-index"));
    const cardId = cardEl.getAttribute("data-card-id");
    if (!Number.isNaN(index) && cardId) {
      pending = null;
      drag = {
        kind: "card",
        index,
        cardId,
        startX: ev.clientX,
        startY: ev.clientY,
        lastX: ev.clientX,
        moved: false,
        sourceEl: cardEl,
        ghostEl: null,
        insertIndex: state.player.board.length,
      };
      return;
    }
  }

  // 2. Start dragging a ready Friendly Minion to attack
  const minionEl = ev.target.closest('.lux-token.is-ready[data-side="player"]');
  if (minionEl && !pending) {
    const uid = minionEl.getAttribute("data-minion-uid");
    const r = minionEl.getBoundingClientRect();
    drag = {
      kind: "attack",
      uid,
      originX: r.left + r.width / 2,
      originY: r.top + r.height / 2,
      startX: ev.clientX,
      startY: ev.clientY,
      moved: false,
      sourceEl: minionEl,
    };
  }
});

window.addEventListener("pointermove", (ev) => {
  // Moving >= 8px immediately cancels long-press so drag feels 0ms-instant
  if (longPressStart && Math.hypot(ev.clientX - longPressStart.x, ev.clientY - longPressStart.y) >= DRAG_THRESHOLD_PX) {
    cancelLongPress();
  }

  // Live aiming arrow when in click-based pending target mode
  if (pending && !drag && screen === "duel" && state?.phase === "play") {
    let ox = window.innerWidth * 0.5;
    let oy = window.innerHeight * 0.68;
    if (pending.kind === "minion-attack") {
      const pt = getElementCenter(`[data-minion-uid="${pending.uid}"]`);
      if (pt) { ox = pt.x; oy = pt.y; }
    } else if (pending.kind === "card-target") {
      const pt = getElementCenter(`[data-hand-index="${pending.index}"]`);
      if (pt) { ox = pt.x; oy = pt.y; }
    }
    drawAimArrow(ox, oy, ev.clientX, ev.clientY, pending.kind === "minion-attack" ? "#f2546b" : "#e8cfa0");
    return;
  }

  if (!drag) return;
  const dist = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
  if (!drag.moved && dist < DRAG_THRESHOLD_PX) return;

  if (!drag.moved) {
    drag.moved = true;
    cancelLongPress();
    closeInspector();
    playSfx("card");
    if (drag.kind === "card") {
      drag.sourceEl?.classList.add("is-dragging-source");
      const def = DUEL_CARDS[drag.cardId];
      drag.ghostEl = renderHandCard(def, { index: drag.index, playable: true, selected: true, mulliganSwap: false, isGhost: true });
      dragLayer.innerHTML = "";
      dragLayer.appendChild(drag.ghostEl);
      const valid = activeTargets();
      stageHost?.querySelectorAll("[data-target-side]").forEach((el) => {
        const match = isTargetMatch(valid, el.getAttribute("data-target-side"), el.getAttribute("data-target-type"), el.getAttribute("data-target-uid") || null);
        el.classList.toggle("is-targetable", match);
      });
    } else if (drag.kind === "attack") {
      drag.sourceEl?.classList.add("is-selected");
      const valid = validAttackTargets(state, "player");
      stageHost?.querySelectorAll("[data-target-side]").forEach((el) => {
        const match = isTargetMatch(valid, el.getAttribute("data-target-side"), el.getAttribute("data-target-type"), el.getAttribute("data-target-uid") || null);
        el.classList.toggle("is-targetable", match);
      });
    }
  }

  if (drag.kind === "card" && drag.ghostEl) {
    const vx = ev.clientX - drag.lastX;
    drag.lastX = ev.clientX;
    const tilt = Math.max(-16, Math.min(16, vx * 0.72));
    drag.ghostEl.style.left = `${ev.clientX}px`;
    drag.ghostEl.style.top = `${ev.clientY}px`;
    drag.ghostEl.style.transform = `translate(-50%, -55%) rotate(${tilt.toFixed(1)}deg) scale(1.08)`;

    const lane = stageHost?.querySelector('[data-drop-lane="player"]');
    const overBoard = isOverBattlefield(ev.clientX, ev.clientY);
    if (lane) {
      lane.classList.toggle("is-drop-active", overBoard);
      if (overBoard) {
        drag.insertIndex = computeInsertIndex(lane, ev.clientX);
      }
    }
    const need = cardNeedsTarget(state, "player", drag.cardId);
    if (need && overBoard) {
      const laneR = lane?.getBoundingClientRect();
      const oy = laneR ? laneR.top + laneR.height / 2 : window.innerHeight * 0.6;
      drawAimArrow(ev.clientX, oy, ev.clientX, ev.clientY - 24, "#e8cfa0");
    } else {
      aimSvg.innerHTML = "";
    }
  } else if (drag.kind === "attack") {
    drawAimArrow(drag.originX, drag.originY, ev.clientX, ev.clientY, "#f2546b");
  }
});

function handlePointerEnd(ev) {
  cancelLongPress();

  // Release after a hold-based Long-Press closes the inspector smoothly
  if (inspectSession?.mode === "hold") {
    closeInspector();
    drag = null;
    return;
  }

  if (!drag) return;
  const session = drag;
  if (!session.moved) {
    drag = null;
    return;
  }

  ev?.preventDefault?.();
  if (session.kind === "card") {
    const def = DUEL_CARDS[session.cardId];
    const need = cardNeedsTarget(state, "player", session.cardId);
    const valid = need ? validTargetList(state, "player", need) : [];
    const directTarget = need ? findTargetUnderPointer(ev.clientX, ev.clientY, valid) : null;
    const overBoard = isOverBattlefield(ev.clientX, ev.clientY);

    clearDragVisuals();

    if (need && directTarget) {
      const pre = captureBoardCoords();
      const res = playCard(state, "player", session.index, directTarget, session.insertIndex);
      if (res.ok) {
        render();
        flushEngineEvents(pre);
        syncOnlineStateAfterAction();
      }
    } else if (need && overBoard) {
      pending = { kind: "card-target", index: session.index, cardId: session.cardId, insertIndex: session.insertIndex };
      showToast(`請點選「${def.skillName || def.name}」的發光目標`);
      render();
    } else if (!need && overBoard) {
      const pre = captureBoardCoords();
      const res = playCard(state, "player", session.index, null, session.insertIndex);
      if (res.ok) {
        render();
        flushEngineEvents(pre);
        syncOnlineStateAfterAction();
      } else {
        showToast("目前無法放置此牌");
        render();
      }
    } else {
      render();
    }
  } else if (session.kind === "attack") {
    const valid = validAttackTargets(state, "player");
    const target = findTargetUnderPointer(ev.clientX, ev.clientY, valid);
    clearDragVisuals();

    if (target) {
      const pre = captureBoardCoords();
      const res = attackWithMinion(state, "player", session.uid, target);
      if (res.ok) {
        render();
        flushEngineEvents(pre);
        syncOnlineStateAfterAction();
      } else {
        showToast("敵方有【守護】隨從，必須優先擊破！");
        render();
      }
    } else {
      render();
    }
  }
}

window.addEventListener("pointerup", handlePointerEnd);
window.addEventListener("pointercancel", () => {
  cancelLongPress();
  if (inspectSession?.mode === "hold") closeInspector();
  clearDragVisuals();
});

// Auto-unlock orchestral Web Audio & BGM on the very first user gesture
window.addEventListener("pointerdown", () => unlockAudioOnGesture(), { passive: true });
window.addEventListener("keydown", () => unlockAudioOnGesture(), { passive: true });

// --- Click Interactions & Accessibility Fallback ---

root.addEventListener("click", (ev) => {
  unlockAudioOnGesture();
  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }

  const actionEl = ev.target.closest("[data-action]");
  const action = actionEl?.getAttribute("data-action");

  if (action === "close-inspect") {
    closeInspector();
    return;
  }
  if (action === "toggle-mute") {
    meta.settings.muted = toggleMute();
    saveMeta(meta);
    render();
    return;
  }
  if (action === "dismiss-portrait") {
    portraitDismissed = true;
    render();
    return;
  }
  if (action === "nav-screen") {
    const next = actionEl.getAttribute("data-screen") || "home";
    if (screen === "duel") leaveOnlineRoomIfAny();
    clearTimers();
    closeInspector();
    pending = null;
    clearDragVisuals();
    hubUi.confirmReset = false;
    hubUi.showImportBox = false;
    if (next === "decks") hubUi.editingDeckId = meta.selectedDeckId;
    screen = next;
    playSfx("card");
    render();
    return;
  }
  if (action === "back-lobby") {
    leaveOnlineRoomIfAny();
    clearTimers();
    closeInspector();
    pending = null;
    clearDragVisuals();
    screen = "home";
    render();
    return;
  }
  if (action === "copy-uid") {
    copyTextSafe(meta.profile.uid);
    playSfx("card");
    showMetaToast(`已複製玩家 UID：${meta.profile.uid}`);
    return;
  }
  if (action === "cycle-quote") {
    hubUi.quoteIndex += 1;
    playSfx("card");
    render();
    return;
  }
  if (action === "set-showcase") {
    meta.profile.showcaseLeader = actionEl.getAttribute("data-leader") || "athena";
    hubUi.quoteIndex = 0;
    saveMeta(meta);
    playSfx("card");
    render();
    return;
  }
  if (action === "cycle-enemy-preset") {
    const idx = PRESET_DECKS.findIndex((p) => p.id === meta.selectedEnemyPresetId);
    const next = PRESET_DECKS[(idx + 1) % PRESET_DECKS.length];
    meta.selectedEnemyPresetId = next.id;
    saveMeta(meta);
    playSfx("card");
    render();
    return;
  }
  if (action === "launch-duel") {
    startNewDuel(meta.selectedDeckId, meta.selectedEnemyPresetId);
    return;
  }
  if (action === "rematch") {
    startNewDuel(activePlayerDeckId, activeEnemyPresetId);
    return;
  }

  // --- Deck Builder Actions ---
  if (action === "deck-filter-faction") {
    hubUi.deckFaction = actionEl.getAttribute("data-faction") || "all";
    render();
    return;
  }
  if (action === "deck-filter-cost") {
    hubUi.deckCost = actionEl.getAttribute("data-cost") || "all";
    render();
    return;
  }
  if (action === "select-edit-deck") {
    hubUi.editingDeckId = actionEl.getAttribute("data-deck-id");
    hubUi.showImportBox = false;
    playSfx("card");
    render();
    return;
  }
  if (action === "new-custom-deck") {
    const num = meta.customDecks.length + 1;
    const created = createCustomDeck(meta, { name: `自訂牌組 ${num}`, leaderId: "athena", cards: [] });
    hubUi.editingDeckId = created.id;
    saveMeta(meta);
    playSfx("card");
    showMetaToast(`已建立空白自訂牌組「${created.name}」`);
    return;
  }
  if (action === "clone-preset-deck") {
    const srcId = actionEl.getAttribute("data-deck-id");
    const cloned = clonePresetToCustom(meta, srcId);
    hubUi.editingDeckId = cloned.id;
    meta.selectedDeckId = cloned.id;
    saveMeta(meta);
    playSfx("skill");
    showMetaToast(`已複製為自訂牌組「${cloned.name}」，可自由替換卡牌！`);
    return;
  }
  if (action === "delete-custom-deck") {
    const delId = actionEl.getAttribute("data-deck-id");
    if (deleteCustomDeck(meta, delId)) {
      hubUi.editingDeckId = meta.selectedDeckId;
      saveMeta(meta);
      playSfx("break");
      showMetaToast("已刪除自訂牌組");
    }
    return;
  }
  if (action === "set-deck-leader") {
    const deck = getDeckById(meta, hubUi.editingDeckId);
    if (deck && !deck.preset) {
      deck.leaderId = actionEl.getAttribute("data-leader") || "athena";
      saveMeta(meta);
      playSfx("card");
      render();
    }
    return;
  }
  if (action === "deck-add-card") {
    const deck = getDeckById(meta, hubUi.editingDeckId);
    const cardId = actionEl.getAttribute("data-card-id");
    if (deck.preset) {
      showMetaToast("預設牌組為唯讀，請先點右側「複製為自訂」再調整！");
      return;
    }
    const res = addCardToCustomDeck(deck, cardId);
    if (res.ok) {
      saveMeta(meta);
      playSfx("card");
      render();
    } else if (res.reason === "max-copies") {
      showMetaToast("同名卡牌最多放入 2 張");
    } else if (res.reason === "deck-full") {
      showMetaToast("牌組已達 20 張上限，請先從右側清單點擊移除卡牌");
    }
    return;
  }
  if (action === "deck-remove-card") {
    const deck = getDeckById(meta, hubUi.editingDeckId);
    const cardId = actionEl.getAttribute("data-card-id");
    if (deck && !deck.preset && removeCardFromCustomDeck(deck, cardId).ok) {
      saveMeta(meta);
      playSfx("card");
      render();
    }
    return;
  }
  if (action === "export-deck-code") {
    const deck = getDeckById(meta, actionEl.getAttribute("data-deck-id"));
    const code = exportDeckCode(deck);
    copyTextSafe(code);
    playSfx("skill");
    showMetaToast(`已複製「${deck.name}」牌組代碼（${code.slice(0, 18)}…）`);
    return;
  }
  if (action === "toggle-import-box") {
    hubUi.showImportBox = !hubUi.showImportBox;
    render();
    return;
  }
  if (action === "submit-import-code") {
    const input = root.querySelector('[data-input="import-code"]');
    const res = importDeckCode(input?.value || "");
    if (!res.ok) {
      showMetaToast("牌組代碼格式無效或不足 20 張");
      return;
    }
    const created = createCustomDeck(meta, res.deck);
    hubUi.editingDeckId = created.id;
    hubUi.showImportBox = false;
    meta.selectedDeckId = created.id;
    saveMeta(meta);
    playSfx("skill");
    showMetaToast(`已成功匯入「${created.name}」！`);
    return;
  }
  if (action === "equip-and-duel") {
    const deckId = actionEl.getAttribute("data-deck-id");
    const deck = getDeckById(meta, deckId);
    if (!validateDeck(deck.cards).valid) {
      showMetaToast("牌組須滿 20 張才能出戰");
      return;
    }
    meta.selectedDeckId = deck.id;
    saveMeta(meta);
    startNewDuel(deck.id, meta.selectedEnemyPresetId);
    return;
  }

  // --- Codex Actions ---
  if (action === "codex-filter") {
    hubUi.codexFilter = actionEl.getAttribute("data-filter") || "all";
    render();
    return;
  }
  if (action === "open-codex-inspect") {
    const info = getCardInspectInfo(actionEl.getAttribute("data-card-id"));
    if (info) openInspector(info, "pinned");
    return;
  }

  // --- Player Profile Actions ---
  if (action === "save-nickname") {
    const input = root.querySelector('[data-input="player-nickname"]');
    const nextName = String(input?.value || "").trim().slice(0, 14);
    if (!nextName) {
      showMetaToast("暱稱不可為空白");
      return;
    }
    meta.profile.nickname = nextName;
    saveMeta(meta);
    if (getOnlineStatus().connected) {
      connectFirebaseOnline(meta.profile, meta.selectedDeckId);
    }
    playSfx("card");
    showMetaToast(`玩家暱稱已更新為「${nextName}」`);
    return;
  }
  if (action === "set-avatar-leader") {
    meta.profile.avatarLeader = actionEl.getAttribute("data-leader") || "athena";
    saveMeta(meta);
    if (getOnlineStatus().connected) {
      connectFirebaseOnline(meta.profile, meta.selectedDeckId);
    }
    playSfx("card");
    render();
    return;
  }
  if (action === "set-player-title") {
    meta.profile.title = actionEl.getAttribute("data-title") || meta.profile.title;
    saveMeta(meta);
    if (getOnlineStatus().connected) {
      connectFirebaseOnline(meta.profile, meta.selectedDeckId);
    }
    playSfx("card");
    render();
    return;
  }

  // --- Friends Hall & Live 1v1 Online Room Actions ---
  if (action === "create-online-room") {
    const status = getOnlineStatus();
    if (!status.connected) {
      screen = "settings";
      playSfx("card");
      showMetaToast("請先貼入 Firebase Web Config 並連線，即可開啟即時 1v1 房間");
      return;
    }
    const pDeck = getDeckById(meta, meta.selectedDeckId);
    if (!validateDeck(pDeck.cards).valid) {
      showMetaToast(`「${pDeck.name}」尚未滿 20 張，無法開房`);
      return;
    }
    const seedState = createDuelState({
      playerLeader: pDeck.leaderId,
      enemyLeader: "hades",
      playerDeck: pDeck.cards,
      seed: Date.now(),
    });
    createOnlineRoom(meta.profile, pDeck, seedState).then((res) => {
      if (!res.ok) {
        showMetaToast(`開房失敗：${res.message || res.reason}`);
        return;
      }
      onlineRoom = { code: res.roomCode, role: "host", turnSeq: 0 };
      hubUi.waitingRoomCode = res.roomCode;
      activePlayerDeckId = pDeck.id;
      activePlayerDeckName = pDeck.name;
      copyTextSafe(res.roomCode);
      subscribeOnlineRoom(res.roomCode, handleRemoteRoomSnapshot);
      playSfx("skill");
      showMetaToast(`1v1 房間 ${res.roomCode} 已建立並複製，等待好友加入…`, 3400);
    });
    return;
  }
  if (action === "copy-room-code") {
    if (hubUi.waitingRoomCode) {
      copyTextSafe(hubUi.waitingRoomCode);
      playSfx("card");
      showMetaToast(`已複製房間代碼：${hubUi.waitingRoomCode}`);
    }
    return;
  }
  if (action === "join-online-room") {
    const status = getOnlineStatus();
    if (!status.connected) {
      screen = "settings";
      playSfx("card");
      showMetaToast("請先在「系統設定」連線 Firebase 再加入線上房間");
      return;
    }
    const codeEl = root.querySelector('[data-input="join-room-code"]');
    const rawCode = codeEl?.value || "";
    const guestDeck = getDeckById(meta, meta.selectedDeckId);
    if (!validateDeck(guestDeck.cards).valid) {
      showMetaToast(`「${guestDeck.name}」尚未滿 20 張，無法加入對戰`);
      return;
    }
    joinOnlineRoom(rawCode, meta.profile, guestDeck, ({ hostLeader, hostDeckCards, guestLeader, guestDeckCards }) => {
      const s = createDuelState({
        playerLeader: hostLeader,
        enemyLeader: guestLeader,
        playerDeck: hostDeckCards,
        enemyDeck: guestDeckCards,
        seed: Date.now(),
      });
      confirmMulligan(s);
      return s;
    }).then((res) => {
      if (!res.ok) {
        const errMap = {
          "invalid-code": "請輸入正確的 6 碼房間號（如 OLY-482）",
          "room-not-found": "找不到該房號，請確認是否輸入正確",
          "room-full": "此房間已在對戰中或已結束",
          "self-room": "無法加入自己建立的房間（請用另一部裝置或無痕視窗測試）",
        };
        showMetaToast(errMap[res.reason] || `加入房間失敗：${res.message || res.reason}`);
        return;
      }
      onlineRoom = { code: res.roomCode, role: "guest", turnSeq: 1 };
      hubUi.waitingRoomCode = "";
      activePlayerDeckId = guestDeck.id;
      activePlayerDeckName = guestDeck.name;
      state = swapDuelPerspective(res.state);
      pending = null;
      drag = null;
      victoryOverlayVisible = false;
      toastText = `已加入房間 ${res.roomCode}！`;
      screen = "duel";
      subscribeOnlineRoom(res.roomCode, handleRemoteRoomSnapshot);
      playSfx("skill");
      render();
    });
    return;
  }
  if (action === "add-friend") {
    const uidEl = root.querySelector('[data-input="friend-uid"]');
    const nameEl = root.querySelector('[data-input="friend-name"]');
    const rawUid = uidEl?.value || "";
    const rawName = nameEl?.value || "";

    const finalizeAdd = (cloudUser = null) => {
      const res = addFriendByUid(meta, rawUid, rawName || cloudUser?.nickname || "");
      if (!res.ok) {
        const msgs = {
          "invalid-uid": "請輸入有效的玩家 UID（至少 4 碼）",
          "self-uid": "無法將自己的 UID 加為好友",
          duplicate: "此 UID 已在你的好友清單中",
        };
        showMetaToast(msgs[res.reason] || "無法新增好友");
        return;
      }
      if (cloudUser) {
        res.friend.nickname = rawName.trim() || cloudUser.nickname || res.friend.nickname;
        res.friend.avatarLeader = cloudUser.avatarLeader || res.friend.avatarLeader;
        res.friend.presetDeckId = cloudUser.presetDeckId || res.friend.presetDeckId;
        res.friend.title = cloudUser.title || "Firebase 雲端戰友";
        res.friend.status = "雲端已驗證";
      }
      saveMeta(meta);
      if (getOnlineStatus().connected) {
        saveCloudFriend(res.friend);
      }
      playSfx("skill");
      showMetaToast(cloudUser ? `已從雲端找到並新增好友「${res.friend.nickname}」！` : `已新增好友「${res.friend.nickname}」`);
    };

    if (getOnlineStatus().connected) {
      lookupCloudFriend(rawUid).then((look) => finalizeAdd(look.ok ? look.user : null));
    } else {
      finalizeAdd(null);
    }
    return;
  }
  if (action === "remove-friend") {
    const uid = actionEl.getAttribute("data-uid");
    if (removeFriendByUid(meta, uid)) {
      saveMeta(meta);
      playSfx("card");
      showMetaToast("已移除好友");
    }
    return;
  }
  if (action === "spar-friend") {
    const enemyDeckId = actionEl.getAttribute("data-deck-id") || "preset-hades";
    startNewDuel(meta.selectedDeckId, enemyDeckId);
    return;
  }

  // --- System Settings Actions ---
  if (action === "save-firebase-config") {
    const ta = root.querySelector('[data-input="firebase-config-json"]');
    const saved = saveFirebaseConfig(ta?.value || "");
    if (!saved.ok) {
      showMetaToast("JSON 格式無效：請貼上完整的 Firebase Web App 設定（需含 apiKey、projectId、appId）", 3200);
      return;
    }
    showMetaToast("正在連線 Firebase 免費層…", 1800);
    connectFirebaseOnline(meta.profile, meta.selectedDeckId).then((res) => {
      if (res.ok) {
        playSfx("skill");
        showMetaToast(`Firebase 連線成功！（專案：${res.projectId}）`, 3200);
      } else {
        showMetaToast(`連線失敗：${res.message || res.reason}（請確認已啟用 Anonymous Auth 與 Firestore）`, 3800);
      }
    });
    return;
  }
  if (action === "clear-firebase-config") {
    leaveOnlineRoomIfAny();
    clearFirebaseConfig();
    playSfx("card");
    showMetaToast("已清除 Firebase 設定並切回單機模式");
    return;
  }
  if (action === "test-attack-sfx") {
    playSfx("attack-heavy");
    return;
  }
  if (action === "test-victory-sfx") {
    playSfx("victory-fanfare");
    return;
  }
  if (action === "reset-all-meta") {
    if (!hubUi.confirmReset) {
      hubUi.confirmReset = true;
      render();
      return;
    }
    meta = createDefaultMeta();
    saveMeta(meta);
    setMuted(meta.settings.muted);
    setVolume(meta.settings.sfxVolume / 100);
    setBgmEnabled(meta.settings.bgmEnabled !== false);
    setBgmVolume((meta.settings.bgmVolume ?? 48) / 100);
    hubUi.editingDeckId = meta.selectedDeckId;
    hubUi.confirmReset = false;
    playSfx("break");
    showMetaToast("已清空並重置所有本機存檔");
    return;
  }

  if (screen !== "duel" || !state) return;

  if (action === "toggle-mulligan") {
    toggleMulliganMark(state, Number(actionEl.getAttribute("data-hand-index")));
    playSfx("card");
    render();
    return;
  }
  if (action === "confirm-mulligan") {
    confirmMulligan(state);
    playSfx("slam");
    render();
    flushEngineEvents();
    syncOnlineStateAfterAction();
    return;
  }

  if (state.phase !== "play" || state.active !== "player" || state.winner) return;

  if (action === "end-turn") {
    performEndTurn(false);
    return;
  }

  // Click a valid target while pending card-target or minion-attack
  const targetEl = ev.target.closest("[data-target-side]");
  if (pending && targetEl) {
    const target = {
      side: targetEl.getAttribute("data-target-side"),
      type: targetEl.getAttribute("data-target-type"),
      uid: targetEl.getAttribute("data-target-uid") || null,
    };
    const valid = activeTargets();
    if (isTargetMatch(valid, target.side, target.type, target.uid)) {
      if (pending.kind === "card-target") {
        const pre = captureBoardCoords();
        const res = playCard(state, "player", pending.index, target, pending.insertIndex ?? null);
        pending = null;
        aimSvg.innerHTML = "";
        if (res.ok) {
          render();
          flushEngineEvents(pre);
          syncOnlineStateAfterAction();
        }
        return;
      }
      if (pending.kind === "minion-attack") {
        const pre = captureBoardCoords();
        const res = attackWithMinion(state, "player", pending.uid, target);
        pending = null;
        aimSvg.innerHTML = "";
        if (res.ok) {
          render();
          flushEngineEvents(pre);
          syncOnlineStateAfterAction();
        }
        return;
      }
    }
  }

  // Click fallback on playable Hand Card
  if (action === "hand-card") {
    const idx = Number(actionEl.getAttribute("data-hand-index"));
    const cardId = actionEl.getAttribute("data-card-id");
    const def = DUEL_CARDS[cardId];
    if (!def) return;
    if (state.player.mana < def.cost) {
      showToast(`神力不足（需要 ${def.cost} 顆水晶 · 長按可檢視技能）`);
      return;
    }
    if (def.type === "minion" && state.player.board.length >= MAX_BOARD) {
      showToast("我方戰場已滿（最多 5 隻隨從）");
      return;
    }
    const need = cardNeedsTarget(state, "player", cardId);
    if (need) {
      pending = { kind: "card-target", index: idx, cardId, insertIndex: state.player.board.length };
      playSfx("card");
      render();
      return;
    }
    pending = null;
    const pre = captureBoardCoords();
    const res = playCard(state, "player", idx);
    if (res.ok) {
      render();
      flushEngineEvents(pre);
      syncOnlineStateAfterAction();
    }
    return;
  }

  // Click fallback on ready Friendly Minion
  const myMinion = ev.target.closest('.lux-token[data-side="player"]');
  if (myMinion && !pending) {
    const uid = myMinion.getAttribute("data-minion-uid");
    const m = state.player.board.find((x) => x.uid === uid);
    if (!m) return;
    if (m.summoningSick) { showToast("剛上場的隨從須待下回合才能攻擊"); return; }
    if (m.attacked) { showToast("此隨從本回合已攻擊過"); return; }
    pending = { kind: "minion-attack", uid };
    playSfx("card");
    render();
    return;
  }

  // Clicking empty area cancels pending selection
  if (pending) {
    pending = null;
    aimSvg.innerHTML = "";
    render();
  }
});

// Unified Luxury Pull-Down Menu (`<select data-select="...">`) Change Handler
root.addEventListener("change", (ev) => {
  unlockAudioOnGesture();
  const sel = ev.target?.closest?.("select[data-select]");
  if (!sel) return;
  const kind = sel.getAttribute("data-select");
  const val = sel.value;

  if (kind === "showcase-leader") {
    meta.profile.showcaseLeader = val || "athena";
    hubUi.quoteIndex = 0;
    saveMeta(meta);
    playSfx("card");
    render();
  } else if (kind === "home-player-deck") {
    meta.selectedDeckId = val;
    saveMeta(meta);
    playSfx("card");
    render();
  } else if (kind === "home-enemy-deck") {
    meta.selectedEnemyPresetId = val;
    saveMeta(meta);
    playSfx("card");
    render();
  } else if (kind === "deck-faction") {
    hubUi.deckFaction = val || "all";
    render();
  } else if (kind === "deck-cost") {
    hubUi.deckCost = val || "all";
    render();
  } else if (kind === "edit-deck") {
    hubUi.editingDeckId = val;
    hubUi.showImportBox = false;
    playSfx("card");
    render();
  } else if (kind === "deck-leader") {
    const deck = getDeckById(meta, hubUi.editingDeckId);
    if (deck && !deck.preset) {
      deck.leaderId = val || "athena";
      saveMeta(meta);
      playSfx("card");
      render();
    }
  } else if (kind === "codex-filter") {
    hubUi.codexFilter = val || "all";
    render();
  } else if (kind === "avatar-leader") {
    meta.profile.avatarLeader = val || "athena";
    saveMeta(meta);
    if (getOnlineStatus().connected) connectFirebaseOnline(meta.profile, meta.selectedDeckId);
    playSfx("card");
    render();
  } else if (kind === "player-title") {
    meta.profile.title = val || meta.profile.title;
    saveMeta(meta);
    if (getOnlineStatus().connected) connectFirebaseOnline(meta.profile, meta.selectedDeckId);
    playSfx("card");
    render();
  } else if (kind === "setting-bgm-enabled") {
    const enabled = val !== "false";
    meta.settings.bgmEnabled = setBgmEnabled(enabled);
    saveMeta(meta);
    playSfx("card");
    render();
  } else if (kind === "setting-turn-timer") {
    const secs = Math.max(0, Number(val) || 0);
    meta.settings.turnTimerSeconds = secs;
    saveMeta(meta);
    playSfx("card");
    showMetaToast(secs > 0 ? `已設定每回合倒數 ${secs} 秒` : "已切換為單機不限時練習模式");
  } else if (kind === "setting-speed") {
    meta.settings.battleSpeed = val === "fast" ? "fast" : "normal";
    saveMeta(meta);
    playSfx("card");
    render();
  } else if (kind === "setting-fx") {
    meta.settings.fxEnabled = val !== "false";
    saveMeta(meta);
    playSfx("card");
    render();
  }
});

// Live Inputs (Deck Name, SFX & BGM Volume Sliders)
root.addEventListener("input", (ev) => {
  const kind = ev.target?.getAttribute?.("data-input");
  if (kind === "deck-name") {
    const deck = getDeckById(meta, hubUi.editingDeckId);
    if (deck && !deck.preset) {
      deck.name = String(ev.target.value || "").slice(0, 18) || "自訂牌組";
      saveMeta(meta);
    }
  } else if (kind === "sfx-volume") {
    const val = Math.max(0, Math.min(100, Number(ev.target.value) || 0));
    meta.settings.sfxVolume = val;
    setVolume(val / 100);
    saveMeta(meta);
    const lbl = root.querySelector(".is-sfx-val");
    if (lbl) lbl.textContent = `${val}%`;
  } else if (kind === "bgm-volume") {
    const val = Math.max(0, Math.min(100, Number(ev.target.value) || 0));
    meta.settings.bgmVolume = val;
    setBgmVolume(val / 100);
    saveMeta(meta);
    const lbl = root.querySelector(".is-bgm-val");
    if (lbl) lbl.textContent = `${val}%`;
  }
});

// Right-Click: Inspect any card/minion/history tile across ALL screens, OR cancel pending target
window.addEventListener("contextmenu", (ev) => {
  const info = resolveInspectTarget(ev.target);
  if (info) {
    ev.preventDefault();
    cancelLongPress();
    clearDragVisuals();
    if (inspectSession?.mode === "pinned" && inspectSession.info.id === info.id) {
      closeInspector();
    } else {
      openInspector(info, "pinned");
    }
    return;
  }
  if (pending || drag || inspectSession) {
    ev.preventDefault();
    pending = null;
    closeInspector();
    clearDragVisuals();
    render();
  }
});

window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    if (inspectSession) {
      closeInspector();
      return;
    }
    if (pending || drag) {
      pending = null;
      clearDragVisuals();
      render();
    }
  }
});

render();

// Silently connect to Firebase Free Tier if the user has previously configured a project
if (loadFirebaseConfig()) {
  connectFirebaseOnline(meta.profile, meta.selectedDeckId).then((res) => {
    if (res.ok && screen !== "duel") render();
  });
}
