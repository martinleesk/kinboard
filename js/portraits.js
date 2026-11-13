import { HEROES } from "./heroes.js";

const REALM_SCENE = {
  heaven: "./assets/ui/board-heaven.jpg",
  hell: "./assets/ui/board-hell.jpg",
  mortal: "./assets/ui/board-mortal.jpg",
};

export const STORY_ART = {
  odyssey: "./assets/tiles/harbor.jpg",
  perseus: "./assets/tiles/labyrinth.jpg",
  troy: "./assets/tiles/stronghold.jpg",
  underworld: "./assets/tiles/underworld.jpg",
  fleece: "./assets/tiles/grove.jpg",
  titan: "./assets/ui/board-heaven.jpg",
};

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

export function realmScene(realm) {
  return REALM_SCENE[realm] || REALM_SCENE.mortal;
}
