import { heroesForRace, playerWon } from "./flow.js";
import { HEROES, passiveForHero } from "./heroes.js";
import { STORIES } from "./stories.js";
import { SHAPES, pathArt } from "./paths.js";
import { RACE_LIST } from "./races.js";
import { symbolSrc } from "./symbols.js";
import {
  OMEN_THRESHOLD,
  REALM_META,
  TABLE_CARDS,
  exploreSlots,
  findCell,
  legalMoves,
  placementConnects,
  publicTraitor,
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

export function render(app) {
  const root = appRoot();
  if (!root) return;
  const screen = {
    start: startScreen,
    select: selectScreen,
    match: matchScreen,
    play: table,
    settle: settleScreen,
    profile: profileScreen,
    codex: codexScreen,
    settings: settingsScreen,
  }[app.screen] || startScreen;
  root.replaceChildren(screen(app));
}

function steamChip(steam) {
  if (!steam) return null;
  return h("div", { class: "steam-chip" }, [
    steam.avatar
      ? h("img", { src: steam.avatar, alt: "" })
      : h("span", { class: "avatar" }, [steam.name.slice(0, 1)]),
    h("span", {}, [
      h("strong", {}, [steam.name]),
      h("small", {}, [steam.source === "steam" ? "Steam" : "本機 Steam 登入"]),
    ]),
  ]);
}

function menuBar(app) {
  const link = (screen, label) => h("button", {
    type: "button",
    class: `nav-link${app.screen === screen ? " is-on" : ""}`,
    "data-action": "menu",
    "data-screen": screen,
  }, [label]);
  return h("nav", { class: "menu-bar", "aria-label": "選單" }, [
    link("profile", "玩家"),
    link("codex", "人物圖鑑"),
    link("settings", "系統設定"),
  ]);
}

function startScreen(app) {
  return h("main", { class: "lobby start-screen" }, [
    menuBar(app),
    h("section", { class: "start-card" }, [
      h("p", { class: "eyebrow" }, ["Kinboard"]),
      h("h1", {}, ["神裔棋盤"]),
      h("p", { class: "lede" }, ["先登入，再開始遊戲。"]),
      steamChip(app.steam),
      app.steam
        ? h("button", { type: "button", class: "go", "data-action": "begin-select" }, ["開始遊戲"])
        : h("button", { type: "button", class: "steam-login", "data-action": "steam-login" }, ["以 Steam 登入"]),
      app.message ? h("p", { class: "hint" }, [app.message]) : null,
    ]),
  ]);
}

function selectScreen(app) {
  const roster = app.raceId ? heroesForRace(app.raceId) : [];
  const picked = app.heroId ? heroOf(app.heroId) : null;
  const ready = Boolean(app.raceId && picked && picked.raceId === app.raceId);
  return h("main", { class: "lobby select-screen" }, [
    menuBar(app),
    steamChip(app.steam),
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["選擇血脈"]),
      h("h1", {}, ["先選血脈，再選人"]),
      h("p", { class: "lede" }, ["選定人物後先看能力，再按確定先去對局。"]),
    ]),
    h("div", { class: "race-row" }, RACE_LIST.map((race) => h("button", {
      type: "button",
      class: `race-card${app.raceId === race.id ? " is-on" : ""}`,
      "data-action": "race",
      "data-race": race.id,
    }, [
      h("strong", {}, [race.name]),
      h("em", {}, [race.passiveName]),
    ]))),
    h("div", { class: "roster" }, roster.map((hero) => h("button", {
      type: "button",
      class: `hero-pick${app.heroId === hero.id ? " is-on" : ""}`,
      "data-action": "hero",
      "data-hero": hero.id,
    }, [
      h("img", { src: hero.portrait, alt: "" }),
      h("strong", {}, [hero.name]),
    ]))),
    roster.length === 0 ? h("p", { class: "hint" }, ["先選血脈，人物先會出現。"]) : null,
    ready ? heroDossier(picked) : h("article", { class: "dossier is-empty" }, [
      h("p", {}, ["選定人物後，這裡顯示生命、攻擊、護甲、技能同被動。"]),
    ]),
    app.message ? h("p", { class: "hint" }, [app.message]) : null,
    h("button", {
      type: "button",
      class: "go",
      "data-action": "confirm-hero",
      disabled: ready ? null : "disabled",
    }, ["確定"]),
  ]);
}

function heroDossier(hero) {
  const passive = passiveForHero(hero);
  return h("article", { class: "dossier" }, [
    h("img", { src: hero.portrait, alt: "" }),
    h("div", { class: "dossier-copy" }, [
      h("p", { class: "eyebrow" }, [`${passive.name} · ${REALM_META[hero.realm].name}`]),
      h("h2", {}, [hero.name]),
      h("p", { class: "blurb" }, [hero.blurb]),
      h("ul", { class: "stat-row" }, [
        statCell("生命", hero.stats.hp),
        statCell("攻擊", hero.stats.atk),
        statCell("護甲", hero.stats.guard),
      ]),
      h("p", { class: "ability" }, [
        h("strong", {}, [`技能 · ${hero.skillName}`]),
        hero.skill,
      ]),
      h("p", { class: "ability" }, [
        h("strong", {}, [`被動 · ${passive.passiveName}`]),
        passive.hint,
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

function matchScreen(app) {
  return h("main", { class: "lobby match-screen" }, [
    menuBar(app),
    steamChip(app.steam),
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["對局"]),
      h("h1", {}, ["單人亦經對局房"]),
      h("p", { class: "lede" }, ["空位由電腦補上。邀請好友會走 Steam；未開用戶端時只會說明。"]),
    ]),
    h("div", { class: "count-row" }, [4, 5, 6].map((count) => h("button", {
      type: "button",
      class: `count${app.count === count ? " is-on" : ""}`,
      "data-action": "count",
      "data-count": count,
    }, [`${count} 人`]))),
    h("div", { class: "seat-list" }, app.seats.map((seat, index) => {
      const hero = heroOf(seat.heroId);
      return h("article", { class: "seat-pick" }, [
        h("img", { src: hero.portrait, alt: "" }),
        h("span", { class: "seat-copy" }, [
          h("strong", {}, [seat.control === "human" ? app.steam.name : hero.name]),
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
  const hero = app.heroId ? heroOf(app.heroId) : null;
  const praises = Object.values(app.praises).filter(Boolean).length;
  const steam = app.steam;
  return h("main", { class: "lobby menu-screen" }, [
    menuBar(app),
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["Profile"]),
      h("h1", {}, ["玩家"]),
    ]),
    h("article", { class: "profile-card" }, [
      steam?.avatar
        ? h("img", { class: "avatar-lg", src: steam.avatar, alt: "" })
        : h("span", { class: "avatar-lg" }, [steam ? steam.name.slice(0, 1) : "?"]),
      h("div", {}, [
        h("h2", {}, [steam ? steam.name : "尚未登入"]),
        h("p", {}, [steam ? (steam.source === "steam" ? "Steam 帳號" : "本機登入（未偵測到 Steam 用戶端）") : "請先在開始畫面以 Steam 登入。"]),
        h("ul", { class: "stat-row" }, [
          statCell("出航", app.voyages || 0),
          statCell("勝場", app.wins || 0),
          statCell("已讚", praises),
        ]),
        h("p", {}, [hero ? `目前人物：${hero.name}（${passiveForHero(hero).name}）` : "尚未選定人物。"]),
      ]),
    ]),
    h("button", { type: "button", class: "ghost", "data-action": "menu-back" }, ["返回"]),
  ]);
}

function codexScreen(app) {
  return h("main", { class: "lobby menu-screen" }, [
    menuBar(app),
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["圖鑑"]),
      h("h1", {}, ["人物角色圖鑑"]),
      h("p", { class: "lede" }, ["只供翻閱。要出戰，回到選人畫面按確定。"]),
    ]),
    ...RACE_LIST.map((race) => h("section", { class: "codex-race" }, [
      h("h2", {}, [`${race.name} · ${race.passiveName}`]),
      h("p", {}, [race.hint]),
      h("div", { class: "codex-row" }, heroesForRace(race.id).map((hero) => h("article", { class: "codex-card" }, [
        h("img", { src: hero.portrait, alt: hero.name }),
        h("strong", {}, [hero.name]),
        h("em", {}, [hero.epithet]),
        h("p", {}, [hero.blurb]),
      ]))),
    ])),
    h("button", { type: "button", class: "ghost", "data-action": "menu-back" }, ["返回"]),
  ]);
}

function settingsScreen(app) {
  const settings = app.settings;
  const language = settings.language === "zh-Hant" ? "繁體中文" : "English";
  return h("main", { class: "lobby menu-screen" }, [
    menuBar(app),
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["設定"]),
      h("h1", {}, ["系統設定"]),
    ]),
    h("div", { class: "settings-card" }, [
      settingRow(app, "音效", settings.audio ? "開" : "關", "audio"),
      settingRow(app, "語言", language, "language"),
      settingRow(app, "全螢幕", settings.fullscreen ? "開" : "關", "fullscreen"),
    ]),
    h("p", { class: "hint" }, [
      settings.language === "zh-Hant"
        ? "音效同語言先記在本機。全螢幕會呼叫瀏覽器全螢幕。介面是繁體中文。"
        : "語言偏好已記為 English。這一版介面仍是繁體中文。全螢幕會呼叫瀏覽器全螢幕。",
    ]),
    h("button", { type: "button", class: "ghost", "data-action": "menu-back" }, ["返回"]),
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
    ? "這局在中途停下。叛徒已經揭開，可以讚一位同行的人。"
    : won
      ? `${app.steam.name}，這局站在勝的一邊。`
      : `${app.steam.name}，這局站在敗的一邊。`;
  return h("main", { class: "lobby" }, [
    menuBar(app),
    steamChip(app.steam),
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["結算"]),
      h("h1", {}, [title]),
      h("p", { class: "lede" }, [praise]),
    ]),
    h("div", { class: "seat-list" }, app.table.seats.map((seat) => h("article", { class: `seat-pick${seat.traitor ? " is-traitor" : ""}` }, [
      h("img", { class: "pawn", src: seat.pawn, alt: "" }),
      h("span", { class: "seat-copy" }, [
        h("strong", {}, [seat.name]),
        h("em", {}, [seat.traitor ? "叛徒" : "忠魂"]),
      ]),
      h("button", {
        type: "button",
        class: `ctrl${app.praises[seat.id] ? " is-on" : ""}`,
        "data-action": "praise",
        "data-seat": seat.id,
      }, [app.praises[seat.id] ? "已讚" : "讚"]),
      h("button", { type: "button", class: "ctrl", "data-action": "friend", "data-steam": app.steam.steamid }, ["加好友"]),
    ]))),
    app.friendNote ? h("p", { class: "hint" }, [app.friendNote]) : null,
    h("button", { type: "button", class: "go", "data-action": "restart" }, ["返回碼頭"]),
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
        h("img", { src: hero.portrait, alt: "" }),
        h("span", { class: "seat-copy" }, [
          h("strong", {}, [`${index + 1} · ${hero.name}`]),
          h("em", {}, [REALM_META[hero.realm].name]),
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
      h("p", { class: "eyebrow" }, ["Kinboard"]),
      h("h1", {}, ["神裔棋盤"]),
      h("p", { class: "lede" }, ["四至六人。同一界可以同坐。缺的位子由電腦補上。故事不會在碼頭決定。"]),
    ]),
    h("div", { class: "count-row" }, [4, 5, 6].map((count) => h("button", {
      type: "button",
      class: `count${app.count === count ? " is-on" : ""}`,
      "data-action": "count",
      "data-count": count,
    }, [`${count} 人`]))),
    h("div", { class: "seat-list" }, seats),
    h("div", { class: "roster" }, HEROES.map((hero) => {
      const passive = passiveForHero(hero);
      return h("button", {
        type: "button",
        class: `hero-card realm-${hero.realm}${app.seats[app.selected]?.heroId === hero.id ? " is-on" : ""}`,
        "data-action": "pick",
        "data-hero": hero.id,
      }, [
        h("img", { src: hero.portrait, alt: "" }),
        h("span", { class: "hero-meta" }, [
          h("i", {}, [REALM_META[hero.realm].name]),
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
  const moves = human ? legalMoves(state, seat) : [];
  return h("main", { class: "table-screen" }, [
    h("header", { class: "topbar" }, [
      h("div", {}, [
        h("p", { class: "eyebrow" }, ["Kinboard · 三界"]),
        h("h1", {}, ["神裔棋盤"]),
      ]),
      omen(state),
      h("p", { class: "turn" }, [turnLabel(state, seat)]),
      shapeLegend(),
      h("div", { class: "top-actions" }, [
        h("button", { type: "button", class: "ghost", "data-action": "menu", "data-screen": "profile" }, ["玩家"]),
        h("button", { type: "button", class: "ghost", "data-action": "menu", "data-screen": "codex" }, ["圖鑑"]),
        h("button", { type: "button", class: "ghost", "data-action": "menu", "data-screen": "settings" }, ["設定"]),
        h("button", { type: "button", class: "ghost", "data-action": "fullscreen" }, ["全螢幕"]),
        h("button", { type: "button", class: "ghost", "data-action": "settle" }, ["結束對局"]),
        h("button", { type: "button", class: "ghost", "data-action": "restart" }, ["返回碼頭"]),
      ]),
    ]),
    h("section", { class: "board" }, ["heaven", "mortal", "hell"].map((realm) => realmPanel(state, realm, moves))),
    h("p", { class: "hint" }, [app.message || hintFor(state, human)]),
    h("section", { class: "dock" }, [
      h("div", { class: "film" }, state.seats.map((item, index) => seatCard(state, item, index))),
      cardStage(state),
      h("div", { class: "act-col" }, [
        h("button", {
          type: "button",
          class: "go small",
          "data-action": "roll",
          disabled: !(human && state.phase === "roll"),
        }, ["擲骰"]),
        h("button", {
          type: "button",
          class: "ghost",
          "data-action": "end",
          disabled: !(human && state.phase === "act"),
        }, ["結束回合"]),
        h("p", { class: "speed" }, [state.dice ? `骰面 ${state.dice} · 速度 ${seat.speed}` : "尚未擲骰"]),
      ]),
    ]),
    state.pendingPlace ? placeModal(state) : null,
    state.phase === "story" ? storyModal(state) : null,
    state.haunt.pause && !state.winner ? hauntModal(state) : null,
    state.winner ? winModal(state) : null,
  ]);
}

function turnLabel(state, seat) {
  if (state.winner === "loyal") return "忠魂達成";
  if (state.winner === "traitor") return "叛徒達成";
  if (state.phase === "story") return "故事";
  return `第 ${state.turn} 回合 · ${seat.name}`;
}

function hintFor(state, human) {
  if (state.winner === "loyal") return "忠魂擊倒了所有叛徒。";
  if (state.winner === "traitor") return "叛徒達成了他們的目標。";
  if (state.pendingPlace) return "新板塊未落地。自己轉方向，路對路先確認。";
  if (state.phase === "story") return "這則故事要你選一條路。";
  if (!human) return "電腦正在沿陸地行動。";
  if (state.phase === "roll") return "先擲骰。點數是速度。";
  if (state.haunt.revealed) return "作祟已現。攻擊相鄰的對立面，或走到目標。";
  if (seatSpeed(state) <= 0) return "速度用完了。結束這一回合。";
  return "沿路走。開新板塊要自己轉方向。海洋踏不了。跨界只能從門上過去。";
}

function seatSpeed(state) {
  return state.seats[state.active]?.speed || 0;
}

function omen(state) {
  const pips = [];
  for (let i = 0; i < OMEN_THRESHOLD; i += 1) {
    pips.push(h("i", { class: i < state.omen ? "lit" : "" }));
  }
  return h("div", { class: `omen${state.haunt.revealed ? " is-haunt" : ""}` }, [
    h("span", {}, [state.haunt.revealed ? "作祟" : "預兆"]),
    h("span", { class: "pips" }, pips),
  ]);
}

function realmPanel(state, realm, moves) {
  const placed = state.cells.filter((cell) => cell.realm === realm && cell.revealed);
  const pending = state.pendingPlace?.realm === realm ? state.pendingPlace : null;
  const slots = exploreSlots(state, realm).filter((slot) => !(pending && pending.x === slot.x && pending.y === slot.y));
  const cells = [
    ...placed,
    ...slots.map((slot) => ({ ...slot, frontier: true })),
    ...(pending ? [{ ...pending, ...pending.tile, frontier: false, pending: true, revealed: false }] : []),
  ];
  const xs = cells.map((cell) => cell.x);
  const ys = cells.map((cell) => cell.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const cols = Math.max(...xs) - minX + 1;
  const buttons = cells.map((cell) => {
    const pending = state.pendingPlace?.realm === cell.realm && state.pendingPlace?.x === cell.x && state.pendingPlace?.y === cell.y;
    const spin = pending ? state.pendingPlace.rotation : (cell.rotation || 0);
    const showArt = cell.revealed || pending;
    const legal = moves.some((move) => move.realm === cell.realm && move.x === cell.x && move.y === cell.y);
    const here = state.seats.filter((seat) => !seat.defeated && seat.realm === cell.realm && seat.x === cell.x && seat.y === cell.y);
    const foes = state.foes.filter((foe) => foe.hp > 0 && foe.realm === cell.realm && foe.x === cell.x && foe.y === cell.y);
    return h("button", {
      type: "button",
      class: `cell realm-${realm}${cell.terrain === "sea" ? " is-sea" : ""}${cell.role === "gate" ? " is-gate" : ""}${cell.role === "start" ? " is-start" : ""}${legal ? " is-legal" : ""}${showArt ? "" : " is-hidden"}${pending ? " is-pending" : ""}`,
      style: `grid-column:${cell.x - minX + 1};grid-row:${cell.y - minY + 1}`,
      "data-action": "step",
      "data-realm": cell.realm,
      "data-x": cell.x,
      "data-y": cell.y,
      "aria-label": `${REALM_META[realm].name}${cell.terrain === "sea" ? "海洋" : cell.shape ? SHAPES[cell.shape].name : "陸地"}${cell.role === "gate" ? "，門" : ""}`,
    }, [
      showArt ? h("img", { class: "art", src: cell.art, alt: "", style: `--spin:${spin}deg` }) : h("span", { class: "veil" }, [cell.role === "gate" ? "門" : ""]),
      cell.revealed ? h("img", { class: "sigil", src: symbolSrc(cell.symbol, realm === "hell" ? "#e7b2a4" : "#e6c56a"), alt: "" }) : null,
      cell.revealed && cell.role === "gate" ? h("span", { class: "gate-badge" }, ["門"]) : null,
      h("span", { class: "tokens" }, [
        ...here.map((seat) => h("img", {
          class: `pawn${state.seats[state.active]?.id === seat.id ? " is-active" : ""}`,
          src: seat.pawn,
          alt: seat.name,
          style: `--seat:${seat.color}`,
        })),
        ...foes.map((foe) => h("b", {
          "data-action": "attack-foe",
          "data-foe": foe.id,
        }, [foe.token])),
      ]),
    ]);
  });
  return h("article", { class: `realm realm-${realm}` }, [
    h("header", {}, [
      h("h2", {}, [REALM_META[realm].name]),
      h("p", {}, [realm === "heaven" ? "白石與雷" : realm === "hell" ? "灰燼與冥河" : "麥田與海"]),
    ]),
    h("div", { class: "chart", style: `--cols:${cols}` }, buttons),
  ]);
}

function seatCard(state, seat, index) {
  const traitor = publicTraitor(state, seat);
  const tag = traitor == null ? "身份未明" : traitor ? "叛徒" : "忠魂";
  const active = index === state.active;
  return h("article", { class: `who${active ? " is-active" : ""}${seat.defeated ? " is-down" : ""}${traitor ? " is-traitor" : ""}` }, [
    h("img", { src: seat.portrait, alt: "" }),
    h("div", {}, [
      h("strong", {}, [seat.name]),
      h("p", {}, [`${REALM_META[seat.home].name} · ${seat.control === "ai" ? "電腦" : "人手"}`]),
      h("p", {}, [`生命 ${seat.hp}/${seat.maxHp} · 攻擊 ${seat.atk}`]),
      h("p", { class: traitor ? "tag bad" : "tag" }, [tag]),
    ]),
    state.haunt.revealed && active && !seat.defeated && traitor === false
      ? null
      : null,
    attackButtons(state, seat),
  ]);
}

function attackButtons(state, seat) {
  if (!state.haunt.revealed || state.phase !== "act") return null;
  const actor = state.seats[state.active];
  if (actor.control !== "human" || actor.traitor === seat.traitor || seat.defeated || seat.id === actor.id) return null;
  const near = actor.realm === seat.realm && Math.abs(actor.x - seat.x) + Math.abs(actor.y - seat.y) <= 1;
  if (!near) return null;
  return h("button", { type: "button", class: "ghost tiny", "data-action": "attack", "data-seat": seat.id }, ["攻擊"]);
}

function cardStage(state) {
  const card = state.lastCard ? TABLE_CARDS[state.lastCard] : null;
  if (!card) {
    return h("article", { class: "stage empty" }, [
      h("p", {}, ["開發陸地時，左下角印記會抽出同一印記的牌。"]),
      h("p", {}, ["道具是武器與防具。事件可能揭開故事。詛咒是預兆，滿了就作祟。"]),
    ]);
  }
  return h("article", { class: `stage kind-${card.kind}` }, [
    h("img", { src: card.art, alt: "" }),
    h("div", {}, [
      h("p", { class: "kicker" }, [`${card.typeLabel}${state.lastRoll ? ` · 擲出 ${state.lastRoll}` : ""}`]),
      h("h2", {}, [card.name]),
      h("p", {}, [card.text]),
    ]),
  ]);
}

function storyModal(state) {
  const story = STORIES[state.pendingStory];
  if (!story) return null;
  return h("div", { class: "overlay" }, [
    h("article", { class: "story" }, [
      h("img", { class: "banner", src: "./assets/ui/story-omen.jpg", alt: "" }),
      h("p", { class: "eyebrow" }, [story.myth]),
      h("h2", {}, [story.title]),
      h("p", { class: "story-text" }, [story.text]),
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

function hauntModal(state) {
  const traitors = state.seats.filter((seat) => seat.traitor);
  return h("div", { class: "overlay" }, [
    h("article", { class: "story haunt" }, [
      h("p", { class: "eyebrow" }, ["作祟"]),
      h("h2", {}, ["身份揭開"]),
      h("p", { class: "story-text" }, ["預兆已滿。叛徒與忠魂從此公開。忠魂要擊倒所有叛徒；叛徒要清場，或站上天界起點。"]),
      h("div", { class: "haunt-row" }, traitors.map((seat) => h("figure", {}, [
        h("img", { src: seat.portrait, alt: "" }),
        h("figcaption", {}, [seat.name]),
      ]))),
      h("button", { type: "button", class: "go", "data-action": "continue" }, ["開始對抗"]),
    ]),
  ]);
}

function shapeLegend() {
  return h("div", { class: "shape-legend", "aria-label": "路形" }, ["straight", "corner", "fork", "dead", "cross"].map((id) => h("figure", {}, [
    h("img", { src: pathArt("mortal", id), alt: "" }),
    h("figcaption", {}, [SHAPES[id].name]),
  ])));
}

function placeModal(state) {
  const pending = state.pendingPlace;
  const tile = pending.tile;
  const shape = SHAPES[tile.shape];
  const connects = placementConnects(state);
  return h("div", { class: "overlay" }, [
    h("article", { class: "story placer" }, [
      h("p", { class: "eyebrow" }, ["放置方向"]),
      h("h2", {}, [shape.name]),
      h("p", { class: "story-text" }, [tile.role === "gate"
        ? "翻到一道門。轉到路對住你嚟嗰一邊，先確認落地。"
        : "轉到路對住你嚟嗰一邊，先確認落地。遊戲不會幫你轉。"]),
      h("img", {
        class: "place-art",
        src: tile.art,
        alt: "",
        style: `--spin:${pending.rotation}deg`,
      }),
      h("p", { class: "spin-read" }, [`${pending.rotation}°`]),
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
      h("p", { class: "eyebrow" }, [loyal ? "忠魂" : "叛徒"]),
      h("h2", {}, [loyal ? "門還在你們手上" : "天界起點失守"]),
      h("p", { class: "story-text" }, [loyal
        ? "叛徒都倒下了。三界的門暫時還聽你們的。"
        : "叛徒達成了目標。這一局到此為止。"]),
      h("button", { type: "button", class: "go", "data-action": "restart" }, ["再組一桌"]),
    ]),
  ]);
}
