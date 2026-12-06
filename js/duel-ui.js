/**
 * Kinboard Duel — Hades Hand-Inked 16:9 Landscape Tabletop UI (Phase A).
 * Features:
 * - Zero emojis: 100% handcrafted SVG crests & sculpted marble/bronze frames.
 * - True Hearthstone Pointer-Events Drag-and-Drop (card-to-board with slot insertion + curved SVG attack arrow).
 * - Click fallback + Escape cancellation for accessibility.
 * - Tactile combat juice (floating damage/heal numbers, slam rings, camera shake, shatter).
 * - 3-Phase Cinematic Winner Showcase (shatter -> 60fps Canvas celebration -> interactive 3D Foil MVP card).
 */

import { DUEL_CARDS, DUEL_LEADERS, DUEL_LEADER_LIST } from "./duel-cards.js";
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
import { isMuted, playSfx, toggleMute } from "./arena-audio.js";
import { svgIcon } from "./duel-icons.js";
import {
  attachFoilTilt,
  spawnFloater,
  spawnShatterShards,
  spawnShockwave,
  startVictoryCanvas,
  triggerShake,
} from "./duel-fx.js";

const root = document.getElementById("duel-app");

let screen = "lobby"; // "lobby" | "duel"
let selectedLeader = "athena";
let state = null;
let pending = null; // { kind: "card-target", index, cardId, insertIndex } | { kind: "minion-attack", uid }
let drag = null;    // active pointer drag session
let aiTimer = null;
let victoryTimer = null;
let stopVictoryCanvas = null;
let victoryOverlayVisible = false;
let portraitDismissed = false;
let toastText = "";
let toastTimer = null;

// Persistent overlay layers (survive board re-renders for 60fps drag & floating FX)
let stageHost = null;
let fxLayer = null;
let dragLayer = null;
let aimSvg = null;

function clearTimers() {
  if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
  if (victoryTimer) { clearTimeout(victoryTimer); victoryTimer = null; }
  if (stopVictoryCanvas) { stopVictoryCanvas(); stopVictoryCanvas = null; }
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
    else if (k.startsWith("data-")) el.setAttribute(k, String(v));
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
  root.append(stageHost, fxLayer, dragLayer, aimSvg);
}

function startNewDuel(leaderId) {
  clearTimers();
  selectedLeader = leaderId;
  const enemyLeader = leaderId === "hades" ? "athena" : "hades";
  state = createDuelState({ playerLeader: leaderId, enemyLeader, seed: Date.now() });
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

function flushEngineEvents() {
  if (!state) return;
  const events = drainEvents(state);
  if (!events.length) return;

  for (const ev of events) {
    if (ev.kind === "summon") {
      playSfx("slam");
      requestAnimationFrame(() => {
        const pt = getElementCenter(`[data-minion-uid="${ev.uid}"]`);
        if (pt) spawnShockwave(fxLayer, pt.x, pt.y, ev.side === "player" ? "gold" : "crimson");
      });
    } else if (ev.kind === "skill") {
      playSfx("skill");
      if (ev.skillName) {
        requestAnimationFrame(() => {
          const pt = getElementCenter(`[data-minion-uid="${ev.uid}"]`) || { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };
          spawnFloater(fxLayer, pt.x, pt.y - 28, `【${ev.skillName}】`, "skill");
        });
      }
    } else if (ev.kind === "damage") {
      playSfx(ev.amount >= 4 ? "heavy" : "slash");
      triggerShake(stageHost, ev.amount >= 5 ? "heavy" : "normal");
      requestAnimationFrame(() => {
        const sel = ev.targetType === "hero"
          ? `[data-hero-side="${ev.side}"]`
          : `[data-minion-uid="${ev.uid}"]`;
        const fallback = ev.side === "enemy"
          ? { x: window.innerWidth * 0.5, y: window.innerHeight * 0.34 }
          : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.62 };
        const pt = getElementCenter(sel) || fallback;
        spawnFloater(fxLayer, pt.x, pt.y - 10, `-${ev.amount}`, "damage");
        spawnShockwave(fxLayer, pt.x, pt.y, "crimson");
      });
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
  pending = null;
  clearDragVisuals();

  // Phase 1: Lethal Shatter & Heavy Shake on the board
  playSfx("shatter");
  triggerShake(stageHost, "heavy");
  const defeatedSide = winner === "player" ? "enemy" : "player";
  const heroEl = stageHost?.querySelector(`[data-hero-side="${defeatedSide}"]`);
  if (heroEl) {
    heroEl.classList.add("is-shattered");
    const r = heroEl.getBoundingClientRect();
    spawnShatterShards(fxLayer, r.left + r.width / 2, r.top + r.height / 2, state[defeatedSide].accent);
  }

  // Phase 2 & 3: Reveal full-screen Canvas celebration + MVP 3D Foil Card after shatter lands
  victoryTimer = setTimeout(() => {
    victoryOverlayVisible = true;
    playSfx(winner === "player" ? "fanfare" : "boss-hit");
    render();
  }, 880);
}

function scheduleAiTurn() {
  if (!state || state.winner || state.active !== "enemy") return;
  if (aiTimer) clearTimeout(aiTimer);
  aiTimer = setTimeout(() => {
    aiTimer = null;
    if (!state || state.winner || state.active !== "enemy") return;
    const res = stepDuelAi(state, "enemy");
    render();
    flushEngineEvents();
    if (!state.winner && state.active === "enemy" && !res.done) {
      scheduleAiTurn();
    }
  }, 720);
}

// --- Handcrafted Card & Board Sub-components ---

function renderHandCard(card, { index, playable, selected, mulliganSwap, isGhost = false }) {
  const isCoin = card.type === "coin";
  return h("div", {
    class: `ink-card${playable ? " is-playable" : ""}${selected ? " is-selected" : ""}${mulliganSwap ? " is-swap" : ""}${card.taunt ? " is-taunt-card" : ""}${card.legendary ? " is-legendary" : ""}${isGhost ? " is-drag-ghost" : ""}`,
    "data-hand-index": index,
    "data-card-id": card.id,
    "data-action": state?.phase === "mulligan" ? "toggle-mulligan" : "hand-card",
    role: isGhost ? null : "button",
    tabindex: isGhost ? null : (playable || state?.phase === "mulligan" ? "0" : "-1"),
  }, [
    // Cost Gem (Top-Left)
    h("div", { class: "card-cost-badge" }, [
      svgIcon("crystal", "cost-ico"),
      h("span", {}, [String(card.cost)]),
    ]),
    // Taunt Corner Emblem if Taunt
    card.taunt ? h("div", { class: "card-taunt-tag", title: "守護：敵方必須優先攻擊此隨從" }, [
      svgIcon("shield", "tag-ico"),
      h("span", {}, ["守護"]),
    ]) : null,
    // Hades Ink Art Frame
    h("div", { class: "card-art-frame" }, [
      h("img", { src: card.art, alt: card.name, draggable: "false" }),
      h("div", { class: "card-art-vignette" }),
    ]),
    // Engraved Name Plaque
    h("div", { class: "card-name-plate" }, [card.name]),
    // One-Time On-Play Skill Box
    h("div", { class: "card-skill-box" }, [
      card.skillName ? h("span", { class: "skill-tag" }, [svgIcon("skill", "sk-ico"), card.skillName]) : null,
      h("p", {}, [card.skillText]),
    ]),
    // Bold Attack & Health Crests (Pure Minion Stats)
    !isCoin ? h("div", { class: "card-stat-row" }, [
      h("div", { class: "crest is-atk", title: "力量（攻擊力）" }, [
        svgIcon("sword", "crest-ico"),
        h("span", {}, [String(card.atk)]),
      ]),
      h("div", { class: "crest is-hp", title: "血量（生命值）" }, [
        svgIcon("heart", "crest-ico"),
        h("span", {}, [String(card.hp)]),
      ]),
    ]) : h("div", { class: "card-coin-banner" }, ["一次性神力加成"]),
    mulliganSwap ? h("div", { class: "swap-seal" }, ["更換此牌"]) : null,
  ]);
}

function renderMinionToken(minion, sideKey, targets) {
  const isMyTurn = state.active === "player" && state.phase === "play" && !state.winner;
  const readyToAttack = sideKey === "player" && isMyTurn && !minion.summoningSick && !minion.attacked && minion.atk > 0;
  const selected = pending?.kind === "minion-attack" && pending.uid === minion.uid;
  const targetable = isTargetMatch(targets, sideKey, "minion", minion.uid);

  return h("div", {
    class: `minion-token${minion.taunt ? " has-taunt" : ""}${readyToAttack && !pending ? " is-ready" : ""}${selected ? " is-selected" : ""}${targetable ? " is-targetable" : ""}${minion.summoningSick ? " is-sick" : ""}${minion.legendary ? " is-legendary" : ""}`,
    "data-minion-uid": minion.uid,
    "data-side": sideKey,
    "data-target-side": sideKey,
    "data-target-type": "minion",
    "data-target-uid": minion.uid,
    role: "button",
    tabindex: readyToAttack || targetable ? "0" : "-1",
    title: `${minion.name}（力量 ${minion.atk} / 血量 ${minion.hp}）${minion.taunt ? " · 【守護】" : ""}${minion.skillText ? ` · ${minion.skillText}` : ""}`,
  }, [
    minion.taunt ? h("div", { class: "taunt-shield-rim" }, [
      svgIcon("shield", "taunt-rim-ico"),
    ]) : null,
    h("div", { class: "token-art-wrap" }, [
      h("img", { src: minion.art, alt: minion.name, draggable: "false" }),
      h("div", { class: "token-ink-shade" }),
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
  const layers = Math.min(5, Math.ceil(count / 4));
  return h("div", { class: "deck-stack", title: `${label}剩餘 ${count} 張` }, [
    h("div", { class: "deck-pile", style: `--layers:${layers}` }, [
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
        title: `第 ${item.turn} 回合・${def?.name || ""}：${item.summary}`,
      }, [
        def ? h("img", { src: def.art, alt: def.name, draggable: "false" }) : null,
      ]);
    }),
  ]);
}

// --- Screen 1: Hades Ink Leader Selection Lobby ---

function renderLobby() {
  const activeLeader = DUEL_LEADERS[selectedLeader];
  return h("div", { class: "lobby-hall" }, [
    h("div", { class: "lobby-bg" }),
    h("div", { class: "lobby-scrim" }),
    h("div", { class: "lobby-frame" }, [
      h("header", { class: "lobby-header" }, [
        h("div", { class: "brand-block" }, [
          h("span", { class: "brand-kicker" }, ["KINBOARD DUEL · 16:9 TABLETOP"]),
          h("h1", {}, ["神裔對決"]),
        ]),
        h("div", { class: "lobby-tools" }, [
          h("button", { type: "button", class: "stone-btn", "data-action": "toggle-mute" }, [
            svgIcon(isMuted() ? "soundOff" : "soundOn", "btn-ico"),
            h("span", {}, [isMuted() ? "靜音" : "音效"]),
          ]),
          h("a", { class: "stone-btn", href: "./index.html" }, [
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
            h("strong", { class: "banner-deck" }, [`預設牌組：${leader.deckTitle}`]),
            h("p", {}, [leader.blurb]),
          ]),
          isSel ? h("span", { class: "selected-seal" }, ["已選領袖"]) : null,
        ]);
      })),

      h("footer", { class: "lobby-footer" }, [
        h("div", { class: "rule-strip" }, [
          h("span", {}, [svgIcon("sword", "rs-ico"), "拖曳卡牌入場・純力量血量對撞"]),
          h("span", {}, [svgIcon("skill", "rs-ico"), "每張隨從附帶一次性入場特技"]),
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

// --- Screen 2: 16:9 Landscape Carved Tabletop Duel ---

function renderMulliganOverlay() {
  const count = state.mulliganMarks.length;
  return h("div", { class: "mulligan-curtain" }, [
    h("div", { class: "mulligan-plaque" }, [
      h("span", { class: "brand-kicker" }, ["OPENING HAND · 開局換牌"]),
      h("h2", {}, ["檢視你的神殿起手"]),
      h("p", {}, ["點選想替換的高費隨從，確認後立即開戰（拖曳手牌至對戰區上場）。"]),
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
      // Left: Winning Leader Grand Ascendance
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

      // Right: Interactive 3D Foil MVP Card + Match Stats + Controls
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
          h("button", { type: "button", class: "stone-btn", "data-action": "back-lobby" }, [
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
      h("button", { type: "button", class: "stone-btn", "data-action": "dismiss-portrait" }, [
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
    || (pending?.kind === "card-target" ? `點選目標施放「${DUEL_CARDS[pending.cardId]?.skillName || DUEL_CARDS[pending.cardId]?.name}」（右鍵或點空白取消）`
      : pending?.kind === "minion-attack" ? "點選敵方目標發動撞擊（有【守護】必須先擊破）"
      : state.active === "enemy" ? `${enemy.name} 正在調遣冥府大軍…`
      : "");

  return h("div", { class: "tabletop-viewport" }, [
    h("div", { class: "tabletop-frame" }, [
      // Carved Hades Greek temple board background
      h("div", { class: "board-surface" }),

      // Left Rail: Compact Visual History
      renderHistoryRail(),

      // Center Arena Column: Enemy Top + Dual Minion Lanes + Player Console
      h("div", { class: "arena-column" }, [
        // Top Bar: Enemy Hand Backs + Enemy Hero Medallion + Enemy Mana + Utility Seals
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
            h("span", { class: "turn-badge" }, [`第 ${Math.max(1, state.turn)} 回合`]),
            h("button", { type: "button", class: "icon-seal", "data-action": "toggle-mute", title: isMuted() ? "開啟音效" : "靜音" }, [
              svgIcon(isMuted() ? "soundOff" : "soundOn", "is-ico"),
            ]),
            h("button", { type: "button", class: "icon-seal", "data-action": "back-lobby", title: "更換領袖" }, [
              svgIcon("exit", "is-ico"),
            ]),
          ]),
        ]),

        // Middle Dual Battlefield Lanes
        h("main", { class: "arena-stage" }, [
          // Enemy Minion Row
          h("section", { class: "minion-lane is-enemy-lane" }, enemy.board.length
            ? enemy.board.map((m) => renderMinionToken(m, "enemy", targets))
            : [h("span", { class: "lane-watermark" }, [`${enemy.name} 陣線`])]),

          // Center Status Callout (sits cleanly on the bronze dividing line only when needed)
          h("div", { class: `battle-callout${statusPrompt ? " is-visible" : ""}` }, [statusPrompt || ""]),

          // Player Minion Row (Active Drag Drop Zone)
          h("section", { class: "minion-lane is-player-lane", "data-drop-lane": "player" }, player.board.length
            ? player.board.map((m) => renderMinionToken(m, "player", targets))
            : [h("span", { class: "lane-watermark" }, ["拖曳下方卡牌至此處上場"])]),
        ]),

        // Bottom Console: Player Hero Medallion + Fanned Hand + Mana Crystal Tray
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

      // Right Rail: Enemy Deck + Physical End Turn Medallion + Player Deck
      h("aside", { class: "right-rail" }, [
        renderDeckStack(enemy, "敵方牌庫"),
        h("button", {
          type: "button",
          class: `end-turn-medallion${endTurnHighlight ? " is-ready-end" : ""}${!isMyTurn ? " is-enemy-turn" : ""}`,
          "data-action": "end-turn",
          disabled: !isMyTurn ? "disabled" : null,
        }, [
          h("span", { class: "et-main" }, [isMyTurn ? "結束回合" : "敵方回合"]),
          h("span", { class: "et-sub" }, [isMyTurn ? (endTurnHighlight ? "已無可動" : "END TURN") : "WAIT"]),
        ]),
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
  stageHost.appendChild(screen === "lobby" ? renderLobby() : renderDuelTable());

  // Wire victory Canvas & MVP 3D foil tilt if Victory Showcase is visible
  if (screen === "duel" && state?.winner && victoryOverlayVisible) {
    const canvas = stageHost.querySelector(".victory-canvas");
    const winSide = state[state.winner === "enemy" ? "enemy" : "player"];
    if (canvas) {
      stopVictoryCanvas = startVictoryCanvas(canvas, winSide.theme, state.winner === "player");
    }
    const foil = stageHost.querySelector('[data-foil-card="true"]');
    if (foil) attachFoilTilt(foil);
  }
}

// --- Live Curved SVG Targeting Arrow ---

function drawAimArrow(x0, y0, x1, y1, color = "#e5b84b") {
  if (!aimSvg) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 16) {
    aimSvg.innerHTML = "";
    return;
  }
  // Dramatic upward arc like Hearthstone targeting arrow
  const mx = (x0 + x1) / 2;
  const my = Math.min(y0, y1) - Math.min(90, dist * 0.24);
  const angle = Math.atan2(y1 - my, x1 - mx) * (180 / Math.PI);

  aimSvg.innerHTML = `
    <path d="M ${x0} ${y0} Q ${mx} ${my} ${x1} ${y1}" fill="none" stroke="#09080c" stroke-width="13" stroke-linecap="round" opacity="0.82"/>
    <path d="M ${x0} ${y0} Q ${mx} ${my} ${x1} ${y1}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 9"/>
    <g transform="translate(${x1}, ${y1}) rotate(${angle})">
      <polygon points="14,0 -12,-11 -6,0 -12,11" fill="${color}" stroke="#09080c" stroke-width="2.5" stroke-linejoin="round"/>
    </g>
    <g transform="translate(${x1}, ${y1})">
      <circle r="22" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="7 5" opacity="0.9"/>
      <circle r="5" fill="${color}" stroke="#09080c" stroke-width="1.5"/>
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
    lane.querySelector(".drop-slot-marker")?.remove();
  }
}

function computeInsertIndex(laneEl, clientX) {
  const tokens = Array.from(laneEl.querySelectorAll(".minion-token"));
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

// --- Pointer Events: True Hearthstone Drag-and-Drop + Click Fallback ---

root.addEventListener("pointerdown", (ev) => {
  if (ev.button === 2) {
    pending = null;
    clearDragVisuals();
    render();
    return;
  }
  if (screen !== "duel" || !state || state.phase !== "play" || state.active !== "player" || state.winner) return;

  // 1. Start dragging a playable Hand Card
  const cardEl = ev.target.closest(".ink-card.is-playable");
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
  const minionEl = ev.target.closest('.minion-token.is-ready[data-side="player"]');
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
    drawAimArrow(ox, oy, ev.clientX, ev.clientY, pending.kind === "minion-attack" ? "#ff525e" : "#f0c858");
    return;
  }

  if (!drag) return;
  const dist = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
  if (!drag.moved && dist < 8) return;

  if (!drag.moved) {
    drag.moved = true;
    playSfx("card");
    if (drag.kind === "card") {
      drag.sourceEl?.classList.add("is-dragging-source");
      const def = DUEL_CARDS[drag.cardId];
      drag.ghostEl = renderHandCard(def, { index: drag.index, playable: true, selected: true, mulliganSwap: false, isGhost: true });
      dragLayer.innerHTML = "";
      dragLayer.appendChild(drag.ghostEl);
      // Highlight valid targets if targeted card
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
    const tilt = Math.max(-18, Math.min(18, vx * 0.75));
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
      drawAimArrow(ev.clientX, oy, ev.clientX, ev.clientY - 24, "#f0c858");
    } else {
      aimSvg.innerHTML = "";
    }
  } else if (drag.kind === "attack") {
    drawAimArrow(drag.originX, drag.originY, ev.clientX, ev.clientY, "#ff4d5a");
  }
});

window.addEventListener("pointerup", (ev) => {
  if (!drag) return;
  const session = drag;
  if (!session.moved) {
    // Let normal click handler manage quick taps/clicks
    drag = null;
    return;
  }

  ev.preventDefault();
  if (session.kind === "card") {
    const def = DUEL_CARDS[session.cardId];
    const need = cardNeedsTarget(state, "player", session.cardId);
    const valid = need ? validTargetList(state, "player", need) : [];
    const directTarget = need ? findTargetUnderPointer(ev.clientX, ev.clientY, valid) : null;
    const overBoard = isOverBattlefield(ev.clientX, ev.clientY);

    clearDragVisuals();

    if (need && directTarget) {
      const res = playCard(state, "player", session.index, directTarget, session.insertIndex);
      if (res.ok) {
        render();
        flushEngineEvents();
      }
    } else if (need && overBoard) {
      // Dropped targeted unit onto board -> enter snappy target-selection arrow mode
      pending = { kind: "card-target", index: session.index, cardId: session.cardId, insertIndex: session.insertIndex };
      showToast(`請點選「${def.skillName || def.name}」的發光目標`);
      render();
    } else if (!need && overBoard) {
      const res = playCard(state, "player", session.index, null, session.insertIndex);
      if (res.ok) {
        render();
        flushEngineEvents();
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
      const res = attackWithMinion(state, "player", session.uid, target);
      if (res.ok) {
        render();
        flushEngineEvents();
      } else {
        showToast("敵方有【守護】隨從，必須優先擊破！");
        render();
      }
    } else {
      render();
    }
  }
});

// --- Click Interactions & Accessibility Fallback ---

root.addEventListener("click", (ev) => {
  const actionEl = ev.target.closest("[data-action]");
  const action = actionEl?.getAttribute("data-action");

  if (action === "toggle-mute") {
    toggleMute();
    render();
    return;
  }
  if (action === "dismiss-portrait") {
    portraitDismissed = true;
    render();
    return;
  }
  if (action === "pick-leader") {
    selectedLeader = actionEl.getAttribute("data-leader");
    playSfx("card");
    render();
    return;
  }
  if (action === "start-duel") {
    startNewDuel(selectedLeader);
    return;
  }
  if (action === "back-lobby") {
    clearTimers();
    pending = null;
    clearDragVisuals();
    screen = "lobby";
    render();
    return;
  }
  if (action === "rematch") {
    startNewDuel(selectedLeader);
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
    return;
  }

  if (state.phase !== "play" || state.active !== "player" || state.winner) return;

  if (action === "end-turn") {
    pending = null;
    clearDragVisuals();
    endTurn(state);
    playSfx("card");
    render();
    flushEngineEvents();
    scheduleAiTurn();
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
        const res = playCard(state, "player", pending.index, target, pending.insertIndex ?? null);
        pending = null;
        aimSvg.innerHTML = "";
        if (res.ok) {
          render();
          flushEngineEvents();
        }
        return;
      }
      if (pending.kind === "minion-attack") {
        const res = attackWithMinion(state, "player", pending.uid, target);
        pending = null;
        aimSvg.innerHTML = "";
        if (res.ok) {
          render();
          flushEngineEvents();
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
      showToast(`神力不足（需要 ${def.cost} 顆水晶）`);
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
    const res = playCard(state, "player", idx);
    if (res.ok) {
      render();
      flushEngineEvents();
    }
    return;
  }

  // Click fallback on ready Friendly Minion
  const myMinion = ev.target.closest('.minion-token[data-side="player"]');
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

window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && (pending || drag)) {
    pending = null;
    clearDragVisuals();
    render();
  }
});

window.addEventListener("contextmenu", (ev) => {
  if (pending || drag) {
    ev.preventDefault();
    pending = null;
    clearDragVisuals();
    render();
  }
});

render();
