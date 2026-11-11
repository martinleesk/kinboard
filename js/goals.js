/** Story win checks. Old loyal-wipe / heaven-start rules are not the default. */

function seatById(state, id) {
  return state.seats.find((seat) => seat.id === id) || null;
}

function living(state, pred) {
  return state.seats.filter((seat) => !seat.defeated && pred(seat));
}

export function onSpot(seat, spot) {
  return Boolean(seat && spot && !seat.defeated && seat.realm === spot.realm && seat.x === spot.x && seat.y === spot.y);
}

function samePlace(a, b) {
  return Boolean(a && b && a.realm === b.realm && a.x === b.x && a.y === b.y);
}

function anyOn(list, spot) {
  return list.some((seat) => onSpot(seat, spot));
}

export function createGoal(storyId, spots, seats) {
  const loyal = seats.filter((seat) => !seat.traitor);
  const homecomer = loyal[0] || null;
  const slayer = loyal[0] || null;
  const rescuee = loyal.find((seat) => seat.realm === "hell") || loyal[1] || loyal[0] || null;
  const origin = spots.mark;
  return {
    ready: true,
    choice: null,
    homecomerId: homecomer?.id || null,
    beacon: { ...spots.mark },
    strait: { ...spots.mark },
    home: { ...spots.mortalStart },
    passedStrait: false,
    beaconLit: false,
    impossible: false,
    slayerId: slayer?.id || null,
    rescueeId: rescuee?.id || null,
    // 指定怪物不是小惡魔。五維未鎖定，不填假數值。
    monster: { ...spots.mark, defeated: false, axes: null, note: "待 Martin 補五維；此處只作故事目標" },
    troyGate: { ...spots.mark },
    greekCamp: { ...spots.mortalStart },
    exit: { ...spots.mortalStart },
    wasInHell: rescuee?.realm === "hell",
    fleece: {
      realm: origin.realm,
      x: origin.x,
      y: origin.y,
      origin: { ...origin },
      ship: { ...spots.mortalStart },
      bearerId: null,
      taken: false,
      escaped: false,
    },
    bearerDied: false,
    titan: { ...spots.heavenMark, sealed: false },
    heaven: { ...spots.heavenStart },
  };
}

export function onSeatMoved(state, seat) {
  const goal = state.goal;
  if (!state.storyActive || !goal) return;
  if (seat.realm === "hell" && seat.id === goal.rescueeId) goal.wasInHell = true;
  const homecomer = seatById(state, goal.homecomerId);
  if (homecomer && seat.id === homecomer.id && onSpot(seat, goal.strait)) goal.passedStrait = true;
  if (goal.fleece?.bearerId === seat.id) {
    goal.fleece.realm = seat.realm;
    goal.fleece.x = seat.x;
    goal.fleece.y = seat.y;
    const leftRealm = goal.fleece.realm !== goal.fleece.origin.realm;
    const onShip = onSpot(seat, goal.fleece.ship);
    if (leftRealm || onShip) goal.fleece.escaped = true;
  }
}

export function onSeatDied(state, seat) {
  const fleece = state.goal?.fleece;
  if (!fleece || fleece.bearerId !== seat.id) return;
  fleece.bearerId = null;
  fleece.realm = seat.realm;
  fleece.x = seat.x;
  fleece.y = seat.y;
  if (!fleece.escaped) state.goal.bearerDied = true;
}

function cellAt(state, spot) {
  return state.cells.find((cell) => cell.realm === spot.realm && cell.x === spot.x && cell.y === spot.y) || null;
}

function homecomingBlocked(state) {
  const goal = state.goal;
  if (!goal?.choice) return false;
  const spot = goal.choice === "beacon" ? goal.beacon : goal.strait;
  const homecomer = seatById(state, goal.homecomerId);
  if (onSpot(homecomer, spot)) return false;
  const cell = cellAt(state, spot);
  if (!cell?.roadblock) return false;
  const tide = state.seats.some((seat) => !seat.defeated && seat.heroId === "poseidon" && !seat.tideUsed);
  const linen = state.seats.some((seat) => !seat.defeated && (seat.hand || []).includes("linen"));
  return !tide && !linen;
}

export function evaluateGoal(state) {
  if (!state.storyActive || state.winner || !state.goal?.ready) return null;
  const goal = state.goal;
  const loyals = living(state, (seat) => !seat.traitor);
  const traitors = living(state, (seat) => seat.traitor);

  if (state.storyId === "odyssey") {
    const homecomer = seatById(state, goal.homecomerId);
    if (!homecomer || homecomer.defeated) return { winner: "traitor", text: "指定歸航者死亡。" };
    if (goal.impossible || homecomingBlocked(state)) return { winner: "traitor", text: "歸航條件無法達成。" };
    if (goal.choice === "beacon" && goal.beaconLit) return { winner: "loyal", text: "點燃了指定烽火。" };
    if (goal.choice === "strait" && goal.passedStrait && onSpot(homecomer, goal.home)) {
      return { winner: "loyal", text: "通過怪物海峽，並抵達人界歸鄉格。" };
    }
    return null;
  }

  if (state.storyId === "perseus") {
    const slayer = seatById(state, goal.slayerId);
    const rescuee = seatById(state, goal.rescueeId);
    if (!slayer || slayer.defeated) return { winner: "traitor", text: "指定斬怪者死亡。" };
    if (!rescuee || rescuee.defeated) return { winner: "traitor", text: "被救者倒下。" };
    if (goal.monster.defeated) return { winner: "loyal", text: "擊倒了指定的怪物。" };
    return null;
  }

  if (state.storyId === "troy") {
    if (loyals.length === 0) return { winner: "traitor", text: "好人陣營全滅。" };
    if (anyOn(loyals, goal.troyGate)) return { winner: "loyal", text: "佔領了指定的特洛伊城門格。" };
    const held = anyOn(traitors, goal.troyGate) && !anyOn(loyals, goal.troyGate);
    if (held && anyOn(traitors, goal.greekCamp)) return { winner: "traitor", text: "守住城門，並佔領希臘營帳格。" };
    return null;
  }

  if (state.storyId === "underworld") {
    const rescuee = seatById(state, goal.rescueeId);
    if (!rescuee || rescuee.defeated) return { winner: "traitor", text: "被救者倒下。" };
    if (goal.wasInHell && onSpot(rescuee, goal.exit)) return { winner: "loyal", text: "被救者離開冥界，抵達指定的人界格。" };
    const rescuers = loyals.filter((seat) => seat.id !== rescuee.id);
    if (rescuers.length === 0 && rescuee.realm === "hell") {
      return { winner: "traitor", text: "救援者全滅，被救者仍困於冥界。" };
    }
    return null;
  }

  if (state.storyId === "fleece") {
    const fleece = goal.fleece;
    if (fleece.escaped) return { winner: "loyal", text: "金羊毛已帶離指定區域或回到船上格。" };
    if (fleece.taken && !fleece.bearerId && samePlace(fleece, fleece.origin)) {
      return { winner: "traitor", text: "羊毛被奪回原位。" };
    }
    if (goal.bearerDied && !fleece.escaped) return { winner: "traitor", text: "持羊者死亡，羊毛未離境。" };
    return null;
  }

  if (state.storyId === "titan") {
    if (anyOn(traitors, goal.heaven)) return { winner: "traitor", text: "叛徒佔領天界起點。" };
    if (loyals.length === 0) return { winner: "traitor", text: "好人陣營全滅。" };
    const heldTitan = goal.titan.sealed || anyOn(loyals, goal.titan);
    if (heldTitan && anyOn(loyals, goal.heaven)) return { winner: "loyal", text: "封印或佔領泰坦格，並守住天界起點。" };
    return null;
  }

  return null;
}

export function goalMoves(state, seat) {
  if (!state.storyActive || !state.goal || seat.defeated) return [];
  const goal = state.goal;
  const moves = [];
  if (state.storyId === "odyssey" && goal.choice === "beacon" && seat.id === goal.homecomerId && onSpot(seat, goal.beacon) && !goal.beaconLit) {
    moves.push({ type: "ignite" });
  }
  if (state.storyId === "perseus" && !seat.traitor && !goal.monster.defeated && onSpot(seat, goal.monster)) {
    moves.push({ type: "defeat-monster" });
  }
  if (state.storyId === "fleece" && onSpot(seat, goal.fleece) && goal.fleece.bearerId !== seat.id) {
    moves.push({ type: "take-fleece" });
  }
  if (state.storyId === "fleece" && seat.traitor && goal.fleece.taken && !goal.fleece.escaped && onSpot(seat, goal.fleece)) {
    moves.push({ type: "return-fleece" });
  }
  if (state.storyId === "titan" && !seat.traitor && !goal.titan.sealed && onSpot(seat, goal.titan)) {
    moves.push({ type: "seal-titan" });
  }
  return moves;
}

export function applyGoalMove(state, seat, move) {
  const goal = state.goal;
  if (!goal) return { ok: false, reason: "故事還沒有目標。" };
  if (move.type === "ignite") {
    goal.beaconLit = true;
    return { ok: true, type: "ignite" };
  }
  if (move.type === "defeat-monster") {
    goal.monster.defeated = true;
    return { ok: true, type: "defeat-monster" };
  }
  if (move.type === "take-fleece") {
    goal.fleece.bearerId = seat.id;
    goal.fleece.taken = true;
    goal.fleece.realm = seat.realm;
    goal.fleece.x = seat.x;
    goal.fleece.y = seat.y;
    return { ok: true, type: "take-fleece" };
  }
  if (move.type === "return-fleece") {
    goal.fleece.bearerId = null;
    goal.fleece.realm = goal.fleece.origin.realm;
    goal.fleece.x = goal.fleece.origin.x;
    goal.fleece.y = goal.fleece.origin.y;
    return { ok: true, type: "return-fleece" };
  }
  if (move.type === "seal-titan") {
    goal.titan.sealed = true;
    return { ok: true, type: "seal-titan" };
  }
  return { ok: false, reason: "這不是故事行動。" };
}
