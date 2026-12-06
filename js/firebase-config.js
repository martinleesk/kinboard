/**
 * Kinboard Duel — Firebase Free-Tier Web Config Loader (Zero-Build ESM).
 *
 * How to activate real cross-device Friends & 1v1 Online Rooms:
 * Option 1 (Fastest): Open 《神裔對決》 -> 系統設定 -> 貼上 Firebase Web App Config JSON 並啟用。
 * Option 2 (Permanent for all players): Fill FIREBASE_DEFAULT_CONFIG below and deploy firestore.rules.
 *
 * Note: Firebase Web API keys are public client identifiers (not server secrets);
 * real security is enforced by `firestore.rules` + Anonymous Authentication.
 */

export const FIREBASE_CONFIG_STORAGE_KEY = "kinboard_duel_firebase_cfg_v1";

export const FIREBASE_DEFAULT_CONFIG = null;
/* Example:
export const FIREBASE_DEFAULT_CONFIG = {
  apiKey: "AIza...",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  appId: "1:123456:web:abcdef",
};
*/

export function isValidFirebaseConfig(cfg) {
  return Boolean(
    cfg
    && typeof cfg === "object"
    && typeof cfg.apiKey === "string" && cfg.apiKey.trim().length >= 10
    && typeof cfg.projectId === "string" && cfg.projectId.trim().length >= 3
    && typeof cfg.appId === "string" && cfg.appId.trim().length >= 6
  );
}

export function loadFirebaseConfig(storage = null) {
  if (isValidFirebaseConfig(FIREBASE_DEFAULT_CONFIG)) {
    return FIREBASE_DEFAULT_CONFIG;
  }
  const store = storage || (typeof globalThis !== "undefined" ? globalThis.localStorage : null);
  if (!store) return null;
  try {
    const raw = store.getItem(FIREBASE_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidFirebaseConfig(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveFirebaseConfig(rawInput, storage = null) {
  const store = storage || (typeof globalThis !== "undefined" ? globalThis.localStorage : null);
  let parsed = rawInput;
  if (typeof rawInput === "string") {
    try {
      parsed = JSON.parse(rawInput.trim());
    } catch {
      return { ok: false, reason: "invalid-json" };
    }
  }
  if (!isValidFirebaseConfig(parsed)) {
    return { ok: false, reason: "missing-fields" };
  }
  const clean = {
    apiKey: parsed.apiKey.trim(),
    authDomain: String(parsed.authDomain || `${parsed.projectId.trim()}.firebaseapp.com`).trim(),
    projectId: parsed.projectId.trim(),
    appId: parsed.appId.trim(),
  };
  if (store) {
    try {
      store.setItem(FIREBASE_CONFIG_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      return { ok: false, reason: "storage-error" };
    }
  }
  return { ok: true, config: clean };
}

export function clearFirebaseConfig(storage = null) {
  const store = storage || (typeof globalThis !== "undefined" ? globalThis.localStorage : null);
  if (store) {
    try { store.removeItem(FIREBASE_CONFIG_STORAGE_KEY); } catch { /* ignore */ }
  }
}
