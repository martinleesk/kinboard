import { CARDS } from "./cards.js";
import { COLS, ROWS, coordLabel, drawCards, pushLog, refillHand, triggerPassive } from "./state.js";

export function inBounds(row, col) {
  return row >= 0 && col >= 0 && row < ROWS && col < COLS;
}

export function isAdjacent(a, b) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

export function inFightRange(a, b) {
  if (!a || !b) return false;
  const dist = Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
  return dist === 0 || dist === 1;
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
  const bonus = state.units.player.extraMove || 0;
  state.busy = false;
  state.rolling = false;
  state.dice = face;
  state.mp = face + bonus;
  state.units.player.extraMove = 0;
  state.phase = "act";
  state.message = "";
  pushLog(
    state,
    "player",
    bonus > 0
      ? `你擲出 ${face}，混血另給 ${bonus} 點，共 ${state.mp} 點移動。`
      : `你擲出 ${face}，獲得 ${face} 點移動。`,
  );
  return { ok: true, value: face, mp: state.mp };
}

export function tryMove(state, row, col) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "對局已結束。" };
  if (state.busy || state.phase !== "act" || state.side !== "player") {
    return { ok: false, reason: state.phase === "roll" ? "先擲骰，再移動。" : "現在不能移動。" };
  }
  if (state.moveLocked) return { ok: false, reason: "祭儀重斧鎖住了本回合的移動。" };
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

function attackerLabel(attacker, attackerId) {
  return attackerId === "player" ? "你" : attacker.name;
}

function defenderLabel(defender, defenderId) {
  return defenderId === "player" ? "你" : defender.name;
}

export function performAttack(state, attackerId, options = {}) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "對局已結束。" };
  const spendAttack = options.spendAttack !== false;
  const defenderId = attackerId === "player" ? "enemy" : "player";
  const attacker = state.units[attackerId];
  const defender = state.units[defenderId];

  if (attackerId === "player" && spendAttack) {
    if (state.busy || state.phase !== "act") {
      return { ok: false, reason: state.phase === "roll" ? "先擲骰，再攻擊。" : "現在不能攻擊。" };
    }
    if (state.attacked) return { ok: false, reason: "本回合已經攻擊過。" };
  }

  if (!attacker || !defender || defender.hp <= 0 || attacker.hp <= 0 || !inFightRange(attacker, defender)) {
    return { ok: false, reason: "還沒有上下左右相鄰，不能攻擊。" };
  }

  const raw = options.amount ?? attacker.atk + attacker.bonusAtk;
  const blocked = Math.min(defender.guard, raw);
  const context = {
    damage: Math.max(0, raw - blocked),
    attackerName: attackerLabel(attacker, attackerId),
  };
  const shield = triggerPassive(state, defender, "onDamaged", context);
  const damage = context.damage;
  defender.hp = Math.max(0, defender.hp - damage);
  if (spendAttack && attackerId === "player") state.attacked = true;
  state.message = "";

  const attackerName = context.attackerName;
  const defenderName = defenderLabel(defender, defenderId);
  const kind = attackerId === "player" ? "player" : "enemy";

  if (!shield.applied && damage === 0) {
    pushLog(state, kind, `${attackerName}的攻擊被完全擋住。`);
  } else if (!shield.applied && attackerId === "player") {
    pushLog(state, "player", `你攻擊${defenderName}，造成 ${damage} 點傷害。`);
  } else if (!shield.applied) {
    pushLog(state, "enemy", `${attacker.name}攻擊你，造成 ${damage} 點傷害。`);
  }
  if (!shield.applied && blocked > 0 && damage > 0) {
    pushLog(state, "system", `減傷擋下 ${blocked} 點。`);
  }

  triggerPassive(state, attacker, "onAttack", { damage });

  if (defender.hp <= 0) {
    triggerPassive(state, attacker, "onKill");
    state.winner = attackerId;
    state.phase = "over";
    state.busy = false;
    state.mp = 0;
    pushLog(state, "system", defenderId === "player" ? "你倒下了。" : `${defenderName}倒下了。`);
    return { ok: true, damage, blocked, shielded: Boolean(shield.applied) };
  }

  if (damage > 0 && defender.reflect > 0) {
    const reflected = defender.reflect;
    defender.reflect = 0;
    attacker.hp = Math.max(0, attacker.hp - reflected);
    pushLog(state, "system", `反射鏡盾反彈 ${reflected} 點傷害。`);
    if (attacker.hp <= 0) {
      state.winner = defenderId;
      state.phase = "over";
      state.busy = false;
      state.mp = 0;
      pushLog(state, "system", attackerId === "player" ? "你倒下了。" : `${attacker.name}倒下了。`);
    }
  }

  return { ok: true, damage, blocked, shielded: Boolean(shield.applied) };
}

function applyEffect(state, effect, rng) {
  const player = state.units.player;
  const enemy = state.units.enemy;
  if (effect.op === "bonusAtk") {
    player.bonusAtk += effect.amount;
    return `攻擊 +${effect.amount}`;
  }
  if (effect.op === "heal") {
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + effect.amount);
    const healed = player.hp - before;
    return healed > 0 ? `回復 ${healed} 點生命` : "生命已滿";
  }
  if (effect.op === "guard") {
    player.guard += effect.amount;
    return `減傷 ${effect.amount}`;
  }
  if (effect.op === "mp") {
    state.mp += effect.amount;
    return `移動 +${effect.amount}`;
  }
  if (effect.op === "draw") {
    const drawn = drawCards(state, effect.amount, rng);
    if (drawn.length === 0) return "沒有牌可抽";
    return `抽到 ${drawn.map((id) => CARDS[id].name).join("、")}`;
  }
  if (effect.op === "lockMove") {
    state.moveLocked = true;
    return "本回合不能再移動";
  }
  if (effect.op === "reflect") {
    player.reflect += effect.amount;
    return `下一次受傷反彈 ${effect.amount}`;
  }
  if (effect.op === "poke") {
    const hit = performAttack(state, "player", { amount: effect.amount, spendAttack: false });
    return hit.ok ? "投索已擲出" : hit.reason;
  }
  if (effect.op === "swap") {
    const row = player.row;
    const col = player.col;
    player.row = enemy.row;
    player.col = enemy.col;
    enemy.row = row;
    enemy.col = col;
    return "與哨衛交換了位置";
  }
  return "";
}

export function tryPlayCard(state, cardId, rng = Math.random) {
  if (state.winner || state.phase === "over") return { ok: false, reason: "對局已結束。" };
  if (state.busy || state.phase !== "act" || state.side !== "player") {
    return { ok: false, reason: state.phase === "roll" ? "先擲骰，再出牌。" : "現在不能出牌。" };
  }
  if (state.cardPlayed) return { ok: false, reason: "本回合已經出過一張牌。" };
  const card = CARDS[cardId];
  if (!card || !state.hand.includes(cardId)) return { ok: false, reason: "手牌裡沒有這張牌。" };
  if (card.requires === "adjacent" && !inFightRange(state.units.player, state.units.enemy)) {
    return { ok: false, reason: "這張牌需要和敵人上下左右相鄰。" };
  }

  const index = state.hand.indexOf(cardId);
  state.hand.splice(index, 1);
  state.discarded.push(cardId);
  state.cardPlayed = true;
  state.message = "";

  const notes = [];
  for (const effect of card.effects) {
    const note = applyEffect(state, effect, rng);
    if (note) notes.push(note);
  }
  let text = `你打出${card.name}。${notes.join("，")}。`;
  if (card.warnIfAttacked && state.attacked) {
    text += "這一擊已經打完，攻擊加成趕不上。";
  }
  pushLog(state, "player", text);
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
  state.units.enemy.extraMove = 0;
  triggerPassive(state, state.units.enemy, "onTurnStart");
  pushLog(state, "system", "輪到哨衛・維瑞克。");
}

export function finishEnemyPhase(state, rng = Math.random) {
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
  state.moveLocked = false;
  state.busy = false;
  state.rolling = false;
  state.units.player.bonusAtk = 0;
  state.units.player.guard = 0;
  state.units.player.extraMove = 0;
  state.message = "";
  triggerPassive(state, state.units.player, "onTurnStart");
  refillHand(state, rng);
  pushLog(state, "system", `第 ${state.turn} 回合開始。請擲骰。`);
}

export function recommendedStep(state) {
  if (state.phase === "over" || state.winner) return "over";
  if (state.phase === "enemy") return "enemy";
  if (state.phase === "roll") return "roll";
  const player = state.units.player;
  const enemy = state.units.enemy;
  const beside = isAdjacent(player, enemy) && enemy.hp > 0;
  const canStep = state.mp > 0 && !state.moveLocked;
  if (canStep && !beside) return "move";
  if (!state.attacked && beside) return "attack";
  if (!state.cardPlayed && state.hand.length > 0) return "card";
  if (canStep) return "move";
  return "end";
}

export function statusHint(state) {
  if (state.message) return state.message;
  if (state.winner === "player") return "哨衛倒下了。";
  if (state.winner === "enemy") return "你倒下了。可以換一種血脈再試。";
  if (state.phase === "enemy") return "哨衛正在行動。";
  if (state.rolling) return "骰子還在轉。";
  if (state.phase === "roll") return "先擲骰。點數就是本回合能走的格數。";
  if (state.moveLocked) return "重斧鎖住了移動。還可以攻擊、出牌，或結束回合。";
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
  const reachable = canAct && state.mp > 0 && !state.moveLocked && !unit && isAdjacent(player, { row, col });
  const target =
    canAct &&
    !state.attacked &&
    unit?.id === "enemy" &&
    unit.hp > 0 &&
    isAdjacent(player, unit);
  return { terrain, unit, reachable, target };
}
