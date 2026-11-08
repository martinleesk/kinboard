import { pushLog } from "./state.js";

/**
 * Four myth lines live in the pool. Only the homecoming is playable in this slice.
 * The player does not choose a story at the start; a tile placement opens it.
 */
export const STORIES = {
  odyssey: {
    id: "odyssey",
    line: "homecoming",
    title: "歸航",
    myth: "奧德修斯歸家",
    status: "playable",
    trigger: { tile: "island" },
    kicker: "島上的烽火",
    text: "新島的高處有一座未熄的烽火。看守的人說，海的另一頭還有一扇沒關嚴的家門，也有一條專門吞船的海峽。",
    openedLog: "事件牌掀開了歸航。",
    choices: [
      {
        id: "beacon",
        label: "點燃歸航烽火",
        detail: "回復 2 點生命，並把橄欖木圓盾收入手牌。",
        effect: "heal-card",
      },
      {
        id: "strait",
        label: "航向怪物海峽",
        detail: "島上出現海峽巨影，立刻進入戰鬥。",
        effect: "spawn-fight",
      },
    ],
  },
  perseus: {
    id: "perseus",
    line: "monster",
    title: "斬怪",
    myth: "珀爾修斯斬怪",
    status: "stub",
    trigger: { tile: "labyrinth" },
    kicker: "尚未寫完",
    text: "迷宮深處應有一隻被名字記住的怪物。這一則還只有題目。",
    openedLog: "",
    choices: [],
  },
  troy: {
    id: "troy",
    line: "siege",
    title: "圍城",
    myth: "特洛伊圍城",
    status: "stub",
    trigger: { tile: "city" },
    kicker: "尚未寫完",
    text: "城牆應有十年的圍困。這一則還只有題目。",
    openedLog: "",
    choices: [],
  },
  underworld: {
    id: "underworld",
    line: "rescue",
    title: "冥途",
    myth: "地下世界的救援",
    status: "stub",
    trigger: { tile: "underworld" },
    kicker: "尚未寫完",
    text: "冥界門後應有一次把人帶回地面的旅程。這一則還只有題目。",
    openedLog: "",
    choices: [],
  },
};

export const STORY_LIST = Object.values(STORIES);

export function applyStoryChoice(state, choiceId, spawnFoe) {
  const story = STORIES[state.pendingStory];
  if (!story || story.status !== "playable") return { ok: false, reason: "現在沒有待選的故事。" };
  const choice = story.choices.find((item) => item.id === choiceId);
  if (!choice) return { ok: false, reason: "沒有這個選擇。" };

  const hero = state.units.player;
  if (choice.effect === "heal-card") {
    const before = hero.hp;
    hero.hp = Math.min(hero.maxHp, hero.hp + 2);
    const healed = hero.hp - before;
    state.hand.push("shield");
    pushLog(
      state,
      "system",
      healed > 0
        ? `烽火點亮。你回復 ${healed} 點生命，橄欖木圓盾入手。`
        : "烽火點亮。生命已滿，橄欖木圓盾仍然入手。",
    );
  } else if (choice.effect === "spawn-fight") {
    const tile = state.map[state.storyTile];
    spawnFoe(state, { name: "海峽巨影", hp: 5, atk: 2, token: "峽" }, tile.x, tile.y);
    pushLog(state, "system", "你航向怪物海峽。海峽巨影擋在島上。");
  }

  state.storiesResolved[story.id] = choice.id;
  state.pendingStory = null;
  state.storyTile = null;
  if (!state.winner) state.phase = "act";
  return { ok: true, choiceId };
}
