/** Illustrated map tiles. Stronghold and the opening coast are placed at the start. */
export const TILES = {
  stronghold: {
    id: "stronghold",
    name: "要塞",
    art: "./assets/tiles/stronghold.svg",
    hint: "出航的石堡。",
  },
  coast: {
    id: "coast",
    name: "海岸",
    art: "./assets/tiles/coast.svg",
    hint: "第一道潮線。",
  },
  plain: {
    id: "plain",
    name: "平原",
    art: "./assets/tiles/plain.svg",
    hint: "麥浪與土路。",
  },
  temple: {
    id: "temple",
    name: "神殿",
    art: "./assets/tiles/temple.svg",
    hint: "柱廊還站著。",
  },
  city: {
    id: "city",
    name: "城邦",
    art: "./assets/tiles/city.svg",
    hint: "圍城的故事還沒寫完。",
    stubStory: "troy",
  },
  labyrinth: {
    id: "labyrinth",
    name: "迷宮",
    art: "./assets/tiles/labyrinth.svg",
    hint: "斬怪的故事還沒寫完。",
    stubStory: "perseus",
    foe: { name: "迷宮獸", hp: 5, atk: 2, token: "獸" },
  },
  island: {
    id: "island",
    name: "島嶼",
    art: "./assets/tiles/island.svg",
    hint: "海上有一座還在等人的島。",
  },
  underworld: {
    id: "underworld",
    name: "冥界門",
    art: "./assets/tiles/underworld.svg",
    hint: "冥途的故事還沒寫完。",
    stubStory: "underworld",
  },
  grove: {
    id: "grove",
    name: "橄欖林",
    art: "./assets/tiles/grove.svg",
    hint: "銀綠的葉子擋風。",
  },
  ruins: {
    id: "ruins",
    name: "遺址",
    art: "./assets/tiles/ruins.svg",
    hint: "斷柱後面有東西在動。",
    foe: { name: "遺址殘影", hp: 4, atk: 1, token: "影" },
  },
  harbor: {
    id: "harbor",
    name: "港灣",
    art: "./assets/tiles/harbor.svg",
    hint: "石埠與收起的帆。",
  },
  mountain: {
    id: "mountain",
    name: "石山",
    art: "./assets/tiles/mountain.svg",
    hint: "雪線以下的石坡。",
  },
};

export const TILE_LIST = Object.values(TILES);

export const DISCOVER_POOL = [
  "plain",
  "temple",
  "city",
  "labyrinth",
  "island",
  "underworld",
  "grove",
  "ruins",
  "harbor",
  "mountain",
  "coast",
];
