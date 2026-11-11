/**
 * Six locked story modes. 作祟啟動其中一則，勝法只看該則。
 * 小惡魔的數量、出場時機、五維未鎖，見 lesserDemon：count 0、spawn null、axes null（待 Martin 補）。
 */

function lesserDemon(name, control) {
  return {
    name,
    control,
    // 待 Martin 補：不要把下列欄位當成已鎖定的正式數值。
    count: 0,
    spawn: null,
    axes: null,
    note: "待 Martin 補",
  };
}

export const STORIES = {
  odyssey: {
    id: "odyssey",
    line: "homecoming",
    title: "歸航",
    myth: "奧德修斯歸家",
    status: "playable",
    loyal: 5,
    traitor: 1,
    lesserDemon: lesserDemon("海怪殘影", "traitor"),
    kicker: "歸航目標",
    text: "好人要完成這一局的歸航目標：點燃指定烽火，或通過怪物海峽並抵達人界歸鄉格。叛徒要讓指定歸航者死亡，或讓歸航條件無法達成。",
    openedLog: "作祟啟動了歸航。",
    choices: [
      {
        id: "beacon",
        label: "點燃烽火",
        detail: "好人須點燃指定烽火。",
      },
      {
        id: "strait",
        label: "航向怪物海峽",
        detail: "通過怪物海峽，並抵達人界歸鄉格。",
      },
    ],
  },
  perseus: {
    id: "perseus",
    line: "monster",
    title: "斬怪",
    myth: "珀爾修斯斬怪",
    status: "playable",
    loyal: 5,
    traitor: 1,
    lesserDemon: lesserDemon("戈耳工之影或海怪幼體", "traitor"),
    kicker: "斬怪",
    text: "好人要擊倒當局指定的怪物。叛徒要讓指定斬怪者死亡，或讓被救者倒下。指定怪物的五維未鎖定，不在小惡魔數值裡填假數。",
    openedLog: "作祟啟動了斬怪。",
    choices: [],
  },
  troy: {
    id: "troy",
    line: "siege",
    title: "圍城",
    myth: "特洛伊圍城",
    status: "playable",
    loyal: 4,
    traitor: 2,
    lesserDemon: lesserDemon("特洛伊守軍殘影", "shared"),
    kicker: "圍城",
    text: "好人要佔領指定的特洛伊城門格。叛徒要讓好人全滅，或守住城門並佔領希臘營帳格。",
    openedLog: "作祟啟動了圍城。",
    choices: [],
  },
  underworld: {
    id: "underworld",
    line: "rescue",
    title: "冥途",
    myth: "地下世界的救援",
    status: "playable",
    loyal: 5,
    traitor: 1,
    lesserDemon: lesserDemon("冥府陰魂", "traitor"),
    kicker: "冥途",
    text: "好人要把指定被救者帶離冥界，抵達指定的人界格。叛徒要讓被救者倒下，或讓救援者全滅而人仍困在冥界。",
    openedLog: "作祟啟動了冥途。",
    choices: [],
  },
  fleece: {
    id: "fleece",
    line: "fleece",
    title: "金羊毛",
    myth: "伊阿宋與阿爾戈英雄",
    status: "playable",
    loyal: 5,
    traitor: 1,
    lesserDemon: lesserDemon("守羊巨龍幼體或科爾喀斯守衛", "traitor"),
    kicker: "金羊毛",
    text: "好人要取得金羊毛，並帶離指定區域或帶回船上格。叛徒要讓持羊者死亡且羊毛未離境，或把羊毛奪回原位。",
    openedLog: "作祟啟動了金羊毛。",
    choices: [],
  },
  titan: {
    id: "titan",
    line: "titan",
    title: "神戰",
    myth: "泰坦之戰",
    status: "playable",
    loyal: 4,
    traitor: 2,
    lesserDemon: lesserDemon("泰坦殘軍", "shared"),
    kicker: "神戰",
    text: "好人要封印或佔領指定的泰坦格，並守住天界起點。叛徒要佔領天界起點，或讓好人全滅。",
    openedLog: "作祟啟動了神戰。",
    choices: [],
  },
};

export const STORY_LIST = Object.values(STORIES);

export function storyById(id) {
  return STORIES[id] || null;
}

/** 待 Martin 補。不生成棋子。 */
export function lesserDemonStub(story) {
  const spec = story?.lesserDemon;
  if (!spec) return null;
  return {
    name: spec.name,
    control: spec.control,
    count: 0,
    spawned: false,
    spawn: null,
    axes: null,
    note: "待 Martin 補",
    units: [],
  };
}

export function commandLesserDemon() {
  return { ok: false, reason: "小惡魔尚未登場（數量、出場時機與五維待 Martin 補）。" };
}
