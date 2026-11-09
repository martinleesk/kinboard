import { CODEX_FILTERS, heroesForCodex, heroesForRace, playerWon } from "./flow.js";
import { HEROES, STAT_AXES, passiveForHero } from "./heroes.js";
import { shownName, shownTitle } from "./profile.js";
import { STORIES } from "./stories.js";
import { SHAPES, pathArt } from "./paths.js";
import { RACE_LIST, RACES } from "./races.js";
import { cellStandees } from "./standees.js";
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
  return figurine(
    "piece-hero",
    index,
    ring,
    `${seat.name} · ${RACES[seat.raceId]?.name || ""}`,
    hero?.figure || seat.portrait,
    active,
  );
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

function letterAvatar(name) {
  return h("span", { class: "avatar" }, [(name || "?").slice(0, 1)]);
}

function hallTop(app) {
  const name = shownName(app);
  return h("header", { class: "hall-top" }, [
    h("div", { class: "brand-stack" }, [
      h("div", { class: "brand" }, [
        h("p", { class: "eyebrow" }, ["Kinboard"]),
        h("h1", {}, ["神裔棋盤"]),
      ]),
      app.steam ? h("button", {
        type: "button",
        class: "who-mini",
        "data-action": "menu",
        "data-screen": "profile",
      }, [
        app.steam.avatar ? h("img", { src: app.steam.avatar, alt: "" }) : letterAvatar(name),
        h("span", {}, [
          h("strong", {}, [name]),
          h("small", {}, [shownTitle(app)]),
        ]),
      ]) : null,
    ]),
  ]);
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

function hall(app, className, children) {
  return h("main", { class: `hall ${className}` }, [
    hallTop(app),
    h("div", { class: "hall-body" }, children),
    dock(app),
  ]);
}

function startScreen(app) {
  const featured = heroOf(app.heroId || "zeus");
  return hall(app, "start-hall", [
    h("div", { class: "start-stage" }, [
      h("img", { class: "start-figure", src: featured.portrait, alt: "" }),
      h("section", { class: "login-box" }, [
        h("p", { class: "eyebrow" }, ["Login"]),
        app.steam
          ? h("div", { class: "login-who" }, [
            app.steam.avatar ? h("img", { src: app.steam.avatar, alt: "" }) : letterAvatar(shownName(app)),
            h("span", {}, [
              h("strong", {}, [shownName(app)]),
              h("small", {}, [shownTitle(app)]),
              h("em", {}, [app.steam.source === "steam" ? "Steam" : "本機登入"]),
            ]),
          ])
          : h("p", { class: "lede" }, ["用 Steam 登入。未開用戶端就用本機會話。"]),
        app.steam
          ? h("button", { type: "button", class: "go", "data-action": "begin-select" }, ["開始遊戲"])
          : h("button", { type: "button", class: "steam-login", "data-action": "steam-login" }, ["以 Steam 登入"]),
        app.message ? h("p", { class: "hint" }, [app.message]) : null,
      ]),
    ]),
  ]);
}

function selectScreen(app) {
  const roster = app.raceId ? heroesForRace(app.raceId) : [];
  const picked = app.heroId ? heroOf(app.heroId) : null;
  const ready = Boolean(app.raceId && picked && picked.raceId === app.raceId);
  return hall(app, "select-hall", [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["選擇血脈"]),
      h("h2", {}, ["先選血脈，再選人"]),
      h("p", { class: "lede" }, ["選定人物後先看五角同被動，再按確定先去對局。"]),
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
      h("span", { class: "pick-frame" }, [
        h("img", { src: hero.portrait, alt: "" }),
        h("img", { class: "mini-piece", src: hero.figure, alt: "" }),
      ]),
      h("strong", {}, [hero.name]),
    ]))),
    roster.length === 0 ? h("p", { class: "hint" }, ["先選血脈，人物先會出現。"]) : null,
    ready ? heroDossier(picked) : h("article", { class: "dossier is-empty" }, [
      h("p", {}, ["選定人物後，這裡顯示力量、防禦、速度、精神、智力，同被動技能。"]),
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
    h("span", { class: "dossier-art" }, [
      h("img", { src: hero.portrait, alt: "" }),
      h("img", { class: "mini-piece", src: hero.figure, alt: "" }),
    ]),
    h("div", { class: "dossier-copy" }, [
      h("p", { class: "eyebrow" }, [`${passive.name} · ${hero.epithet}`]),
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
      h("i", {}, [h("b", { style: `width:${value * 10}%` })]),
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
    "aria-label": "力量、防禦、速度、精神、智力",
  }, [
    ring(1),
    ring(0.66),
    ring(0.33),
    spokes,
    svgEl("polygon", {
      points: STAT_AXES.map((axis, index) => point(index, (hero.axes[axis.key] || 0) / 10)).join(" "),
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
    h("div", { class: "count-row" }, [4, 5, 6].map((count) => h("button", {
      type: "button",
      class: `count${app.count === count ? " is-on" : ""}`,
      "data-action": "count",
      "data-count": count,
    }, [`${count} 人`]))),
    h("div", { class: "seat-list" }, app.seats.map((seat, index) => {
      const hero = heroOf(seat.heroId);
      return h("article", { class: "seat-pick" }, [
        h("img", { class: "seat-piece", src: hero.figure, alt: "" }),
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
          h("p", { class: "lede" }, ["這一版四位都已解鎖，可以揀去出戰。"]),
          h("div", { class: "playable" }, HEROES.map((hero) => h("button", {
            type: "button",
            class: "playable-card",
            "data-action": "browse-hero",
            "data-hero": hero.id,
          }, [
            h("span", { class: "playable-art" }, [
              h("img", { src: hero.portrait, alt: "" }),
              h("img", { class: "mini-piece", src: hero.figure, alt: "" }),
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
  const hero = app.codexHeroId ? heroOf(app.codexHeroId) : null;
  const size = app.codexSize || 220;
  return hall(app, "codex-hall", [
    h("div", { class: "codex-tools" }, [
      h("span", {}, ["圖像大小"]),
      h("button", { type: "button", class: "ctrl", "data-action": "codex-size-step", "data-size": "180" }, ["小"]),
      h("button", { type: "button", class: "ctrl", "data-action": "codex-size-step", "data-size": "240" }, ["中"]),
      h("button", { type: "button", class: "ctrl", "data-action": "codex-size-step", "data-size": "320" }, ["大"]),
      h("input", {
        type: "range",
        min: "160",
        max: "340",
        value: String(size),
        "data-action": "codex-size",
        "aria-label": "角色圖像大小",
      }),
      h("em", { class: "size-read" }, [`${size}`]),
    ]),
    h("div", { class: "codex-body", style: `--card-h:${size}px` }, [
      h("aside", { class: "codex-filters", "aria-label": "血脈" }, CODEX_FILTERS.map((filter) => h("button", {
        type: "button",
        class: app.codexFilter === filter.id ? "is-on" : "",
        "data-action": "codex-filter",
        "data-filter": filter.id,
      }, [filter.name]))),
      h("section", { class: "codex-stage" }, [
        hero ? codexDetail(hero, size) : codexGrid(app),
      ]),
    ]),
  ]);
}

function codexGrid(app) {
  const roster = heroesForCodex(app);
  if (!roster.length) return h("p", { class: "hint" }, ["呢個血脈未有人物。"]);
  return h("div", { class: "codex-grid" }, roster.map((hero) => {
    const passive = passiveForHero(hero);
    return h("button", {
      type: "button",
      class: "codex-card",
      "data-action": "codex-hero",
      "data-hero": hero.id,
    }, [
      h("span", { class: "codex-art" }, [
        h("img", { src: hero.portrait, alt: hero.name }),
        h("img", { class: "mini-piece", src: hero.figure, alt: "" }),
      ]),
      h("strong", {}, [hero.name]),
      h("em", {}, [hero.epithet]),
      h("p", {}, [`被動 · ${passive.passiveName}`]),
    ]);
  }));
}

function codexDetail(hero, size) {
  const passive = passiveForHero(hero);
  return h("article", { class: "hero-detail" }, [
    h("div", { class: "detail-art" }, [
      h("img", {
        class: "portrait",
        src: hero.portrait,
        alt: hero.name,
        style: `height:${Math.max(size, 420)}px`,
      }),
      h("figure", { class: "codex-piece" }, [
        h("img", { src: hero.figure, alt: "" }),
        h("figcaption", {}, ["棋子"]),
      ]),
    ]),
    h("div", { class: "detail-rail" }, [
      h("p", { class: "eyebrow" }, [passive.name]),
      h("h2", {}, [hero.name]),
      h("p", { class: "epithet" }, [hero.epithet]),
      h("p", { class: "lede" }, [hero.blurb]),
      h("div", { class: "pentagon" }, [radarChart(hero), gauges(hero)]),
      passiveBlock(passive),
      h("button", { type: "button", class: "ghost", "data-action": "codex-back" }, ["返回列表"]),
    ]),
  ]);
}

function settingsScreen(app) {
  const settings = app.settings;
  const language = settings.language === "zh-Hant" ? "繁體中文" : "English";
  return hall(app, "settings-hall", [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["設定"]),
      h("h2", {}, ["系統設定"]),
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
      ? `${shownName(app)}，這局站在勝的一邊。`
      : `${shownName(app)}，這局站在敗的一邊。`;
  return hall(app, "settle-hall", [
    h("header", { class: "lobby-head" }, [
      h("p", { class: "eyebrow" }, ["結算"]),
      h("h2", {}, [title]),
      h("p", { class: "lede" }, [praise]),
    ]),
    h("div", { class: "seat-list" }, app.table.seats.map((seat) => h("article", { class: `seat-pick${seat.traitor ? " is-traitor" : ""}` }, [
      h("img", { class: "seat-piece", src: heroOf(seat.heroId).figure, alt: "" }),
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
      h("button", { type: "button", class: "ctrl", "data-action": "friend", "data-steam": app.steam?.steamid || null }, ["加好友"]),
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
    h("section", { class: "board" }, [
      ...["heaven", "mortal", "hell"].map((realm) => realmPanel(state, realm, moves)),
      boardRoll(state, human),
    ]),
    h("p", { class: "hint" }, [app.message || hintFor(state, human)]),
    h("section", { class: "dock" }, [
      playerSheet(state),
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
          disabled: !(human && state.phase === "act" && !state.haunt.pause && !state.pendingStory),
        }, ["結束回合"]),
        h("p", { class: "speed" }, [state.dice ? `骰面 ${state.dice} · 速度 ${seat.speed}` : "尚未擲骰"]),
      ]),
    ]),
    state.pendingPlace && !state.roll ? placeModal(state) : null,
    state.phase === "story" || state.pendingStory ? storyModal(state) : null,
    !state.roll && state.haunt.pause && !state.winner ? hauntModal(state) : null,
    !state.roll && state.winner ? winModal(state) : null,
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
  if (state.phase === "roll") return "先擲骰。點數是本回合速度，亦即步行數目。";
  if (state.haunt.revealed) return "作祟已現。攻擊相鄰的對立面，或走到目標。";
  if (seatSpeed(state) <= 0) return "速度用完了。結束這一回合。";
  return "沿路走，步數等於本回合速度。揭開事件或詛咒會立刻停步。海洋踏不了。跨界只能從門上過去。拖動地圖可以平移。";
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
    const figures = cellStandees(state, cell.realm, cell.x, cell.y);
    return h("button", {
      type: "button",
      class: `cell realm-${realm}${cell.terrain === "sea" ? " is-sea" : ""}${cell.role === "gate" ? " is-gate" : ""}${cell.role === "start" ? " is-start" : ""}${legal ? " is-legal" : ""}${showArt ? "" : " is-hidden"}${pending ? " is-pending" : ""}`,
      style: `grid-column:${cell.x - minX + 1};grid-row:${cell.y - minY + 1}`,
      "data-anchor": cell.role === "start" ? "start" : null,
      "data-action": "step",
      "data-realm": cell.realm,
      "data-x": cell.x,
      "data-y": cell.y,
      "aria-label": `${REALM_META[realm].name}${cell.terrain === "sea" ? "海洋" : cell.shape ? SHAPES[cell.shape].name : "陸地"}${cell.role === "gate" ? "，門" : ""}`,
    }, [
      showArt ? h("img", { class: "art", src: cell.art, alt: "", style: `--spin:${spin}deg` }) : h("span", { class: "veil" }, [cell.role === "gate" ? "門" : ""]),
      cell.revealed ? h("img", { class: "sigil", src: symbolSrc(cell.symbol, realm === "hell" ? "#e7b2a4" : "#e6c56a"), alt: "" }) : null,
      cell.revealed && cell.role === "gate" ? h("span", { class: "gate-badge" }, ["門"]) : null,
      h("span", { class: "token-stack" }, [
        ...figures.mobs.map((mob, index) => mobStack(mob, index)),
        ...figures.foes.map((foe, index) => h("span", { "data-action": "attack-foe", "data-foe": foe.id }, [foeMob(foe, figures.mobs.length + index)])),
        ...figures.npcs.map((npc, index) => npcStandee(npc, figures.mobs.length + figures.foes.length + index)),
        ...figures.heroes.map((seat, index) => heroStandee(
          seat,
          state.seats[state.active]?.id === seat.id,
          figures.mobs.length + figures.foes.length + figures.npcs.length + index,
        )),
      ]),
    ]);
  });
  return h("article", { class: `realm realm-${realm}` }, [
    h("header", {}, [
      h("h2", {}, [REALM_META[realm].name]),
      h("p", {}, [realm === "heaven" ? "白石與雷" : realm === "hell" ? "灰燼與冥河" : "麥田與海"]),
    ]),
    h("div", { class: "map-view", "data-realm": realm }, [
      h("div", { class: "chart", style: `--cols:${cols}` }, buttons),
    ]),
  ]);
}

function localSeat(state) {
  return state.seats.find((seat) => seat.control === "human") || state.seats[state.active];
}

function playerSheet(state) {
  const seat = localSeat(state);
  const hero = HEROES.find((item) => item.id === seat.heroId) || HEROES[0];
  const passive = passiveForHero(hero);
  const traitor = publicTraitor(state, seat);
  const tag = traitor == null ? "身份未明" : traitor ? "叛徒" : "忠魂";
  const mine = state.seats[state.active]?.id === seat.id && seat.control === "human";
  const ready = mine && !state.winner && !state.pendingPlace && (state.phase === "roll" || state.phase === "act");
  const items = (seat.items || []).map((id) => TABLE_CARDS[id]).filter(Boolean);
  const curses = (seat.curses || []).map((id) => TABLE_CARDS[id]).filter(Boolean);
  return h("article", { class: `sheet${seat.defeated ? " is-down" : ""}` }, [
    h("span", { class: "sheet-portrait-wrap" }, [
      h("img", { class: "sheet-portrait", src: seat.portrait, alt: seat.name }),
      h("img", { class: "sheet-piece", src: hero.figure, alt: "" }),
    ]),
    h("div", { class: "sheet-id" }, [
      h("p", { class: "eyebrow" }, [RACES[seat.raceId]?.name || ""]),
      h("h2", {}, [hero.name]),
      h("p", {}, [`${hero.epithet} · ${REALM_META[seat.home].name}`]),
      h("p", {}, [`生命 ${seat.hp}/${seat.maxHp} · 攻擊 ${seat.atk}`]),
      h("p", { class: traitor ? "tag bad" : "tag" }, [tag]),
    ]),
    h("div", { class: "sheet-pent" }, [
      radarChart(hero, true),
      h("ul", { class: "axis-read" }, STAT_AXES.map((axis) => h("li", {}, [
        h("span", {}, [axis.label]),
        h("b", {}, [String(hero.axes[axis.key] ?? 0)]),
      ]))),
    ]),
    h("div", { class: "sheet-slots" }, [
      gearList("道具", items, "尚未取得道具", false),
      gearList("詛咒／預兆", curses, "尚未揭開詛咒", true),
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
        title: items.length ? "查看身上的道具。數值在取得時已經加上。" : "尚未取得道具",
      }, ["發動道具"]),
      h("button", {
        type: "button",
        class: "ghost",
        "data-action": "invoke-curse",
        disabled: !(ready && curses.length),
        title: curses.length ? "查看已揭開的詛咒。效果在揭開時已經結算。" : "尚未揭開詛咒",
      }, ["發動詛咒"]),
      ...strikeButtons(state, seat),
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

function strikeButtons(state, seat) {
  if (!state.haunt.revealed || state.phase !== "act" || state.haunt.pause) return [];
  const actor = state.seats[state.active];
  if (!actor || actor.control !== "human" || actor.id !== seat.id) return [];
  return legalMoves(state, actor).filter((move) => move.type === "attack").map((move) => {
    const other = state.seats.find((item) => item.id === move.targetId);
    if (!other) return null;
    return h("button", {
      type: "button",
      class: "ghost tiny",
      "data-action": "attack",
      "data-seat": other.id,
    }, [`攻擊 ${other.name}`]);
  }).filter(Boolean);
}

function cardStage(state) {
  const card = (state.inspect && TABLE_CARDS[state.inspect]) || (state.lastCard ? TABLE_CARDS[state.lastCard] : null);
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
        h("span", { class: "haunt-art" }, [
          h("img", { src: seat.portrait, alt: "" }),
          h("img", { class: "haunt-piece", src: heroOf(seat.heroId).figure, alt: "" }),
        ]),
        h("figcaption", {}, [seat.name]),
      ]))),
      h("button", { type: "button", class: "go", "data-action": "continue" }, ["開始對抗"]),
    ]),
  ]);
}

function boardRoll(state, human) {
  const prompted = human && state.phase === "roll" && !state.winner && !state.pendingPlace;
  const roll = state.roll || (prompted ? {
    status: "armed",
    title: "速度",
    name: "步行",
    summary: "擲一顆骰。點數是本回合速度，亦即步行數目。",
    dice: 1,
    faces: null,
    effect: "",
  } : null);
  if (!roll || state.pendingPlace) return null;
  const status = roll.status || "armed";
  const count = roll.dice || 1;
  const faces = status === "armed" ? Array.from({ length: count }, () => null) : (roll.faces || []);
  const size = faces.length > 1 ? 96 : 132;
  const shown = status === "settled" ? (faces[0] ?? "") : "";
  const label = roll.title === "速度" ? "步行" : roll.name;
  return h("div", { class: `board-roll is-${status}` }, [
    h("div", { class: "toss" }, [
      status === "rolling" ? h("span", { class: "motes" }, [0, 1, 2, 3, 4, 5].map((i) => h("i", { style: `--i:${i}` }))) : null,
      status === "settled" ? wingBadge(shown) : null,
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
        disabled: status === "rolling",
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
