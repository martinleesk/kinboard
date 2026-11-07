import { EXPLORE } from "./explore.js";
import { performAttack, inFightRange } from "./rules.js";
import { STORIES } from "./stories.js";
import { refillHand, triggerPassive, pushLog } from "./state.js";
import { REALMS, TILES, isLandType, realmAt } from "./tiles.js";

export function tileKey(x, y) {
  return `${x},${y}`;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function isLandTile(tile) {
  return Boolean(tile && isLandType(tile.typeId));
}

export function isExpandable(map, x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (map[tileKey(x, y)]) return false;
  return DIRS.some(([dx, dy]) => isLandTile(map[tileKey(x + dx, y + dy)]));
}

export function expandableSlots(map, discover = null) {
  const slots = [];
  const seen = new Set();
  for (const tile of Object.values(map)) {
    if (!isLandTile(tile)) continue;
    for (const [dx, dy] of DIRS) {
      const x = tile.x + dx;
      const y = tile.y + dy;
      const id = tileKey(x, y);
      if (seen.has(id) || map[id]) continue;
      seen.add(id);
      if (!isExpandable(map, x, y)) continue;
      if (discover && (discover[realmAt(y)]?.length || 0) === 0) continue;
      slots.push({ x, y });
    }
  }
  return slots;
}

export function spawnFoe(state, foe, x, y) {
  state.units.enemy = {
    id: "enemy",
    name: foe.name,
    token: foe.token || "敵",
    raceId: null,
    row: y,
    col: x,
    hp: foe.hp,
    maxHp: foe.hp,
    atk: foe.atk,
    bonusAtk: 0,
    guard: 0,
    extraMove: 0,
    aegis: false,
    reflect: 0,
    tileKey: tileKey(x, y),
  };
  pushLog(state, "enemy", `${foe.name}出現在${TILES[state.map[tileKey(x, y)].typeId].name}。`);
}

export function placeTile(state, x, y) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "旅程已經結束。" };
  if (state.phase === "story" || state.pendingStory) return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.busy || state.phase !== "act") return { ok: false, reason: state.phase === "roll" ? "先擲骰，再揭開新地。" : "現在不能拓圖。" };
  if (state.expanded) return { ok: false, reason: "本回合已經揭開過一塊地。" };
  if (!isExpandable(state.map, x, y)) return { ok: false, reason: "只能沿相連的陸地揭開。海洋不能當通路。" };
  const realm = realmAt(y);
  const deck = state.discover[realm];
  if (!deck || deck.length === 0) return { ok: false, reason: `${REALMS[realm].name}已經沒有可以揭開的板塊。` };

  const typeId = deck.shift();
  const id = tileKey(x, y);
  state.map[id] = { typeId, x, y, realm };
  state.expanded = true;
  state.message = "";
  const tile = TILES[typeId];
  const terrainLabel = tile.terrain === "sea" ? "海洋" : "陸地";
  pushLog(state, "player", `你揭開了${REALMS[tile.realm].name}的${terrainLabel}。`);
  if (tile.foe) spawnFoe(state, tile.foe, x, y);

  const exploreId = drawExploreForSymbol(state, tile.symbol);
  const resolved = exploreId ? resolveExplore(state, exploreId, id) : { kind: null };
  return { ok: true, typeId, exploreId, kind: resolved.kind, symbol: tile.symbol };
}

function takeBySymbol(list, symbol) {
  const index = list.findIndex((id) => EXPLORE[id]?.symbol === symbol);
  if (index < 0) return null;
  const [id] = list.splice(index, 1);
  return id;
}

function drawExploreForSymbol(state, symbol) {
  let id = takeBySymbol(state.explore, symbol);
  if (!id && state.exploreDiscard.length > 0) {
    state.explore.push(...state.exploreDiscard);
    state.exploreDiscard = [];
    pushLog(state, "system", "探索棄牌已洗回。");
    id = takeBySymbol(state.explore, symbol);
  }
  if (!id) {
    pushLog(state, "system", "這個印記的探索牌已經不在牌堆裡。");
    return null;
  }
  state.exploreDiscard.push(id);
  state.lastExplore = id;
  return id;
}

function resolveExplore(state, cardId, tileId) {
  const card = EXPLORE[cardId];
  if (!card) return { kind: null };
  pushLog(state, "system", `探索抽到${card.typeLabel}「${card.name}」。${card.text}`);
  const hero = state.units.player;

  if (card.kind === "item") {
    if (card.effect === "heal") {
      const before = hero.hp;
      hero.hp = Math.min(hero.maxHp, hero.hp + card.amount);
      const healed = hero.hp - before;
      pushLog(state, "system", healed > 0 ? `${card.name}回復了 ${healed} 點生命。` : `${card.name}沒有再回復，生命已滿。`);
    } else if (card.effect === "grant") {
      state.hand.push(card.card);
      pushLog(state, "system", `${card.name}放進了手牌。`);
    } else if (card.effect === "guard") {
      hero.guard += card.amount;
      pushLog(state, "system", `${card.name}給了 ${card.amount} 點減傷。`);
    }
    return { kind: "item" };
  }

  if (card.kind === "curse") {
    if (card.effect === "harm") {
      hero.hp = Math.max(0, hero.hp - card.amount);
      pushLog(state, "system", `${card.name}帶走 ${card.amount} 點生命。`);
      if (hero.hp <= 0) {
        state.winner = "enemy";
        state.phase = "over";
        state.busy = false;
        pushLog(state, "system", "你倒下了。");
      }
    } else if (card.effect === "lose-mp") {
      const lost = Math.min(state.mp, card.amount);
      state.mp -= lost;
      pushLog(state, "system", `${card.name}散掉 ${lost} 點移動。`);
    } else if (card.effect === "atk-down") {
      hero.bonusAtk -= card.amount;
      pushLog(state, "system", `${card.name}讓本回合攻擊 -${card.amount}。`);
    }
    return { kind: "curse" };
  }

  const story = STORIES[card.storyId];
  if (story && story.status === "playable" && !state.storiesResolved[story.id] && state.phase !== "over") {
    state.pendingStory = story.id;
    state.storyTile = tileId;
    state.phase = "story";
    pushLog(state, "system", story.openedLog);
    return { kind: "event", story: story.id };
  }
  pushLog(state, "system", story ? `${story.title}這則神話還沒寫完。` : "這張事件沒有下文。");
  return { kind: "event", story: null };
}

export function moveHero(state, x, y) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "旅程已經結束。" };
  if (state.pendingStory || state.phase === "story") return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.busy || state.phase !== "act") return { ok: false, reason: state.phase === "roll" ? "先擲骰，再移動。" : "現在不能移動。" };
  if (state.moveLocked) return { ok: false, reason: "祭儀重斧鎖住了本回合的移動。" };
  if (state.mp <= 0) return { ok: false, reason: "移動點已用完。" };
  const dest = state.map[tileKey(x, y)];
  if (!dest) return { ok: false, reason: "那裡還沒揭開。" };
  if (!isLandTile(dest)) return { ok: false, reason: "海洋是阻隔，不能當通路。" };
  const dist = Math.abs(state.hero.x - x) + Math.abs(state.hero.y - y);
  if (dist !== 1) return { ok: false, reason: "只能走到相鄰、接得上的陸地。" };

  state.hero.x = x;
  state.hero.y = y;
  state.units.player.row = y;
  state.units.player.col = x;
  state.mp -= 1;
  state.message = "";
  pushLog(state, "player", `你走到${TILES[dest.typeId].name}。剩餘移動 ${state.mp}。`);
  return { ok: true };
}

export function endCampaignTurn(state, rng = Math.random) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "旅程已經結束。" };
  if (state.pendingStory || state.phase === "story") return { ok: false, reason: "先把眼前的故事選完。" };
  if (state.busy || state.phase !== "act") return { ok: false, reason: "先擲骰，才能結束回合。" };

  state.units.player.bonusAtk = 0;
  state.message = "";
  pushLog(state, "player", "你結束了回合。");

  const foe = state.units.enemy;
  if (foe && foe.hp > 0 && inFightRange(state.units.player, foe)) {
    performAttack(state, "enemy");
  }
  if (state.winner) return { ok: true };

  state.turn += 1;
  state.phase = "roll";
  state.side = "player";
  state.dice = null;
  state.mp = 0;
  state.attacked = false;
  state.cardPlayed = false;
  state.moveLocked = false;
  state.expanded = false;
  state.busy = false;
  state.rolling = false;
  state.units.player.bonusAtk = 0;
  state.units.player.guard = 0;
  state.units.player.extraMove = 0;
  triggerPassive(state, state.units.player, "onTurnStart");
  refillHand(state, rng);
  pushLog(state, "system", `第 ${state.turn} 回合開始。請擲骰。`);
  return { ok: true };
}
