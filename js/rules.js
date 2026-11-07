import { CARDS } from "./cards.js";
import { invokePassive } from "./races.js";
import { COLS, ROWS, coordLabel, pushLog } from "./state.js";

export function inBounds(row, col) {
  return row >= 0 && col >= 0 && row < ROWS && col < COLS;
}

export function isAdjacent(a, b) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

export function occupied(state, row, col) {
  return Object.values(state.units).some((unit) => unit.hp > 0 && unit.row === row && unit.col === col);
}

export function beginRoll(state) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "對局已結束。" };
  if (state.busy || state.rolling) return { ok: false, reason: "骰子還在轉。" };
  if (state.phase !== "roll" || state.side !== "player") return { ok: false, reason: "現在不是你的擲骰時機。" };
  state.busy = true;
  state.rolling = true;
  state.message = "";
  return { ok: true };
}

export function commitRoll(state, value) {
  const face = Math.max(1, Math.min(6, value));
  state.busy = false;
  state.rolling = false;
  state.dice = face;
  state.mp = face;
  state.phase = "act";
  state.message = "";
  pushLog(state, "player", `你擲出 ${face}，獲得 ${face} 點移動。`);
  return { ok: true, value: face };
}

export function tryMove(state, row, col) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "對局已結束。" };
  if (state.busy || state.phase !== "act" || state.side !== "player") {
    return { ok: false, reason: state.phase === "roll" ? "先擲骰，再移動。" : "現在不能移動。" };
  }
  if (state.mp <= 0) return { ok: false, reason: "移動點已用完。" };
  if (!inBounds(row, col)) return { ok: false, reason: "那一格在棋盤外。" };
  const unit = state.units.player;
  if (!isAdjacent(unit, { row, col })) return { ok: false, reason: "只能走到上下左右相鄰的空格。" };
  if (occupied(state, row, col)) return { ok: false, reason: "那一格已經有人。" };

  unit.row = row;
  unit.col = col;
  state.mp -= 1;
  state.message = "";
  pushLog(state, "player", `你走到${coordLabel(row, col)}。剩餘移動 ${state.mp}。`);
  return { ok: true };
}

export function tryAttack(state, attackerId) {
  return performAttack(state, attackerId);
}

export function performAttack(state, attackerId) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "對局已結束。" };
  const defenderId = attackerId === "player" ? "enemy" : "player";
  const attacker = state.units[attackerId];
  const defender = state.units[defenderId];

  if (attackerId === "player") {
    if (state.busy || state.phase !== "act") {
      return { ok: false, reason: state.phase === "roll" ? "先擲骰，再攻擊。" : "現在不能攻擊。" };
    }
    if (state.attacked) return { ok: false, reason: "本回合已經攻擊過。" };
  }

  if (!isAdjacent(attacker, defender) || defender.hp <= 0) {
    return { ok: false, reason: "還沒有上下左右相鄰，不能攻擊。" };
  }

  invokePassive(state, attacker, "onAttack");
  const raw = attacker.atk + attacker.bonusAtk;
  const blocked = Math.min(defender.guard, raw);
  const damage = Math.max(0, raw - blocked);
  defender.hp = Math.max(0, defender.hp - damage);
  if (attackerId === "player") state.attacked = true;
  state.message = "";

  const attackerName = attackerId === "player" ? "你" : attacker.name;
  const defenderName = defenderId === "player" ? "你" : defender.name;
  if (damage === 0) {
    pushLog(state, attackerId === "player" ? "player" : "enemy", `${attackerName}的攻擊被完全擋住。`);
  } else if (attackerId === "player") {
    pushLog(state, "player", `你攻擊${defenderName}，造成 ${damage} 點傷害。`);
  } else {
    pushLog(state, "enemy", `${attacker.name}攻擊你，造成 ${damage} 點傷害。`);
  }
  if (blocked > 0 && damage > 0) {
    pushLog(state, "system", `減傷擋下 ${blocked} 點。`);
  }

  invokePassive(state, defender, "onDamaged");

  if (defender.hp <= 0) {
    invokePassive(state, attacker, "onKill");
    state.winner = attackerId;
    state.phase = "over";
    state.busy = false;
    state.mp = 0;
    pushLog(
      state,
      "system",
      defenderId === "player" ? "你倒下了。" : `${defenderName}倒下了。`,
    );
  }

  return { ok: true, damage, blocked };
}

export function tryPlayCard(state, cardId) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "對局已結束。" };
  if (state.busy || state.phase !== "act" || state.side !== "player") {
    return { ok: false, reason: state.phase === "roll" ? "先擲骰，再出牌。" : "現在不能出牌。" };
  }
  if (state.cardPlayed) return { ok: false, reason: "本回合已經出過一張牌。" };
  if (!state.hand.includes(cardId) || !CARDS[cardId]) return { ok: false, reason: "手牌裡沒有這張牌。" };

  const card = CARDS[cardId];
  const player = state.units.player;

  if (cardId === "spear") {
    player.bonusAtk += 2;
    pushLog(
      state,
      "player",
      state.attacked
        ? "你打出青銅短矛。這一擊已經打完，加成趕不上。"
        : "你打出青銅短矛。本回合攻擊 +2。",
    );
  } else if (cardId === "shield") {
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + 1);
    player.guard += 1;
    const healed = player.hp - before;
    pushLog(
      state,
      "player",
      healed > 0
        ? "你舉起橄欖木圓盾，回復 1 點生命，並獲得 1 點減傷。"
        : "生命已滿。橄欖木圓盾留下 1 點減傷，直到你的下個回合。",
    );
  } else if (cardId === "stride") {
    state.mp += 2;
    pushLog(state, "player", "你打出神諭疾步，獲得 2 點移動。");
  } else {
    pushLog(state, "system", `你打出${card.name}。這張牌還沒有規則。`);
  }

  state.hand = state.hand.filter((id) => id !== cardId);
  state.discarded.push(cardId);
  state.cardPlayed = true;
  state.message = "";
  return { ok: true };
}

export function endPlayerTurn(state) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "對局已結束。" };
  if (state.busy || state.phase !== "act") return { ok: false, reason: "先擲骰，才能結束回合。" };
  state.units.player.bonusAtk = 0;
  state.message = "";
  pushLog(state, "player", "你結束了回合。");
  startEnemyPhase(state);
  return { ok: true };
}

export function startEnemyPhase(state) {
  state.phase = "enemy";
  state.side = "enemy";
  state.busy = true;
  state.dice = null;
  state.mp = 0;
  state.attacked = false;
  state.cardPlayed = false;
  state.units.enemy.bonusAtk = 0;
  state.units.enemy.guard = 0;
  invokePassive(state, state.units.enemy, "onTurnStart");
  pushLog(state, "system", "輪到哨衛・維瑞克。");
}

export function finishEnemyPhase(state) {
  if (state.winner) {
    state.phase = "over";
    state.busy = false;
    return;
  }
  state.turn += 1;
  state.side = "player";
  state.phase = "roll";
  state.dice = null;
  state.mp = 0;
  state.attacked = false;
  state.cardPlayed = false;
  state.busy = false;
  state.rolling = false;
  state.units.player.bonusAtk = 0;
  state.units.player.guard = 0;
  state.message = "";
  invokePassive(state, state.units.player, "onTurnStart");
  pushLog(state, "system", `第 ${state.turn} 回合開始。請擲骰。`);
}

export function recommendedStep(state) {
  if (state.phase === "over" || state.winner) return "over";
  if (state.phase === "enemy") return "enemy";
  if (state.phase === "roll") return "roll";
  const player = state.units.player;
  const enemy = state.units.enemy;
  const beside = isAdjacent(player, enemy) && enemy.hp > 0;
  if (state.mp > 0 && !beside) return "move";
  if (!state.attacked && beside) return "attack";
  if (!state.cardPlayed && state.hand.length > 0) return "card";
  if (state.mp > 0) return "move";
  return "end";
}

export function statusHint(state) {
  if (state.message) return state.message;
  if (state.winner === "player") return "哨衛倒下了。這一局的骨架回合已經走完。";
  if (state.winner === "enemy") return "你倒下了。可以再試一局。";
  if (state.phase === "enemy") return "哨衛正在行動。";
  if (state.rolling) return "骰子還在轉。";
  if (state.phase === "roll") return "先擲骰。點數就是本回合能走的格數。";
  const step = recommendedStep(state);
  if (step === "move") return "點選發亮的格子，一次走一格。";
  if (step === "attack") return "你們已經相鄰。可以攻擊，或先出一張牌。";
  if (step === "card") return "本回合還能打出一張牌，然後結束回合。";
  return "可以結束回合，把行動交給哨衛。";
}

export function cellView(state, row, col) {
  const key = `${row},${col}`;
  const terrain = state.terrain[key] || "plain";
  const unit = Object.values(state.units).find((entry) => entry.row === row && entry.col === col) || null;
  const player = state.units.player;
  const canAct = state.phase === "act" && state.side === "player" && !state.busy && !state.winner;
  const reachable = canAct && state.mp > 0 && !unit && isAdjacent(player, { row, col });
  const target =
    canAct &&
    !state.attacked &&
    unit?.id === "enemy" &&
    unit.hp > 0 &&
    isAdjacent(player, unit);
  return { terrain, unit, reachable, target };
}
