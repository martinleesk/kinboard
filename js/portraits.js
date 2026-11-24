import { HEROES } from "./heroes.js";

export const MODE_ART = {
  solo: "./assets/heroes/heracles.jpg",
  online: "./assets/ui/board-heaven.jpg",
};

/** Scenic plate behind the codex mesh. Poseidon's sea is a still cropped from the world plate. */
const CODEX_BACKDROP = {
  zeus: "./assets/ui/board-heaven.jpg",
  athena: "./assets/ui/board-heaven.jpg",
  heracles: "./assets/ui/board-mortal.jpg",
  perseus: "./assets/ui/board-mortal.jpg",
  hades: "./assets/ui/board-hell.jpg",
  poseidon: "./assets/ui/board-sea.jpg",
};

export function codexBackdrop(heroId) {
  return CODEX_BACKDROP[heroId] || CODEX_BACKDROP.zeus;
}

/** One bust crop for every codex card, aimed at the painted face rather than the statue beside it. */
const CODEX_FACE = {
  heracles: "28% 24%",
  perseus: "32% 18%",
  zeus: "26% 20%",
  hades: "38% 26%",
  poseidon: "50% 8%",
  athena: "44% 7%",
};

export function codexFace(heroId) {
  return CODEX_FACE[heroId] || "center 18%";
}

/** Head crops and transparent full figures for the six locked heroes on the select screen. */
const SELECT_ART = ["heracles", "perseus", "zeus", "poseidon", "athena", "hades"];

export function selectFace(heroId) {
  return SELECT_ART.includes(heroId) ? `./assets/select/${heroId}-face.jpg` : "";
}

export function selectCut(heroId) {
  return SELECT_ART.includes(heroId) ? `./assets/select/${heroId}-cut.png` : "";
}

/** Steam avatar, the six painted portraits, and the marble figures already in the repo. */
export function portraitCatalog(steamAvatar) {
  const list = [];
  if (steamAvatar) list.push({ id: "steam", label: "Steam", src: steamAvatar, kind: "photo" });
  for (const hero of HEROES) {
    if (!hero.portrait) continue;
    list.push({ id: hero.id, label: hero.name, src: hero.portrait, kind: "hero" });
  }
  for (const hero of HEROES) {
    if (!hero.figure) continue;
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

