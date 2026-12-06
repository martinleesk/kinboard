/**
 * Kinboard Duel — Zero-Build Firebase Free-Tier Online Multiplayer & Friends Engine.
 *
 * Architecture:
 * - Pure helpers (`generateRoomCode`, `serializeDuelState`, `deserializeDuelState`, `perspectiveForGuest`)
 *   have zero DOM/network dependencies and are unit-tested via `node --test`.
 * - Firebase SDK v10 modular ESM is dynamically imported from official Google CDN
 *   (`https://www.gstatic.com/firebasejs/10.14.1/`) ONLY when a valid Firebase Web Config is provided.
 * - Falls back gracefully to local offline mode when unconfigured.
 */

import { createRng } from "./duel-engine.js";
import { loadFirebaseConfig } from "./firebase-config.js";

const FB_VER = "10.14.1";
const FB_BASE = `https://www.gstatic.com/firebasejs/${FB_VER}`;

let fbSdk = null;
let fbApp = null;
let fbAuth = null;
let fbDb = null;
let currentUser = null;
let activeRoomUnsub = null;

// --- Pure Helpers (100% testable in Node) ---

const ROOM_PREFIX = ["OLY", "STY", "SEA", "SKY", "GOD"];

export function generateRoomCode(seedNum = null) {
  const n = seedNum != null ? Math.abs(Math.floor(seedNum)) : Math.floor(Math.random() * 900000);
  const pre = ROOM_PREFIX[n % ROOM_PREFIX.length];
  const digits = String(100 + (n % 900));
  return `${pre}-${digits}`;
}

export function normalizeRoomCode(input) {
  return String(input || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12);
}

/**
 * Strips non-JSON fields (rng function) so a Duel state can be synced over Firestore.
 */
export function serializeDuelState(state) {
  const { rng: _rng, events: _events, ...plain } = state;
  return JSON.stringify(plain);
}

/**
 * Restores a serialized Duel state and re-attaches a deterministic RNG.
 */
export function deserializeDuelState(jsonStr) {
  const parsed = typeof jsonStr === "string" ? JSON.parse(jsonStr) : jsonStr;
  if (!parsed || typeof parsed !== "object" || !parsed.player || !parsed.enemy) {
    throw new Error("Invalid duel state payload");
  }
  return {
    ...parsed,
    rng: createRng((parsed.seed || 1337) + (parsed.turn || 0) * 31 + (parsed.log?.length || 0)),
    events: [],
  };
}

/**
 * Swaps `player` <-> `enemy` perspectives so the Guest sees themselves at the bottom
 * while the canonical room state stored in Firestore always uses Host = `player`, Guest = `enemy`.
 */
export function swapDuelPerspective(state) {
  const flipSide = (s) => (s === "player" ? "enemy" : s === "enemy" ? "player" : s);
  return {
    ...state,
    active: flipSide(state.active),
    winner: flipSide(state.winner),
    player: state.enemy,
    enemy: state.player,
    log: (state.log || []).map((entry) => ({
      ...entry,
      side: entry.side ? flipSide(entry.side) : entry.side,
    })),
    history: (state.history || []).map((entry) => ({
      ...entry,
      side: entry.side ? flipSide(entry.side) : entry.side,
    })),
  };
}

// --- Lazy Firebase v10 Modular Client (Browser Runtime) ---

async function ensureFirebaseLoaded(config) {
  if (fbDb && fbAuth && fbSdk) return { sdk: fbSdk, auth: fbAuth, db: fbDb };
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${FB_BASE}/firebase-app.js`),
    import(`${FB_BASE}/firebase-auth.js`),
    import(`${FB_BASE}/firebase-firestore.js`),
  ]);
  fbSdk = { ...appMod, ...authMod, ...fsMod };
  fbApp = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(config);
  fbAuth = authMod.getAuth(fbApp);
  fbDb = fsMod.getFirestore(fbApp);
  return { sdk: fbSdk, auth: fbAuth, db: fbDb };
}

export function getOnlineStatus() {
  const cfg = loadFirebaseConfig();
  return {
    configured: Boolean(cfg),
    connected: Boolean(currentUser && fbDb),
    projectId: cfg?.projectId || null,
    authUid: currentUser?.uid || null,
  };
}

export async function connectFirebaseOnline(profile, selectedDeckId = "preset-athena") {
  const cfg = loadFirebaseConfig();
  if (!cfg) return { ok: false, reason: "not-configured" };
  try {
    const { sdk, auth, db } = await ensureFirebaseLoaded(cfg);
    if (!auth.currentUser) {
      const cred = await sdk.signInAnonymously(auth);
      currentUser = cred.user;
    } else {
      currentUser = auth.currentUser;
    }

    const now = Date.now();
    const userPayload = {
      nickname: String(profile.nickname || "").trim().slice(0, 20) || "神域旅者",
      kbUid: String(profile.uid || "").trim().slice(0, 20) || "KB-1000-OLY",
      title: String(profile.title || "").trim().slice(0, 24) || "奧林匹斯新星",
      avatarLeader: ["athena", "zeus", "hades", "poseidon"].includes(profile.avatarLeader) ? profile.avatarLeader : "athena",
      presetDeckId: String(selectedDeckId || "preset-athena").trim().slice(0, 40) || "preset-athena",
      updatedAt: now,
    };

    await sdk.setDoc(sdk.doc(db, "users", currentUser.uid), userPayload, { merge: true });
    await sdk.setDoc(sdk.doc(db, "uidIndex", userPayload.kbUid), {
      uid: currentUser.uid,
      ...userPayload,
    }, { merge: true });

    return { ok: true, authUid: currentUser.uid, projectId: cfg.projectId };
  } catch (err) {
    return { ok: false, reason: "connect-failed", message: err?.message || String(err) };
  }
}

export async function lookupCloudFriend(kbUid) {
  if (!fbDb || !fbSdk || !currentUser) return { ok: false, reason: "offline" };
  const clean = String(kbUid || "").trim().toUpperCase();
  try {
    const snap = await fbSdk.getDoc(fbSdk.doc(fbDb, "uidIndex", clean));
    if (!snap.exists()) return { ok: false, reason: "not-found" };
    return { ok: true, user: snap.data() };
  } catch (err) {
    return { ok: false, reason: "lookup-error", message: err?.message || String(err) };
  }
}

export async function saveCloudFriend(friend) {
  if (!fbDb || !fbSdk || !currentUser || !friend?.uid) return false;
  try {
    await fbSdk.setDoc(fbSdk.doc(fbDb, "users", currentUser.uid, "friends", friend.uid), {
      kbUid: String(friend.uid).trim().slice(0, 20),
      nickname: String(friend.nickname || "").trim().slice(0, 20) || "神域戰友",
      avatarLeader: ["athena", "zeus", "hades", "poseidon"].includes(friend.avatarLeader) ? friend.avatarLeader : "athena",
      presetDeckId: String(friend.presetDeckId || "preset-athena").trim().slice(0, 40) || "preset-athena",
      addedAt: Date.now(),
    }, { merge: true });
    return true;
  } catch {
    return false;
  }
}

export async function createOnlineRoom(hostProfile, hostDeck, initialDuelState) {
  if (!fbDb || !fbSdk || !currentUser) return { ok: false, reason: "offline" };
  const roomCode = generateRoomCode();
  try {
    const payload = {
      roomCode,
      hostUid: currentUser.uid,
      guestUid: null,
      hostName: String(hostProfile.nickname || "").trim().slice(0, 20) || "房主",
      guestName: "",
      hostLeader: hostDeck.leaderId,
      guestLeader: "hades",
      status: "waiting",
      turnSeq: 0,
      activeSide: "player",
      gameStateJson: serializeDuelState(initialDuelState),
      updatedAt: Date.now(),
    };
    await fbSdk.setDoc(fbSdk.doc(fbDb, "rooms", roomCode), payload);
    return { ok: true, roomCode, role: "host" };
  } catch (err) {
    return { ok: false, reason: "create-room-failed", message: err?.message || String(err) };
  }
}

export async function joinOnlineRoom(rawCode, guestProfile, guestDeck, buildMatchState) {
  if (!fbDb || !fbSdk || !currentUser) return { ok: false, reason: "offline" };
  const roomCode = normalizeRoomCode(rawCode);
  if (roomCode.length < 5) return { ok: false, reason: "invalid-code" };
  try {
    const ref = fbSdk.doc(fbDb, "rooms", roomCode);
    const snap = await fbSdk.getDoc(ref);
    if (!snap.exists()) return { ok: false, reason: "room-not-found" };
    const room = snap.data();
    if (room.status !== "waiting" || room.guestUid) return { ok: false, reason: "room-full" };
    if (room.hostUid === currentUser.uid) return { ok: false, reason: "self-room" };

    const hostState = deserializeDuelState(room.gameStateJson);
    const liveState = buildMatchState({
      hostLeader: room.hostLeader,
      hostDeckCards: hostState.player.deck.concat(hostState.player.hand.map((h) => h.cardId)),
      guestLeader: guestDeck.leaderId,
      guestDeckCards: guestDeck.cards,
    });

    await fbSdk.updateDoc(ref, {
      guestUid: currentUser.uid,
      guestName: String(guestProfile.nickname || "").trim().slice(0, 20) || "挑戰者",
      guestLeader: guestDeck.leaderId,
      status: "playing",
      turnSeq: 1,
      activeSide: liveState.active,
      gameStateJson: serializeDuelState(liveState),
      updatedAt: Date.now(),
    });
    return { ok: true, roomCode, role: "guest", state: liveState };
  } catch (err) {
    return { ok: false, reason: "join-room-failed", message: err?.message || String(err) };
  }
}

export function subscribeOnlineRoom(roomCode, onRoomData) {
  unsubscribeOnlineRoom();
  if (!fbDb || !fbSdk || !currentUser) return () => {};
  const ref = fbSdk.doc(fbDb, "rooms", normalizeRoomCode(roomCode));
  activeRoomUnsub = fbSdk.onSnapshot(ref, (snap) => {
    if (!snap.exists()) return;
    onRoomData(snap.data());
  });
  return unsubscribeOnlineRoom;
}

export function unsubscribeOnlineRoom() {
  if (activeRoomUnsub) {
    try { activeRoomUnsub(); } catch { /* ignore */ }
    activeRoomUnsub = null;
  }
}

export async function closeOnlineRoom(roomCode) {
  unsubscribeOnlineRoom();
  if (!fbDb || !fbSdk || !currentUser || !roomCode) return false;
  try {
    const ref = fbSdk.doc(fbDb, "rooms", normalizeRoomCode(roomCode));
    await fbSdk.updateDoc(ref, { status: "finished", updatedAt: Date.now() });
    return true;
  } catch {
    return false;
  }
}

export async function pushOnlineRoomState(roomCode, canonicalState, turnSeq) {
  if (!fbDb || !fbSdk || !currentUser) return { ok: false, reason: "offline" };
  try {
    const ref = fbSdk.doc(fbDb, "rooms", normalizeRoomCode(roomCode));
    await fbSdk.updateDoc(ref, {
      status: canonicalState.winner ? "finished" : "playing",
      turnSeq,
      activeSide: canonicalState.active,
      gameStateJson: serializeDuelState(canonicalState),
      updatedAt: Date.now(),
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: "sync-failed", message: err?.message || String(err) };
  }
}
