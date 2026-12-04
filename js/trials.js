/**
 * Secret Crisis Trials (暗牌試煉 / 神諭危機).
 *
 * Players contribute 0 or 1 card face-down into a shared pool, plus 1 random
 * Fate card drawn from the deck. The pool is shuffled before reveal so no one
 * knows who slipped in a curse — creating real suspicion and table talk.
 */
import { shuffle } from "./cards.js";
import { TACTICAL_CARDS } from "./tactics.js";

export const TRIAL_POWER = {
  spear: 2,
  aegis: 2,
  linen: 2,
  beacon: 2,
  drums: 1,
  whisper: 1,
  salt: -2,
  rust: -2,
  fog: -2,
};

const CRISIS_DECK = [
  {
    id: "oracle-storm",
    title: "神諭危機 · 奧林匹斯雷雲",
    prompt: "天幕壓低。眾人暗中投入手牌穩定結界，系統另混入 1 張命運盲牌。總分達標則全體免災；失敗則小惡魔躁動並削弱眾人。",
    target: 3,
  },
  {
    id: "styx-fog",
    title: "神諭危機 · 冥河瘴氣",
    prompt: "冥霧沿著路口滲出。暗出正向牌可驅散瘴氣；若有人暗中投入詛咒牌，結界就會崩裂。",
    target: 2,
  },
  {
    id: "titan-tremor",
    title: "神諭危機 · 泰坦地鳴",
    prompt: "地底傳來鎖鏈斷裂聲。眾人暗投 1 張牌（或保留不投）加上 1 張命運牌。達標可壓制震盪。",
    target: 3,
  },
];

export function cardTrialPower(cardId) {
  if (Object.prototype.hasOwnProperty.call(TRIAL_POWER, cardId)) return TRIAL_POWER[cardId];
  return TACTICAL_CARDS[cardId]?.trialPower ?? 0;
}

function drawFateCard(state, rng) {
  if (state.deck?.length > 0) return state.deck.pop();
  if (state.discard?.length > 0) {
    state.deck = shuffle(state.discard, rng);
    state.discard = [];
    return state.deck.pop() || null;
  }
  const fallback = ["beacon", "whisper", "fog", "salt"];
  return fallback[Math.floor(rng() * fallback.length)];
}

export function startTrial(state, options = {}, rng = Math.random) {
  if (!state || state.winner || state.phase === "over") {
    return { ok: false, reason: "這局已經結束。" };
  }
  if (state.trial) return { ok: false, reason: "已有暗牌試煉正在進行。" };
  const index = Number.isInteger(options.crisisIndex)
    ? options.crisisIndex % CRISIS_DECK.length
    : (state.trialCount || 0) % CRISIS_DECK.length;
  const spec = CRISIS_DECK[index];
  const participants = (state.seats || [])
    .filter((seat) => !seat.defeated && !seat.exiled)
    .map((seat) => seat.id);
  if (!participants.length) return { ok: false, reason: "沒有可參與試煉的角色。" };

  const fateCardId = options.fateCardId !== undefined ? options.fateCardId : drawFateCard(state, rng);
  state.trialCount = (state.trialCount || 0) + 1;
  state.trial = {
    id: `${spec.id}-${state.trialCount}`,
    title: options.title || spec.title,
    prompt: options.prompt || spec.prompt,
    target: Number.isFinite(options.target) ? options.target : spec.target,
    status: "collect",
    participants,
    submissions: {},
    fateCardId,
    revealedCards: [],
    total: 0,
    passed: null,
    summary: "",
  };
  state.log.push({ text: `觸發${state.trial.title}（目標 ${state.trial.target} 分，含 1 張命運盲牌）。` });
  return { ok: true, trial: state.trial };
}

export function aiChooseTrialCard(state, seat) {
  const hand = seat?.hand || [];
  if (!hand.length) return null;
  const scored = hand.map((id) => ({ id, power: cardTrialPower(id) }));
  if (seat.traitor) {
    // Sabotage with a curse if holding one; otherwise pass to avoid helping loyals.
    const sabotage = scored.filter((item) => item.power < 0).sort((a, b) => a.power - b.power)[0];
    return sabotage ? sabotage.id : null;
  }
  const helpful = scored.filter((item) => item.power > 0).sort((a, b) => b.power - a.power)[0];
  return helpful ? helpful.id : null;
}

export function submitTrialCard(state, seatId, cardId = null, rng = Math.random) {
  const trial = state?.trial;
  if (!trial || trial.status !== "collect") return { ok: false, reason: "現在沒有進行中的暗牌試煉。" };
  if (!trial.participants.includes(seatId)) return { ok: false, reason: "這一席不參與本次試煉。" };
  if (Object.prototype.hasOwnProperty.call(trial.submissions, seatId)) {
    return { ok: false, reason: "這一席已經完成暗投。" };
  }
  const seat = state.seats.find((item) => item.id === seatId);
  if (!seat || seat.defeated) return { ok: false, reason: "找不到該席角色。" };

  if (cardId != null) {
    const idx = (seat.hand || []).indexOf(cardId);
    if (idx < 0) return { ok: false, reason: "手牌裡沒有這張牌。" };
    seat.hand.splice(idx, 1);
    trial.submissions[seatId] = cardId;
  } else {
    trial.submissions[seatId] = null;
  }

  const done = trial.participants.every((id) => Object.prototype.hasOwnProperty.call(trial.submissions, id));
  if (done) return resolveTrial(state, rng);
  return { ok: true, resolved: false };
}

export function submitAiTrialCards(state, rng = Math.random) {
  const trial = state?.trial;
  if (!trial || trial.status !== "collect") return { ok: false, reason: "沒有待提交的暗牌試煉。" };
  let count = 0;
  for (const seatId of trial.participants) {
    if (Object.prototype.hasOwnProperty.call(trial.submissions, seatId)) continue;
    const seat = state.seats.find((item) => item.id === seatId);
    if (!seat || seat.control !== "ai") continue;
    const picked = aiChooseTrialCard(state, seat);
    submitTrialCard(state, seatId, picked, rng);
    count += 1;
    if (state.trial?.status === "resolved") break;
  }
  return { ok: true, count, resolved: state.trial?.status === "resolved" };
}

export function resolveTrial(state, rng = Math.random) {
  const trial = state?.trial;
  if (!trial || trial.status !== "collect") return { ok: false, reason: "現在沒有待結算的暗牌試煉。" };

  const pool = [];
  for (const seatId of trial.participants) {
    const cardId = trial.submissions[seatId];
    if (cardId) pool.push(cardId);
  }
  if (trial.fateCardId) pool.push(trial.fateCardId);

  const revealed = shuffle(pool, rng);
  const total = revealed.reduce((sum, id) => sum + cardTrialPower(id), 0);
  const passed = total >= trial.target;

  for (const cardId of revealed) state.discard.push(cardId);

  trial.revealedCards = revealed;
  trial.total = total;
  trial.passed = passed;
  trial.status = "resolved";

  if (passed) {
    const active = state.seats[state.active];
    if (active && !active.defeated) active.speed = (active.speed || 0) + 1;
    trial.summary = `試煉通過（${total} / ${trial.target}）！當前行動者獲得額外 1 步。`;
  } else {
    for (const demon of state.lesserDemons?.units || []) {
      if (!demon.defeated) demon.speed = (demon.speed || 0) + 1;
    }
    const active = state.seats[state.active];
    if (active && !active.defeated && active.speed > 0) active.speed -= 1;
    trial.summary = `試煉失敗（${total} / ${trial.target}）！暗中有人破壞或命運不濟，小惡魔獲得額外步數。`;
  }

  state.log.push({ text: `${trial.title}：${trial.summary}` });
  return { ok: true, resolved: true, passed, total, revealedCards: revealed };
}

export function dismissTrial(state) {
  if (!state?.trial) return { ok: false, reason: "沒有試煉結果。" };
  if (state.trial.status !== "resolved") return { ok: false, reason: "暗牌試煉還未結算。" };
  state.trial = null;
  return { ok: true };
}
