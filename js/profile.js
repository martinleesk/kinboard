export const DOSSIER_KEY = "kinboard.dossier";

const RESULT_LABEL = { win: "勝", loss: "敗", ended: "中途結束" };

export function emptyDossier() {
  return {
    displayName: "",
    title: "",
    played: 0,
    wins: 0,
    losses: 0,
    recent: [],
    portraitId: "zeus",
  };
}

export function memoryStore(seed = {}) {
  const box = { ...seed };
  return {
    get(key) {
      return Object.prototype.hasOwnProperty.call(box, key) ? box[key] : null;
    },
    set(key, value) {
      box[key] = String(value);
    },
  };
}

export function browserStore() {
  const storage = globalThis.localStorage;
  return {
    get(key) {
      try {
        return storage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        storage?.setItem(key, String(value));
      } catch {
        /* private mode or a blocked store */
      }
    },
  };
}

export function loadDossier(store) {
  const raw = store.get(DOSSIER_KEY);
  if (!raw) return emptyDossier();
  try {
    const data = JSON.parse(raw);
    return {
      displayName: typeof data.displayName === "string" ? data.displayName.slice(0, 16) : "",
      title: typeof data.title === "string" ? data.title.slice(0, 16) : "",
      played: Number(data.played) || 0,
      wins: Number(data.wins) || 0,
      losses: Number(data.losses) || 0,
      recent: Array.isArray(data.recent)
        ? data.recent.slice(0, 8).map((row) => ({
          ...row,
          traitors: Array.isArray(row?.traitors)
            ? row.traitors.filter((name) => typeof name === "string").slice(0, 4)
            : [],
        }))
        : [],
      portraitId: typeof data.portraitId === "string" && data.portraitId ? data.portraitId.slice(0, 40) : "zeus",
    };
  } catch {
    return emptyDossier();
  }
}

export function saveDossier(store, dossier) {
  store.set(DOSSIER_KEY, JSON.stringify(dossier));
  return dossier;
}

export function updateIdentity(dossier, displayName, title) {
  const name = String(displayName ?? "").trim().slice(0, 16);
  const epithet = String(title ?? "").trim().slice(0, 16);
  if (!name) return { ok: false, reason: "名稱唔可以空白。" };
  if (!epithet) return { ok: false, reason: "稱號唔可以空白。" };
  return { ok: true, dossier: { ...dossier, displayName: name, title: epithet } };
}

export function recordMatch(dossier, entry) {
  const result = entry.result === "win" || entry.result === "loss" ? entry.result : "ended";
  const recent = [{
    heroId: entry.heroId || "",
    heroName: entry.heroName || "",
    result,
    label: RESULT_LABEL[result],
    traitors: Array.isArray(entry.traitors) ? entry.traitors.filter((name) => typeof name === "string").slice(0, 4) : [],
  }, ...(dossier.recent || [])].slice(0, 8);
  return {
    ...dossier,
    played: (dossier.played || 0) + 1,
    wins: (dossier.wins || 0) + (result === "win" ? 1 : 0),
    losses: (dossier.losses || 0) + (result === "loss" ? 1 : 0),
    recent,
  };
}

export function shownName(session) {
  const custom = session.profile?.displayName?.trim();
  if (custom) return custom;
  return session.steam?.name || "旅人";
}

export function shownTitle(session) {
  const title = session.profile?.title?.trim();
  return title || "未設稱號";
}
