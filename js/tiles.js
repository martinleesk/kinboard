/** Chart tiles. Rows above the start are heaven, the start row is the mortal world, rows below are hell. */
export const REALMS = {
  heaven: { id: "heaven", name: "天界" },
  mortal: { id: "mortal", name: "人界" },
  hell: { id: "hell", name: "地獄" },
};

export function realmAt(y) {
  if (y < 0) return "heaven";
  if (y > 0) return "hell";
  return "mortal";
}

export const TILES = {
  sanctum: {
    id: "sanctum",
    name: "雲壇",
    realm: "heaven",
    terrain: "land",
    symbol: "laurel",
    art: "./assets/tiles/sanctum.jpg",
    hint: "白石壇停在雲上。",
  },
  temple: {
    id: "temple",
    name: "神殿",
    realm: "heaven",
    terrain: "land",
    symbol: "column",
    art: "./assets/tiles/temple.jpg",
    hint: "柱廊還站在光裡。",
  },
  mountain: {
    id: "mountain",
    name: "雲峰",
    realm: "heaven",
    terrain: "land",
    symbol: "bolt",
    art: "./assets/tiles/mountain.jpg",
    hint: "雷停在雪線上。",
  },
  aether: {
    id: "aether",
    name: "天海",
    realm: "heaven",
    terrain: "sea",
    symbol: "wave",
    art: "./assets/tiles/aether.jpg",
    hint: "雲下的水，踏不上去。",
  },
  stronghold: {
    id: "stronghold",
    name: "要塞",
    realm: "mortal",
    terrain: "land",
    symbol: "shield",
    art: "./assets/tiles/stronghold.jpg",
    hint: "出航的石堡。",
  },
  coast: {
    id: "coast",
    name: "海岸",
    realm: "mortal",
    terrain: "land",
    symbol: "ship",
    art: "./assets/tiles/coast.jpg",
    hint: "第一道可以走的潮線。",
  },
  plain: {
    id: "plain",
    name: "平原",
    realm: "mortal",
    terrain: "land",
    symbol: "olive",
    art: "./assets/tiles/plain.jpg",
    hint: "麥浪與土路。",
  },
  city: {
    id: "city",
    name: "城邦",
    realm: "mortal",
    terrain: "land",
    symbol: "helm",
    art: "./assets/tiles/city.jpg",
    hint: "圍城的故事還沒寫完。",
    stubStory: "troy",
  },
  island: {
    id: "island",
    name: "島嶼",
    realm: "mortal",
    terrain: "land",
    symbol: "flame",
    art: "./assets/tiles/island.jpg",
    hint: "與大陸相連的一座島。",
  },
  grove: {
    id: "grove",
    name: "橄欖林",
    realm: "mortal",
    terrain: "land",
    symbol: "olive",
    art: "./assets/tiles/grove.jpg",
    hint: "銀綠的葉子擋風。",
  },
  harbor: {
    id: "harbor",
    name: "港灣",
    realm: "mortal",
    terrain: "land",
    symbol: "ship",
    art: "./assets/tiles/harbor.jpg",
    hint: "石埠與收起的帆。",
  },
  ocean: {
    id: "ocean",
    name: "滄海",
    realm: "mortal",
    terrain: "sea",
    symbol: "wave",
    art: "./assets/tiles/ocean.jpg",
    hint: "開闊的水，不能當路。",
  },
  labyrinth: {
    id: "labyrinth",
    name: "迷宮",
    realm: "hell",
    terrain: "land",
    symbol: "maze",
    art: "./assets/tiles/labyrinth.jpg",
    hint: "斬怪的故事還沒寫完。",
    stubStory: "perseus",
    foe: { name: "迷宮獸", hp: 5, atk: 2, token: "獸" },
  },
  underworld: {
    id: "underworld",
    name: "冥界門",
    realm: "hell",
    terrain: "land",
    symbol: "trident",
    art: "./assets/tiles/underworld.jpg",
    hint: "冥途的故事還沒寫完。",
    stubStory: "underworld",
  },
  ruins: {
    id: "ruins",
    name: "遺址",
    realm: "hell",
    terrain: "land",
    symbol: "column",
    art: "./assets/tiles/ruins.jpg",
    hint: "斷柱後面有東西在動。",
    foe: { name: "遺址殘影", hp: 4, atk: 1, token: "影" },
  },
  styx: {
    id: "styx",
    name: "冥河",
    realm: "hell",
    terrain: "sea",
    symbol: "wave",
    art: "./assets/tiles/styx.jpg",
    hint: "黑水是阻隔，不是路。",
  },
};

export const TILE_LIST = Object.values(TILES);

export const DISCOVER_POOLS = {
  heaven: ["sanctum", "temple", "mountain", "aether"],
  mortal: ["plain", "city", "island", "grove", "harbor", "coast", "ocean"],
  hell: ["labyrinth", "underworld", "ruins", "styx"],
};

export function discoverCount(discover) {
  return ["heaven", "mortal", "hell"].reduce((sum, realm) => sum + (discover?.[realm]?.length || 0), 0);
}

export function isLandType(typeId) {
  return TILES[typeId]?.terrain === "land";
}
