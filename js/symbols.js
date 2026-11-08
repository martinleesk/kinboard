/** Shared marks. A tile's bottom-left sigil pulls the explore card with the same mark. */
export const SYMBOLS = {
  flame: { id: "flame", name: "烽火" },
  trident: { id: "trident", name: "三叉戟" },
  bolt: { id: "bolt", name: "雷電" },
  laurel: { id: "laurel", name: "月桂" },
  column: { id: "column", name: "石柱" },
  shield: { id: "shield", name: "青銅盾" },
  helm: { id: "helm", name: "頭盔" },
  olive: { id: "olive", name: "橄欖" },
  ship: { id: "ship", name: "船" },
  maze: { id: "maze", name: "迷宮" },
  wave: { id: "wave", name: "海浪" },
};

const PATHS = {
  flame: "M16 4c2 6-2 8-2 12a6 6 0 0 0 12 0c0-4-4-6-2-12-2 3-4 3-6 0-2 3-4 3-2 0z",
  trident: "M16 4v24M10 8c0 4 2 6 6 6s6-2 6-6M16 14v2",
  bolt: "M18 2 L8 18h8l-2 12 12-16h-8z",
  laurel: "M16 26c-6-2-8-8-6-12 4 2 6 6 6 12zm0 0c6-2 8-8 6-12-4 2-6 6-6 12zM16 8v18",
  column: "M10 6h12M12 6v18M20 6v18M9 24h14M11 6V4h10v2",
  shield: "M16 3l10 4v8c0 7-4 12-10 14C10 27 6 22 6 15V7z",
  helm: "M8 16v-2a8 8 0 0 1 16 0v2M6 16h20v4H6zM16 8v4",
  olive: "M16 26V8M16 14c4-4 8-2 8 2s-4 4-8 2zm0 0c-4-4-8-2-8 2s4 4 8 2z",
  ship: "M6 20h20l-3 6H9zM16 20V8M16 10h8l-2 4",
  maze: "M6 6h20v20H6zM10 10h12v12H10zM14 14h4v4",
  wave: "M4 13c3 0 3-5 6-5s3 5 6 5 3-5 6-5 3 5 6 5M4 22c3 0 3-5 6-5s3 5 6 5 3-5 6-5 3 5 6 5",
};

export function symbolSrc(id, stroke = "#8d6a2f") {
  const path = PATHS[id];
  if (!path) return "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="${path}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
