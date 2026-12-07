import test from "node:test";
import assert from "node:assert/strict";

import {
  DECK_SIZE,
  PRESET_DECKS,
  addCardToCustomDeck,
  addFriendByUid,
  clonePresetToCustom,
  createDefaultMeta,
  deleteCustomDeck,
  exportDeckCode,
  importDeckCode,
  loadMeta,
  recordDuelResult,
  removeCardFromCustomDeck,
  removeFriendByUid,
  saveMeta,
  validateDeck,
} from "../js/duel-meta.js";
import { confirmMulligan, createDuelState, playCard } from "../js/duel-engine.js";

test("all 5 preset decks (including Poseidon Deep-Sea) are valid 20-card decks with proper mana curves", () => {
  assert.equal(PRESET_DECKS.length, 5);
  assert.ok(PRESET_DECKS.some((d) => d.id === "preset-poseidon" && d.leaderId === "poseidon"));
  for (const deck of PRESET_DECKS) {
    const check = validateDeck(deck.cards);
    assert.equal(check.valid, true, `Preset ${deck.id} must be valid`);
    assert.equal(check.count, DECK_SIZE);
    assert.equal(check.overLimit, 0);
    assert.equal(check.manaCurve.reduce((a, b) => a + b, 0), DECK_SIZE);
  }
});

test("custom deck builder enforces max 2 copies, 20-card limit, and round-trips deck codes", () => {
  const meta = createDefaultMeta(42);
  const custom = clonePresetToCustom(meta, "preset-athena");
  assert.equal(custom.preset, false);
  assert.equal(custom.cards.length, 20);

  // Full deck rejects adding another card
  assert.equal(addCardToCustomDeck(custom, "styx-wisp").ok, false);

  // Remove 2 cards and add 2 copies of styx-wisp; 3rd copy must be rejected
  assert.equal(removeCardFromCustomDeck(custom, "heracles-wrath").ok, true);
  assert.equal(removeCardFromCustomDeck(custom, "heracles-wrath").ok, true);
  assert.equal(custom.cards.length, 18);
  assert.equal(validateDeck(custom.cards).valid, false);

  assert.equal(addCardToCustomDeck(custom, "styx-wisp").ok, true);
  assert.equal(addCardToCustomDeck(custom, "styx-wisp").ok, true);
  assert.equal(addCardToCustomDeck(custom, "styx-wisp").ok, false);
  assert.equal(validateDeck(custom.cards).valid, true);

  // Export & import deck code
  const code = exportDeckCode(custom);
  assert.ok(code.startsWith("KBD1:"));
  const imported = importDeckCode(code);
  assert.equal(imported.ok, true);
  assert.equal(imported.deck.cards.length, 20);
  assert.equal(imported.deck.leaderId, custom.leaderId);

  // Delete custom deck
  meta.selectedDeckId = custom.id;
  assert.equal(deleteCustomDeck(meta, custom.id), true);
  assert.equal(meta.selectedDeckId, PRESET_DECKS[0].id);
});

test("recordDuelResult updates profile win/streak/damage/history and saves via storage adapter", () => {
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
  };

  const meta = createDefaultMeta(777);
  const s = createDuelState({ playerLeader: "athena", enemyLeader: "hades", seed: 99 });
  confirmMulligan(s, []);
  s.enemy.hp = 3;
  s.player.mana = 6;
  s.player.hand = [{ uid: "h1", cardId: "achilles-legend" }];
  assert.equal(playCard(s, "player", 0).ok, true);
  assert.equal(s.winner, "player");

  recordDuelResult(meta, s, "聖壁防陣");
  assert.equal(meta.profile.stats.matches, 1);
  assert.equal(meta.profile.stats.wins, 1);
  assert.equal(meta.profile.stats.winStreak, 1);
  assert.equal(meta.profile.stats.bestStreak, 1);
  assert.equal(meta.profile.stats.totalDamage, 3);
  assert.equal(meta.profile.recentMatches.length, 1);
  assert.equal(meta.profile.recentMatches[0].mvpCardId, "achilles-legend");

  // Persistence round-trip
  assert.equal(saveMeta(meta, fakeStorage), true);
  const reloaded = loadMeta(fakeStorage);
  assert.equal(reloaded.profile.uid, meta.profile.uid);
  assert.equal(reloaded.profile.stats.wins, 1);
});

test("friends prototype supports adding by UID, rejecting self/duplicates, and removing", () => {
  const meta = createDefaultMeta(123);
  assert.equal(addFriendByUid(meta, meta.profile.uid).ok, false);
  const res = addFriendByUid(meta, "KB-9988-ATH", "雅典戰友");
  assert.equal(res.ok, true);
  assert.equal(res.friend.nickname, "雅典戰友");
  assert.equal(addFriendByUid(meta, "kb-9988-ath").ok, false);
  assert.equal(removeFriendByUid(meta, "KB-9988-ATH"), true);
});

test("turn countdown timer defaults to 45s with 15s rope warning and BGM settings persist cleanly", async () => {
  const { TURN_TIMER_OPTIONS, getTurnTimerWarningThreshold } = await import("../js/duel-meta.js");
  assert.ok(TURN_TIMER_OPTIONS.some((o) => o.value === 45));
  assert.equal(getTurnTimerWarningThreshold(45), 15);
  assert.equal(getTurnTimerWarningThreshold(30), 12);
  assert.equal(getTurnTimerWarningThreshold(60), 15);
  assert.equal(getTurnTimerWarningThreshold(0), 0);

  const meta = createDefaultMeta(88);
  assert.equal(meta.settings.turnTimerSeconds, 45);
  assert.equal(meta.settings.bgmEnabled, true);
  assert.equal(meta.settings.bgmVolume, 48);
});

