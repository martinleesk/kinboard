import { isMuted, playSfx, toggleMute } from "./arena-audio.js";
import { stepDuelAi } from "./duel-ai.js";
import { DUEL_CARDS, DUEL_LEADER_LIST, DUEL_LEADERS, KEYWORD_LABEL } from "./duel-cards.js";
import {
  EVOLVE_UNLOCK_TURN,
  MAX_BOARD,
  attackWithHero,
  attackWithMinion,
  canEvolve,
  cardNeedsTarget,
  createDuel,
  endDuelTurn,
  evolveMinion,
  finishMulligan,
  playDuelCard,
  useDuelHeroPower,
  validAttackTargets,
  validTargetList,
} from "./duel-engine.js";

const root = document.querySelector("#duel-app");
let pickedLeaderId = "athena";
let state = null;
let mulliganSwaps = new Set();
// Pending player interaction:
// null | { kind: "card", index, cardId, rule } | { kind: "minion", uid } | { kind: "hero-attack" } | { kind: "power" } | { kind: "evolve" }
let pending = null;
let notice = "";
let aiTimer = null;

function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

function clearAiTimer() {
  if (aiTimer) {
    window.clearTimeout(aiTimer);
    aiTimer = null;
  }
}

function defaultOpponentFor(id) {
  return id === "hades" ? "athena" : "hades";
}

function activeValidTargets() {
  if (!state || !pending || state.active !== "player") return [];
  if (pending.kind === "card") return validTargetList(state, "player", pending.rule);
  if (pending.kind === "power") {
    const p = state.player;
    if (p.leaderId === "athena") return validTargetList(state, "player", "friendly-minion");
    return validTargetList(state, "player", "enemy-any");
  }
  if (pending.kind === "minion") {
    const m = state.player.board.find((item) => item.uid === pending.uid);
    return m ? validAttackTargets(state, "player", m) : [];
  }
  if (pending.kind === "hero-attack") {
    return validAttackTargets(state, "player", { rushOnly: false });
  }
  return [];
}

function isTargetHighlighted(targets, side, type, uid = undefined) {
  return targets.some((t) => t.side === side && t.type === type && t.uid === uid);
}

function renderLobby() {
  const picked = DUEL_LEADERS[pickedLeaderId] || DUEL_LEADERS.athena;
  const opp = DUEL_LEADERS[defaultOpponentFor(picked.id)];
  return h("div", { style: "width:100%;height:100%;position:relative;" }, [
    h("div", { class: "duel-bg" }),
    h("div", { class: "duel-vignette" }),
    h("main", { class: "lobby-shell" }, [
      h("header", { class: "lobby-head" }, [
        h("p", { class: "eyebrow" }, ["KINBOARD DUEL · 爐石 × 闇影詩章神話對決"]),
        h("h1", {}, ["選擇你的神域領袖"]),
        h("p", { class: "lobby-sub" }, ["30 HP · 神力水晶 1→10 · 5 格隨從戰場 · 第 4 回合解鎖【神化】覺醒"]),
      ]),
      h("section", { class: "leader-grid" }, DUEL_LEADER_LIST.map((leader) => h("button", {
        type: "button",
        class: `leader-card${leader.id === pickedLeaderId ? " is-picked" : ""}`,
        style: `--accent:${leader.accent}`,
        "data-action": "pick-leader",
        "data-leader": leader.id,
      }, [
        h("img", { src: leader.art, alt: leader.name }),
        h("span", { class: "leader-fade" }),
        h("div", { class: "leader-copy" }, [
          h("small", {}, [leader.factionName]),
          h("strong", {}, [leader.name]),
          h("p", {}, [leader.blurb]),
        ]),
      ]))),
      h("footer", { class: "lobby-footer" }, [
        h("div", { class: "lobby-power" }, [
          h("h2", {}, [`${picked.name}（2 費技能：${picked.powerName}） vs. ${opp.name}`]),
          h("p", {}, [picked.powerDesc]),
        ]),
        h("div", { class: "btn-row" }, [
          h("a", { class: "btn-ghost", href: "./index.html" }, ["舊棋盤版"]),
          h("button", { type: "button", class: "btn-gold", "data-action": "start-duel" }, ["開始 1v1 神話對決 ⚔"]),
        ]),
      ]),
    ]),
  ]);
}

function renderHandCard(card, { index, playable = true, selected = false, total = 5, mulliganSwap = false } = {}) {
  const mid = (total - 1) / 2;
  const offset = index - mid;
  const deg = mulliganSwap != null && state?.phase === "mulligan" ? 0 : offset * 3.6;
  const drop = mulliganSwap != null && state?.phase === "mulligan" ? 0 : Math.abs(offset) * Math.abs(offset) * 3.2;
  const typeLabel = card.type === "minion" ? (card.legendary ? "傳說隨從" : "隨從")
    : card.type === "spell" ? "法術"
    : card.type === "weapon" ? "神器"
    : "神域";
  return h("button", {
    type: "button",
    class: `hand-card${playable ? " is-playable" : ""}${selected ? " is-selected" : ""}${mulliganSwap ? " is-swap" : ""}`,
    style: `--deg:${deg.toFixed(1)}deg;--drop:${drop.toFixed(1)}px`,
    disabled: !playable && state?.phase === "play" ? "disabled" : null,
    "data-action": state?.phase === "mulligan" ? "toggle-mulligan" : "select-card",
    "data-index": index,
  }, [
    h("span", { class: "cost-gem" }, [String(card.cost)]),
    h("div", { class: "hand-art" }, [
      h("img", { src: card.art, alt: card.name }),
      h("span", { class: "hand-type" }, [typeLabel]),
    ]),
    h("strong", {}, [card.name]),
    h("p", {}, [card.desc]),
    card.type === "minion" ? h("div", { class: "hand-stats" }, [
      h("span", { class: "atk" }, [`⚔ ${card.atk}`]),
      h("span", { class: "hp" }, [`❤ ${card.hp}`]),
    ]) : card.type === "weapon" ? h("div", { class: "hand-stats" }, [
      h("span", { class: "atk" }, [`⚔ ${card.atk}`]),
      h("span", { class: "hp" }, [`耐久 ${card.durability}`]),
    ]) : null,
    mulliganSwap ? h("span", { class: "swap-badge" }, ["更換此牌"]) : null,
  ]);
}

function renderMinion(minion, sideKey, targets) {
  const isPlayerTurn = state.active === "player" && state.phase === "play" && !state.winner;
  const readyToAttack = sideKey === "player"
    && isPlayerTurn
    && !minion.summoningSick
    && !minion.attacked
    && minion.atk > 0
    && validAttackTargets(state, "player", minion).length > 0;
  const selected = pending?.kind === "minion" && pending.uid === minion.uid;
  const targetable = isTargetHighlighted(targets, sideKey, "minion", minion.uid);
  const evolveTarget = pending?.kind === "evolve" && sideKey === "player" && !minion.evolved;

  const kws = [];
  if (minion.taunt) kws.push(KEYWORD_LABEL.taunt);
  if (minion.divineShield) kws.push(KEYWORD_LABEL.divineShield);
  if (minion.rush && minion.rushOnly) kws.push(KEYWORD_LABEL.rush);
  if (minion.lifesteal) kws.push(KEYWORD_LABEL.lifesteal);
  if (minion.deathrattle) kws.push(KEYWORD_LABEL.deathrattle);
  if (minion.evolved) kws.push("✨神化");

  return h("button", {
    type: "button",
    class: `minion-card${minion.taunt ? " has-taunt" : ""}${minion.divineShield ? " has-shield" : ""}${minion.evolved ? " is-evolved" : ""}${readyToAttack && !pending ? " is-ready" : ""}${selected ? " is-selected" : ""}${targetable ? " is-targetable" : ""}${evolveTarget ? " is-evolve-target" : ""}${minion.summoningSick ? " is-sick" : ""}`,
    "data-action": "click-minion",
    "data-side": sideKey,
    "data-uid": minion.uid,
  }, [
    h("div", { class: "minion-art-wrap" }, [
      h("img", { src: minion.art, alt: minion.name }),
      h("span", { class: "minion-shade" }),
      kws.length ? h("div", { class: "minion-kw" }, kws.map((k) => h("span", { class: "kw-pill" }, [k]))) : null,
      h("span", { class: "minion-name" }, [minion.name]),
    ]),
    h("span", { class: "stat-orb is-atk" }, [String(minion.atk)]),
    h("span", { class: `stat-orb is-hp${minion.hp < minion.maxHp ? " is-hurt" : ""}` }, [String(minion.hp)]),
  ]);
}

function renderMana(side) {
  return h("div", { class: "mana-pill" }, [
    h("span", {}, [`💎 ${side.mana}/${side.maxMana}`]),
    h("span", { class: "mana-gems hide-sm" }, Array.from({ length: Math.max(side.maxMana, 1) }, (_, i) => h("i", {
      class: i < side.mana ? "is-full" : "",
    }))),
  ]);
}

function renderDuel() {
  const { player, enemy } = state;
  const targets = activeValidTargets();
  const isMyTurn = state.active === "player" && state.phase === "play" && !state.winner;
  const enemyHeroTarget = isTargetHighlighted(targets, "enemy", "hero");
  const playerHeroReady = isMyTurn && Boolean(player.weapon) && !player.heroAttacked;
  const playerHeroSelected = pending?.kind === "hero-attack";
  const powerDisabled = !isMyTurn || player.powerUsed || player.mana < player.powerCost;
  const evolveReady = canEvolve(state, "player");

  const promptText = notice
    || (pending?.kind === "card" ? `請點選「${DUEL_CARDS[pending.cardId]?.name}」的發光目標（點空白取消）`
      : pending?.kind === "minion" ? "請點選要撞擊的敵方隨從或敵方英雄（有【守護】必須先擊破）"
      : pending?.kind === "hero-attack" ? "請點選英雄武器要斬擊的目標！"
      : pending?.kind === "power" ? `請點選「${player.powerName}」的目標`
      : pending?.kind === "evolve" ? "✨ 請點選 1 隻我方隨從進行【神化】（+2/+2 並獲得突襲）！"
      : state.active === "enemy" ? `⚡ ${enemy.name}正在思考出牌…`
      : state.log.at(-1)?.text || "你的回合：出牌召喚隨從或點選綠框隨從發動攻擊！");

  return h("div", { style: "width:100%;height:100%;position:relative;" }, [
    h("div", { class: "duel-bg" }),
    h("div", { class: "duel-vignette" }),
    h("main", { class: "duel-shell" }, [
      // Row 1: Enemy Hero Top Bar
      h("header", { class: "hero-bar" }, [
        h("div", { class: "btn-row hide-sm" }, [
          renderMana(enemy),
          h("span", { class: "aura-badge" }, [`手牌 ${enemy.hand.length} · 牌庫 ${enemy.deck.length}`]),
        ]),
        h("div", { class: "hero-center" }, [
          enemy.aura ? h("span", { class: "aura-badge", title: enemy.aura.desc }, [`🏛 ${enemy.aura.name}（${enemy.aura.left}）`]) : null,
          h("button", {
            type: "button",
            class: `leader-plate${enemyHeroTarget ? " is-targetable" : ""}`,
            "data-action": "click-hero",
            "data-side": "enemy",
          }, [
            h("img", { class: "leader-avatar", src: enemy.art, alt: enemy.name }),
            h("div", { class: "leader-meta" }, [
              h("strong", {}, [enemy.name]),
              h("span", { class: "leader-hp" }, [`❤ ${enemy.hp} / ${enemy.maxHp}`]),
              h("span", { class: "leader-sub" }, [`神化點 ${enemy.evolvePoints} · 第 ${state.turn} 回合`]),
            ]),
          ]),
          enemy.weapon ? h("span", { class: "weapon-badge" }, [`⚔ ${enemy.weapon.name} ${enemy.weapon.atk}/${enemy.weapon.durability}`]) : null,
        ]),
        h("div", { class: "btn-row", style: "justify-content:flex-end;" }, [
          h("button", { type: "button", class: "btn-ghost", "data-action": "toggle-mute" }, [isMuted() ? "🔇" : "🔊"]),
          h("button", { type: "button", class: "btn-ghost", "data-action": "back-lobby" }, ["重選領袖"]),
        ]),
      ]),

      // Row 2: Enemy Minion Lane
      h("section", { class: "board-lane is-enemy-lane" }, enemy.board.length
        ? enemy.board.map((m) => renderMinion(m, "enemy", targets))
        : [h("span", { class: "lane-empty" }, [`${enemy.name}的戰場（上限 ${MAX_BOARD} 隻）`])]),

      // Row 3: Player Minion Lane
      h("section", { class: "board-lane is-player-lane" }, player.board.length
        ? player.board.map((m) => renderMinion(m, "player", targets))
        : [h("span", { class: "lane-empty" }, [`我方戰場（點選下方手牌召喚隨從）`])]),

      // Row 4: Player Controls + Fan Hand
      h("section", { class: "player-dock" }, [
        h("div", { class: "dock-left" }, [
          h("button", {
            type: "button",
            class: `leader-plate${playerHeroReady && !pending ? " is-attack-ready" : ""}${playerHeroSelected ? " is-selected" : ""}`,
            "data-action": "click-hero",
            "data-side": "player",
          }, [
            h("img", { class: "leader-avatar", src: player.art, alt: player.name }),
            h("div", { class: "leader-meta" }, [
              h("strong", {}, [player.name]),
              h("span", { class: "leader-hp" }, [`❤ ${player.hp} / ${player.maxHp}`]),
              h("span", { class: "leader-sub" }, [player.weapon ? `⚔ ${player.weapon.name} ${player.weapon.atk}/${player.weapon.durability}` : `牌庫 ${player.deck.length} · 墓地 ${player.graveyard.length}`]),
            ]),
          ]),
          player.aura ? h("span", { class: "aura-badge", title: player.aura.desc }, [`🏛 ${player.aura.name}（${player.aura.left}）`]) : null,
          h("button", {
            type: "button",
            class: `power-pill${pending?.kind === "power" ? " is-armed" : ""}`,
            "data-action": "hero-power",
            disabled: powerDisabled ? "disabled" : null,
          }, [
            h("strong", {}, [`${player.powerName}（${player.powerCost} 費）`]),
            h("small", {}, [player.powerUsed ? "本回合已施放" : player.powerDesc]),
          ]),
        ]),

        h("div", { class: "hand-fan" }, player.hand.map((entry, idx) => {
          const card = DUEL_CARDS[entry.cardId];
          if (!card) return null;
          const canAfford = isMyTurn && player.mana >= card.cost && (card.type !== "minion" || player.board.length < MAX_BOARD);
          const needed = cardNeedsTarget(state, "player", card.id);
          const hasTarget = !needed || validTargetList(state, "player", needed).length > 0;
          return renderHandCard(card, {
            index: idx,
            playable: canAfford && hasTarget,
            selected: pending?.kind === "card" && pending.index === idx,
            total: player.hand.length,
          });
        })),

        h("div", { class: "dock-right" }, [
          renderMana(player),
          h("button", {
            type: "button",
            class: `btn-evolve${pending?.kind === "evolve" ? " is-armed" : ""}`,
            "data-action": "arm-evolve",
            disabled: !evolveReady ? "disabled" : null,
            title: state.turn < EVOLVE_UNLOCK_TURN ? `第 ${EVOLVE_UNLOCK_TURN} 回合解鎖` : "使 1 隻友方隨從 +2/+2 並獲得突襲",
          }, [state.turn < EVOLVE_UNLOCK_TURN
            ? `✨ 神化（第 ${EVOLVE_UNLOCK_TURN} 回合解鎖）`
            : `✨ 神化（剩 ${player.evolvePoints} 點）`]),
          h("button", {
            type: "button",
            class: "btn-gold",
            "data-action": "end-turn",
            disabled: !isMyTurn ? "disabled" : null,
          }, [isMyTurn ? "結束回合 ↵" : "對手回合…"]),
        ]),
      ]),
    ]),

    h("div", { class: "action-toast" }, [promptText]),

    state.phase === "mulligan" ? renderMulliganModal() : null,
    state.phase === "over" ? renderOutcomeModal() : null,
  ]);
}

function renderMulliganModal() {
  return h("div", { class: "duel-overlay" }, [
    h("div", { class: "overlay-box" }, [
      h("p", { class: "eyebrow" }, ["MULLIGAN · 開局換牌"]),
      h("h2", {}, [`${state.player.name} vs. ${state.enemy.name}`]),
      h("p", { class: "lobby-sub" }, ["點選想換掉的高費手牌（低費隨從與法術建議保留），選好後點擊開始對決！"]),
      h("div", { class: "mulligan-row" }, state.player.hand.map((entry, idx) => renderHandCard(DUEL_CARDS[entry.cardId], {
        index: idx,
        playable: true,
        mulliganSwap: mulliganSwaps.has(idx),
        total: state.player.hand.length,
      }))),
      h("button", { type: "button", class: "btn-gold", "data-action": "confirm-mulligan" }, [
        mulliganSwaps.size ? `更換 ${mulliganSwaps.size} 張並開戰 ⚔` : "保留起手並開戰 ⚔",
      ]),
    ]),
  ]);
}

function renderOutcomeModal() {
  const won = state.winner === "player";
  return h("div", { class: "duel-overlay" }, [
    h("div", { class: "overlay-box" }, [
      h("p", { class: "eyebrow" }, [won ? "VICTORY · 奧林匹斯榮耀" : "DEFEAT · 捲土重來"]),
      h("h2", {}, [won ? `🏆 ${state.player.name}獲勝！` : `💀 敗給了${state.enemy.name}`]),
      h("p", { class: "lobby-sub" }, [won
        ? `你在第 ${state.turn} 回合擊敗對手，展現了神域統帥的卡牌節奏！`
        : `第 ${state.turn} 回合落敗。善用【守護】【聖盾】與第 4 回合【神化】奪回場面！`]),
      h("div", { class: "btn-row", style: "justify-content:center;margin-top:20px;" }, [
        h("button", { type: "button", class: "btn-gold", "data-action": "start-duel" }, ["再戰一局 ⚔"]),
        h("button", { type: "button", class: "btn-ghost", "data-action": "back-lobby" }, ["更換領袖"]),
      ]),
    ]),
  ]);
}

function paint() {
  if (!root) return;
  root.replaceChildren(state ? renderDuel() : renderLobby());
}

function scheduleAiTurn() {
  clearAiTimer();
  if (!state || state.winner || state.phase !== "play" || state.active !== "enemy") return;
  aiTimer = window.setTimeout(() => {
    const step = stepDuelAi(state, "enemy");
    if (step.action === "card") playSfx("card");
    else if (step.action === "evolve") playSfx("break");
    else if (step.action === "minion-attack" || step.action === "hero-attack") playSfx("slash");
    else if (step.action === "hero-power") playSfx("heavy");
    if (state.winner) playSfx("victory");
    paint();
    if (!step.done && !state.winner && state.active === "enemy") {
      scheduleAiTurn();
    }
  }, 680);
}

function executeTarget(targetSpec) {
  if (!pending) return;
  let res = { ok: false };
  if (pending.kind === "card") {
    res = playDuelCard(state, "player", pending.index, targetSpec);
    if (res.ok) playSfx("heavy");
  } else if (pending.kind === "power") {
    res = useDuelHeroPower(state, "player", targetSpec);
    if (res.ok) playSfx("shield");
  } else if (pending.kind === "minion") {
    res = attackWithMinion(state, "player", pending.uid, targetSpec);
    if (res.ok) playSfx("slash");
  } else if (pending.kind === "hero-attack") {
    res = attackWithHero(state, "player", targetSpec);
    if (res.ok) playSfx("heavy");
  }
  if (!res.ok) {
    notice = res.reason || "無效目標";
  } else {
    notice = "";
    pending = null;
    if (state.winner) playSfx("victory");
  }
  paint();
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-action]");
  if (!trigger) {
    if (pending) {
      pending = null;
      notice = "";
      paint();
    }
    return;
  }
  if (trigger.disabled) return;
  const action = trigger.dataset.action;

  if (action === "pick-leader") {
    pickedLeaderId = trigger.dataset.leader;
    playSfx("card");
    paint();
    return;
  }
  if (action === "start-duel") {
    clearAiTimer();
    pending = null;
    notice = "";
    mulliganSwaps = new Set();
    state = createDuel({
      playerHeroId: pickedLeaderId,
      enemyHeroId: defaultOpponentFor(pickedLeaderId),
    });
    playSfx("victory");
    paint();
    return;
  }
  if (action === "back-lobby") {
    clearAiTimer();
    state = null;
    pending = null;
    notice = "";
    paint();
    return;
  }
  if (action === "toggle-mute") {
    toggleMute();
    paint();
    return;
  }
  if (action === "toggle-mulligan") {
    const idx = Number(trigger.dataset.index);
    if (mulliganSwaps.has(idx)) mulliganSwaps.delete(idx);
    else mulliganSwaps.add(idx);
    playSfx("card");
    paint();
    return;
  }
  if (action === "confirm-mulligan") {
    finishMulligan(state, [...mulliganSwaps]);
    mulliganSwaps.clear();
    playSfx("shield");
    paint();
    return;
  }

  if (!state || state.phase !== "play" || state.active !== "player" || state.winner) return;

  if (action === "select-card") {
    const idx = Number(trigger.dataset.index);
    const entry = state.player.hand[idx];
    const card = entry ? DUEL_CARDS[entry.cardId] : null;
    if (!card) return;
    if (pending?.kind === "card" && pending.index === idx) {
      pending = null;
      notice = "";
      paint();
      return;
    }
    const rule = cardNeedsTarget(state, "player", card.id);
    if (rule) {
      pending = { kind: "card", index: idx, cardId: card.id, rule };
      notice = "";
      playSfx("card");
      paint();
    } else {
      const res = playDuelCard(state, "player", idx);
      if (res.ok) {
        playSfx(card.type === "spell" ? "heavy" : "card");
        pending = null;
        notice = "";
        if (state.winner) playSfx("victory");
      } else {
        notice = res.reason;
      }
      paint();
    }
    return;
  }

  if (action === "hero-power") {
    const p = state.player;
    if (pending?.kind === "power") {
      pending = null;
      notice = "";
      paint();
      return;
    }
    if (p.leaderId === "athena" && p.board.length === 0) {
      const res = useDuelHeroPower(state, "player");
      if (res.ok) playSfx("shield");
      else notice = res.reason;
      paint();
      return;
    }
    pending = { kind: "power" };
    notice = "";
    playSfx("card");
    paint();
    return;
  }

  if (action === "arm-evolve") {
    pending = pending?.kind === "evolve" ? null : { kind: "evolve" };
    notice = "";
    playSfx("card");
    paint();
    return;
  }

  if (action === "click-minion") {
    const side = trigger.dataset.side;
    const uid = trigger.dataset.uid;
    if (pending?.kind === "evolve" && side === "player") {
      const res = evolveMinion(state, "player", uid);
      if (res.ok) {
        playSfx("break");
        pending = null;
        notice = "";
      } else {
        notice = res.reason;
      }
      paint();
      return;
    }
    if (pending) {
      const targets = activeValidTargets();
      if (isTargetHighlighted(targets, side, "minion", uid)) {
        executeTarget({ side, type: "minion", uid });
        return;
      }
      pending = null;
    }
    if (side === "player") {
      const m = state.player.board.find((item) => item.uid === uid);
      if (m && !m.summoningSick && !m.attacked && m.atk > 0) {
        pending = { kind: "minion", uid };
        notice = "";
        playSfx("card");
      } else if (m?.summoningSick) {
        notice = "剛上場的隨從需要下回合才能攻擊（或使用【神化】獲得突襲）。";
      }
      paint();
    }
    return;
  }

  if (action === "click-hero") {
    const side = trigger.dataset.side;
    if (pending) {
      const targets = activeValidTargets();
      if (isTargetHighlighted(targets, side, "hero")) {
        executeTarget({ side, type: "hero" });
        return;
      }
      pending = null;
    }
    if (side === "player" && state.player.weapon && !state.player.heroAttacked) {
      pending = { kind: "hero-attack" };
      notice = "";
      playSfx("card");
    }
    paint();
    return;
  }

  if (action === "end-turn") {
    pending = null;
    notice = "";
    const res = endDuelTurn(state);
    if (res.ok) {
      playSfx("card");
      paint();
      scheduleAiTurn();
    }
  }
});

paint();
