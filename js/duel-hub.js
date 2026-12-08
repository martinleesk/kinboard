/**
 * Kinboard Duel — Commercial Flagship Meta-Game Hub Renderer.
 * Uses clean luxury pull-down menus (`<select class="lux-select">`) across
 * Home Hub, Deck Builder, Mythic Codex, Player Profile, Friends Hall & Settings.
 */

import { DUEL_CARDS, DUEL_LEADERS, DUEL_LEADER_LIST } from "./duel-cards.js";
import {
  COLLECTIBLE_CARDS,
  DECK_SIZE,
  LEADER_QUOTES,
  MAX_COPIES,
  PLAYER_TITLES,
  PRESET_DECKS,
  TURN_TIMER_OPTIONS,
  getAllDecks,
  getDeckById,
  validateDeck,
} from "./duel-meta.js";
import { svgIcon } from "./duel-icons.js";

function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.setAttribute("style", v);
    else if (k === "value" && (tag === "input" || tag === "textarea")) el.value = String(v);
    else el.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child == null || child === false) continue;
    el.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return el;
}

/**
 * Unified Luxury Pull-Down Menu (`<select class="lux-select">`) with custom chamfered gold chevron.
 */
function renderSelect({ name, value, options, label = null, ariaLabel = "", compact = false }) {
  const select = h("select", {
    class: `lux-select${compact ? " is-compact" : ""}`,
    "data-select": name,
    "aria-label": ariaLabel || label || name,
  }, options.map((opt) => {
    const o = h("option", { value: String(opt.value) }, [opt.label]);
    if (String(opt.value) === String(value)) o.selected = true;
    return o;
  }));

  const wrap = h("div", { class: `lux-select-wrap${compact ? " is-compact" : ""}` }, [select]);
  if (!label) return wrap;
  return h("label", { class: "lux-select-field" }, [
    h("span", { class: "lsf-label" }, [label]),
    wrap,
  ]);
}

function calcWinRate(stats) {
  if (!stats || !stats.matches) return "—";
  return `${Math.round((stats.wins / stats.matches) * 100)}%`;
}

function renderTopBar(meta, activeScreen, isMuted) {
  const { profile } = meta;
  const avatar = DUEL_LEADERS[profile.avatarLeader] || DUEL_LEADERS.athena;
  const navTabs = [
    { id: "home", label: "主頁", icon: "home" },
    { id: "decks", label: "牌組編成", icon: "deck" },
    { id: "codex", label: "神話圖鑑", icon: "book" },
    { id: "profile", label: "玩家檔案", icon: "user" },
    { id: "friends", label: "好友大廳", icon: "friends" },
    { id: "settings", label: "系統設定", icon: "settings" },
  ];

  return h("header", { class: "hub-topbar" }, [
    h("button", {
      type: "button",
      class: "hub-player-chip",
      "data-action": "nav-screen",
      "data-screen": "profile",
      title: "前往玩家檔案",
    }, [
      h("img", { src: avatar.art, alt: profile.nickname, draggable: "false" }),
      h("div", { class: "hpc-meta" }, [
        h("strong", {}, [profile.nickname]),
        h("span", {}, [`${profile.title} · 勝率 ${calcWinRate(profile.stats)}`]),
      ]),
    ]),

    h("nav", { class: "hub-nav-tabs", "aria-label": "主選單導覽" }, navTabs.map((tab) => h("button", {
      type: "button",
      class: `hub-tab${activeScreen === tab.id ? " is-active" : ""}`,
      "data-action": "nav-screen",
      "data-screen": tab.id,
    }, [
      svgIcon(tab.icon, "ht-ico"),
      h("span", {}, [tab.label]),
    ]))),

    h("div", { class: "hub-top-tools" }, [
      h("button", {
        type: "button",
        class: "uid-pill",
        "data-action": "copy-uid",
        title: "點擊複製玩家 UID",
      }, [
        h("span", {}, [profile.uid]),
        svgIcon("copy", "uid-ico"),
      ]),
      h("button", {
        type: "button",
        class: "icon-seal",
        "data-action": "toggle-mute",
        title: isMuted ? "開啟音樂與音效" : "靜音",
      }, [svgIcon(isMuted ? "soundOff" : "soundOn", "is-ico")]),
    ]),
  ]);
}

// --- 1. HOME SHOWCASE HUB (Featured God + Pull-Down Matchup Selector) ---

function renderHomeView(meta, hubUi) {
  const showcaseId = meta.profile.showcaseLeader || "athena";
  const god = DUEL_LEADERS[showcaseId] || DUEL_LEADERS.athena;
  const quotes = LEADER_QUOTES[god.id] || LEADER_QUOTES.athena;
  const quote = quotes[hubUi.quoteIndex % quotes.length];

  const allDecks = getAllDecks(meta);
  const myDeck = getDeckById(meta, meta.selectedDeckId);
  const myDeckCheck = validateDeck(myDeck.cards);
  const enemyDeck = getDeckById(meta, meta.selectedEnemyPresetId);
  const enemyLeader = DUEL_LEADERS[enemyDeck.leaderId] || DUEL_LEADERS.hades;
  const myLeader = DUEL_LEADERS[myDeck.leaderId] || DUEL_LEADERS.athena;

  return h("div", { class: "home-grid" }, [
    // Left: Featured Showcase Leader + Clean Pull-Down Switcher
    h("section", { class: "home-showcase", style: `--accent:${god.accent}` }, [
      h("button", {
        type: "button",
        class: "showcase-figure",
        "data-action": "cycle-quote",
        title: "點擊看板神祇切換台詞",
      }, [
        h("img", { class: "showcase-art-img", src: god.art, alt: god.name, draggable: "false" }),
        h("div", { class: "showcase-rim" }),
        h("div", { class: "showcase-quote-box" }, [
          h("span", { class: "sq-name" }, [`${god.name} · ${god.factionName}`]),
          h("p", {}, [`「${quote}」`]),
        ]),
      ]),
      h("div", { class: "showcase-switcher is-dropdown" }, [
        renderSelect({
          name: "showcase-leader",
          value: god.id,
          label: "看板神祇",
          compact: true,
          options: DUEL_LEADER_LIST.map((l) => ({
            value: l.id,
            label: `${l.name}（${l.factionName}）`,
          })),
        }),
      ]),
    ]),

    // Right: Command Deck & Pull-Down Matchup
    h("section", { class: "home-menu-col" }, [
      h("div", { class: "home-brand-head" }, [
        h("span", { class: "brand-kicker" }, ["KINBOARD DUEL · MYTHIC TACTICAL CCG"]),
        h("h1", {}, ["神裔對決"]),
      ]),

      h("div", { class: "home-battle-card" }, [
        h("div", { class: "hbc-matchup" }, [
          h("div", { class: "hbc-side is-select-side" }, [
            h("img", { src: myLeader.art, alt: myDeck.name, draggable: "false" }),
            h("div", { class: "hbc-select-col" }, [
              h("span", { class: "hbc-kicker" }, ["我方出戰牌組"]),
              renderSelect({
                name: "home-player-deck",
                value: myDeck.id,
                ariaLabel: "選擇我方出戰牌組",
                compact: true,
                options: allDecks.map((d) => ({
                  value: d.id,
                  label: `${d.name}${d.preset ? `（${d.tag}）` : "（自訂）"}`,
                })),
              }),
            ]),
          ]),
          h("span", { class: "hbc-vs" }, ["VS"]),
          h("div", { class: "hbc-side is-select-side" }, [
            h("img", { src: enemyLeader.art, alt: enemyDeck.name, draggable: "false" }),
            h("div", { class: "hbc-select-col" }, [
              h("span", { class: "hbc-kicker" }, ["AI 對手牌組"]),
              renderSelect({
                name: "home-enemy-deck",
                value: enemyDeck.id,
                ariaLabel: "選擇 AI 對手牌組",
                compact: true,
                options: PRESET_DECKS.map((d) => {
                  const ld = DUEL_LEADERS[d.leaderId];
                  return { value: d.id, label: `${ld?.name || ""} · ${d.name}` };
                }),
              }),
            ]),
          ]),
        ]),
        h("button", {
          type: "button",
          class: "cta-seal is-wide",
          "data-action": "launch-duel",
          disabled: !myDeckCheck.valid ? "disabled" : null,
        }, [
          svgIcon("sword", "cta-ico"),
          h("span", {}, [
            myDeckCheck.valid
              ? `進入神殿對戰${meta.settings.turnTimerSeconds ? `（${meta.settings.turnTimerSeconds}秒回合制）` : ""}`
              : `目前牌組不足 20 張（${myDeckCheck.count}/20）`,
          ]),
        ]),
      ]),

      // 2x2 Feature Menu Tiles
      h("div", { class: "home-tile-grid" }, [
        h("button", { type: "button", class: "hub-tile", "data-action": "nav-screen", "data-screen": "decks" }, [
          svgIcon("deck", "tile-ico"),
          h("div", {}, [
            h("strong", {}, ["牌組編成"]),
            h("span", {}, [`${PRESET_DECKS.length} 套預設 · ${meta.customDecks.length} 套自訂`]),
          ]),
        ]),
        h("button", { type: "button", class: "hub-tile", "data-action": "nav-screen", "data-screen": "codex" }, [
          svgIcon("book", "tile-ico"),
          h("div", {}, [
            h("strong", {}, ["神話圖鑑"]),
            h("span", {}, [`${DUEL_LEADER_LIST.length} 位領袖 · ${COLLECTIBLE_CARDS.length} 張隨從`]),
          ]),
        ]),
        h("button", { type: "button", class: "hub-tile", "data-action": "nav-screen", "data-screen": "profile" }, [
          svgIcon("user", "tile-ico"),
          h("div", {}, [
            h("strong", {}, ["玩家檔案"]),
            h("span", {}, [`${meta.profile.stats.wins} 勝 / ${meta.profile.stats.matches} 場`]),
          ]),
        ]),
        h("button", { type: "button", class: "hub-tile", "data-action": "nav-screen", "data-screen": "friends" }, [
          svgIcon("friends", "tile-ico"),
          h("div", {}, [
            h("strong", {}, ["好友大廳"]),
            h("span", {}, [`${meta.friends.length} 位戰友 · 線上 1v1 開房`]),
          ]),
        ]),
      ]),

      h("div", { class: "home-sub-row" }, [
        h("button", { type: "button", class: "lux-btn", "data-action": "nav-screen", "data-screen": "settings" }, [
          svgIcon("settings", "btn-ico"),
          h("span", {}, ["音樂・回合倒數・系統設定"]),
        ]),
        h("span", { class: "home-tip" }, ["長按或右鍵任意卡牌可開啟高清技能檢視"]),
      ]),
    ]),
  ]);
}

// --- 2. DECK BUILDER (Pull-Down Filters + Pull-Down Deck Switcher + Mana Curve) ---

function renderDeckBuilderView(meta, hubUi) {
  const allDecks = getAllDecks(meta);
  const editingDeck = allDecks.find((d) => d.id === hubUi.editingDeckId) || getDeckById(meta, meta.selectedDeckId);
  const check = validateDeck(editingDeck.cards);
  const maxCurve = Math.max(4, ...check.manaCurve);
  const isCustom = !editingDeck.preset;

  const filteredCards = COLLECTIBLE_CARDS.filter((c) => {
    if (hubUi.deckFaction !== "all" && c.faction !== hubUi.deckFaction) return false;
    if (hubUi.deckCost !== "all") {
      const targetCost = Number(hubUi.deckCost);
      if (targetCost === 6 ? c.cost < 6 : c.cost !== targetCost) return false;
    }
    return true;
  }).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, "zh-Hant"));

  const uniqueInDeck = Object.entries(check.counts)
    .map(([cardId, qty]) => ({ card: DUEL_CARDS[cardId], qty }))
    .filter((x) => x.card)
    .sort((a, b) => a.card.cost - b.card.cost || a.card.name.localeCompare(b.card.name, "zh-Hant"));

  return h("div", { class: "builder-grid" }, [
    // Left: Pull-Down Filter Bar + Card Collection
    h("section", { class: "builder-collection" }, [
      h("div", { class: "filter-bar is-dropdown-bar" }, [
        renderSelect({
          name: "deck-faction",
          value: hubUi.deckFaction,
          label: "神域陣營",
          compact: true,
          options: [
            { value: "all", label: "全部神域（25）" },
            { value: "olympus", label: "奧林匹斯（10）" },
            { value: "underworld", label: "冥界幽府（10）" },
            { value: "ocean", label: "深海神域（5）" },
          ],
        }),
        renderSelect({
          name: "deck-cost",
          value: hubUi.deckCost,
          label: "神力費用",
          compact: true,
          options: [
            { value: "all", label: "全部費用" },
            { value: "1", label: "1 費" },
            { value: "2", label: "2 費" },
            { value: "3", label: "3 費" },
            { value: "4", label: "4 費" },
            { value: "5", label: "5 費" },
            { value: "6", label: "6 費以上" },
          ],
        }),
      ]),

      h("div", { class: "collection-hint" }, [
        isCustom
          ? "點擊卡牌加入自訂牌組（同名上限 2 張）· 長按或右鍵檢視入場特技"
          : "正在檢視預設牌組（唯讀）· 點擊右側「複製為自訂」即可自由增減卡牌",
      ]),

      h("div", { class: "collection-grid" }, filteredCards.map((card) => {
        const inCount = check.counts[card.id] || 0;
        const maxed = inCount >= MAX_COPIES || check.count >= DECK_SIZE;
        return h("div", {
          class: `col-card is-faction-${card.faction || "neutral"}${card.legendary ? " is-legendary" : ""}${isCustom && !maxed ? " is-addable" : ""}${inCount > 0 ? " is-in-deck" : ""}`,
          "data-action": "deck-add-card",
          "data-card-id": card.id,
          "data-inspect-card": card.id,
          role: "button",
          tabindex: "0",
        }, [
          card.legendary ? h("span", { class: "lux-legend-crown is-sm", "aria-hidden": "true" }) : null,
          h("img", { src: card.art, alt: card.name, draggable: "false" }),
          h("div", { class: "col-card-scrim" }),
          h("div", { class: "lux-cost-gem is-sm" }, [h("span", {}, [String(card.cost)])]),
          card.taunt ? h("span", { class: "col-taunt-pip", title: "守護" }, [svgIcon("shield", "lb-ico")]) : null,
          h("span", { class: `col-qty-badge${inCount >= MAX_COPIES ? " is-max" : ""}` }, [`${inCount}/${MAX_COPIES}`]),
          h("div", { class: "col-card-foot" }, [
            h("strong", {}, [card.name]),
            h("div", { class: "col-stats" }, [
              h("span", { class: "cs-atk" }, [svgIcon("sword", "lc-ico"), String(card.atk)]),
              h("span", { class: "cs-hp" }, [svgIcon("heart", "lc-ico"), String(card.hp)]),
            ]),
          ]),
        ]);
      })),
    ]),

    // Right: Active Deck Sheet with Pull-Down Selector + Mana Curve + Code Import/Export
    h("aside", { class: "builder-sheet" }, [
      h("div", { class: "deck-select-row" }, [
        renderSelect({
          name: "edit-deck",
          value: editingDeck.id,
          ariaLabel: "切換編輯中牌組",
          compact: true,
          options: allDecks.map((d) => ({
            value: d.id,
            label: `${d.id === meta.selectedDeckId ? "★ " : ""}${d.name}${d.preset ? "（預設）" : "（自訂）"}`,
          })),
        }),
        h("button", { type: "button", class: "lux-btn is-xs", "data-action": "new-custom-deck" }, [
          svgIcon("plus", "btn-ico"),
          h("span", {}, ["新建"]),
        ]),
      ]),

      h("div", { class: "sheet-header" }, [
        isCustom ? h("div", { class: "sheet-edit-row" }, [
          h("input", {
            type: "text",
            class: "lux-input",
            value: editingDeck.name,
            maxlength: "18",
            "data-input": "deck-name",
            "aria-label": "自訂牌組名稱",
          }),
          h("button", {
            type: "button",
            class: "icon-seal is-danger",
            "data-action": "delete-custom-deck",
            "data-deck-id": editingDeck.id,
            title: "刪除此自訂牌組",
          }, [svgIcon("trash", "is-ico")]),
        ]) : h("div", { class: "sheet-preset-head" }, [
          h("div", {}, [
            h("strong", {}, [editingDeck.name]),
            h("p", {}, [editingDeck.blurb || "預設陣營牌組"]),
          ]),
          h("button", {
            type: "button",
            class: "lux-btn is-sm",
            "data-action": "clone-preset-deck",
            "data-deck-id": editingDeck.id,
          }, [
            svgIcon("copy", "btn-ico"),
            h("span", {}, ["複製為自訂"]),
          ]),
        ]),

        isCustom ? h("div", { class: "leader-mini-pick" }, [
          renderSelect({
            name: "deck-leader",
            value: editingDeck.leaderId,
            label: "出戰領袖",
            compact: true,
            options: DUEL_LEADER_LIST.map((l) => ({
              value: l.id,
              label: `${l.name}（${l.factionName}）`,
            })),
          }),
        ]) : null,
      ]),

      h("div", { class: "mana-curve-box" }, [
        h("div", { class: "mc-head" }, [
          h("span", {}, ["法力曲線"]),
          h("strong", { class: check.valid ? "is-ok" : "is-warn" }, [`${check.count} / ${DECK_SIZE} 張`]),
        ]),
        h("div", { class: "mc-bars" }, check.manaCurve.map((val, i) => {
          const pct = Math.round((val / maxCurve) * 100);
          return h("div", { class: "mc-col" }, [
            h("span", { class: "mc-val" }, [String(val)]),
            h("div", { class: "mc-track" }, [
              h("div", { class: "mc-fill", style: `height:${pct}%` }),
            ]),
            h("span", { class: "mc-lbl" }, [i === 5 ? "6+" : String(i + 1)]),
          ]);
        })),
      ]),

      h("div", { class: "deck-list-scroll" }, uniqueInDeck.length
        ? uniqueInDeck.map(({ card, qty }) => h("div", {
          class: `deck-row${isCustom ? " is-removable" : ""}`,
          "data-action": isCustom ? "deck-remove-card" : null,
          "data-card-id": card.id,
          "data-inspect-card": card.id,
          title: isCustom ? "點擊移除 1 張 · 右鍵／長按檢視技能" : "右鍵／長按檢視技能",
        }, [
          h("span", { class: "dr-cost" }, [String(card.cost)]),
          h("span", { class: "dr-name" }, [card.name]),
          h("span", { class: "dr-stats" }, [`${card.atk}/${card.hp}`]),
          h("span", { class: "dr-qty" }, [`×${qty}`]),
        ]))
        : [h("div", { class: "empty-hint" }, ["點擊左側卡牌開始構築你的 20 張牌組"])]),

      h("div", { class: "sheet-footer" }, [
        h("div", { class: "sheet-code-row" }, [
          h("button", { type: "button", class: "lux-btn is-xs", "data-action": "export-deck-code", "data-deck-id": editingDeck.id }, [
            svgIcon("code", "btn-ico"),
            h("span", {}, ["匯出代碼"]),
          ]),
          h("button", { type: "button", class: "lux-btn is-xs", "data-action": "toggle-import-box" }, [
            svgIcon("plus", "btn-ico"),
            h("span", {}, ["匯入代碼"]),
          ]),
        ]),
        hubUi.showImportBox ? h("div", { class: "import-row" }, [
          h("input", {
            type: "text",
            class: "lux-input",
            placeholder: "貼上 KBD1:... 牌組代碼",
            "data-input": "import-code",
          }),
          h("button", { type: "button", class: "lux-btn is-xs", "data-action": "submit-import-code" }, ["匯入"]),
        ]) : null,
        h("div", { class: "sheet-cta-row" }, [
          h("button", {
            type: "button",
            class: "cta-seal is-wide",
            "data-action": "equip-and-duel",
            "data-deck-id": editingDeck.id,
            disabled: !check.valid ? "disabled" : null,
          }, [
            svgIcon("sword", "cta-ico"),
            h("span", {}, [check.valid ? "設為出戰並開戰" : `尚缺 ${check.missing} 張卡牌`]),
          ]),
        ]),
      ]),
    ]),
  ]);
}

// --- 3. MYTHIC CODEX (Pull-Down Category Filter + HD Inspector) ---

function renderCodexView(hubUi) {
  const filter = hubUi.codexFilter || "all";
  const showLeaders = filter === "all" || filter === "leaders";
  const units = COLLECTIBLE_CARDS.filter((c) => {
    if (filter === "leaders") return false;
    if (filter === "all") return true;
    return c.faction === filter;
  }).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, "zh-Hant"));

  return h("div", { class: "codex-view" }, [
    h("div", { class: "view-head" }, [
      h("div", {}, [
        h("span", { class: "brand-kicker" }, ["MYTHIC ARCHIVE · 神話圖鑑"]),
        h("h2", {}, ["眾神與隨從典藏"]),
      ]),
      renderSelect({
        name: "codex-filter",
        value: filter,
        label: "圖鑑篩選",
        compact: true,
        options: [
          { value: "all", label: `全部收錄（${DUEL_LEADER_LIST.length} 領袖＋${COLLECTIBLE_CARDS.length} 隨從）` },
          { value: "leaders", label: `神域領袖（${DUEL_LEADER_LIST.length}）` },
          { value: "olympus", label: "奧林匹斯陣營（10）" },
          { value: "underworld", label: "冥界幽府陣營（10）" },
          { value: "ocean", label: "深海神域陣營（5）" },
        ],
      }),
    ]),

    h("div", { class: "codex-scroll" }, [
      showLeaders ? h("div", { class: "codex-leaders-row" }, DUEL_LEADER_LIST.map((l) => h("div", {
        class: "codex-leader-card",
        style: `--accent:${l.accent}`,
      }, [
        h("img", { src: l.art, alt: l.name, draggable: "false" }),
        h("div", { class: "clc-body" }, [
          h("span", { class: "banner-faction" }, [l.factionName]),
          h("h3", {}, [l.name]),
          h("strong", {}, [l.title]),
          h("p", {}, [l.blurb]),
        ]),
      ]))) : null,

      units.length ? h("div", { class: "codex-grid" }, units.map((card) => h("button", {
        type: "button",
        class: `col-card is-codex is-faction-${card.faction || "neutral"}${card.legendary ? " is-legendary" : ""}`,
        "data-action": "open-codex-inspect",
        "data-card-id": card.id,
        "data-inspect-card": card.id,
      }, [
        card.legendary ? h("span", { class: "lux-legend-crown is-sm", "aria-hidden": "true" }) : null,
        h("img", { src: card.art, alt: card.name, draggable: "false" }),
        h("div", { class: "col-card-scrim" }),
        h("div", { class: "lux-cost-gem is-sm" }, [h("span", {}, [String(card.cost)])]),
        card.taunt ? h("span", { class: "col-taunt-pip" }, [svgIcon("shield", "lb-ico")]) : null,
        h("div", { class: "col-card-foot" }, [
          h("strong", {}, [card.name]),
          h("div", { class: "col-stats" }, [
            h("span", { class: "cs-atk" }, [svgIcon("sword", "lc-ico"), String(card.atk)]),
            h("span", { class: "cs-hp" }, [svgIcon("heart", "lc-ico"), String(card.hp)]),
          ]),
        ]),
      ]))) : null,
    ]),
  ]);
}

// --- 4. PLAYER PROFILE (Pull-Down Avatar & Title Selectors + Career Stats) ---

function renderProfileView(meta) {
  const { profile } = meta;
  const { stats } = profile;
  const avatar = DUEL_LEADERS[profile.avatarLeader] || DUEL_LEADERS.athena;

  return h("div", { class: "profile-grid" }, [
    h("section", { class: "profile-card" }, [
      h("div", { class: "pc-banner" }, [
        h("img", { src: avatar.art, alt: profile.nickname, draggable: "false" }),
        h("div", { class: "pc-banner-fade" }),
        h("div", { class: "pc-id-overlay" }, [
          h("span", { class: "brand-kicker" }, ["PLAYER DOSSIER"]),
          h("h2", {}, [profile.nickname]),
          h("span", { class: "pc-title-tag" }, [profile.title]),
        ]),
      ]),

      h("div", { class: "pc-form" }, [
        h("label", { class: "form-field" }, [
          h("span", {}, ["玩家暱稱"]),
          h("div", { class: "inline-input-row" }, [
            h("input", {
              type: "text",
              class: "lux-input",
              value: profile.nickname,
              maxlength: "14",
              "data-input": "player-nickname",
            }),
            h("button", { type: "button", class: "lux-btn is-xs", "data-action": "save-nickname" }, ["儲存"]),
          ]),
        ]),

        renderSelect({
          name: "avatar-leader",
          value: profile.avatarLeader,
          label: "代表頭像領袖",
          options: DUEL_LEADER_LIST.map((l) => ({
            value: l.id,
            label: `${l.name}（${l.factionName}）`,
          })),
        }),

        renderSelect({
          name: "player-title",
          value: profile.title,
          label: "神域稱號",
          options: PLAYER_TITLES.map((t) => ({ value: t, label: t })),
        }),

        h("div", { class: "uid-copy-box" }, [
          h("div", {}, [
            h("span", {}, ["專屬玩家 UID"]),
            h("strong", {}, [profile.uid]),
          ]),
          h("button", { type: "button", class: "lux-btn is-xs", "data-action": "copy-uid" }, [
            svgIcon("copy", "btn-ico"),
            h("span", {}, ["複製"]),
          ]),
        ]),
      ]),
    ]),

    h("section", { class: "profile-stats-col" }, [
      h("div", { class: "career-stat-grid" }, [
        h("div", { class: "cstat-tile" }, [h("strong", {}, [String(stats.wins)]), h("span", {}, ["總勝場"])]),
        h("div", { class: "cstat-tile" }, [h("strong", {}, [calcWinRate(stats)]), h("span", {}, ["總勝率"])]),
        h("div", { class: "cstat-tile" }, [h("strong", {}, [String(stats.bestStreak)]), h("span", {}, ["最高連勝"])]),
        h("div", { class: "cstat-tile" }, [h("strong", {}, [String(stats.totalDamage)]), h("span", {}, ["累積造成傷害"])]),
      ]),

      h("div", { class: "recent-matches-box" }, [
        h("div", { class: "rm-head" }, [
          h("strong", {}, ["近期神殿戰績"]),
          h("span", {}, [`共 ${stats.matches} 場對戰 · 發動 ${stats.totalSkills} 次入場特技`]),
        ]),
        h("div", { class: "rm-list" }, profile.recentMatches.length
          ? profile.recentMatches.map((m) => {
            const mvpDef = m.mvpCardId ? DUEL_CARDS[m.mvpCardId] : null;
            return h("div", { class: `rm-row is-${m.outcome}` }, [
              h("span", { class: "rm-outcome" }, [m.outcome === "win" ? "勝出" : m.outcome === "loss" ? "敗北" : "平手"]),
              h("div", { class: "rm-main" }, [
                h("strong", {}, [`使用「${m.deckName}」對決 ${m.enemyName}`]),
                h("small", {}, [`${m.turns} 回合 · 造成 ${m.damage} 傷害${mvpDef ? ` · MVP：${mvpDef.name}` : ""}`]),
              ]),
              mvpDef ? h("img", {
                class: "rm-mvp-thumb",
                src: mvpDef.art,
                alt: mvpDef.name,
                "data-inspect-card": mvpDef.id,
                title: `長按／右鍵檢視 MVP：${mvpDef.name}`,
              }) : null,
            ]);
          })
          : [h("div", { class: "empty-hint" }, ["尚無對戰紀錄——完成一場對決後將自動記錄戰績與 MVP！"])]),
      ]),
    ]),
  ]);
}

// --- 5. FRIENDS HALL & REAL-TIME 1v1 ONLINE ROOMS ---

function renderFriendsView(meta, onlineStatus, hubUi) {
  const isOnline = Boolean(onlineStatus?.connected);
  return h("div", { class: "friends-view" }, [
    h("div", { class: "view-head" }, [
      h("div", {}, [
        h("span", { class: "brand-kicker" }, ["SOCIAL & PVP HALL · 好友與即時 1v1 對戰"]),
        h("h2", {}, ["神域戰友與線上開房"]),
      ]),
      h("span", { class: `proto-badge${isOnline ? " is-online" : ""}` }, [
        isOnline
          ? `Firebase 雲端已連線（${onlineStatus.projectId}）`
          : "單機模式 · 於「系統設定」貼入 Firebase Web Config 即啟用跨裝置連線",
      ]),
    ]),

    h("div", { class: "online-room-strip" }, [
      h("div", { class: "ors-left" }, [
        h("strong", {}, ["即時 1v1 好友開房"]),
        h("span", {}, [
          hubUi.waitingRoomCode
            ? `房間已建立！請把房號 ${hubUi.waitingRoomCode} 傳給好友加入…`
            : isOnline
              ? "建立 6 碼神殿房號或輸入好友房號，立即展開真人同步對戰。"
              : "連線 Firebase 後可生成房號與跨裝置好友即時 1v1 同步對決。",
        ]),
      ]),
      h("div", { class: "ors-controls" }, [
        hubUi.waitingRoomCode
          ? h("button", { type: "button", class: "lux-btn is-xs", "data-action": "copy-room-code" }, [
            svgIcon("copy", "btn-ico"),
            h("span", {}, [`複製房號 ${hubUi.waitingRoomCode}`]),
          ])
          : h("button", {
            type: "button",
            class: "cta-seal is-compact",
            "data-action": "create-online-room",
          }, [
            svgIcon("sword", "cta-ico"),
            h("span", {}, [isOnline ? "建立 1v1 房間" : "前往設定連線"]),
          ]),
        h("input", {
          type: "text",
          class: "lux-input is-short",
          placeholder: "輸入房號（如 OLY-482）",
          "data-input": "join-room-code",
        }),
        h("button", {
          type: "button",
          class: "lux-btn is-xs",
          "data-action": "join-online-room",
        }, ["加入房間"]),
      ]),
    ]),

    h("div", { class: "friends-top-strip" }, [
      h("div", { class: "my-uid-card" }, [
        h("span", {}, ["我的玩家 UID"]),
        h("strong", {}, [meta.profile.uid]),
        h("button", { type: "button", class: "lux-btn is-xs", "data-action": "copy-uid" }, [
          svgIcon("copy", "btn-ico"),
          h("span", {}, ["複製 UID"]),
        ]),
      ]),
      h("div", { class: "add-friend-card" }, [
        h("input", {
          type: "text",
          class: "lux-input",
          placeholder: "輸入好友 UID（例如 KB-2048-ATH）",
          "data-input": "friend-uid",
        }),
        h("input", {
          type: "text",
          class: "lux-input is-short",
          placeholder: "備註暱稱（選填）",
          "data-input": "friend-name",
        }),
        h("button", { type: "button", class: "cta-seal is-compact", "data-action": "add-friend" }, [
          svgIcon("plus", "cta-ico"),
          h("span", {}, ["新增好友"]),
        ]),
      ]),
    ]),

    h("div", { class: "friends-list" }, meta.friends.map((fr) => {
      const av = DUEL_LEADERS[fr.avatarLeader] || DUEL_LEADERS.athena;
      const deck = getDeckById(meta, fr.presetDeckId);
      return h("div", { class: "friend-row" }, [
        h("img", { class: "fr-avatar", src: av.art, alt: fr.nickname, draggable: "false" }),
        h("div", { class: "fr-info" }, [
          h("div", { class: "fr-name-line" }, [
            h("strong", {}, [fr.nickname]),
            h("span", { class: "fr-uid" }, [fr.uid]),
          ]),
          h("small", {}, [`${fr.title} · 慣用「${deck.name}」· ${fr.status}`]),
        ]),
        h("div", { class: "fr-actions" }, [
          h("button", {
            type: "button",
            class: "lux-btn is-xs",
            "data-action": "spar-friend",
            "data-deck-id": fr.presetDeckId,
          }, [
            svgIcon("sword", "btn-ico"),
            h("span", {}, ["模擬切磋"]),
          ]),
          !fr.isBot ? h("button", {
            type: "button",
            class: "icon-seal is-danger",
            "data-action": "remove-friend",
            "data-uid": fr.uid,
            title: "移除好友",
          }, [svgIcon("trash", "is-ico")]) : null,
        ]),
      ]);
    })),
  ]);
}

// --- 6. SYSTEM SETTINGS (BGM, Reworked SFX Preview, Turn Timer & Pull-Down Controls) ---

function renderSettingsView(meta, hubUi, onlineStatus) {
  const { settings } = meta;
  const isOnline = Boolean(onlineStatus?.connected);
  const bgmVol = settings.bgmVolume ?? 48;
  const bgmOn = settings.bgmEnabled !== false;
  const turnSecs = settings.turnTimerSeconds ?? 45;

  return h("div", { class: "settings-view" }, [
    h("div", { class: "view-head" }, [
      h("div", {}, [
        h("span", { class: "brand-kicker" }, ["SYSTEM CONFIG · 系統與音訊設定"]),
        h("h2", {}, ["管弦背景音樂、音效、回合倒數與雲端連線"]),
      ]),
    ]),

    h("div", { class: "settings-grid" }, [
      h("div", { class: "setting-card" }, [
        h("div", { class: "sc-meta" }, [
          h("strong", {}, ["管弦背景音樂（BGM · 立體混響）"]),
          h("span", {}, ["大廳《奧林匹斯聖殿》與對戰《眾神交鋒》自動切換"]),
        ]),
        h("div", { class: "sc-control is-col" }, [
          h("div", { class: "vol-row" }, [
            h("input", {
              type: "range",
              min: "0",
              max: "100",
              value: String(bgmVol),
              class: "lux-slider",
              "data-input": "bgm-volume",
            }),
            h("strong", { class: "vol-val is-bgm-val" }, [`${bgmVol}%`]),
          ]),
          renderSelect({
            name: "setting-bgm-enabled",
            value: String(bgmOn),
            ariaLabel: "背景音樂開關",
            compact: true,
            options: [
              { value: "true", label: "開啟管弦背景音樂（推薦）" },
              { value: "false", label: "關閉背景音樂（僅保留戰鬥音效）" },
            ],
          }),
        ]),
      ]),

      h("div", { class: "setting-card" }, [
        h("div", { class: "sc-meta" }, [
          h("strong", {}, ["戰鬥音效（SFX · 重擊／盾擊／勝利交響）"]),
          h("span", {}, ["調整衝鋒撞擊、利刃破空、守護盾鏘與凱旋號角音量"]),
        ]),
        h("div", { class: "sc-control is-col" }, [
          h("div", { class: "vol-row" }, [
            h("input", {
              type: "range",
              min: "0",
              max: "100",
              value: String(settings.sfxVolume),
              class: "lux-slider",
              "data-input": "sfx-volume",
            }),
            h("strong", { class: "vol-val is-sfx-val" }, [`${settings.sfxVolume}%`]),
          ]),
          h("div", { class: "filter-group" }, [
            h("button", { type: "button", class: "lux-btn is-xs", "data-action": "test-attack-sfx" }, ["試聽重擊音效"]),
            h("button", { type: "button", class: "lux-btn is-xs", "data-action": "test-victory-sfx" }, ["試聽勝利交響"]),
            h("button", {
              type: "button",
              class: "lux-btn is-xs",
              "data-action": "toggle-mute",
            }, [settings.muted ? "解除全靜音" : "全部靜音"]),
          ]),
        ]),
      ]),

      h("div", { class: "setting-card" }, [
        h("div", { class: "sc-meta" }, [
          h("strong", {}, ["回合倒數計時與燒繩警告"]),
          h("span", {}, ["每回合結束前 15 秒觸發神焰燒繩與滴答音效，歸零自動換回合"]),
        ]),
        renderSelect({
          name: "setting-turn-timer",
          value: String(turnSecs),
          ariaLabel: "每回合倒數秒數",
          options: TURN_TIMER_OPTIONS,
        }),
      ]),

      h("div", { class: "setting-card" }, [
        h("div", { class: "sc-meta" }, [
          h("strong", {}, ["對戰節奏與特效品質"]),
          h("span", {}, ["調整 AI 出牌速度、攻擊衝鋒斬擊與勝方粒子效果"]),
        ]),
        h("div", { class: "sc-control is-col" }, [
          renderSelect({
            name: "setting-speed",
            value: settings.battleSpeed,
            label: "AI 出牌節奏",
            compact: true,
            options: [
              { value: "normal", label: "標準電影節奏（推薦）" },
              { value: "fast", label: "極速快節奏" },
            ],
          }),
          renderSelect({
            name: "setting-fx",
            value: String(settings.fxEnabled),
            label: "戰鬥與勝方特效",
            compact: true,
            options: [
              { value: "true", label: "華麗全開（衝鋒斬擊＋粒子慶典）" },
              { value: "false", label: "精簡省電模式" },
            ],
          }),
        ]),
      ]),

      h("div", { class: "setting-card" }, [
        h("div", { class: "sc-meta" }, [
          h("strong", {}, ["Firebase 免費層雲端連線（真人好友＆1v1 開房）"]),
          h("span", {}, [
            isOnline
              ? `已連線至專案：${onlineStatus.projectId}（匿名帳號已驗證）`
              : "貼上 Firebase Web App JSON（含 apiKey、projectId、appId）即可跨裝置同步好友與即時開房對戰。",
          ]),
        ]),
        h("div", { class: "sc-control is-col" }, [
          h("textarea", {
            class: "lux-textarea",
            rows: "3",
            placeholder: '{"apiKey":"AIza...","projectId":"kinboard-duel","appId":"1:123:web:abc"}',
            "data-input": "firebase-config-json",
          }),
          h("div", { class: "filter-group" }, [
            h("button", { type: "button", class: "lux-btn is-xs", "data-action": "save-firebase-config" }, [
              svgIcon("check", "btn-ico"),
              h("span", {}, ["儲存並連線 Firebase"]),
            ]),
            onlineStatus?.configured ? h("button", {
              type: "button",
              class: "lux-btn is-xs",
              "data-action": "clear-firebase-config",
            }, ["切回單機模式"]) : null,
          ]),
        ]),
      ]),

      h("div", { class: "setting-card" }, [
        h("div", { class: "sc-meta" }, [
          h("strong", {}, ["本機存檔管理"]),
          h("span", {}, ["重置所有自訂牌組、暱稱、戰績與好友資料"]),
        ]),
        h("button", {
          type: "button",
          class: `lux-btn is-xs${hubUi.confirmReset ? " is-danger-confirm" : ""}`,
          "data-action": "reset-all-meta",
        }, [
          svgIcon("trash", "btn-ico"),
          h("span", {}, [hubUi.confirmReset ? "再次點擊確認清空存檔" : "重置本機資料"]),
        ]),
      ]),
    ]),
  ]);
}

export function renderMetaHub({ meta, screen, hubUi, isMuted, bannerMsg, onlineStatus }) {
  let content = null;
  if (screen === "home") content = renderHomeView(meta, hubUi);
  else if (screen === "decks") content = renderDeckBuilderView(meta, hubUi);
  else if (screen === "codex") content = renderCodexView(hubUi);
  else if (screen === "profile") content = renderProfileView(meta);
  else if (screen === "friends") content = renderFriendsView(meta, onlineStatus, hubUi);
  else if (screen === "settings") content = renderSettingsView(meta, hubUi, onlineStatus);
  else content = renderHomeView(meta, hubUi);

  const sceneClass = screen === "home" ? "is-scene-home" : "is-scene-sanctuary";
  return h("div", { class: `meta-shell ${sceneClass}` }, [
    h("div", { class: "lobby-bg" }),
    h("div", { class: "lobby-scrim" }),
    h("div", { class: "meta-container" }, [
      renderTopBar(meta, screen, isMuted),
      h("div", { class: "meta-body" }, [content]),
      bannerMsg ? h("div", { class: "meta-toast" }, [bannerMsg]) : null,
    ]),
  ]);
}
