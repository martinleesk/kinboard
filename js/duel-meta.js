/**
 * Kinboard Duel — Pure Meta-Game State & Persistence Engine (Step 2).
 * Zero DOM dependencies (works in Node `node --test` and browser `localStorage`).
 *
 * Manages:
 * - Player Profile (UID, nickname, title, showcase leader, lifetime stats, match history)
 * - 4 Preset Decks + Custom Deck Builder (20-card validation, max 2 copies, mana curve, shareable deck code)
 * - System Settings (mute, volume, AI battle speed, FX toggle, portrait prompt)
 * - Local Friends Roster Prototype (copyable UID, add/remove friend, spar vs friend's signature deck)
 */

import { DUEL_CARDS, DUEL_LEADERS } from "./duel-cards.js";
import { getMatchMvp } from "./duel-engine.js";

export const STORAGE_KEY = "kinboard_duel_meta_v2";
export const DECK_SIZE = 20;
export const MAX_COPIES = 2;

export const PLAYER_TITLES = [
  "奧林匹斯新星",
  "神殿戰術師",
  "冥河征服者",
  "深海怒潮統帥",
  "眾神之友",
];

export const LEADER_QUOTES = {
  athena: [
    "真正的勝利，在開戰前的佈陣便已注定。",
    "盾牆之後不是退縮，而是反擊的起點。",
    "來吧，指揮官——讓我們重新譜寫奧林匹斯的戰紀。",
  ],
  hades: [
    "冥河從不催促旅人，所有靈魂終究會來到我面前。",
    "若你畏懼削弱與侵蝕，最好別踏進幽府的大門。",
    "泰坦與三頭犬已就位，準備好迎接審判了嗎？",
  ],
  zeus: [
    "雷霆從不等候遲疑之人——搶下節奏，一擊貫穿！",
    "天界之怒可不會手下留情，讓他們見識真正的神威。",
    "調整好牌組曲線，讓每一回合都充滿壓迫力。",
  ],
  poseidon: [
    "萬潮歸一——當海浪湧起時，無人能守住脆弱的防線！",
    "一隻幼潮或許渺小，但整片深海將吞沒神殿。",
    "三叉戟已指向戰場，準備好迎接怒潮連攜了嗎？",
  ],
};

export const PRESET_DECKS = [
  {
    id: "preset-athena",
    name: "聖壁防陣",
    leaderId: "athena",
    preset: true,
    tag: "防禦控場",
    blurb: "大量【守護】盾衛配合入場回血與全場增幅，穩健消耗對手資源。",
    cards: [...DUEL_LEADERS.athena.deck],
  },
  {
    id: "preset-zeus",
    name: "雷霆強攻",
    leaderId: "zeus",
    preset: true,
    tag: "節奏速攻",
    blurb: "重視低中費高攻隨從與阿波羅／阿基里斯入場直傷，快速壓低敵方血線。",
    cards: [
      "olympus-squire", "olympus-squire",
      "pegasus-scout", "pegasus-scout",
      "apollo-archer", "apollo-archer",
      "achilles-vanguard", "achilles-vanguard",
      "pegasus-captain", "pegasus-captain",
      "apollo-sunlord", "apollo-sunlord",
      "achilles-legend", "achilles-legend",
      "styx-wisp", "styx-wisp",
      "styx-reaper", "styx-reaper",
      "heracles-champion", "heracles-champion",
    ],
  },
  {
    id: "preset-hades",
    name: "幽冥侵蝕",
    leaderId: "hades",
    preset: true,
    tag: "削弱清場",
    blurb: "結合美杜莎降攻石化、地獄犬掃場與克洛諾斯全體重創，後期統治力極強。",
    cards: [...DUEL_LEADERS.hades.deck],
  },
  {
    id: "preset-poseidon",
    name: "深海怒潮",
    leaderId: "poseidon",
    preset: true,
    tag: "鋪場連攜",
    blurb: "特里同與克拉肯瞬間鋪滿深海幼潮與海蛇，搭配怒潮三叉戟衛與斯庫拉連攜壓境。",
    cards: [...DUEL_LEADERS.poseidon.deck],
  },
  {
    id: "preset-hybrid",
    name: "雙界盟約",
    leaderId: "athena",
    preset: true,
    tag: "跨界混編",
    blurb: "打破神域界線：以奧林匹斯金盾護陣，搭配冥界石化與泰坦終結對手。",
    cards: [
      "olympus-squire", "olympus-squire",
      "styx-wisp", "styx-wisp",
      "pegasus-scout", "pegasus-scout",
      "aegis-vanguard", "aegis-vanguard",
      "apollo-archer", "apollo-archer",
      "medusa-stalker", "medusa-stalker",
      "persephone-envoy", "persephone-envoy",
      "cerberus-alpha", "cerberus-alpha",
      "achilles-legend", "achilles-legend",
      "kronos-titan", "kronos-titan",
    ],
  },
];

export const COLLECTIBLE_CARDS = Object.values(DUEL_CARDS).filter(
  (c) => c.type === "minion" && !c.token
);

function generateUid(seedNum = null) {
  const n = seedNum != null ? Math.abs(Math.floor(seedNum)) % 9000 + 1000 : Math.floor(1000 + Math.random() * 9000);
  const tag = ["ATH", "ZEU", "HAD", "OLY", "STY"][n % 5];
  return `KB-${n}-${tag}`;
}

export const TURN_TIMER_OPTIONS = [
  { value: 45, label: "標準對戰 · 每回合 45 秒（最後 15 秒燒繩）" },
  { value: 30, label: "極速對決 · 每回合 30 秒（最後 12 秒燒繩）" },
  { value: 60, label: "從容思考 · 每回合 60 秒（最後 15 秒燒繩）" },
  { value: 0, label: "單機練習 · 不限時" },
];

export function getTurnTimerWarningThreshold(totalSeconds) {
  const secs = Number(totalSeconds) || 0;
  if (secs <= 0) return 0;
  return Math.min(15, Math.max(8, Math.floor(secs * 0.4)));
}

export function createDefaultMeta(seedNum = null) {
  return {
    version: 2,
    profile: {
      uid: generateUid(seedNum),
      nickname: "神域旅者",
      title: PLAYER_TITLES[0],
      avatarLeader: "athena",
      showcaseLeader: "athena",
      stats: {
        matches: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        winStreak: 0,
        bestStreak: 0,
        totalDamage: 0,
        totalSkills: 0,
        mvpCounts: {},
      },
      recentMatches: [],
    },
    selectedDeckId: "preset-athena",
    selectedEnemyPresetId: "preset-hades",
    customDecks: [],
    settings: {
      muted: false,
      sfxVolume: 85,
      bgmEnabled: true,
      bgmVolume: 48,
      turnTimerSeconds: 45, // 45 | 30 | 60 | 0
      battleSpeed: "normal", // "normal" | "fast"
      fxEnabled: true,
      portraitPrompt: true,
    },
    friends: [
      {
        uid: "KB-1001-OLY",
        nickname: "神諭導師・喀戎",
        title: "奧林匹斯兵法家",
        avatarLeader: "zeus",
        presetDeckId: "preset-zeus",
        status: "模擬對練就緒",
        isBot: true,
      },
      {
        uid: "KB-6660-STY",
        nickname: "冥河擺渡人・卡戎",
        title: "幽府守門者",
        avatarLeader: "hades",
        presetDeckId: "preset-hades",
        status: "模擬對練就緒",
        isBot: true,
      },
    ],
  };
}

export function loadMeta(storage = null) {
  const store = storage || (typeof globalThis !== "undefined" ? globalThis.localStorage : null);
  const fallback = createDefaultMeta();
  if (!store) return fallback;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fallback;
    return {
      ...fallback,
      ...parsed,
      profile: {
        ...fallback.profile,
        ...(parsed.profile || {}),
        stats: {
          ...fallback.profile.stats,
          ...(parsed.profile?.stats || {}),
          mvpCounts: { ...(parsed.profile?.stats?.mvpCounts || {}) },
        },
        recentMatches: Array.isArray(parsed.profile?.recentMatches) ? parsed.profile.recentMatches.slice(0, 10) : [],
      },
      customDecks: Array.isArray(parsed.customDecks) ? parsed.customDecks : [],
      settings: {
        ...fallback.settings,
        ...(parsed.settings || {}),
      },
      friends: Array.isArray(parsed.friends) && parsed.friends.length ? parsed.friends : fallback.friends,
    };
  } catch {
    return fallback;
  }
}

export function saveMeta(meta, storage = null) {
  const store = storage || (typeof globalThis !== "undefined" ? globalThis.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export function getAllDecks(meta) {
  return [...PRESET_DECKS, ...(meta.customDecks || [])];
}

export function getDeckById(meta, deckId) {
  return getAllDecks(meta).find((d) => d.id === deckId) || PRESET_DECKS[0];
}

export function validateDeck(cardIds = []) {
  const counts = {};
  const manaCurve = [0, 0, 0, 0, 0, 0]; // index 0 = 1-cost ... index 5 = 6+ cost
  let invalidCards = 0;
  let overLimit = 0;

  for (const id of cardIds) {
    const def = DUEL_CARDS[id];
    if (!def || def.type !== "minion" || def.token) {
      invalidCards += 1;
      continue;
    }
    counts[id] = (counts[id] || 0) + 1;
    if (counts[id] > MAX_COPIES) overLimit += 1;
    const bucket = Math.max(0, Math.min(5, (def.cost || 1) - 1));
    manaCurve[bucket] += 1;
  }

  const count = cardIds.length - invalidCards;
  const valid = count === DECK_SIZE && invalidCards === 0 && overLimit === 0;
  return {
    valid,
    count,
    missing: Math.max(0, DECK_SIZE - count),
    excess: Math.max(0, count - DECK_SIZE),
    overLimit,
    counts,
    manaCurve,
  };
}

export function createCustomDeck(meta, { name = "自訂牌組", leaderId = "athena", cards = [] } = {}) {
  const deck = {
    id: `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: String(name).trim() || "自訂牌組",
    leaderId: DUEL_LEADERS[leaderId] ? leaderId : "athena",
    preset: false,
    tag: "自訂組合",
    blurb: "依個人戰術自由編成的專屬 20 張神話牌組。",
    cards: [...cards].slice(0, DECK_SIZE),
  };
  meta.customDecks.push(deck);
  return deck;
}

export function clonePresetToCustom(meta, presetId) {
  const src = getDeckById(meta, presetId);
  const copyNum = meta.customDecks.length + 1;
  return createCustomDeck(meta, {
    name: `${src.name}・改 ${copyNum}`,
    leaderId: src.leaderId,
    cards: [...src.cards],
  });
}

export function addCardToCustomDeck(deck, cardId) {
  if (!deck || deck.preset) return { ok: false, reason: "readonly" };
  const def = DUEL_CARDS[cardId];
  if (!def || def.type !== "minion" || def.token) return { ok: false, reason: "invalid-card" };
  if (deck.cards.length >= DECK_SIZE) return { ok: false, reason: "deck-full" };
  const existing = deck.cards.filter((id) => id === cardId).length;
  if (existing >= MAX_COPIES) return { ok: false, reason: "max-copies" };
  deck.cards.push(cardId);
  deck.cards.sort((a, b) => (DUEL_CARDS[a]?.cost || 0) - (DUEL_CARDS[b]?.cost || 0) || a.localeCompare(b));
  return { ok: true };
}

export function removeCardFromCustomDeck(deck, cardId) {
  if (!deck || deck.preset) return { ok: false, reason: "readonly" };
  const idx = deck.cards.indexOf(cardId);
  if (idx < 0) return { ok: false, reason: "not-found" };
  deck.cards.splice(idx, 1);
  return { ok: true };
}

export function deleteCustomDeck(meta, deckId) {
  const before = meta.customDecks.length;
  meta.customDecks = meta.customDecks.filter((d) => d.id !== deckId);
  if (meta.selectedDeckId === deckId) {
    meta.selectedDeckId = PRESET_DECKS[0].id;
  }
  return meta.customDecks.length < before;
}

export function exportDeckCode(deck) {
  const payload = {
    v: 1,
    l: deck.leaderId,
    n: deck.name,
    c: deck.cards,
  };
  const json = JSON.stringify(payload);
  // UTF-8 safe base64 in both browser and Node
  if (typeof Buffer !== "undefined") {
    return `KBD1:${Buffer.from(json, "utf8").toString("base64")}`;
  }
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return `KBD1:${btoa(bin)}`;
}

export function importDeckCode(code) {
  const trimmed = String(code || "").trim();
  if (!trimmed.startsWith("KBD1:")) return { ok: false, reason: "invalid-prefix" };
  try {
    const b64 = trimmed.slice(5);
    let json = "";
    if (typeof Buffer !== "undefined") {
      json = Buffer.from(b64, "base64").toString("utf8");
    } else {
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      json = new TextDecoder().decode(bytes);
    }
    const parsed = JSON.parse(json);
    if (!parsed || !Array.isArray(parsed.c)) return { ok: false, reason: "bad-payload" };
    const check = validateDeck(parsed.c);
    if (!check.valid) return { ok: false, reason: "invalid-deck" };
    return {
      ok: true,
      deck: {
        name: String(parsed.n || "匯入牌組").slice(0, 20),
        leaderId: DUEL_LEADERS[parsed.l] ? parsed.l : "athena",
        cards: parsed.c,
      },
    };
  } catch {
    return { ok: false, reason: "decode-error" };
  }
}

export function recordDuelResult(meta, duelState, playerDeckName = "預設牌組") {
  if (!meta || !duelState || !duelState.winner) return meta;
  const stats = meta.profile.stats;
  stats.matches += 1;
  stats.totalDamage += duelState.player.stats.damageDealt || 0;
  stats.totalSkills += duelState.player.stats.skillsTriggered || 0;

  if (duelState.winner === "player") {
    stats.wins += 1;
    stats.winStreak += 1;
    stats.bestStreak = Math.max(stats.bestStreak, stats.winStreak);
  } else if (duelState.winner === "enemy") {
    stats.losses += 1;
    stats.winStreak = 0;
  } else {
    stats.draws += 1;
    stats.winStreak = 0;
  }

  const mvp = getMatchMvp(duelState);
  if (mvp?.card?.id && duelState.winner === "player") {
    stats.mvpCounts[mvp.card.id] = (stats.mvpCounts[mvp.card.id] || 0) + 1;
  }

  meta.profile.recentMatches.unshift({
    id: `m-${Date.now()}`,
    outcome: duelState.winner === "player" ? "win" : duelState.winner === "enemy" ? "loss" : "draw",
    playerLeader: duelState.player.leaderId,
    enemyLeader: duelState.enemy.leaderId,
    enemyName: duelState.enemy.name,
    deckName: playerDeckName,
    turns: duelState.turn,
    damage: duelState.player.stats.damageDealt || 0,
    mvpCardId: mvp?.card?.id || null,
  });
  if (meta.profile.recentMatches.length > 8) meta.profile.recentMatches.pop();
  return meta;
}

export function addFriendByUid(meta, uidInput, nicknameInput = "") {
  const uid = String(uidInput || "").trim().toUpperCase();
  if (!uid || uid.length < 4) return { ok: false, reason: "invalid-uid" };
  if (uid === meta.profile.uid) return { ok: false, reason: "self-uid" };
  if (meta.friends.some((f) => f.uid === uid)) return { ok: false, reason: "duplicate" };

  const leaders = ["athena", "zeus", "hades"];
  const pickLeader = leaders[uid.charCodeAt(uid.length - 1) % leaders.length];
  const presetMap = { athena: "preset-athena", zeus: "preset-zeus", hades: "preset-hades" };
  const friend = {
    uid,
    nickname: String(nicknameInput || "").trim() || `神域戰友 ${uid.slice(-4)}`,
    title: "神殿挑戰者",
    avatarLeader: pickLeader,
    presetDeckId: presetMap[pickLeader],
    status: "本機已關注（可模擬切磋）",
    isBot: false,
  };
  meta.friends.unshift(friend);
  return { ok: true, friend };
}

export function removeFriendByUid(meta, uid) {
  const before = meta.friends.length;
  meta.friends = meta.friends.filter((f) => f.uid !== uid);
  return meta.friends.length < before;
}
