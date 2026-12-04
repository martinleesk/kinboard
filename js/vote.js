/**
 * Gods' Council Accusation & Exile (神庭公審／放逐).
 *
 * Allows players to act on suspicion without permanently eliminating a friend.
 * An exiled seat moves at half speed and cannot complete story victory actions
 * until freed by an ally or until they reveal as traitor to break out.
 */

export function callCouncil(state, accuserId, targetId) {
  if (!state || state.winner || state.phase === "over") {
    return { ok: false, reason: "這局已經結束。" };
  }
  if (!state.hiddenRoles) return { ok: false, reason: "這局沒有啟用隱藏身分公審。" };
  if (state.council) return { ok: false, reason: "已有神庭公審正在進行。" };
  if (state.trial) return { ok: false, reason: "先把眼前的暗牌試煉完成。" };

  const accuser = state.seats.find((seat) => seat.id === accuserId);
  const target = state.seats.find((seat) => seat.id === targetId);
  if (!accuser || accuser.defeated) return { ok: false, reason: "找不到發起公審的角色。" };
  if (accuser.exiled) return { ok: false, reason: "被放逐期間不能發起神庭公審。" };
  if (accuser.councilCalled) return { ok: false, reason: "本回合已經發起過神庭公審。" };
  if (!target || target.defeated) return { ok: false, reason: "找不到被指控的角色。" };
  if (target.id === accuser.id) return { ok: false, reason: "不能指控自己。" };
  if (target.exiled) return { ok: false, reason: `${target.name}已經在放逐中。` };

  const voters = state.seats
    .filter((seat) => !seat.defeated && !seat.exiled)
    .map((seat) => seat.id);
  const need = Math.floor(voters.length / 2) + 1;

  accuser.councilCalled = true;
  state.council = {
    accuserId,
    targetId,
    status: "voting",
    voters,
    votes: { [accuserId]: "yes" },
    need,
    yes: 1,
    no: 0,
    passed: null,
  };
  state.log.push({ text: `${accuser.name}對${target.name}發起神庭公審（需要 ${need} 票放逐）。` });
  if (voters.length <= 1) return finalizeCouncil(state);
  return { ok: true, council: state.council };
}

export function castCouncilVote(state, seatId, choice) {
  const council = state?.council;
  if (!council || council.status !== "voting") return { ok: false, reason: "現在沒有進行中的公審。" };
  if (!council.voters.includes(seatId)) return { ok: false, reason: "這一席沒有本次公審投票權。" };
  if (choice !== "yes" && choice !== "no") return { ok: false, reason: "投票只能選贊成或反對。" };

  council.votes[seatId] = choice;
  const done = council.voters.every((id) => council.votes[id] === "yes" || council.votes[id] === "no");
  if (done) return finalizeCouncil(state);
  return { ok: true, resolved: false };
}

export function aiVoteCouncil(state, seat) {
  const council = state?.council;
  if (!council || !seat) return "no";
  const target = state.seats.find((item) => item.id === council.targetId);
  if (!target) return "no";
  if (seat.id === target.id) return "no";
  if (target.revealedTraitor) return seat.traitor ? "no" : "yes";
  // Latent traitors happily pile onto loyal heroes; loyals are cautious unless someone is suspicious.
  if (seat.traitor) return target.traitor ? "no" : "yes";
  return "no";
}

export function castAiCouncilVotes(state) {
  const council = state?.council;
  if (!council || council.status !== "voting") return { ok: false, reason: "沒有待投票的公審。" };
  let count = 0;
  for (const seatId of council.voters) {
    if (council.votes[seatId]) continue;
    const seat = state.seats.find((item) => item.id === seatId);
    if (!seat || seat.control !== "ai") continue;
    castCouncilVote(state, seatId, aiVoteCouncil(state, seat));
    count += 1;
    if (state.council?.status === "resolved") break;
  }
  return { ok: true, count, resolved: state.council?.status === "resolved" };
}

function finalizeCouncil(state) {
  const council = state.council;
  const votes = Object.values(council.votes);
  const yes = votes.filter((v) => v === "yes").length;
  const no = votes.filter((v) => v === "no").length;
  const passed = yes >= council.need;
  council.yes = yes;
  council.no = no;
  council.passed = passed;
  council.status = "resolved";

  const target = state.seats.find((item) => item.id === council.targetId);
  if (passed && target) {
    target.exiled = true;
    target.speed = Math.min(target.speed || 0, Math.max(1, Math.floor((target.axes?.speed || 1) / 2)));
    state.log.push({ text: `神庭公審通過（${yes}/${council.need}）！${target.name}被打入放逐，步數減半且暫不能執行劇本勝利行動。` });
  } else if (target) {
    state.log.push({ text: `神庭公審未通過（${yes}/${council.need}）。${target.name}暫獲清白。` });
  }
  return { ok: true, resolved: true, passed, yes, no };
}

export function dismissCouncil(state) {
  if (!state?.council) return { ok: false, reason: "沒有公審結果。" };
  if (state.council.status !== "resolved") return { ok: false, reason: "公審投票還在進行。" };
  state.council = null;
  return { ok: true };
}
