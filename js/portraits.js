import { HEROES } from "./heroes.js";

export const MODE_ART = {
  solo: "./assets/heroes/heracles.jpg",
  online: "./assets/ui/board-heaven.jpg",
};

/** Steam avatar, the six painted portraits, and the marble figures already in the repo. */
export function portraitCatalog(steamAvatar) {
  const list = [];
  if (steamAvatar) list.push({ id: "steam", label: "Steam", src: steamAvatar, kind: "photo" });
  for (const hero of HEROES) {
    list.push({ id: hero.id, label: hero.name, src: hero.portrait, kind: "hero" });
  }
  for (const hero of HEROES) {
    list.push({ id: `marble-${hero.id}`, label: `大理石·${hero.name}`, src: hero.figure, kind: "marble" });
  }
  list.push({ id: "oracle", label: "神諭", src: "./assets/pieces/oracle.png", kind: "marble" });
  return list;
}

export function resolvePortrait(catalog, portraitId) {
  return catalog.find((item) => item.id === portraitId)
    || catalog.find((item) => item.id === "zeus")
    || catalog[0];
}

export function applyPortrait(dossier, portraitId, catalog) {
  const match = catalog.find((item) => item.id === portraitId);
  if (!match) return { ok: false, reason: "沒有這張頭像。" };
  return { ok: true, dossier: { ...dossier, portraitId: match.id } };
}

