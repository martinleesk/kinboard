/** Sample cards, one per type. There is no draw pile yet. */
export const CARDS = {
  spear: {
    id: "spear",
    type: "weapon",
    typeLabel: "武器",
    name: "青銅短矛",
    text: "本回合攻擊 +2。若這一擊已經打出，短矛不會補上傷害。",
  },
  shield: {
    id: "shield",
    type: "armor",
    typeLabel: "防具",
    name: "橄欖木圓盾",
    text: "回復 1 點生命。在你的下個回合開始前，受到的傷害減少 1。",
  },
  stride: {
    id: "stride",
    type: "skill",
    typeLabel: "技能",
    name: "神諭疾步",
    text: "立即獲得 2 點移動。",
  },
};

export const CARD_LIST = Object.values(CARDS);
export const STARTER_HAND = ["spear", "shield", "stride"];
