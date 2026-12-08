import test from "node:test";
import assert from "node:assert/strict";

import { DUEL_CARDS } from "../js/duel-cards.js";
import {
  attackWithMinion,
  cardNeedsTarget,
  confirmMulligan,
  createDuelState,
  drainEvents,
  endTurn,
  getMatchMvp,
  playCard,
  toggleMulliganMark,
  validAttackTargets,
} from "../js/duel-engine.js";
import { playFullAiTurn } from "../js/duel-ai.js";

test("duel starts in mulligan with 30 HP, Coin for P2, and ramps mana across turns", () => {
  const s = createDuelState({ playerLeader: "athena", enemyLeader: "hades", seed: 101 });
  assert.equal(s.phase, "mulligan");
  assert.equal(s.player.hp, 30);
  assert.equal(s.enemy.hp, 30);
  assert.equal(s.player.hand.length, 3);
  assert.ok(s.enemy.hand.some((c) => c.cardId === "oracle-coin"));

  toggleMulliganMark(s, 0);
  assert.deepEqual(s.mulliganMarks, [0]);
  confirmMulligan(s);

  assert.equal(s.phase, "play");
  assert.equal(s.turn, 1);
  assert.equal(s.player.mana, 1);
  assert.equal(s.player.maxMana, 1);
  assert.equal(s.player.hand.length, 4);

  endTurn(s);
  assert.equal(s.active, "enemy");
  assert.equal(s.enemy.mana, 1);

  endTurn(s);
  assert.equal(s.active, "player");
  assert.equal(s.turn, 2);
  assert.equal(s.player.mana, 2);
  assert.equal(s.player.maxMana, 2);
});

test("board combat is pure Attack vs Health, respects Taunt, and supports drag insertIndex", () => {
  const s = createDuelState({ playerLeader: "athena", enemyLeader: "hades", seed: 202 });
  confirmMulligan(s, []);
  s.player.mana = 10;
  s.player.hand = [
    { uid: "h1", cardId: "olympus-squire" },
    { uid: "h2", cardId: "pegasus-scout" },
  ];

  // Summon squire, then insert pegasus at slot 0 (left of squire)
  assert.equal(playCard(s, "player", 0).ok, true);
  assert.equal(playCard(s, "player", 0, null, 0).ok, true);
  assert.equal(s.player.board[0].cardId, "pegasus-scout");
  assert.equal(s.player.board[1].cardId, "olympus-squire");

  // Wake player minions & place an enemy Taunt (cerberus-pup 3/4) + non-taunt (styx-wisp 2/2)
  s.player.board.forEach((m) => { m.summoningSick = false; });
  s.enemy.board = [
    { uid: "e-taunt", cardId: "cerberus-pup", name: "地獄三頭犬幼獸", art: DUEL_CARDS["cerberus-pup"].art, faction: "underworld", cost: 3, atk: 3, baseAtk: 3, hp: 4, maxHp: 4, taunt: true, summoningSick: false, attacked: false },
    { uid: "e-other", cardId: "styx-wisp", name: "冥河鐮魂", art: DUEL_CARDS["styx-wisp"].art, faction: "underworld", cost: 1, atk: 2, baseAtk: 2, hp: 2, maxHp: 2, taunt: false, summoningSick: false, attacked: false },
  ];

  // Taunt blocks attacking hero or non-taunt minion
  const valid = validAttackTargets(s, "player");
  assert.equal(valid.length, 1);
  assert.equal(valid[0].uid, "e-taunt");
  assert.equal(attackWithMinion(s, "player", s.player.board[0].uid, { side: "enemy", type: "hero" }).ok, false);

  // Clash 3/2 Pegasus into 3/4 Cerberus -> Pegasus dies (2 - 3 <= 0), Cerberus survives at 1 HP (4 - 3 = 1)
  const clash = attackWithMinion(s, "player", s.player.board[0].uid, { side: "enemy", type: "minion", uid: "e-taunt" });
  assert.equal(clash.ok, true);
  assert.equal(s.player.board.length, 1);
  const cerb = s.enemy.board.find((m) => m.uid === "e-taunt");
  assert.equal(cerb.hp, 1);

  // Finish Cerberus with 1/3 Squire -> Cerberus dies, hero becomes attackable
  assert.equal(attackWithMinion(s, "player", s.player.board[0].uid, { side: "enemy", type: "minion", uid: "e-taunt" }).ok, true);
  assert.equal(s.enemy.board.length, 1);
  assert.ok(validAttackTargets(s, "player").some((t) => t.type === "hero"));
});

test("one-time On-Play skills resolve cleanly (targeted damage, weaken, AoE, heal, empty-board fallback)", () => {
  const s = createDuelState({ playerLeader: "athena", enemyLeader: "hades", seed: 303 });
  confirmMulligan(s, []);
  s.player.mana = 10;
  s.player.hp = 24;

  // Targeted enemy-minion unit (heracles-champion) needs NO target when enemy board is empty
  assert.equal(cardNeedsTarget(s, "player", "heracles-champion"), null);
  s.player.hand = [{ uid: "h1", cardId: "heracles-champion" }];
  assert.equal(playCard(s, "player", 0).ok, true);
  assert.equal(s.player.board.length, 1);

  // Now put an enemy 7/7 Kronos on board and play Medusa Stalker (sets atk -> 1)
  s.enemy.board = [
    { uid: "e-kronos", cardId: "kronos-titan", name: "泰坦王克洛諾斯", art: DUEL_CARDS["kronos-titan"].art, faction: "underworld", cost: 6, atk: 7, baseAtk: 7, hp: 7, maxHp: 7, taunt: true, summoningSick: false, attacked: false },
  ];
  s.player.mana = 10;
  s.player.hand = [
    { uid: "h2", cardId: "medusa-stalker" },
    { uid: "h3", cardId: "apollo-archer" },
    { uid: "h4", cardId: "aegis-vanguard" },
  ];

  assert.equal(cardNeedsTarget(s, "player", "medusa-stalker"), "enemy-minion");
  assert.equal(playCard(s, "player", 0, { side: "enemy", type: "minion", uid: "e-kronos" }).ok, true);
  assert.equal(s.enemy.board[0].atk, 1);

  // Apollo Archer deals 2 damage to Kronos (7 -> 5)
  assert.equal(playCard(s, "player", 0, { side: "enemy", type: "minion", uid: "e-kronos" }).ok, true);
  assert.equal(s.enemy.board[0].hp, 5);

  // Aegis Vanguard heals player hero by 2 (24 -> 26)
  assert.equal(playCard(s, "player", 0).ok, true);
  assert.equal(s.player.hp, 26);
  assert.ok(s.player.stats.skillsTriggered >= 3);
});

test("AI executes full turn cleanly and lethal blow records MVP card & victory event", () => {
  const s = createDuelState({ playerLeader: "zeus", enemyLeader: "hades", seed: 404 });
  confirmMulligan(s, []);
  endTurn(s);

  const steps = playFullAiTurn(s, "enemy");
  assert.ok(steps >= 1);
  assert.equal(s.active, "player");
  assert.equal(s.turn, 2);

  // Trigger a lethal On-Play skill (Achilles Legend deals 3 to enemy hero)
  drainEvents(s);
  s.enemy.hp = 3;
  s.player.mana = 6;
  s.player.hand = [{ uid: "h-fin", cardId: "achilles-legend" }];
  assert.equal(playCard(s, "player", 0).ok, true);
  assert.equal(s.winner, "player");
  assert.equal(s.lethalCardId, "achilles-legend");

  const mvp = getMatchMvp(s);
  assert.equal(mvp.card.id, "achilles-legend");
  const evts = drainEvents(s);
  assert.ok(evts.some((e) => e.kind === "victory" && e.winner === "player"));
});

test("card inspector metadata exposes full On-Play skill, Taunt keyword, and live board stat changes", async () => {
  const { getCardInspectInfo } = await import("../js/duel-cards.js");
  const catalog = getCardInspectInfo("heracles-champion");
  assert.equal(catalog.name, "獅皮戰士赫拉克勒斯");
  assert.equal(catalog.skillName, "巨棒碎擊");
  assert.match(catalog.skillText, /3 點傷害/);
  assert.equal(catalog.keywords.length, 1);
  assert.equal(catalog.keywords[0].label, "守護");
  assert.equal(catalog.isLive, false);

  const live = getCardInspectInfo("kronos-titan", { atk: 1, hp: 4, maxHp: 7, taunt: true });
  assert.equal(live.isLive, true);
  assert.equal(live.atk, 1);
  assert.equal(live.baseAtk, 7);
  assert.equal(live.hp, 4);
  assert.equal(live.maxHp, 7);
  assert.equal(live.legendary, true);
});

test("Poseidon Deep-Sea units resolve ifAllyBuffSelf and summonTokenCount cleanly", () => {
  const s = createDuelState({ playerLeader: "poseidon", enemyLeader: "hades", seed: 505 });
  confirmMulligan(s, []);
  s.player.mana = 10;
  s.player.hand = [
    { uid: "h1", cardId: "triton-scout" },
    { uid: "h2", cardId: "poseidon-myrmidon" },
    { uid: "h3", cardId: "kraken-leviathan" },
  ];

  // Triton Scout (1/2) summons 1/1 Tide Sprite -> 2 units on board
  assert.equal(playCard(s, "player", 0).ok, true);
  assert.equal(s.player.board.length, 2);
  assert.equal(s.player.board[1].cardId, "tide-sprite-token");

  // Poseidon Myrmidon (3/3) triggers ifAllyBuffSelf (+2/+1 -> 5/4) since allies exist
  assert.equal(playCard(s, "player", 0).ok, true);
  const myrm = s.player.board.find((m) => m.cardId === "poseidon-myrmidon");
  assert.equal(myrm.atk, 5);
  assert.equal(myrm.hp, 4);

  // Kraken Leviathan (6/7) summons up to 2 Sea Serpents capped by MAX_BOARD (5) -> fills 3 -> 5
  assert.equal(playCard(s, "player", 0).ok, true);
  assert.equal(s.player.board.length, 5);
  assert.equal(s.player.board.filter((m) => m.cardId === "sea-serpent-token").length, 1);
});

test("online PvP serialization, perspective swap, room code, and Firebase config validation work offline", async () => {
  const {
    deserializeDuelState,
    generateRoomCode,
    normalizeRoomCode,
    serializeDuelState,
    swapDuelPerspective,
  } = await import("../js/duel-online.js");
  const { isValidFirebaseConfig, loadFirebaseConfig, saveFirebaseConfig, clearFirebaseConfig } = await import("../js/firebase-config.js");

  const code = generateRoomCode(482);
  assert.match(code, /^[A-Z]{3}-\d{3}$/);
  assert.equal(normalizeRoomCode("  oly-482! "), "OLY-482");

  const s = createDuelState({ playerLeader: "poseidon", enemyLeader: "zeus", seed: 606 });
  confirmMulligan(s, []);
  const json = serializeDuelState(s);
  const restored = deserializeDuelState(json);
  assert.equal(restored.player.leaderId, "poseidon");
  assert.equal(restored.enemy.leaderId, "zeus");
  assert.equal(typeof restored.rng, "function");

  const guestView = swapDuelPerspective(restored);
  assert.equal(guestView.player.leaderId, "zeus");
  assert.equal(guestView.enemy.leaderId, "poseidon");
  assert.equal(guestView.active, "enemy");

  // Firebase config validator & storage round-trip
  assert.equal(isValidFirebaseConfig({ apiKey: "short" }), false);
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };
  const goodJson = JSON.stringify({
    apiKey: "AIzaSyExampleKey123456",
    projectId: "kinboard-duel",
    appId: "1:123456:web:abcdef",
  });
  assert.equal(saveFirebaseConfig(goodJson, fakeStorage).ok, true);
  assert.equal(loadFirebaseConfig(fakeStorage).projectId, "kinboard-duel");
  clearFirebaseConfig(fakeStorage);
  assert.equal(loadFirebaseConfig(fakeStorage), null);
});

test("attack and death events carry faction, amount, and targetTaunt metadata for combat VFX and Foley SFX", () => {
  const s = createDuelState({ playerLeader: "poseidon", enemyLeader: "hades", seed: 707 });
  confirmMulligan(s, []);
  s.player.board = [
    { uid: "p-att", cardId: "kraken-leviathan", name: "深淵海皇巨獸克拉肯", art: DUEL_CARDS["kraken-leviathan"].art, faction: "ocean", cost: 6, atk: 6, baseAtk: 6, hp: 7, maxHp: 7, taunt: true, summoningSick: false, attacked: false },
  ];
  s.enemy.board = [
    { uid: "e-def", cardId: "cerberus-pup", name: "地獄三頭犬幼獸", art: DUEL_CARDS["cerberus-pup"].art, faction: "underworld", cost: 3, atk: 3, baseAtk: 3, hp: 4, maxHp: 4, taunt: true, summoningSick: false, attacked: false },
  ];
  drainEvents(s);
  const res = attackWithMinion(s, "player", "p-att", { side: "enemy", type: "minion", uid: "e-def" });
  assert.equal(res.ok, true);
  const evts = drainEvents(s);
  const atk = evts.find((e) => e.kind === "attack");
  const death = evts.find((e) => e.kind === "death");
  assert.ok(atk);
  assert.equal(atk.attackerFaction, "ocean");
  assert.equal(atk.amount, 6);
  assert.equal(atk.targetTaunt, true);
  assert.ok(death);
  assert.equal(death.uid, "e-def");
  assert.equal(death.faction, "underworld");
});

test("all leaders and cards reference existing JPEG art on disk, and all 4 leaders + 10 Olympus units have 100% unique art", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { DUEL_LEADER_LIST } = await import("../js/duel-cards.js");
  const rootDir = path.resolve(import.meta.dirname, "..");

  const leaderArts = new Set();
  for (const leader of DUEL_LEADER_LIST) {
    const abs = path.resolve(rootDir, leader.art);
    assert.ok(fs.existsSync(abs), `Missing leader art: ${leader.art}`);
    assert.ok(fs.statSync(abs).size > 10000, `Leader art too small: ${leader.art}`);
    leaderArts.add(leader.art);
  }
  assert.equal(leaderArts.size, 4, "All 4 leaders must have unique art");

  const olympusArts = new Set();
  for (const card of Object.values(DUEL_CARDS)) {
    const abs = path.resolve(rootDir, card.art);
    assert.ok(fs.existsSync(abs), `Missing card art: ${card.art}`);
    assert.ok(fs.statSync(abs).size > 10000, `Card art too small: ${card.art}`);
    if (card.faction === "olympus" && !card.token) {
      olympusArts.add(card.art);
    }
  }
  assert.equal(olympusArts.size, 10, "All 10 Olympus collectible units must have 100% unique art");
});




