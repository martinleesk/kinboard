import { isMuted, playSfx, toggleMute } from "./arena-audio.js";
import {
  ARENA_BOSSES,
  ARENA_CARDS,
  ARENA_HEROES,
  createRun,
  endArenaTurn,
  heroSpec,
  pickRewardCard,
  playArenaCard,
  useHeroPower,
} from "./arena-engine.js";

const root = document.querySelector("#arena-app");
let pickedHeroId = "heracles";
let run = null;
let animState = { heroAnim: "", bossAnim: "", shake: false };
let fxItems = [];
let fxSeq = 0;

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

function spawnFloat(side, text, kind = "dmg") {
  const id = ++fxSeq;
  const x = side === "boss" ? 68 + (Math.random() * 8 - 4) : 28 + (Math.random() * 8 - 4);
  const y = 34 + (Math.random() * 10 - 5);
  fxItems.push({ id, x, y, text, kind });
  window.setTimeout(() => {
    fxItems = fxItems.filter((item) => item.id !== id);
    const node = root?.querySelector(`[data-fx="${id}"]`);
    if (node) node.remove();
  }, 980);
}

function triggerAnim(patch) {
  animState = { ...animState, ...patch };
  paint();
  window.setTimeout(() => {
    animState = { heroAnim: "", bossAnim: "", shake: false };
    paint();
  }, 310);
}

function cardView(card, { index = null, playable = true, isReward = false, total = 5 } = {}) {
  const mid = (total - 1) / 2;
  const offset = index == null ? 0 : index - mid;
  const deg = isReward ? 0 : offset * 4.2;
  const dropY = isReward ? 0 : Math.abs(offset) * Math.abs(offset) * 3.8;
  return h("button", {
    type: "button",
    class: `arena-card type-${card.type}`,
    style: `--fan-deg:${deg.toFixed(1)}deg;--fan-y:${dropY.toFixed(1)}px`,
    disabled: !playable ? "disabled" : null,
    "data-action": isReward ? "pick-reward" : "play-card",
    "data-index": index,
    "data-card": card.id,
  }, [
    h("span", { class: "card-cost" }, [String(card.cost)]),
    h("div", { class: "card-art-box" }, [
      h("img", { src: card.art, alt: "" }),
      h("span", { class: "card-art-icon" }, [card.icon]),
      h("span", { class: "card-pill" }, [card.tag]),
    ]),
    h("strong", {}, [card.name]),
    h("p", {}, [card.desc]),
    !isReward && index != null ? h("span", { class: "card-key-hint" }, [`按鍵 ${index + 1}`]) : null,
  ]);
}

function renderSelect() {
  const picked = heroSpec(pickedHeroId);
  const sig = ARENA_CARDS[picked.signatureCard];
  return h("div", { style: "width:100%;height:100%;position:relative;" }, [
    h("div", { class: "arena-bg", style: "background-image:url('./assets/ui/board-heaven.jpg')" }),
    h("div", { class: "arena-vignette" }),
    h("main", { class: "select-shell" }, [
      h("header", { class: "select-header" }, [
        h("p", { class: "eyebrow" }, ["KINBOARD ARENA · 神話卡牌對決"]),
        h("h1", {}, ["選擇你的神裔英雄"]),
        h("p", { class: "select-sub" }, ["連戰三界神話首領：美杜莎 → 三頭犬刻耳柏洛斯 → 泰坦王克洛諾斯。破防打斷大招、構築神賜牌組！"]),
      ]),
      h("section", { class: "hero-grid" }, ARENA_HEROES.map((hero) => h("button", {
        type: "button",
        class: `hero-tile${hero.id === pickedHeroId ? " is-picked" : ""}`,
        style: `--accent:${hero.accent}`,
        "data-action": "pick-hero",
        "data-hero": hero.id,
      }, [
        h("span", { class: "hero-hp-pill" }, [`❤ ${hero.hp}`]),
        h("img", { class: "hero-tile-img", src: hero.cut, alt: hero.name }),
        h("span", { class: "hero-tile-fade" }),
        h("div", { class: "hero-tile-copy" }, [
          h("small", {}, [hero.title]),
          h("strong", {}, [hero.name]),
          h("p", {}, [hero.blurb]),
        ]),
      ]))),
      h("footer", { class: "select-footer" }, [
        h("div", { class: "picked-summary" }, [
          h("h2", {}, [`${picked.name} · 神技「${picked.powerName}」`]),
          h("p", {}, [`${picked.powerDesc}  專屬起步牌：【${sig.name}】${sig.desc}`]),
        ]),
        h("div", { class: "cta-row" }, [
          h("a", { class: "btn-ghost", href: "./index.html" }, ["舊棋盤版"]),
          h("button", { type: "button", class: "btn-gold", "data-action": "start-run" }, ["進入三界對決 ⚔"]),
        ]),
      ]),
    ]),
  ]);
}

function renderBattle() {
  const { hero, boss } = run;
  const heroPct = Math.round((hero.hp / hero.maxHp) * 100);
  const bossPct = Math.round((boss.hp / boss.maxHp) * 100);
  const intent = boss.intent;
  const breakPips = "◆".repeat(boss.breakLeft) + "◇".repeat(Math.max(0, boss.maxBreak - boss.breakLeft));
  const totalStr = (hero.strength || 0) + (hero.tempStrength || 0);

  return h("div", { style: "width:100%;height:100%;position:relative;" }, [
    h("div", { class: "arena-bg", style: `background-image:url('${boss.bg}')` }),
    h("div", { class: "arena-vignette" }),
    h("main", { class: `battle-shell${animState.shake ? " is-shake" : ""}` }, [
      h("header", { class: "arena-top" }, [
        h("div", { class: "stage-pill" }, [
          h("strong", {}, [`第 ${run.stage + 1} / ${ARENA_BOSSES.length} 關`]),
          h("span", {}, [boss.stageName]),
          h("span", { class: "stage-dots" }, ARENA_BOSSES.map((_, i) => h("i", {
            class: i < run.stage ? "is-done" : i === run.stage ? "is-now" : "",
          }))),
        ]),
        h("div", { class: "cta-row" }, [
          h("span", { class: "stage-pill" }, [`第 ${run.turn} 回合`]),
          h("button", { type: "button", class: "btn-ghost", "data-action": "toggle-mute" }, [isMuted() ? "🔇 靜音" : "🔊 音效"]),
          h("button", { type: "button", class: "btn-ghost", "data-action": "back-select" }, ["重選英雄"]),
        ]),
      ]),

      h("section", { class: "duel-stage" }, [
        // Left: Player Hero
        h("div", { class: "fighter-side" }, [
          h("div", { class: `hero-figure-wrap ${animState.heroAnim}` }, [
            h("img", { class: "hero-figure", src: hero.cut, alt: hero.name }),
          ]),
          h("div", { class: "unit-hud" }, [
            h("div", { class: "unit-head" }, [
              h("strong", {}, [hero.name]),
              h("span", {}, [`❤ ${hero.hp} / ${hero.maxHp}`]),
            ]),
            h("div", { class: "hp-track" }, [
              h("div", { class: "hp-fill is-hero", style: `width:${heroPct}%` }),
            ]),
            h("div", { class: "status-row" }, [
              hero.shield > 0 ? h("span", { class: "stat-chip is-shield" }, [`🛡 護盾 ${hero.shield}`]) : null,
              hero.reflect > 0 ? h("span", { class: "stat-chip is-reflect" }, [`↩ 反傷 ${hero.reflect}`]) : null,
              totalStr > 0 ? h("span", { class: "stat-chip is-str" }, [`🔥 力量 +${totalStr}`]) : null,
            ]),
          ]),
        ]),

        // Center VS
        h("div", { class: "vs-center" }, [
          h("span", { class: "vs-badge" }, ["VS"]),
        ]),

        // Right: Mythic Boss
        h("div", { class: "fighter-side" }, [
          h("div", { class: "boss-frame-wrap" }, [
            intent ? h("div", {
              class: `intent-bubble${boss.stunned ? " is-stunned" : intent.interruptible ? " is-charge" : ""}`,
            }, [
              boss.stunned
                ? "💫 破防暈眩 · 承傷 1.5 倍！"
                : intent.interruptible
                  ? `⚡ 蓄力大招：${intent.label}（${intent.damage} 傷・破防可打斷！）`
                  : `${intent.damage > 0 ? `⚔ ${intent.label} · ${intent.damage} 傷` : `🛡 ${intent.label}`}${intent.shield > 0 ? ` +🛡${intent.shield}` : ""}`,
            ]) : null,
            h("div", {
              class: `boss-portrait-frame${boss.stunned ? " is-stunned" : intent?.interruptible ? " is-charge" : ""} ${animState.bossAnim}`,
            }, [
              h("img", { src: boss.art, alt: boss.name }),
            ]),
          ]),
          h("div", { class: "unit-hud" }, [
            h("div", { class: "unit-head" }, [
              h("strong", {}, [`${boss.name} · ${boss.title}`]),
              h("span", {}, [`❤ ${boss.hp} / ${boss.maxHp}`]),
            ]),
            h("div", { class: "hp-track" }, [
              h("div", { class: "hp-fill is-boss", style: `width:${bossPct}%` }),
            ]),
            h("div", { class: "status-row" }, [
              boss.stunned
                ? h("span", { class: "stat-chip is-stun" }, ["💫 破防暈眩 ×1.5 傷害"])
                : h("span", { class: "stat-chip is-break" }, [`破防 ${breakPips}`]),
              boss.shield > 0 ? h("span", { class: "stat-chip is-shield" }, [`🛡 護盾 ${boss.shield}`]) : null,
              boss.weakened > 0 ? h("span", { class: "stat-chip" }, [`虛弱 -${boss.weakened}`]) : null,
            ]),
          ]),
        ]),

        // Floating numbers overlay
        h("div", { class: "fx-layer" }, fxItems.map((item) => h("span", {
          class: `float-num is-${item.kind}`,
          "data-fx": item.id,
          style: `left:${item.x}%;top:${item.y}%`,
        }, [item.text]))),
      ]),

      // Bottom Hand & Controls
      h("section", { class: "hand-dock" }, [
        h("div", { class: "side-controls" }, [
          h("div", { class: "energy-orb" }, [`⚡ ${hero.energy} / ${hero.maxEnergy}`]),
          h("button", {
            type: "button",
            class: "power-btn",
            "data-action": "hero-power",
            disabled: (hero.powerUsed || hero.energy < hero.powerCost) ? "disabled" : null,
          }, [
            h("strong", {}, [`神技 · ${hero.powerName}（${hero.powerCost}費）`]),
            h("small", {}, [hero.powerUsed ? "本回合已施放" : hero.powerDesc.replace(/^消耗 \d+ 能量：/, "")]),
          ]),
          h("div", { class: "pile-meta" }, [
            h("span", {}, [`抽牌堆 ${run.drawPile.length}`]),
            h("span", {}, [`棄牌堆 ${run.discardPile.length}`]),
          ]),
        ]),

        h("div", { class: "hand-fan" }, run.hand.map((id, idx) => {
          const card = ARENA_CARDS[id];
          return card ? cardView(card, {
            index: idx,
            playable: hero.energy >= card.cost,
            total: run.hand.length,
          }) : null;
        })),

        h("div", { class: "side-controls" }, [
          h("button", {
            type: "button",
            class: "btn-gold",
            "data-action": "end-turn",
          }, ["結束回合 ↵"]),
          h("div", { class: "pile-meta" }, [
            h("span", {}, [`牌組共 ${run.masterDeck.length} 張`]),
            h("span", {}, ["快捷鍵 1-5"]),
          ]),
        ]),
      ]),
    ]),

    run.screen === "reward" ? renderRewardModal() : null,
    run.screen === "victory" || run.screen === "defeat" ? renderOutcomeModal() : null,
  ]);
}

function renderRewardModal() {
  return h("div", { class: "arena-modal" }, [
    h("div", { class: "modal-box" }, [
      h("p", { class: "eyebrow" }, ["眾神賜福 · 戰勝獎勵"]),
      h("h2", {}, [`斬殺了${run.boss.name}！`]),
      h("p", { class: "select-sub" }, ["挑選 1 張強大戰術牌加入你的牌組，並回復 +15 生命進入下一界！"]),
      h("div", { class: "reward-row" }, run.rewardChoices.map((id) => cardView(ARENA_CARDS[id], {
        playable: true,
        isReward: true,
      }))),
      h("button", { type: "button", class: "btn-ghost", "data-action": "skip-reward" }, ["跳過選牌，直接回血前進"]),
    ]),
  ]);
}

function renderOutcomeModal() {
  const won = run.screen === "victory";
  return h("div", { class: "arena-modal" }, [
    h("div", { class: "modal-box" }, [
      h("p", { class: "eyebrow" }, [won ? "OLYMPUS VICTORIOUS" : "FALLEN IN BATTLE"]),
      h("h2", {}, [won ? "🏆 三界稱霸！討伐成功！" : "💀 英雄力竭倒下"]),
      h("p", { class: "select-sub" }, [won
        ? `${run.hero.name}率領神話牌組斬殺了美杜莎、刻耳柏洛斯與泰坦王克洛諾斯！`
        : `你在${run.boss.stageName}倒在「${run.boss.name}」面前。換個英雄或調整破防與護盾節奏再戰一次！`]),
      h("div", { class: "cta-row", style: "justify-content:center;margin-top:24px;" }, [
        h("button", { type: "button", class: "btn-gold", "data-action": "retry-run" }, ["再戰一場 ⚔"]),
        h("button", { type: "button", class: "btn-ghost", "data-action": "back-select" }, ["更換英雄"]),
      ]),
    ]),
  ]);
}

function paint() {
  if (!root) return;
  root.replaceChildren(run ? renderBattle() : renderSelect());
}

function handlePlayCard(index) {
  if (!run || run.screen !== "battle") return;
  const res = playArenaCard(run, index);
  if (!res.ok) return;
  const { fx } = res;
  if (fx.broke) {
    playSfx("break");
    spawnFloat("boss", "⚡ 破防暈眩！", "break");
  }
  if (fx.dealt > 0) {
    playSfx(fx.dealt >= 14 ? "heavy" : "slash");
    spawnFloat("boss", `-${fx.dealt}`, fx.dealt >= 14 ? "crit" : "dmg");
  } else if (fx.shieldGained > 0) {
    playSfx("shield");
  } else if (fx.healed > 0) {
    playSfx("heal");
  } else {
    playSfx("card");
  }
  if (fx.shieldGained > 0) spawnFloat("hero", `🛡 +${fx.shieldGained}`, "shield");
  if (fx.healed > 0) spawnFloat("hero", `❤ +${fx.healed}`, "heal");
  if (fx.selfDamage > 0) spawnFloat("hero", `-${fx.selfDamage}`, "dmg");
  if (fx.cleared) playSfx("victory");

  triggerAnim({
    heroAnim: fx.dealt > 0 ? "is-lunge" : "",
    bossAnim: fx.dealt > 0 || fx.broke ? "is-hit" : "",
    shake: fx.dealt >= 12 || fx.broke,
  });
}

function handleHeroPower() {
  if (!run || run.screen !== "battle") return;
  const res = useHeroPower(run);
  if (!res.ok) return;
  const { fx } = res;
  if (fx.broke) {
    playSfx("break");
    spawnFloat("boss", "⚡ 破防暈眩！", "break");
  }
  if (fx.dealt > 0) {
    playSfx("slash");
    spawnFloat("boss", `-${fx.dealt}`, "dmg");
  } else if (fx.shieldGained > 0) {
    playSfx("shield");
  } else {
    playSfx("card");
  }
  if (fx.shieldGained > 0) spawnFloat("hero", `🛡 +${fx.shieldGained}`, "shield");
  if (fx.healed > 0) spawnFloat("hero", `❤ +${fx.healed}`, "heal");
  if (fx.cleared) playSfx("victory");

  triggerAnim({
    heroAnim: fx.dealt > 0 ? "is-lunge" : "",
    bossAnim: fx.dealt > 0 ? "is-hit" : "",
    shake: fx.broke,
  });
}

function handleEndTurn() {
  if (!run || run.screen !== "battle") return;
  const res = endArenaTurn(run);
  if (!res.ok) return;
  const { bossFx } = res;
  if (bossFx.stunnedRecover) {
    playSfx("card");
    spawnFloat("boss", "重整架勢", "shield");
  } else {
    if (bossFx.hpLost > 0) {
      playSfx("boss-hit");
      spawnFloat("hero", `-${bossFx.hpLost}`, "dmg");
    } else if (bossFx.blocked > 0) {
      playSfx("shield");
      spawnFloat("hero", `🛡 格擋 ${bossFx.blocked}`, "shield");
    }
    if (bossFx.reflected > 0) {
      playSfx("slash");
      spawnFloat("boss", `↩ -${bossFx.reflected}`, "crit");
    }
    if (bossFx.bossShield > 0) {
      spawnFloat("boss", `🛡 +${bossFx.bossShield}`, "shield");
    }
  }
  if (bossFx.cleared) playSfx("victory");

  triggerAnim({
    bossAnim: bossFx.incoming > 0 ? "is-lunge" : "",
    heroAnim: bossFx.hpLost > 0 ? "is-hurt" : "",
    shake: bossFx.hpLost > 0,
  });
}

document.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-action]");
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;

  if (action === "pick-hero") {
    pickedHeroId = btn.dataset.hero;
    playSfx("card");
    paint();
  } else if (action === "start-run" || action === "retry-run") {
    playSfx("victory");
    run = createRun(pickedHeroId);
    paint();
  } else if (action === "back-select") {
    run = null;
    paint();
  } else if (action === "toggle-mute") {
    toggleMute();
    paint();
  } else if (action === "play-card") {
    handlePlayCard(Number(btn.dataset.index));
  } else if (action === "hero-power") {
    handleHeroPower();
  } else if (action === "end-turn") {
    handleEndTurn();
  } else if (action === "pick-reward") {
    playSfx("heal");
    pickRewardCard(run, btn.dataset.card);
    paint();
  } else if (action === "skip-reward") {
    playSfx("heal");
    pickRewardCard(run, null);
    paint();
  }
});

document.addEventListener("keydown", (event) => {
  if (!run || run.screen !== "battle") return;
  if (event.key >= "1" && event.key <= "8") {
    handlePlayCard(Number(event.key) - 1);
  } else if (event.key === " " || event.key === "Enter") {
    event.preventDefault();
    handleEndTurn();
  } else if (event.key === "h" || event.key === "H") {
    handleHeroPower();
  }
});

paint();
