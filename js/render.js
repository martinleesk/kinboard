import { CODEX_FILTERS, SELECT_FILTERS, TURN_SECONDS_DEFAULT, heroesForCodex, heroesForSelect, playerWon, selectSecondsLeft, takenHeroIds } from "./flow.js";
import { AXIS_MAX, HEROES, STAT_AXES, heroMeshUrl, listedAbilities, passiveForHero, realmCaption } from "./heroes.js";
import { SKILL_MOVES, skillLabel } from "./passives.js";
import { shownName, shownTitle } from "./profile.js";
import { MODE_ART, codexBackdrop, codexFace, portraitCatalog, resolvePortrait, selectCut, selectFace } from "./portraits.js";
import { STORIES } from "./stories.js";
import { glassBoard } from "./board-view.js";
import { SHAPES, edgeDir } from "./paths.js";
import { RACE_LIST, RACES } from "./races.js";
import { cellStandees } from "./standees.js";
import {
  REALM_META,
  ROLL_ATTRIBUTES,
  TABLE_CARDS,
  attributeDiceCount,
  cardTrialPower,
  findCell,
  legalMoves,
  placementConnects,
  playerActions,
  publicTraitor,
  turnControls,
} from "./table.js";

const appRoot = () => document.querySelector("#app");

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function heroOf(id) {
  return HEROES.find((hero) => hero.id === id) || HEROES[0];
}

function nameCard(hero, className = "") {
  const axes = hero?.axes || {};
  return h("span", { class: `name-card${className ? ` ${className}` : ""}`, "data-fallback": hero?.id || "" }, [
    h("b", {}, [hero?.token || ""]),
    h("i", {}, [hero?.epithet || "未定"]),
    h("small", {}, [`${axes.might ?? ""}／${axes.guard ?? ""}／${axes.speed ?? ""}／${axes.spirit ?? ""}／${axes.mind ?? ""}`]),
  ]);
}

function heroSlot(hero, mode, key, className = "", options = {}) {
  if (!hero?.portrait && mode === "bust" && String(key).startsWith("pick-")) return nameCard(hero, "pick-portrait");
  if (mode === "bust" && String(key).startsWith("pick-")) {
    return h("span", { class: "pick-portrait" }, [
      h("img", { src: hero.portrait, alt: hero.name }),
    ]);
  }
  const src = heroMeshUrl(hero, mode);
  if (!src) return nameCard(hero, className);
  return h("div", {
    class: `hero-slot${className ? ` ${className}` : ""}`,
    "data-hero-view": hero.id,
    "data-hero-mode": mode,
    "data-hero-key": key,
    "data-hero-src": src,
    "data-hero-fallback": options.poster === false ? null : (hero.portrait || hero.figure),
    "data-hero-poster": options.poster === false ? null : hero.portrait,
    "data-hero-yaw": options.yaw ?? hero.boardYaw ?? 0.55,
    "data-hero-orbit": options.orbit ? "1" : null,
    "data-hero-locked": options.orbit ? "1" : null,
  });
}

const MINION_ART = "./assets/pieces/minion.png";

function figurine(className, index, ring, title, src, active, count) {
  return h("span", {
    class: `piece ${className}${active ? " is-active" : ""}`,
    style: `--ring:${ring};--i:${index}`,
    title,
  }, [
    h("img", { class: "statue", src, alt: "" }),
    count >= 2 ? h("b", { class: "piece-count" }, [String(count)]) : null,
  ]);
}

function heroStandee(seat, active, index) {
  const ring = RACES[seat.raceId]?.ring || "#e6c56a";
  const hero = HEROES.find((item) => item.id === seat.heroId);
  const node = h("span", {
    class: `piece piece-hero${active ? " is-active" : ""}`,
    style: `--ring:${ring};--i:${index}`,
    title: `${seat.name} · ${RACES[seat.raceId]?.name || ""}`,
  }, [
    heroSlot(hero, "board", `seat-${seat.id}`),
  ]);
  if (seat.travel && (seat.travel.dx || seat.travel.dy || seat.travel.cross)) {
    node.classList.add(seat.travel.cross ? "is-crossing" : "is-moving");
    node.style.setProperty("--mx", String(seat.travel.dx || 0));
    node.style.setProperty("--my", String(seat.travel.dy || 0));
  }
  return node;
}

function npcStandee(npc, index) {
  return figurine("piece-npc", index, "#c5ced6", npc.name, npc.art, false);
}

function mobStack(mob, index) {
  const count = mob.count || 1;
  return figurine(
    "piece-mob",
    index,
    "#6a3a32",
    `${mob.name} × ${count}`,
    MINION_ART,
    false,
    count,
  );
}

function foeMob(foe, index) {
  return mobStack({ name: foe.name, mark: "claw", count: 1 }, index);
}

export function render(app) {
  const root = appRoot();
  if (!root) return;
  const screen = {
    start: startScreen,
    hub: hubScreen,
    mode: modeScreen,
    select: selectScreen,
    match: matchScreen,
    play: table,
    settle: settleScreen,
    profile: profileScreen,
    codex: codexScreen,
    dice: diceScreen,
    settings: settingsScreen,
    friends: friendsScreen,
    mail: mailScreen,
    record: recordScreen,
    tutorial: tutorialScreen,
    events: eventsScreen,
    shop: shopScreen,
  }[app.screen] || startScreen;
  root.replaceChildren(screen(app));
}

function letterAvatar(name) {
  return h("span", { class: "avatar" }, [(name || "?").slice(0, 1)]);
}

function gearIcon() {
  return svgEl("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    svgEl("path", {
      d: "M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6zm9 3.1-1.7-.5a7.4 7.4 0 0 0-.8-1.8l.8-1.6-1.5-1.5-1.6.8a7.4 7.4 0 0 0-1.8-.8L13.9 3h-3.8l-.5 1.7a7.4 7.4 0 0 0-1.8.8l-1.6-.8L4.7 6.2l.8 1.6a7.4 7.4 0 0 0-.8 1.8L3 10.1v3.8l1.7.5c.2.6.4 1.2.8 1.8l-.8 1.6 1.5 1.5 1.6-.8c.6.4 1.2.6 1.8.8l.5 1.7h3.8l.5-1.7c.6-.2 1.2-.4 1.8-.8l1.6.8 1.5-1.5-.8-1.6c.4-.6.6-1.2.8-1.8l1.7-.5z",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
      "stroke-linejoin": "round",
    }),
  ]);
}

function settingsLauncher() {
  return h("button", {
    type: "button",
    class: "settings-launcher",
    "data-action": "menu",
    "data-screen": "settings",
  }, [
    gearIcon(),
    h("span", {}, ["系統設定"]),
  ]);
}

function hallTop(app, options = {}) {
  if (options.settings === false) return null;
  return h("header", { class: "hall-top" }, [settingsLauncher()]);
}

function dock(app) {
  const item = (screen, label) => h("button", {
    type: "button",
    class: app.screen === screen ? "is-on" : "",
    "data-action": "menu",
    "data-screen": screen,
  }, [label]);
  const onMenu = app.screen === "profile" || app.screen === "codex" || app.screen === "settings";
  return h("nav", { class: "hall-dock", "aria-label": "選單" }, [
    item("profile", "玩家"),
    item("codex", "人物圖鑑"),
    item("settings", "系統設定"),
    onMenu ? h("button", { type: "button", "data-action": "menu-back" }, ["返回"]) : null,
  ]);
}

function hall(app, className, children, options = {}) {
  return h("main", { class: `hall depth-hall ${className}` }, [
    hallTop(app, options),
    h("div", { class: "hall-body depth-stage" }, children),
  ]);
}

function backButton(label = "返回") {
  return h("button", { type: "button", class: "ghost", "data-action": "menu-back" }, [label]);
}

function startScreen(app) {
  return h("main", { class: "hall depth-hall start-hall" }, [
    settingsLauncher(),
    h("div", { class: "start-stage" }, [
      h("section", { class: "login-box" }, [
        h("p", { class: "eyebrow" }, ["Kinboard"]),
        h("h1", {}, ["神裔棋盤"]),
        h("p", { class: "lede" }, ["用 Steam 登入。未開用戶端就用本機會話。登入成功後直接到主畫面。"]),
        h("button", { type: "button", class: "steam-login", "data-action": "steam-login" }, ["以 Steam 登入"]),
        app.message ? h("p", { class: "hint" }, [app.message]) : null,
      ]),
    ]),
  ]);
}

function hubScreen(app) {
  const side = [
    ["codex", "codex", "人物圖鑑", "血脈、五角同被動。"],
    ["dice", "dice", "骰仔設定", "銀河骰。步數等於速度；睿智啟動故事，比拼看當次的維度。"],
    ["settings", "settings", "系統設定", "音效、語言、全螢幕、回合秒數。"],
  ];
  return h("main", { class: "hall depth-hall hub-hall" }, [
    h("div", { class: "hub-lobby" }, [
      h("section", { class: "hub-player" }, [
        portraitMenu(app),
        h("button", {
          type: "button",
          class: "hub-id",
          "data-action": "menu",
          "data-screen": "profile",
        }, [
          h("span", { class: "hub-mark" }, [lobbyIcon("player")]),
          h("p", { class: "eyebrow" }, ["玩家"]),
          h("strong", {}, [shownName(app)]),
          h("em", {}, [shownTitle(app)]),
          h("span", {}, [`${app.profile?.played || 0} 場 · ${app.profile?.wins || 0} 勝`]),
          app.message ? h("span", { class: "hub-note" }, [app.message]) : null,
        ]),
      ]),
      h("div", { class: "hub-side" }, side.map(([screen, icon, label, copy]) => h("button", {
        type: "button",
        class: "hub-slab",
        "data-action": "menu",
        "data-screen": screen,
      }, [
        h("span", { class: "hub-mark" }, [lobbyIcon(icon)]),
        h("span", { class: "hub-copy" }, [
          h("strong", {}, [label]),
          h("span", {}, [copy]),
        ]),
      ]))),
      h("button", { type: "button", class: "hub-play", "data-action": "begin-mode" }, [
        h("span", { class: "hub-mark" }, [lobbyIcon("play")]),
        h("span", { class: "hub-copy" }, [
          h("small", {}, ["開始對局"]),
          h("strong", {}, ["開始遊戲"]),
          h("span", {}, ["先選單人遊戲或多人連線，再選血脈同人物。"]),
        ]),
      ]),
      h("nav", { class: "hub-rail", "aria-label": "大廳" }, HUB_ICONS.map((item) => h("button", {
        type: "button",
        class: "hub-icon",
        "data-action": "menu",
        "data-screen": item.screen,
      }, [
        lobbyIcon(item.icon),
        h("span", {}, [item.label]),
      ]))),
    ]),
  ]);
}

const HUB_ICONS = [
  { screen: "friends", icon: "friends", label: "好友" },
  { screen: "mail", icon: "mail", label: "郵箱" },
  { screen: "record", icon: "record", label: "戰績" },
  { screen: "tutorial", icon: "tutorial", label: "教學" },
  { screen: "events", icon: "events", label: "活動" },
  { screen: "shop", icon: "shop", label: "商店" },
];

function portraitMenu(app) {
  const catalog = portraitCatalog(app.steam?.avatar);
  const portrait = resolvePortrait(catalog, app.profile?.portraitId || "zeus");
  const open = Boolean(app.portraitOpen);
  return h("div", { class: `portrait-menu${open ? " is-open" : ""}` }, [
    h("button", {
      type: "button",
      class: `hub-portrait${portrait.kind === "marble" ? " is-marble" : ""}`,
      "data-action": "portrait-open",
      "aria-expanded": open ? "true" : "false",
      "aria-label": "選擇頭像",
    }, [
      h("img", { src: portrait.src, alt: portrait.label }),
      h("span", { class: "portrait-caret" }, ["▾"]),
    ]),
    open ? h("div", { class: "portrait-drop", role: "listbox", "aria-label": "選擇頭像" }, catalog.map((item) => h("button", {
      type: "button",
      role: "option",
      class: `portrait-choice${item.kind === "marble" ? " is-marble" : ""}${portrait.id === item.id ? " is-on" : ""}`,
      "data-action": "portrait-pick",
      "data-portrait": item.id,
    }, [
      h("img", { src: item.src, alt: "" }),
      h("span", {}, [item.label]),
    ]))) : null,
  ]);
}

function lobbyIcon(kind) {
  const paths = {
    friends: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c.4-2.4 2.4-4 5-4s4.6 1.6 5 4m2-4c2.2.2 4 1.6 4.6 4",
    mail: "M3 6h18v12H3zM3 7l9 7 9-7",
    record: "M12 3l2.2 4.6L19 8.2l-3.5 3.4.8 4.9L12 14.2 7.7 16.5l.8-4.9L5 8.2l4.8-.6z",
    tutorial: "M5 4h9a4 4 0 0 1 4 4v12H8a3 3 0 0 0-3 3zM5 4v15",
    events: "M6 4h12v4l-2 2v8l-4 2-4-2v-8L6 8z",
    shop: "M4 9h16l-1.2 10H5.2zM8 9V7a4 4 0 0 1 8 0v2",
    player: "M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM6 20c.7-3 2.8-4.5 6-4.5s5.3 1.5 6 4.5",
    codex: "M4 4h7v16H4zM13 4h7v16h-7zM7 8h2M16 8h2M7 12h2",
    dice: "M7 7h10v10H7z",
    settings: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 3v2.2M12 18.8V21M4.8 6.2l1.6 1.6M17.6 16.2l1.6 1.6M3 12h2.2M18.8 12H21M4.8 17.8l1.6-1.6M17.6 7.8l1.6-1.6",
    play: "M8 5.5v13l11-6.5z",
  };
  const marks = [
    svgEl("path", {
      d: paths[kind] || paths.record,
      fill: kind === "play" ? "currentColor" : "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    }),
  ];
  if (kind === "dice") {
    for (const [cx, cy] of [[9.4, 9.4], [14.6, 9.4], [12, 12], [9.4, 14.6], [14.6, 14.6]]) {
      marks.push(svgEl("circle", { cx, cy, r: "1.05", fill: "currentColor" }));
    }
  }
  return svgEl("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, marks);
}

function lobbyPanel(kicker, title, lede, children) {
  return hall({ screen: "hub" }, "lobby-panel", [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, [kicker]),
      h("h2", {}, [title]),
      lede ? h("p", { class: "lede" }, [lede]) : null,
    ]),
    h("div", { class: "settings-card lobby-sheet" }, children),
    backButton("返回主畫面"),
  ]);
}

function friendsScreen() {
  const people = [
    ["港灣", "本機"],
    ["拾火", "本機"],
    ["守門", "本機"],
  ];
  return lobbyPanel("好友", "好友／邀請", "這是本機名單。邀請會走 Steam；未開用戶端時只說明。", [
    h("ul", { class: "lobby-list" }, people.map(([name, where]) => h("li", {}, [
      h("strong", {}, [name]),
      h("em", {}, [where]),
    ]))),
    h("button", { type: "button", class: "go", "data-action": "invite-friend" }, ["邀請開始對局"]),
  ]);
}

function mailScreen(app) {
  return lobbyPanel("郵箱", "郵箱／獎勵", "活動獎勵同系統信先列在這裡。", [
    h("ul", { class: "lobby-list" }, [
      h("li", {}, [
        h("strong", {}, ["活動獎勵"]),
        h("p", {}, ["初航海圖。打完一場，勝敗會記進戰績。"]),
      ]),
      h("li", {}, [
        h("strong", {}, ["系統"]),
        h("p", {}, [app.steam?.source === "steam" ? "Steam 登入已接上。" : "未偵測到 Steam 用戶端，這次用本機登入。"]),
      ]),
    ]),
  ]);
}

function recordScreen(app) {
  const dossier = app.profile || { played: 0, wins: 0, losses: 0, recent: [] };
  return lobbyPanel("戰績", "對局紀錄", "勝敗跟當局故事走。", [
    h("ul", { class: "stat-row" }, [
      statCell("場數", dossier.played || 0),
      statCell("勝", dossier.wins || 0),
      statCell("敗", dossier.losses || 0),
    ]),
    dossier.recent?.length
      ? h("ol", { class: "recent" }, dossier.recent.map((row) => h("li", {}, [
        h("strong", {}, [row.heroName || "旅人"]),
        h("em", { class: `result-${row.result}` }, [row.label]),
        h("span", {}, [row.traitors?.length ? `叛徒 ${row.traitors.join("、")}` : "故事勝負"]),
      ])))
      : h("p", {}, ["未有對局紀錄。打完一局，勝敗同叛徒會記在這裡。"]),
  ]);
}

function tutorialScreen() {
  const bits = [
    ["三界", "開局按抽中的故事攤開專用地圖。路障和封印已經擺好。沿路走，步數等於速度。不再揭開板塊。"],
    ["故事", "揀好人物後，故事均等抽一則並立刻啟動。局中不能換。單人與多人同一套抽法。勝負看該則故事。"],
    ["卡牌", "站在寶箱上開箱，從這一局的牌堆抽一張道具、事件或詛咒。沒有手牌上限。骰仔用於比拼，以及部分卡牌。"],
  ];
  return lobbyPanel("教學", "怎麼入局", "三界、叛徒、卡牌。", bits.map(([title, copy]) => h("div", { class: "rule-row lesson" }, [
    h("strong", {}, [title]),
    h("p", {}, [copy]),
  ])));
}

function eventsScreen() {
  return lobbyPanel("活動", "活動／公告", "公告同限時欄位。", [
    h("ul", { class: "lobby-list" }, [
      h("li", {}, [
        h("strong", {}, ["公告 · 2026-11-09"]),
        h("p", {}, ["畫面順序鎖定：登入直接進主畫面，再選模式同人物。"]),
      ]),
      h("li", {}, [
        h("strong", {}, ["限時欄位"]),
        h("p", {}, ["本週三界起點會亮。限時外觀仍在商店準備。"]),
      ]),
    ]),
  ]);
}

function shopScreen() {
  const goods = ["棋子外觀", "骰面", "牌背"];
  return lobbyPanel("商店", "即將推出", "DLC 同外觀還沒開放。", [
    h("p", { class: "shop-soon" }, ["即將推出"]),
    h("ul", { class: "lobby-list" }, goods.map((name) => h("li", { class: "is-locked" }, [
      h("strong", {}, [name]),
      h("em", {}, ["未開放"]),
    ]))),
  ]);
}

function wallCard({ art, kicker, title, copy, on, extra }) {
  return h("button", {
    type: "button",
    class: `poster-card${on ? " is-on" : ""}`,
    style: `background-image:url("${art}")`,
    ...extra,
  }, [
    h("span", { class: "poster-shade" }),
    h("span", { class: "poster-copy" }, [
      kicker ? h("p", { class: "eyebrow" }, [kicker]) : null,
      h("strong", {}, [title]),
      copy ? h("span", {}, [copy]) : null,
    ]),
  ]);
}

function modeScreen(app) {
  const online = app.mode === "online";
  const armed = app.mode === "solo" || app.mode === "online";
  return hall(app, "mode-hall", [
    h("p", { class: "scene-kicker" }, ["先選怎麼開局"]),
    h("div", { class: "poster-row poster-modes" }, [
      wallCard({
        art: MODE_ART.solo,
        kicker: "Solo",
        title: "單人遊戲",
        copy: "你對電腦。固定六席，空位自動補上。",
        on: app.mode === "solo",
        extra: { "data-action": "choose-mode", "data-mode": "solo" },
      }),
      wallCard({
        art: MODE_ART.online,
        kicker: "Online",
        title: "多人連線",
        copy: "邀請好友。這版未連上的席位仍由電腦代打。",
        on: online,
        extra: { "data-action": "choose-mode", "data-mode": "online" },
      }),
    ]),
    h("div", { class: "mode-actions" }, [
      h("button", {
        type: "button",
        class: "ghost mode-action",
        "data-action": "invite-friend",
        disabled: online ? null : "disabled",
        title: online ? "經 Steam 邀請好友" : "單人對局由電腦補滿空位，不設邀請。",
      }, ["邀請好友"]),
      h("p", { class: "invite-note" }, [online
        ? "多人連線可以邀請好友。未入席的位子由電腦補上。"
        : "單人對局由電腦補滿空位，邀請好友先不開放。"]),
      h("span", { class: "action-spacer" }),
      h("button", { type: "button", class: "ghost mode-action", "data-action": "enter-hub" }, ["返回主畫面"]),
      h("button", {
        type: "button",
        class: "go mode-action",
        "data-action": "confirm-mode",
        disabled: armed ? null : "disabled",
      }, ["確定"]),
    ]),
    app.message ? h("p", { class: "hint" }, [app.message]) : null,
  ]);
}

function selectScreen(app) {
  const filter = SELECT_FILTERS.some((item) => item.id === app.selectFilter) ? app.selectFilter : "all";
  const roster = filter === "all" ? HEROES : heroesForSelect({ selectFilter: filter });
  const taken = new Set(takenHeroIds(app));
  const picked = app.heroId && !taken.has(app.heroId) ? heroByIdSafe(app.heroId) : null;
  const hovered = app.hoverHeroId ? heroByIdSafe(app.hoverHeroId) : null;
  const preview = hovered || picked;
  const ready = Boolean(picked && app.raceId && picked.raceId === app.raceId);
  const online = app.mode === "online";
  const groups = (filter === "all" ? RACE_LIST : RACE_LIST.filter((race) => race.id === filter))
    .map((race) => ({ race, heroes: roster.filter((hero) => hero.raceId === race.id) }))
    .filter((group) => group.heroes.length);
  return h("main", { class: "select-07" }, [
    h("div", { class: "select-fit" }, [
      h("div", { class: "screen" }, [
        h("div", {
          class: "bg",
          style: "background-image:url('./assets/ui/board-mortal.jpg');background-position:58% 40%;",
        }),
        h("div", { class: "top-left" }, [
          h("div", { class: "mode-chip" }, [
            h("span", { class: "eyebrow" }, ["目前模式"]),
            h("span", { class: "label" }, [online ? "多人連線" : "單人遊戲"]),
            h("span", { class: "hint" }, ["六人對局 · 未入座由電腦補上"]),
          ]),
        ]),
        h("div", { class: "top-right" }, [settingsLauncher()]),
        selectRecord(app),
        h("aside", { class: "roster-40" }, [
          h("div", { class: "roster-head" }, [
            h("span", { class: "ttl" }, ["可以遊玩角色"]),
            h("span", { class: "hint" }, ["四十人可選 · 六席唯一"]),
          ]),
          h("div", { class: "race-tabs", role: "tablist", "aria-label": "角色分類" }, SELECT_FILTERS.map((item) => h("button", {
            type: "button",
            class: `tab${filter === item.id ? " is-on" : ""}`,
            role: "tab",
            "aria-selected": filter === item.id ? "true" : "false",
            "data-action": "roster-filter",
            "data-filter": item.id,
          }, [item.name]))),
          h("div", { class: "roster-scroll", "data-scroll": "roster" }, [
            ...groups.map((group) => selectGroup(group.race, group.heroes, app, taken)),
            filter === "all" ? h("div", { class: "scroll-foot" }, ["繼續下拉 · 四十人已全部列入"]) : null,
          ]),
        ]),
        selectStage(preview),
        preview ? selectMeta(preview) : h("aside", { class: "hero-meta plate compact-right is-empty" }, [
          h("p", { class: "title" }, ["選擇角色"]),
          h("p", {}, ["指向或點選左側名單。六席不可重複。"]),
        ]),
        selectCta(app, ready),
        selectSeats(app, taken),
        h("div", { class: "bottom-left" }, [
          h("button", { type: "button", class: "btn btn-ghost", "data-action": "back-mode" }, ["返回"]),
          h("button", {
            type: "button",
            class: "btn btn-brass",
            "data-action": "invite-friend",
            disabled: online ? null : "disabled",
            title: online ? "經 Steam 邀請好友" : "單人對局由電腦補滿空位，不設邀請。",
          }, ["邀請好友"]),
        ]),
        h("div", { class: "vignette" }),
        h("div", { class: "grain" }),
      ]),
    ]),
  ]);
}

function heroByIdSafe(id) {
  return HEROES.find((hero) => hero.id === id) || null;
}

function selectRecord(app) {
  const dossier = app.profile || { played: 0, wins: 0, losses: 0, recent: [] };
  const played = dossier.played || 0;
  const wins = dossier.wins || 0;
  const losses = dossier.losses || 0;
  const rate = played ? Math.round((wins / played) * 100) : 0;
  const last = Array.isArray(dossier.recent) ? dossier.recent[0] : null;
  return h("div", { class: "record-bar plate" }, [
    h("span", { class: "rb-title" }, ["遊戲紀錄"]),
    h("span", { class: "rb-stat" }, [
      "場數 ",
      h("b", {}, [String(played)]),
      "　勝 ",
      h("b", {}, [String(wins)]),
      "　敗 ",
      h("b", {}, [String(losses)]),
      "　勝率 ",
      h("b", {}, [`${rate}%`]),
    ]),
    h("span", { class: "rb-last" }, last?.heroName
      ? ["上局　", last.heroName, "　", h("em", {}, [last.label || ""])]
      : ["上局　尚無"]),
  ]);
}

function selectGroup(race, heroes, app, taken) {
  const faced = heroes.filter((hero) => selectFace(hero.id));
  const named = heroes.filter((hero) => !selectFace(hero.id));
  return [
    h("div", { class: "group-label" }, [`${race.name} · ${heroes.length}`]),
    faced.length ? h("div", { class: "thumbs-row" }, faced.map((hero) => selectPick(hero, app, taken, "thumb"))) : null,
    named.length ? h("div", { class: "name-grid" }, named.map((hero) => selectPick(hero, app, taken, "name"))) : null,
  ];
}

function selectPick(hero, app, taken, kind) {
  const unavailable = taken.has(hero.id);
  const mine = app.heroId === hero.id && !unavailable;
  const face = selectFace(hero.id);
  const stats = `${hero.axes.might}／${hero.axes.guard}／${hero.axes.speed}／${hero.axes.spirit}／${hero.axes.mind}`;
  const epithet = hero.epithet && hero.epithet !== "未定" ? hero.epithet : "";
  return h("button", {
    type: "button",
    class: `${kind === "thumb" ? "thumb" : "name-card"} hero-pick${mine ? " is-on is-selected" : ""}${unavailable ? " is-taken" : ""}`,
    "data-action": "hero",
    "data-hero": hero.id,
    "data-taken": unavailable ? "1" : null,
    disabled: unavailable ? "disabled" : null,
    "aria-disabled": unavailable ? "true" : null,
    title: unavailable ? "這位已被其他席選走" : hero.name,
  }, kind === "thumb" ? [
    h("span", { class: `realm-pip ${realmPip(hero)}` }),
    h("img", { src: face, alt: hero.name }),
    h("span", { class: "cap" }, [hero.name]),
    unavailable ? h("em", { class: "taken-flag" }, ["已選"]) : null,
  ] : [
    h("div", { class: "nm" }, [hero.name]),
    h("div", { class: "ep" }, [epithet ? `${epithet} · ${hero.skillName}` : hero.skillName]),
    h("div", { class: "st" }, [stats]),
    unavailable ? h("em", { class: "taken-flag" }, ["已選"]) : null,
  ]);
}

function realmPip(hero) {
  if (hero.realm === "heaven" || hero.realm === "hell" || hero.realm === "mortal") return hero.realm;
  return "mortal";
}

function selectStage(hero) {
  const cut = hero ? selectCut(hero.id) : "";
  return h("div", { class: "hero-stage from-left" }, [
    h("div", { class: "hero-glow" }),
    cut
      ? h("img", { class: "select-portrait", src: cut, alt: hero.name })
      : h("div", { class: "stage-name" }, [hero ? hero.name : ""]),
  ]);
}

function selectMeta(hero) {
  const race = RACES[hero.raceId];
  const ability = listedAbilities(hero)[0];
  const skillName = ability?.name || hero.skillName || "";
  const skillText = ability?.text || hero.skill || "";
  const flavor = hero.blurb && hero.blurb !== skillText ? hero.blurb : "";
  return h("aside", { class: "hero-meta plate compact-right" }, [
    h("div", { class: "kicker" }, [
      h("span", { class: "pill" }, [
        h("i", { class: realmPip(hero) }),
        race?.name || "",
      ]),
    ]),
    h("h1", { class: hero.name.length > 6 ? "is-long" : null }, [hero.name]),
    h("div", { class: "title" }, [skillName]),
    h("div", { class: "axes" }, [
      h("h2", {}, ["五維"]),
      selectRadar(hero),
      h("div", { class: "axis-row" }, STAT_AXES.map((axis) => {
        const value = hero.axes[axis.key] ?? 0;
        return h("div", { class: "axis" }, [
          h("span", {}, [axis.label]),
          h("span", { class: "bar" }, [h("i", { style: `width:${(value / AXIS_MAX) * 100}%` })]),
          h("span", { class: "n" }, [String(value)]),
        ]);
      })),
    ]),
    h("div", { class: "skill-box" }, [
      h("div", { class: "sk" }, [`技能 · ${skillName}`]),
      h("p", {}, [skillText]),
      flavor ? h("p", { class: "flavor" }, [flavor]) : null,
    ]),
  ]);
}

function selectCta(app, ready) {
  const seconds = selectSecondsLeft(app);
  return h("div", { class: "cta-stack" }, [
    h("div", { class: "timer-medal", "aria-label": "選人倒數" }, [
      h("span", { class: "num", "data-select-clock": String(seconds) }, [String(seconds)]),
    ]),
    app.heroConfirmed
      ? h("button", { type: "button", class: "btn-confirm is-ready", "data-action": "ready" }, ["準備並開始"])
      : h("button", {
        type: "button",
        class: `btn-confirm${ready ? "" : " is-dim"}`,
        "data-action": "confirm-hero",
        disabled: ready ? null : "disabled",
      }, ["確定"]),
    h("div", { class: "cta-caption" }, [app.heroConfirmed ? "已確定，準備並開始" : "確定後進入準備並開始"]),
    app.message ? h("p", { class: "select-note" }, [app.message]) : null,
  ]);
}

const SEAT_NUMERAL = ["一", "二", "三", "四", "五"];

function selectSeats(app, taken) {
  const roster = Array.isArray(app.roster) && app.roster.length === 6
    ? app.roster
    : Array.from({ length: 6 }, (_, index) => ({
      id: `s${index + 1}`,
      control: index === 0 ? "human" : "ai",
      heroId: index === 0 ? (app.heroId && !taken.has(app.heroId) ? app.heroId : null) : null,
    }));
  let computers = 0;
  return h("div", { class: "seats" }, roster.slice(0, 6).map((seat, index) => {
    const local = seat.id === (app.localSeatId || "s1") || (index === 0 && seat.control === "human");
    const hero = seat.heroId ? heroByIdSafe(seat.heroId) : null;
    const face = hero ? selectFace(hero.id) : "";
    const who = local ? "玩家" : `電腦${SEAT_NUMERAL[computers++] || ""}`;
    const state = hero
      ? `${local && !app.heroConfirmed ? "未確定" : "已確定"} · ${hero.name}`
      : "正在選人";
    return h("div", { class: `seat${local ? " is-self" : ""}${hero && !local ? " is-locked" : ""}` }, [
      local ? h("span", { class: "tag" }, ["你"]) : null,
      face
        ? h("div", { class: "portrait" }, [h("img", { src: face, alt: "" })])
        : h("div", { class: "portrait empty" }, [hero ? "" : "◇"]),
      h("div", { class: "who" }, [who]),
      h("div", { class: state === "正在選人" ? "state picking-dots" : "state" }, [state]),
    ]);
  }));
}

function selectRadar(hero) {
  const cx = 66;
  const cy = 72;
  const radius = 46;
  const point = (index, scale) => {
    const angle = -Math.PI / 2 + index * (Math.PI * 2 / STAT_AXES.length);
    return `${(cx + Math.cos(angle) * radius * scale).toFixed(1)},${(cy + Math.sin(angle) * radius * scale).toFixed(1)}`;
  };
  const ring = (scale, alpha) => svgEl("polygon", {
    points: STAT_AXES.map((_, index) => point(index, scale)).join(" "),
    fill: "none",
    stroke: `rgba(230,197,106,${alpha})`,
    "stroke-width": "1",
  });
  const labels = STAT_AXES.map((axis, index) => {
    const angle = -Math.PI / 2 + index * (Math.PI * 2 / STAT_AXES.length);
    const x = cx + Math.cos(angle) * (radius + 16);
    const y = cy + Math.sin(angle) * (radius + 14);
    return svgEl("text", {
      x: x.toFixed(1),
      y: y.toFixed(1),
      "text-anchor": "middle",
      "dominant-baseline": "middle",
      fill: "#f3de9a",
      "font-size": "11",
      "font-family": "Noto Serif TC, serif",
    }, [axis.label]);
  });
  return svgEl("svg", {
    class: "radar",
    viewBox: "0 0 140 150",
    width: "132",
    height: "146",
    role: "img",
    "aria-label": "力量、護體、速度、靈魄、睿智",
  }, [
    ring(1, 0.35),
    ring(0.66, 0.22),
    ring(0.33, 0.18),
    svgEl("polygon", {
      points: STAT_AXES.map((axis, index) => point(index, (hero.axes[axis.key] || 0) / AXIS_MAX)).join(" "),
      fill: "rgba(230,197,106,0.28)",
      stroke: "#e6c56a",
      "stroke-width": "1.6",
    }),
    labels,
  ]);
}

function heroDossier(hero) {
  const passive = passiveForHero(hero);
  return h("article", { class: "dossier" }, [
    h("span", { class: "dossier-art" }, [
      heroSlot(hero, "bust", `dossier-${hero.id}`),
    ]),
    h("div", { class: "dossier-copy" }, [
      h("p", { class: "eyebrow" }, [`${passive.name} · ${hero.epithet || "未定"}`]),
      h("h2", {}, [hero.name]),
      h("div", { class: "pentagon" }, [radarChart(hero), gauges(hero)]),
      passiveBlock(passive),
    ]),
  ]);
}

function passiveBlock(passive) {
  return h("div", { class: "passive-block" }, [
    h("p", { class: "eyebrow" }, ["被動技能"]),
    h("strong", {}, [passive.passiveName]),
    h("p", {}, [passive.hint]),
  ]);
}

function gauges(hero) {
  return h("ul", { class: "gauges" }, STAT_AXES.map((axis) => {
    const value = hero.axes[axis.key];
    return h("li", {}, [
      h("span", {}, [axis.label]),
      h("i", {}, [h("b", { style: `width:${(value / AXIS_MAX) * 100}%` })]),
      h("em", {}, [String(value)]),
    ]);
  }));
}

function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  for (const child of children.flat()) node.append(child);
  return node;
}

function radarChart(hero, labeled = false) {
  const cx = labeled ? 120 : 100;
  const cy = labeled ? 120 : 100;
  const radius = labeled ? 86 : 72;
  const point = (index, scale) => {
    const angle = -Math.PI / 2 + index * (Math.PI * 2 / STAT_AXES.length);
    return `${(cx + Math.cos(angle) * radius * scale).toFixed(1)},${(cy + Math.sin(angle) * radius * scale).toFixed(1)}`;
  };
  const ring = (scale) => svgEl("polygon", {
    points: STAT_AXES.map((_, index) => point(index, scale)).join(" "),
    fill: "none",
    stroke: "rgba(230,197,106,0.4)",
  });
  const spokes = STAT_AXES.map((_, index) => {
    const [x, y] = point(index, 1).split(",");
    return svgEl("line", { x1: cx, y1: cy, x2: x, y2: y, stroke: "rgba(230,197,106,0.35)" });
  });
  const labels = labeled ? STAT_AXES.map((axis, index) => {
    const angle = -Math.PI / 2 + index * (Math.PI * 2 / STAT_AXES.length);
    return svgEl("text", {
      x: (cx + Math.cos(angle) * (radius + 16)).toFixed(1),
      y: (cy + Math.sin(angle) * (radius + 16)).toFixed(1),
      "text-anchor": "middle",
      "dominant-baseline": "middle",
      fill: "#f3e2a8",
      "font-size": "14",
      "font-family": "Noto Sans TC, sans-serif",
    }, [`${axis.label} ${hero.axes[axis.key] ?? 0}`]);
  }) : [];
  return svgEl("svg", {
    class: "radar",
    viewBox: labeled ? "0 0 240 240" : "0 0 200 200",
    role: "img",
    "aria-label": "力量、護體、速度、靈魄、睿智",
  }, [
    ring(1),
    ring(0.66),
    ring(0.33),
    spokes,
    svgEl("polygon", {
      points: STAT_AXES.map((axis, index) => point(index, (hero.axes[axis.key] || 0) / AXIS_MAX)).join(" "),
      fill: "rgba(230,197,106,0.38)",
      stroke: "#e6c56a",
      "stroke-width": "2",
    }),
    labels,
  ]);
}

function matchScreen(app) {
  return hall(app, "match-screen", [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["對局"]),
      h("h2", {}, ["單人亦經對局房"]),
      h("p", { class: "lede" }, ["空位由電腦補上。邀請好友會走 Steam；未開用戶端時只會說明。"]),
    ]),
    h("p", { class: "hint" }, [`固定六席 · ${STORIES[app.storyId]?.title || "歸航"}`]),
    h("div", { class: "seat-list" }, app.seats.map((seat, index) => {
      const hero = heroOf(seat.heroId);
      return h("article", { class: "seat-pick" }, [
        heroSlot(hero, "bust", `match-${seat.heroId}-${index}`),
        h("span", { class: "seat-copy" }, [
          h("strong", {}, [seat.control === "human" ? shownName(app) : hero.name]),
          h("em", {}, [seat.control === "human" ? "你" : `電腦 · ${index + 1}`]),
        ]),
      ]);
    })),
    h("div", { class: "count-row" }, [
      h("button", { type: "button", class: "ghost", "data-action": "invite-friend" }, ["邀請好友"]),
      h("button", { type: "button", class: "ghost", "data-action": "back-select" }, ["返回選人"]),
    ]),
    app.message ? h("p", { class: "hint" }, [app.message]) : null,
    h("button", { type: "button", class: "go", "data-action": "ready" }, ["準備並開始"]),
  ]);
}

function profileScreen(app) {
  const dossier = app.profile;
  const rate = dossier.played ? Math.round((dossier.wins / dossier.played) * 100) : 0;
  const steam = app.steam;
  return hall(app, "profile-hall", [
    h("div", { class: "profile-layout" }, [
      h("section", { class: "identity-card" }, [
        steam?.avatar
          ? h("img", { class: "avatar-lg", src: steam.avatar, alt: "" })
          : h("span", { class: "avatar-lg" }, [shownName(app).slice(0, 1)]),
        h("p", { class: "eyebrow" }, ["玩家"]),
        h("h2", {}, [shownName(app)]),
        h("p", { class: "epithet" }, [shownTitle(app)]),
        h("p", { class: "lede" }, [steam ? (steam.source === "steam" ? "Steam 帳號" : "本機登入（未偵測到 Steam 用戶端）") : "請先在開始畫面登入。"]),
        h("label", { class: "field" }, [
          "顯示名稱",
          h("input", {
            id: "display-name",
            maxlength: "16",
            value: dossier.displayName || steam?.name || "",
          }),
        ]),
        h("label", { class: "field" }, [
          "稱號",
          h("input", {
            id: "display-title",
            maxlength: "16",
            placeholder: "例如：拾火的人",
            value: dossier.title || "",
          }),
        ]),
        h("button", { type: "button", class: "go", "data-action": "save-identity" }, ["儲存名稱同稱號"]),
        backButton(),
        app.message ? h("p", { class: "hint" }, [app.message]) : null,
      ]),
      h("div", { class: "profile-main" }, [
        h("section", { class: "record-board" }, [
          h("h2", {}, ["遊戲紀錄"]),
          h("ul", { class: "stat-row" }, [
            statCell("場數", dossier.played),
            statCell("勝", dossier.wins),
            statCell("敗", dossier.losses),
            statCell("勝率", `${rate}%`),
          ]),
          dossier.recent.length
            ? h("ol", { class: "recent" }, dossier.recent.map((row) => h("li", {}, [
              h("strong", {}, [row.heroName || "旅人"]),
              h("em", { class: `result-${row.result}` }, [row.label]),
            ])))
            : h("p", { class: "lede" }, ["未有對局紀錄。打完一局，勝敗會記喺呢度。"]),
        ]),
        h("section", { class: "roster-board" }, [
          h("h2", {}, ["可以遊玩角色"]),
          h("p", { class: "lede" }, ["四十人都可以出戰。沒有立繪的，用名字卡。"]),
          h("div", { class: "playable" }, HEROES.map((hero) => h("button", {
            type: "button",
            class: "playable-card",
            "data-action": "browse-hero",
            "data-hero": hero.id,
          }, [
            h("span", { class: "playable-art" }, [
              heroSlot(hero, "bust", `playable-${hero.id}`),
            ]),
            h("strong", {}, [hero.name]),
            h("em", {}, [passiveForHero(hero).name]),
            h("span", {}, ["已解鎖"]),
          ]))),
        ]),
      ]),
    ]),
  ]);
}

function statCell(label, value) {
  return h("li", {}, [
    h("span", {}, [label]),
    h("strong", {}, [String(value)]),
  ]);
}

function codexScreen(app) {
  const roster = heroesForCodex(app);
  const shown = roster.find((hero) => hero.id === app.codexHeroId) || roster[0] || null;
  const size = app.codexSize || 180;
  return hall(app, "codex-hall", [
    h("div", { class: "codex-tools" }, [
      h("button", { type: "button", class: "ghost", "data-action": "codex-lobby" }, ["返回大廳"]),
      h("span", {}, ["圖像大小"]),
      h("button", { type: "button", class: "ctrl", "data-action": "codex-size-step", "data-size": "160" }, ["小"]),
      h("button", { type: "button", class: "ctrl", "data-action": "codex-size-step", "data-size": "200" }, ["中"]),
      h("button", { type: "button", class: "ctrl", "data-action": "codex-size-step", "data-size": "240" }, ["大"]),
      h("input", {
        type: "range",
        min: "160",
        max: "260",
        value: String(Math.min(Math.max(size, 160), 260)),
        "data-action": "codex-size",
        "aria-label": "角色圖像大小",
      }),
      h("em", { class: "size-read" }, [`${size}`]),
    ]),
    h("div", { class: "codex-split", style: `--card-h:${Math.min(size, 220)}px` }, [
      h("div", { class: "codex-left" }, [
        h("aside", { class: "codex-filters", "aria-label": "血脈" }, CODEX_FILTERS.map((filter) => h("button", {
          type: "button",
          class: app.codexFilter === filter.id ? "is-on" : "",
          "data-action": "codex-filter",
          "data-filter": filter.id,
        }, [filter.name]))),
        codexGrid(app, shown),
      ]),
      shown ? codexStage(shown) : h("p", { class: "hint" }, ["呢個血脈未有人物。"]),
    ]),
  ]);
}

function codexGrid(app, shown) {
  const roster = heroesForCodex(app);
  if (!roster.length) return h("p", { class: "hint" }, ["呢個血脈未有人物。"]);
  return h("div", { class: "codex-grid" }, roster.map((hero) => {
    const passive = passiveForHero(hero);
    const on = shown && shown.id === hero.id;
    return h("button", {
      type: "button",
      class: `codex-card${on ? " is-on" : ""}`,
      "data-action": "codex-hero",
      "data-hero": hero.id,
    }, [
      hero.portrait
        ? h("span", { class: "codex-art", style: `--face:${codexFace(hero.id)}` }, [
          h("img", { src: hero.portrait, alt: hero.name }),
        ])
        : nameCard(hero, "codex-art"),
      h("strong", {}, [hero.name]),
      h("em", {}, [hero.epithet || "未定"]),
      h("p", {}, [`被動 · ${passive.passiveName}`]),
    ]);
  }));
}

function codexStage(hero) {
  const passive = passiveForHero(hero);
  return h("aside", { class: "codex-mesh" }, [
    h("img", { class: "codex-backdrop", src: codexBackdrop(hero.id), alt: "" }),
    heroSlot(hero, "showcase", `codex-${hero.id}`, "codex-stage-view", { poster: false, yaw: 0.45, orbit: true }),
    h("div", { class: "select-copy detail-overlay" }, [
      h("p", { class: "eyebrow" }, [passive.name]),
      h("h2", {}, [hero.name]),
      h("p", { class: "lede" }, [hero.blurb]),
      h("div", { class: "pentagon" }, [radarChart(hero), gauges(hero)]),
    ]),
  ]);
}

function diceScreen(app) {
  const rows = [
    ["步行", "速度", "步數等於速度數值。走路不擲骰。"],
    ["比拼", ROLL_ATTRIBUTES.combat.label, "一般對戰用力量。技能或卡牌可以改用護體、速度、靈魄或睿智。差額由敗方自行分配。"],
    ["卡牌", "總點", "部分卡牌會擲骰，或直接加減下一次擲骰的總點。開寶箱本身不擲骰。"],
  ];
  return hall(app, "dice-hall", [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["骰仔"]),
      h("h2", {}, ["骰仔設定"]),
      h("p", { class: "lede" }, ["對局用的是銀河樹脂骰，立體六面，不是貼圖平面。"]),
    ]),
    h("div", { class: "dice-preview" }, [
      h("div", { class: "dice-row", style: "--size:120px" }, [dieCube(5, 0, "settled")]),
    ]),
    h("div", { class: "settings-card" }, rows.map(([name, axis, copy]) => h("div", { class: "rule-row" }, [
      h("strong", {}, [name]),
      h("em", {}, [axis]),
      h("p", {}, [copy]),
    ]))),
    h("p", { class: "hint" }, ["沒有手牌上限。路障可以用卡或波塞冬的潮湧清掉。"]),
    backButton(),
  ]);
}

function settingsScreen(app) {
  const settings = app.settings;
  const language = settings.language === "zh-Hant" ? "繁體中文" : "English";
  const seconds = settings.turnSeconds || TURN_SECONDS_DEFAULT;
  return hall(app, "settings-hall", [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["設定"]),
      h("h2", {}, ["系統設定"]),
    ]),
    h("div", { class: "settings-card" }, [
      settingRow(app, "音效", settings.audio ? "開" : "關", "audio"),
      settingRow(app, "語言", language, "language"),
      settingRow(app, "全螢幕", settings.fullscreen ? "開" : "關", "fullscreen"),
      h("div", { class: "setting-row" }, [
        h("span", {}, ["回合秒數"]),
        h("div", { class: "count-row" }, [15, 30, 45, 60].map((value) => h("button", {
          type: "button",
          class: `count${seconds === value ? " is-on" : ""}`,
          "data-action": "turn-seconds",
          "data-seconds": value,
        }, [`${value}`]))),
      ]),
    ]),
    h("p", { class: "hint" }, [
      settings.language === "zh-Hant"
        ? "音效同語言先記在本機。全螢幕會呼叫瀏覽器全螢幕。介面是繁體中文。"
        : "語言偏好已記為 English。這一版介面仍是繁體中文。全螢幕會呼叫瀏覽器全螢幕。",
    ]),
    backButton(),
  ]);
}

function settingRow(app, label, value, key) {
  const pressed = key === "language" ? app.settings.language === "en" : Boolean(app.settings[key]);
  return h("div", { class: "setting-row" }, [
    h("span", {}, [label]),
    h("button", {
      type: "button",
      class: "ctrl",
      "data-action": "setting",
      "data-setting": key,
      "aria-pressed": pressed ? "true" : "false",
    }, [value]),
  ]);
}

function settleScreen(app) {
  const won = playerWon(app);
  const title = app.outcome === "ended" ? "對局結束" : won ? "你贏了" : "你輸了";
  const praise = app.outcome === "ended"
    ? "這局在中途停下。這一局的叛徒已經分好，可以讚一位同行的人。"
    : won
      ? `${shownName(app)}，這局站在勝的一邊。`
      : `${shownName(app)}，這局站在敗的一邊。`;
  return hall(app, "settle-hall", [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["結算"]),
      h("h2", {}, [title]),
      h("p", { class: "lede" }, [praise]),
    ]),
    h("div", { class: "seat-list" }, app.table.seats.map((seat) => h("article", { class: `seat-pick${seat.traitor ? " is-traitor" : ""}` }, [
      heroOf(seat.heroId).figure
        ? h("img", { class: "seat-piece", src: heroOf(seat.heroId).figure, alt: "" })
        : nameCard(heroOf(seat.heroId), "seat-piece"),
      h("span", { class: "seat-copy" }, [
        h("strong", {}, [seat.name]),
        h("em", {}, [seat.traitor ? "叛徒" : "好人"]),
      ]),
      h("button", {
        type: "button",
        class: `ctrl${app.praises[seat.id] ? " is-on" : ""}`,
        "data-action": "praise",
        "data-seat": seat.id,
      }, [app.praises[seat.id] ? "已讚" : "讚"]),
      h("button", { type: "button", class: "ctrl", "data-action": "friend", "data-steam": app.steam?.steamid || null }, ["加好友"]),
    ]))),
    app.friendNote ? h("p", { class: "hint" }, [app.friendNote]) : null,
    h("button", { type: "button", class: "go", "data-action": "restart" }, ["返回主畫面"]),
  ]);
}

function lobby(app) {
  const seats = app.seats.map((seat, index) => {
    const hero = heroOf(seat.heroId);
    return h("div", {
      class: `seat-pick${index === app.selected ? " is-on" : ""}`,
    }, [
      h("button", {
        type: "button",
        class: "seat-main",
        "data-action": "select-seat",
        "data-seat": index,
      }, [
        hero.portrait
          ? h("img", { src: hero.portrait, alt: "" })
          : nameCard(hero),
        h("span", { class: "seat-copy" }, [
          h("strong", {}, [`${index + 1} · ${hero.name}`]),
          h("em", {}, [realmCaption(hero)]),
        ]),
      ]),
      h("button", {
        type: "button",
        class: "ctrl",
        "data-action": "control",
        "data-seat": index,
      }, [seat.control === "human" ? "人手" : "電腦"]),
    ]);
  });

  return h("main", { class: "lobby" }, [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "lede" }, ["固定六席。同一界可以同坐。缺的位子由電腦補上。"]),
    ]),
    h("p", { class: "hint" }, ["固定六席。"]),
    h("div", { class: "seat-list" }, seats),
    h("div", { class: "roster" }, HEROES.map((hero) => {
      const passive = passiveForHero(hero);
      return h("button", {
        type: "button",
        class: `hero-card realm-${hero.realm}${app.seats[app.selected]?.heroId === hero.id ? " is-on" : ""}`,
        "data-action": "pick",
        "data-hero": hero.id,
      }, [
        hero.portrait
          ? h("img", { src: hero.portrait, alt: "" })
          : nameCard(hero),
        h("span", { class: "hero-meta" }, [
          h("i", {}, [realmCaption(hero)]),
          h("strong", {}, [hero.name]),
          h("em", {}, [passive.passiveName]),
          h("small", {}, [passive.hint]),
        ]),
      ]);
    })),
    app.message ? h("p", { class: "hint" }, [app.message]) : null,
    h("button", { type: "button", class: "go", "data-action": "start" }, ["進入海圖"]),
  ]);
}

function table(app) {
  const state = app.table;
  const seat = state.seats[state.active];
  const human = seat?.control === "human";
  const controls = turnControls(state);
  const moves = human ? legalMoves(state, seat) : [];
  const seconds = Math.max(0, Math.ceil((app.clock?.left ?? ((app.settings?.turnSeconds || TURN_SECONDS_DEFAULT) * 1000)) / 1000));
  const view = h("main", { class: "table-screen depth-table" }, [
    h("header", { class: "topbar" }, [
      turnBanner(state, seat, human, seconds),
      h("div", { class: "top-actions" }, [
        h("button", { type: "button", class: "ghost surrender", "data-action": "surrender" }, ["申請投降"]),
        h("button", { type: "button", class: "ghost", "data-action": "menu", "data-screen": "settings" }, ["系統設定"]),
        h("button", { type: "button", class: "ghost", "data-action": "fullscreen" }, ["全螢幕"]),
        h("button", { type: "button", class: "ghost", "data-action": "restart" }, ["返回主畫面"]),
      ]),
    ]),
    h("section", { class: "board glass-board" }, [
      bossBanner(state),
      glassBoard(state, moves, (cell) => {
        const figures = cellStandees(state, cell.realm, cell.x, cell.y);
        return [
          ...figures.mobs.map((mob, index) => mobStack(mob, index)),
          ...figures.foes.map((foe, index) => h("span", { "data-action": "attack-foe", "data-foe": foe.id }, [foeMob(foe, figures.mobs.length + index)])),
          ...figures.npcs.map((npc, index) => npcStandee(npc, figures.mobs.length + figures.foes.length + index)),
          ...figures.heroes.map((seat, index) => heroStandee(
            seat,
            state.seats[state.active]?.id === seat.id,
            figures.mobs.length + figures.foes.length + figures.npcs.length + index,
          )),
        ];
      }),
      boardRoll(state),
    ]),
    h("div", { class: "hint spectate-line" }, [
      h("p", {}, [app.message || hintFor(state, human)]),
      h("ul", { class: "spectate" }, state.log.slice(-4).map((entry) => h("li", {}, [entry.text]))),
    ]),
    h("section", { class: "dock" }, [
      playerSheet(state, app),
      cardStage(state),
      h("div", { class: "act-col" }, turnActColumn(state, controls, seat)),
      cardTray(state),
    ]),
    state.pendingGear ? gearModal(state) : null,
    state.pendingPlace && !state.roll ? placeModal(state) : null,
    state.phase === "story" || state.pendingStory ? storyModal(state) : null,
    state.trial ? trialModal(state) : null,
    state.council ? councilModal(state) : null,
    state.battle ? battleModal(state) : null,
    state.surrender?.open ? surrenderModal(state) : null,
    !state.roll && state.winner ? winModal(state) : null,
  ]);
  consumeMotion(state);
  return view;
}

function consumeMotion(state) {
  for (const cell of state.cells) cell.fresh = false;
  for (const seat of state.seats) seat.travel = null;
}

function turnBanner(state, seat, human, seconds) {
  if (!seat) return null;
  const you = human && !state.winner;
  return h("div", { class: `turn-banner${you ? " is-you" : " is-other"}`, style: `--seat:${seat.color || "#e6c56a"}` }, [
    h("span", { class: "turn-kicker" }, [state.winner ? "對局結束" : `第 ${state.turn} 回合`]),
    h("strong", {}, [you ? `你的回合 · ${seat.name}` : `觀戰 · ${seat.name}`]),
    state.winner ? null : h("b", { class: "turn-clock", "data-clock": "1" }, [String(seconds)]),
  ]);
}

function speedRead(state, seat) {
  if (!seat) return "尚未入局";
  return `${seat.name} · 速度 ${seat.axes?.speed ?? 0} · 剩餘 ${seat.speed} 步`;
}

const WALK_WAY = { n: "往北", e: "往東", s: "往南", w: "往西" };

function walkLabel(state, seat, move, taken) {
  const dir = edgeDir(seat, move);
  const way = WALK_WAY[dir];
  let label = way || "行棋";
  if (move.type === "cross") label = way ? `${way}·穿門` : `穿門·${REALM_META[move.realm]?.name || "門"}`;
  else if (move.type === "breach") label = way ? `${way}·穿障` : "穿障";
  else if (findCell(state, move.realm, move.x, move.y)?.chest) label = `${label}·寶箱`;
  if (taken.has(label)) label = `${label} ${move.x},${move.y}`;
  taken.add(label);
  return label;
}

function walkControls(state, seat, actions) {
  if (!actions.steps.length) {
    return h("div", { class: "walk-row" }, [
      h("button", {
        type: "button",
        class: "ghost",
        "data-action": "step",
        "data-dock": "walk",
        disabled: "disabled",
        title: actions.walkReason,
      }, ["行棋"]),
      actions.walkReason ? h("p", { class: "act-note" }, [actions.walkReason]) : null,
    ]);
  }
  const taken = new Set();
  return h("div", { class: "walk-row", "data-dock": "walk" }, [
    h("p", { class: "act-kicker" }, ["行棋"]),
    ...actions.steps.map((move) => h("button", {
      type: "button",
      class: "ghost",
      "data-action": "step",
      "data-dock": "walk",
      "data-type": move.type,
      "data-realm": move.realm,
      "data-x": move.x,
      "data-y": move.y,
      title: `沿路走一步。剩餘 ${seat?.speed ?? 0} 步。`,
    }, [walkLabel(state, seat, move, taken)])),
  ]);
}

function turnActColumn(state, controls, seat) {
  const actions = playerActions(state);
  const nodes = [];
  if (actions.act) {
    nodes.push(walkControls(state, seat, actions));
    nodes.push(h("button", {
      type: "button",
      class: "go small",
      "data-action": "open-chest",
      "data-dock": "chest",
      disabled: actions.chest ? null : "disabled",
      title: actions.chest
        ? "打開腳下的寶箱，從牌堆抽一張。不消耗步數，也不結束回合。"
        : actions.chestReason,
    }, ["開箱"]));
    if (!actions.chest && actions.chestReason) nodes.push(h("p", { class: "act-note" }, [actions.chestReason]));
  }
  nodes.push(
    h("button", {
      type: "button",
      class: "go small",
      "data-action": "throw-roll",
      disabled: controls.roll ? null : "disabled",
    }, ["擲骰"]),
    h("button", {
      type: "button",
      class: "ghost",
      "data-action": "end",
      disabled: controls.end ? null : "disabled",
    }, ["結束回合"]),
    h("p", { class: "speed" }, [speedRead(state, seat)]),
  );
  return nodes;
}

function turnLabel(state, seat) {
  if (state.winner === "loyal") return "好人達成";
  if (state.winner === "traitor") return "叛徒達成";
  if (state.phase === "story") return "故事";
  return `第 ${state.turn} 回合 · ${seat.name}`;
}

function hintFor(state, human) {
  const seat = state.seats[state.active];
  if (state.winner === "loyal") return "好人達成了這一則故事的目標。";
  if (state.winner === "traitor") return "叛徒達成了這一則故事的目標。";
  if (state.pendingGear) return "抽到的裝備和身上那件衝突。選替換，或棄置。";
  if (state.pendingPlace) return "新板塊未落地。先以 90° 轉好方向，路對路再確認。";
  if (state.phase === "story") return "這則故事要你選一條路。";
  if (!human) return `觀戰${seat?.name || "電腦"}。會看見移動、開箱、擲骰同交戰。`;
  if (state.storyActive) return "故事已經開始。走到與敵人同一塊板塊才能交戰。開寶箱從牌堆抽一張，不會結束回合。";
  if (seatSpeed(state) <= 0) return "步數用完了。可以出牌、開箱，或結束這一回合。";
  return "步數等於速度。專用地圖已經攤開。封印要用技能或詛咒才過得去。";
}

function seatSpeed(state) {
  return state.seats[state.active]?.speed || 0;
}

function localSeat(state) {
  return state.seats.find((seat) => seat.control === "human") || state.seats[state.active];
}

function bossBanner(state) {
  const boss = state?.boss;
  if (!boss) return null;
  if (boss.defeated) {
    return h("div", { class: "boss-banner is-defeated" }, [
      h("strong", {}, [`🏆 神話首領「${boss.name}」已被斬殺`]),
    ]);
  }
  const intent = boss.intent;
  const pct = Math.max(0, Math.min(100, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100)));
  const pips = "◆".repeat(Math.max(0, boss.stagger || 0)) + "◇".repeat(Math.max(0, (boss.maxStagger || 0) - (boss.stagger || 0)));
  const statusClass = boss.stunned ? " is-stunned" : intent?.interruptible ? " is-charge" : "";
  return h("div", { class: `boss-banner${statusClass}`, "data-boss": boss.id }, [
    h("div", { class: "boss-head" }, [
      h("span", { class: "boss-name" }, [`${boss.name} · ${boss.title}`]),
      h("span", { class: "boss-stats" }, [
        `HP ${boss.hp}/${boss.maxHp}`,
        boss.shield ? ` · 🛡 ${boss.shield}` : "",
        ` · 破防 ${pips}`,
        boss.fury ? ` · 怒氣 +${boss.fury}` : "",
      ]),
    ]),
    h("div", { class: "boss-hp-bar" }, [
      h("span", { class: "boss-hp-fill", style: `width:${pct}%` }),
    ]),
    intent ? h("p", { class: "boss-intent" }, [
      h("b", {}, [boss.stunned ? "💫 破防暈眩" : intent.interruptible ? `⚡ 蓄力預告：${intent.label}（可打斷！）` : `⚠ 下輪預告：${intent.label}`]),
      intent.damage > 0 ? ` · 傷害 ${intent.damage}` : "",
      ` — ${intent.detail}`,
    ]) : null,
  ]);
}

function playerSheet(state, app = {}) {
  const seat = localSeat(state);
  const hero = HEROES.find((item) => item.id === seat.heroId) || HEROES[0];
  const passive = passiveForHero(hero);
  const traitor = state.hiddenRoles ? Boolean(seat.traitor) : publicTraitor(state, seat);
  const tagBase = traitor == null
    ? "身份未明"
    : traitor
      ? (state.hiddenRoles ? (seat.revealedTraitor ? "已跳反叛徒" : "潛伏叛徒（僅自己可見）") : "叛徒")
      : "好人";
  const tag = seat.exiled ? `${tagBase} · 放逐中` : tagBase;
  const mine = state.seats[state.active]?.id === seat.id && seat.control === "human";
  const ready = mine && !state.winner && !state.pendingPlace && !state.trial && !state.council && (state.phase === "roll" || state.phase === "act");
  const handCards = (seat.hand || []).map((id) => TABLE_CARDS[id]).filter(Boolean);
  const items = handCards.filter((card) => card.kind === "item");
  const curses = handCards.filter((card) => card.kind === "curse");
  const canReveal = ready && state.hiddenRoles && seat.traitor && !seat.revealedTraitor;
  const councilMoves = ready && state.hiddenRoles
    ? legalMoves(state, seat).filter((move) => move.type === "call-council")
    : [];
  const combatBuffs = [
    seat.shield ? `🛡 護盾 ${seat.shield}` : "",
    seat.reflect ? `↩ 反傷 ${seat.reflect}` : "",
    seat.warCry ? `🔥 戰吼 +${seat.warCry}` : "",
  ].filter(Boolean).join(" · ");
  return h("article", { class: `sheet${seat.defeated ? " is-down" : ""}${mine ? " is-turn" : ""}` }, [
    h("span", { class: "sheet-portrait-wrap" }, [
      heroSlot(hero, "bust", `sheet-${seat.id}`),
    ]),
    h("div", { class: "sheet-id" }, [
      h("p", { class: "eyebrow" }, [RACES[seat.raceId]?.name || ""]),
      h("h2", {}, [hero.name]),
      h("p", {}, [`${hero.epithet || "未定"} · ${realmCaption(hero)}`]),
      h("p", {}, [seat.defeated ? "已倒下" : `剩餘 ${state.seats[state.active]?.id === seat.id ? seat.speed : seat.axes.speed} 步`]),
      combatBuffs ? h("p", { class: "tag buff-tag" }, [combatBuffs]) : null,
      h("p", { class: traitor ? "tag bad" : "tag" }, [tag]),
    ]),
    h("div", { class: "sheet-pent" }, [
      radarChart({ ...hero, axes: seat.axes || hero.axes }, true),
      h("ul", { class: "axis-read" }, STAT_AXES.map((axis) => h("li", {}, [
        h("span", {}, [axis.label]),
        h("b", {}, [String(seat.axes?.[axis.key] ?? hero.axes[axis.key] ?? 0)]),
      ]))),
    ]),
    h("div", { class: "sheet-slots" }, [
      gearList("道具", items, "尚未取得道具", false),
      gearList("手牌", (seat.hand || []).map((id) => TABLE_CARDS[id]).filter(Boolean), "手牌是空的", false),
      h("div", { class: "passive-block sheet-passive" }, [
        h("p", { class: "eyebrow" }, ["被動技能"]),
        h("strong", {}, [passive.passiveName]),
        h("p", {}, [passive.hint]),
      ]),
    ]),
    h("div", { class: "sheet-actions" }, [
      h("button", {
        type: "button",
        class: "go small",
        "data-action": "invoke-item",
        disabled: !(ready && items.length),
        title: items.length ? "打出手上的道具或戰技。" : "手牌沒有道具",
      }, ["打出道具"]),
      h("button", {
        type: "button",
        class: "ghost",
        "data-action": "invoke-curse",
        disabled: !(ready && curses.length),
        title: curses.length ? "打出手上的詛咒。" : "手牌沒有詛咒",
      }, ["打出詛咒"]),
      canReveal ? h("button", {
        type: "button",
        class: "go small",
        "data-action": "reveal-traitor",
      }, ["撕破偽裝（跳反）"]) : null,
      councilMoves.length ? h("button", {
        type: "button",
        class: `ghost tiny${app.councilPickerOpen ? " is-on" : ""}`,
        "data-action": "council-picker",
      }, [app.councilPickerOpen ? "收起公審" : "神庭公審"]) : null,
      councilMoves.length && app.councilPickerOpen ? h("div", { class: "council-picker" }, councilMoves.map((move) => {
        const suspect = state.seats.find((item) => item.id === move.targetId);
        return h("button", {
          type: "button",
          class: "ghost tiny",
          "data-action": "call-council",
          "data-seat": move.targetId,
        }, [`指控 ${suspect?.name || move.targetId}`]);
      })) : null,
      ...strikeButtons(state, seat),
      ...skillButtons(state, seat),
    ]),
  ]);
}

function gearList(label, cards, empty, curse) {
  return h("div", { class: "slot" }, [
    h("strong", {}, [label]),
    cards.length
      ? h("ul", {}, cards.map((card) => h("li", { class: curse ? "chip curse" : "chip" }, [card.name])))
      : h("p", { class: "empty-slot" }, [empty]),
  ]);
}

function skillButtons(state, seat) {
  const actor = state.seats[state.active];
  if (!actor || actor.control !== "human" || actor.id !== seat.id) return [];
  if (state.winner || state.phase !== "act" || state.pendingHarm || state.pendingPlace) return [];
  return legalMoves(state, actor).flatMap((move) => {
    if (move.type !== "tide" && move.type !== "gorgon" && !SKILL_MOVES.has(move.type)) return [];
    const label = move.type === "tide"
      ? "潮湧"
      : move.type === "gorgon"
        ? `戈耳工 ${state.seats.find((item) => item.id === move.targetId)?.name || ""}`.trim()
        : skillLabel(move, state);
    return [h("button", {
      type: "button",
      class: "ghost tiny",
      "data-action": "skill",
      "data-type": move.type,
      "data-seat": move.targetId || null,
      "data-realm": move.realm || null,
      "data-x": move.x ?? null,
      "data-y": move.y ?? null,
    }, [label])];
  });
}

function strikeButtons(state, seat) {
  if (!state.storyActive || state.phase !== "act" || state.pendingHarm) return [];
  const actor = state.seats[state.active];
  if (!actor || actor.control !== "human" || actor.id !== seat.id) return [];
  return legalMoves(state, actor).flatMap((move) => {
    if (move.type === "attack-boss" && state.boss && !state.boss.defeated) {
      return [h("button", {
        type: "button",
        class: "go small",
        "data-action": "attack-boss",
        "data-boss": state.boss.id,
      }, [`⚔ 強攻 ${state.boss.name}`])];
    }
    if (move.type === "attack") {
      const other = state.seats.find((item) => item.id === move.targetId);
      if (!other) return [];
      return [h("button", {
        type: "button",
        class: "ghost tiny",
        "data-action": "attack",
        "data-seat": other.id,
      }, [`攻擊 ${other.name}`])];
    }
    if (move.type === "attack-foe") {
      const foe = state.foes?.find((item) => item.id === move.foeId);
      if (!foe) return [];
      return [h("button", {
        type: "button",
        class: "ghost tiny",
        "data-action": "attack-foe",
        "data-foe": foe.id,
      }, [`攻擊 ${foe.name}`])];
    }
    if (move.type === "demon-attack") {
      const foe = state.foes?.find((item) => item.id === move.demonId);
      const other = state.seats.find((item) => item.id === move.targetId);
      if (!foe || !other) return [];
      return [h("button", {
        type: "button",
        class: "ghost tiny",
        "data-action": "demon-attack",
        "data-demon": foe.id,
        "data-seat": other.id,
      }, [`${foe.name}攻擊 ${other.name}`])];
    }
    if (move.type === "demon-move") {
      const foe = state.foes?.find((item) => item.id === move.demonId);
      if (!foe) return [];
      return [h("button", {
        type: "button",
        class: "ghost tiny",
        "data-action": "demon-move",
        "data-demon": foe.id,
        "data-realm": move.realm,
        "data-x": move.x,
        "data-y": move.y,
      }, [`${foe.name}走到鄰格`])];
    }
    return [];
  });
}

function cardStage(state) {
  const card = (state.inspect && TABLE_CARDS[state.inspect]) || (state.lastCard ? TABLE_CARDS[state.lastCard] : null);
  if (!card) {
    return h("article", { class: "stage empty" }, [
      h("p", {}, ["留意棋盤上的⚠預告危險格！可用護盾硬扛、走位閃避，或以【破防／反制】牌打斷首領蓄力大招。"]),
      h("p", {}, ["每回合自動補牌，開寶箱再額外抽牌。"]),
    ]);
  }
  return h("article", { class: `stage kind-${card.kind}` }, [
    h("img", { src: card.art, alt: "" }),
    h("div", {}, [
      h("p", { class: "kicker" }, [`${card.tag ? `${card.tag} · ` : ""}${card.typeLabel}${state.lastRoll ? ` · 擲出 ${state.lastRoll}` : ""}`]),
      h("h2", {}, [card.name]),
      h("p", {}, [card.text]),
    ]),
  ]);
}

function storyCopy(story) {
  if (!story) return "";
  if (story.flavor && story.text) return `${story.flavor}\n${story.text}`;
  return story.flavor || story.text || "";
}

function storyModal(state) {
  const story = STORIES[state.pendingStory];
  if (!story) return null;
  return h("div", { class: "overlay" }, [
    h("article", { class: "story" }, [
      h("img", { class: "banner", src: "./assets/ui/story-omen.jpg", alt: "" }),
      h("p", { class: "eyebrow" }, [story.kicker || story.myth]),
      h("h2", {}, [story.title]),
      h("p", { class: "story-text" }, [storyCopy(story)]),
      h("div", { class: "choices" }, story.choices.map((choice) => h("button", {
        type: "button",
        class: "choice",
        "data-action": "story",
        "data-choice": choice.id,
      }, [
        h("strong", {}, [choice.label]),
        h("span", {}, [choice.detail]),
      ]))),
    ]),
  ]);
}

function cardTray(state) {
  const seat = state.seats[state.active];
  if (!seat) return null;
  const shown = (seat.hand || []).map((id) => TABLE_CARDS[id]).filter(Boolean);
  const mine = seat.control === "human" && !state.winner;
  const masked = Boolean(state.hiddenRoles && !state.winner && !mine);
  const ownedDraw = state.lastCardSeatId === seat.id ? state.lastCard : null;
  return h("div", { class: "card-tray" }, [
    h("p", { class: "tray-label" }, [`${seat.name}的牌 · ${shown.length}`]),
    masked
      ? h("p", { class: "empty-slot" }, [shown.length ? `暗牌 ${shown.length} 張（僅本人可見）。` : "手牌是空的。"])
      : shown.length
        ? h("div", { class: "tray-row" }, shown.map((card) => h("figure", { class: `tray-card kind-${card.kind}`, title: card.text }, [
          h("img", { src: card.art, alt: "" }),
          card.tag ? h("span", { class: "card-tag" }, [card.tag]) : null,
          h("figcaption", {}, [ownedDraw === card.id ? `剛抽出 · ${card.name}` : `${card.typeLabel} · ${card.name}`]),
          mine ? h("button", { type: "button", class: "ghost tiny", "data-action": "play-card", "data-card": card.id }, ["打出"]) : null,
        ])))
        : h("p", { class: "empty-slot" }, ["手牌是空的。開寶箱會抽一張。"]),
  ]);
}

function trialModal(state) {
  const trial = state.trial;
  if (!trial) return null;
  const human = localSeat(state);
  const participating = Boolean(human && trial.participants.includes(human.id));
  const submitted = Boolean(human && Object.prototype.hasOwnProperty.call(trial.submissions || {}, human.id));
  const cards = (human?.hand || []).map((id) => TABLE_CARDS[id]).filter(Boolean);

  if (trial.status === "resolved") {
    const revealed = (trial.revealedCards || []).map((id) => TABLE_CARDS[id]).filter(Boolean);
    return h("div", { class: "overlay" }, [
      h("article", { class: "story trial-view" }, [
        h("p", { class: "eyebrow" }, ["暗牌試煉結果"]),
        h("h2", {}, [trial.passed ? `試煉通過（${trial.total} / ${trial.target}）` : `試煉失敗（${trial.total} / ${trial.target}）`]),
        h("p", { class: "story-text" }, [trial.summary]),
        h("p", { class: "hint" }, ["以下為洗勻後的匿名翻牌池（含 1 張命運盲牌）："]),
        h("div", { class: "tray-row" }, revealed.map((card) => {
          const power = cardTrialPower(card.id);
          return h("figure", { class: `tray-card kind-${card.kind}` }, [
            h("img", { src: card.art, alt: "" }),
            h("figcaption", {}, [`${card.name}（${power > 0 ? `+${power}` : power}）`]),
          ]);
        })),
        h("button", { type: "button", class: "go", "data-action": "trial-dismiss" }, ["繼續"]),
      ]),
    ]);
  }

  return h("div", { class: "overlay" }, [
    h("article", { class: "story trial-view" }, [
      h("p", { class: "eyebrow" }, [`神諭試煉 · 目標 ${trial.target} 分`]),
      h("h2", {}, [trial.title]),
      h("p", { class: "story-text" }, [trial.prompt]),
      participating && !submitted
        ? h("div", { class: "choices" }, [
          ...cards.map((card) => {
            const power = cardTrialPower(card.id);
            return h("button", {
              type: "button",
              class: "choice",
              "data-action": "trial-submit",
              "data-card": card.id,
            }, [
              h("strong", {}, [`暗投 ${card.name}（${power > 0 ? `+${power}` : power}）`]),
              h("span", {}, [power >= 0 ? "正向支援牌，提升試煉總分。" : "破壞詛咒牌，暗中拉低試煉總分。"]),
            ]);
          }),
          h("button", {
            type: "button",
            class: "choice",
            "data-action": "trial-submit",
            "data-card": "",
          }, [
            h("strong", {}, ["保留不投牌（0 分）"]),
            h("span", {}, ["不消耗手牌，只看其他人與命運盲牌。"]),
          ]),
        ])
        : h("p", { class: "hint" }, [submitted ? "已完成暗投，等待其他席位提交…" : "本席不參與本次試煉，等待結算…"]),
    ]),
  ]);
}

function councilModal(state) {
  const council = state.council;
  if (!council) return null;
  const accuser = state.seats.find((seat) => seat.id === council.accuserId);
  const target = state.seats.find((seat) => seat.id === council.targetId);
  const human = localSeat(state);
  const canVote = Boolean(
    council.status === "voting"
    && human
    && council.voters.includes(human.id)
    && !council.votes[human.id],
  );
  return h("div", { class: "overlay" }, [
    h("article", { class: "story council-view" }, [
      h("p", { class: "eyebrow" }, ["神庭公審"]),
      h("h2", {}, [`${accuser?.name || "旅人"}指控 ${target?.name || "嫌疑人"}`]),
      h("p", { class: "story-text" }, [council.status === "resolved"
        ? (council.passed
          ? `公審通過（贊成 ${council.yes}／需要 ${council.need}）。${target?.name || ""}已被放逐，步數減半且無法完成劇本勝利行動。`
          : `公審未通過（贊成 ${council.yes}／需要 ${council.need}）。${target?.name || ""}暫獲清白。`)
        : `是否將 ${target?.name || ""} 打入放逐？（需要 ${council.need} 票贊成）`]),
      canVote ? h("div", { class: "spin-row" }, [
        h("button", { type: "button", class: "go", "data-action": "council-vote", "data-choice": "yes" }, ["贊成放逐"]),
        h("button", { type: "button", class: "ghost", "data-action": "council-vote", "data-choice": "no" }, ["反對"]),
      ]) : null,
      council.status === "resolved"
        ? h("button", { type: "button", class: "go", "data-action": "council-dismiss" }, ["繼續"])
        : (!canVote ? h("p", { class: "hint" }, ["等待其他席位表決…"]) : null),
    ]),
  ]);
}

function gearModal(state) {
  const pending = state.pendingGear;
  const card = TABLE_CARDS[pending?.cardId];
  const seat = state.seats.find((item) => item.id === pending?.seatId);
  const current = TABLE_CARDS[seat?.gear?.[pending?.slot]];
  if (!card) return null;
  const slotName = pending.slot === "armor" ? "防具" : "武器";
  return h("div", { class: "overlay" }, [
    h("article", { class: "story gear-choice" }, [
      h("p", { class: "eyebrow" }, [`${slotName}已滿`]),
      h("h2", {}, ["替換或棄置"]),
      h("p", { class: "story-text" }, [`${seat?.name || "你"}抽到「${card.name}」。身上的${slotName}是「${current?.name || "空"}」。同一欄只能留一件。`]),
      h("div", { class: "tray-row" }, [
        current ? h("figure", { class: "tray-card" }, [
          h("img", { src: current.art, alt: "" }),
          h("figcaption", {}, [`身上 · ${current.name}`]),
        ]) : null,
        h("figure", { class: "tray-card kind-item" }, [
          h("img", { src: card.art, alt: "" }),
          h("figcaption", {}, [`新抽 · ${card.name}`]),
        ]),
      ]),
      h("div", { class: "spin-row" }, [
        h("button", { type: "button", class: "go", "data-action": "gear-replace" }, ["替換"]),
        h("button", { type: "button", class: "ghost", "data-action": "gear-discard" }, ["棄置"]),
      ]),
    ]),
  ]);
}

function battleModal(state) {
  const battle = state.battle;
  if (!battle) return null;
  const attacker = state.seats.find((seat) => seat.id === battle.attackerId);
  const defender = state.seats.find((seat) => seat.id === battle.defenderId);
  const faces = battle.faces || [];
  const preview = faces.slice(0, 4);
  const human = state.seats[state.active]?.control === "human";
  return h("div", { class: "overlay" }, [
    h("article", { class: "story battle-view" }, [
      h("p", { class: "eyebrow" }, ["交戰"]),
      h("h2", {}, [battle.margin > 0 ? `${battle.axisLabel || "力量"}分出勝負` : "比拼沒有差額"]),
      h("div", { class: "battle-pair" }, [
        battleFigure(attacker, battle.attackerName, "攻"),
        h("div", { class: "battle-dice" }, [
          h("div", { class: "dice-row", style: "--size:58px" }, preview.map((face, index) => dieCube(face, index, "settled"))),
          faces.length > preview.length ? h("p", { class: "toss-label" }, [`共 ${faces.length} 顆`]) : null,
          wingBadge(battle.total),
          h("p", { class: "toss-effect" }, [`${battle.axisLabel || "力量"} ${battle.attackerTotal ?? battle.total} 對 ${battle.defenderTotal ?? battle.oppose}`]),
          state.pendingHarm ? h("div", { class: "spin-row" }, STAT_AXES.map((axis) => h("button", {
            type: "button",
            class: "ghost",
            "data-action": "assign",
            "data-axis": axis.key,
          }, [`扣${axis.label}`]))) : null,
        ]),
        battleFigure(defender, battle.defenderName, "守"),
      ]),
      human ? h("button", { type: "button", class: "go", "data-action": "dismiss-battle" }, ["繼續"]) : h("p", { class: "hint" }, ["觀戰這一擊。"]),
    ]),
  ]);
}

function battleFigure(seat, name, role) {
  const hero = seat ? heroOf(seat.heroId) : null;
  return h("figure", { class: "battle-figure" }, [
    hero ? heroSlot(hero, "board", `battle-${seat.id}-${role}`, "battle-stage") : null,
    h("figcaption", {}, [`${role} · ${name || seat?.name || ""}`]),
  ]);
}

function surrenderModal(state) {
  const vote = state.surrender;
  if (!vote?.open) return null;
  return h("div", { class: "overlay" }, [
    h("article", { class: "story surrender-view" }, [
      h("p", { class: "eyebrow" }, ["投降"]),
      h("h2", {}, [vote.passed ? "過半數同意" : "未過半數"]),
      h("p", { class: "story-text" }, [vote.passed
        ? `贊成 ${vote.yes}／需要 ${vote.need}。這一局到此結束。`
        : `贊成 ${vote.yes}／需要 ${vote.need}。投降不成立，對局繼續。`]),
      h("ul", { class: "vote-list" }, state.seats.map((seat) => h("li", {}, [
        h("strong", {}, [seat.name]),
        h("em", {}, [vote.votes[seat.id] ? "贊成" : "反對"]),
      ]))),
      h("button", {
        type: "button",
        class: "go",
        "data-action": "surrender-close",
      }, [vote.passed ? "結束並結算" : "繼續對局"]),
    ]),
  ]);
}

function boardRoll(state) {
  const seat = state.seats[state.active];
  const roll = state.roll;
  if (!roll || seat?.control !== "human") return null;
  if (roll.status === "armed") {
    const dice = roll.dice || attributeDiceCount(seat, "wisdom");
    return h("div", { class: "board-roll is-armed" }, [
      h("p", { class: "roll-chip" }, [`${roll.title || "睿智"} ${dice} 顆`]),
      h("button", {
        type: "button",
        class: "roll-fab",
        "data-action": "throw-roll",
        disabled: turnControls(state).roll ? null : "disabled",
      }, ["擲骰"]),
    ]);
  }
  if (state.pendingPlace && roll.status !== "rolling" && roll.status !== "settled") return null;
  const status = roll.status || "settled";
  const faces = roll.faces || [];
  const count = Math.max(faces.length, 1);
  const size = count >= 6 ? 62 : count >= 3 ? 78 : 120;
  const total = roll.total ?? faces.reduce((sum, face) => sum + face, 0);
  const label = roll.title === "速度" ? "速度總點" : roll.name;
  return h("div", { class: `board-roll is-${status}` }, [
    h("div", { class: "toss" }, [
      status === "rolling" ? h("span", { class: "motes" }, [0, 1, 2, 3, 4, 5].map((i) => h("i", { style: `--i:${i}` }))) : null,
      status === "settled" ? wingBadge(total) : null,
      h("div", { class: "dice-row", style: `--size:${size}px` }, faces.map((face, index) => dieCube(face, index, status))),
      status === "settled" ? h("p", { class: "toss-label" }, [label]) : null,
      status === "settled" ? h("p", { class: "toss-effect" }, [roll.effect]) : null,
    ]),
    h("p", { class: "roll-chip" }, [label]),
    status === "settled"
      ? h("button", { type: "button", class: "roll-fab", "data-action": "dismiss-roll" }, ["繼續"])
      : h("button", {
        type: "button",
        class: "roll-fab",
        "data-action": "throw-roll",
        disabled: "disabled",
      }, ["擲骰"]),
  ]);
}

function wingBadge(value) {
  return h("div", { class: "wing-badge" }, [
    svgEl("svg", { class: "wings", viewBox: "0 0 220 78" }, [
      svgEl("path", {
        d: "M108 40c-18-4-48-2-78 16 22-2 40 2 52 12-16-22-8-36 26-28z",
        fill: "url(#wing-gold)",
      }),
      svgEl("path", {
        d: "M112 40c18-4 48-2 78 16-22-2-40 2-52 12 16-22 8-36-26-28z",
        fill: "url(#wing-gold)",
      }),
      svgEl("defs", {}, [
        svgEl("linearGradient", { id: "wing-gold", x1: "0", y1: "0", x2: "1", y2: "1" }, [
          svgEl("stop", { offset: "0", "stop-color": "#fff6c9" }),
          svgEl("stop", { offset: "0.45", "stop-color": "#e6b23c" }),
          svgEl("stop", { offset: "1", "stop-color": "#a56b12" }),
        ]),
      ]),
    ]),
    h("strong", {}, [String(value)]),
  ]);
}

const DIE_LAND = {
  1: ["0deg", "0deg"],
  2: ["0deg", "-90deg"],
  3: ["-90deg", "0deg"],
  4: ["90deg", "0deg"],
  5: ["0deg", "90deg"],
  6: ["0deg", "180deg"],
};

function dieCube(face, index, status) {
  const [landX, landY] = DIE_LAND[face] || DIE_LAND[1];
  const mode = status === "rolling" ? "is-rolling" : status === "settled" ? "is-settled" : "is-idle";
  return h("span", { class: "die-scene" }, [
    h("span", { class: "die-shadow" }),
    h("span", {
      class: `die3d ${mode}`,
      style: `--d:${index};--land-x:${landX};--land-y:${landY}`,
    }, [
      ...[1, 2, 3, 4, 5, 6].map((value) => h("b", { class: `face f${value}` }, [
        h("i", { class: "lip lip-t" }),
        h("i", { class: "lip lip-r" }),
        h("i", { class: "lip lip-b" }),
        h("i", { class: "lip lip-l" }),
        h("span", { class: `pips pips-${value}` }, Array.from({ length: value }, () => h("i"))),
      ])),
      ...dieCorners(),
    ]),
  ]);
}

function dieCorners() {
  const along = "var(--size) / 2 - 1px";
  return [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => h("b", {
    class: "corner",
    style: `transform:translate3d(calc(${x} * (${along})), calc(${y} * (${along})), calc(${z} * (${along})))`,
  }))));
}

function placeModal(state) {
  const pending = state.pendingPlace;
  const tile = pending.tile;
  const shape = SHAPES[tile.shape];
  const connects = placementConnects(state);
  return h("div", { class: "overlay is-dock" }, [
    h("article", { class: "story placer" }, [
      h("p", { class: "eyebrow" }, ["放置方向"]),
      h("h2", {}, [shape?.name || "板塊"]),
      h("p", { class: "story-text" }, [tile.role === "gate"
        ? "翻到一道門。每次轉 90°，路對住你嚟嗰一邊先確認。"
        : "每次轉 90°。路對住你嚟嗰一邊，先確認落地。遊戲不會幫你轉。"]),
      h("p", { class: "spin-read" }, [`${pending.rotation}° · ${shape?.name || ""}`]),
      h("div", { class: "spin-row" }, [
        h("button", { type: "button", class: "choice", "data-action": "rotate", "data-turns": -1 }, ["左轉 90°"]),
        h("button", { type: "button", class: "choice", "data-action": "rotate", "data-turns": 1 }, ["右轉 90°"]),
      ]),
      h("p", { class: connects ? "fit ok" : "fit bad" }, [connects ? "呢個方向接得上。" : "呢個方向入口冇路。"]),
      h("div", { class: "spin-row" }, [
        h("button", { type: "button", class: "go", "data-action": "confirm" }, ["確認落地"]),
        h("button", { type: "button", class: "ghost", "data-action": "cancel-place" }, ["取消"]),
      ]),
    ]),
  ]);
}

function winModal(state) {
  const loyal = state.winner === "loyal";
  return h("div", { class: "overlay" }, [
    h("article", { class: "story win" }, [
      h("p", { class: "eyebrow" }, [loyal ? "好人" : "叛徒"]),
      h("h2", {}, [STORIES[state.storyId]?.title || "故事結束"]),
      h("p", { class: "story-text" }, [state.log.at(-1)?.text || (loyal ? "好人達成了這一則的目標。" : "叛徒達成了這一則的目標。")]),
      h("button", { type: "button", class: "go", "data-action": "restart" }, ["再組一桌"]),
    ]),
  ]);
}
