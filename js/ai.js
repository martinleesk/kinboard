import { inBounds, isAdjacent, occupied } from "./rules.js";

function rollValue(rng) {
  return 1 + Math.floor(rng() * 6);
}

function stepToward(state, from, to) {
  const candidates = [];
  const dr = Math.sign(to.row - from.row);
  const dc = Math.sign(to.col - from.col);
  if (dr !== 0) candidates.push({ row: from.row + dr, col: from.col });
  if (dc !== 0) candidates.push({ row: from.row, col: from.col + dc });

  const dirs = [
    { row: from.row - 1, col: from.col },
    { row: from.row + 1, col: from.col },
    { row: from.row, col: from.col - 1 },
    { row: from.row, col: from.col + 1 },
  ];
  for (const dir of dirs) {
    if (!candidates.some((candidate) => candidate.row === dir.row && candidate.col === dir.col)) {
      candidates.push(dir);
    }
  }

  const current = Math.abs(to.row - from.row) + Math.abs(to.col - from.col);
  for (const candidate of candidates) {
    if (!inBounds(candidate.row, candidate.col) || occupied(state, candidate.row, candidate.col)) continue;
    const next = Math.abs(to.row - candidate.row) + Math.abs(to.col - candidate.col);
    if (next < current) return candidate;
  }
  return null;
}

/**
 * Greedy dummy: roll, step toward the player, attack once if adjacent, then end.
 * Does not play cards. Plans against a clone so the live board stays put
 * until the caller plays the actions back.
 */
export function planEnemyActions(state, rng = Math.random) {
  const sim = structuredClone(state);
  const actions = [];
  const value = rollValue(rng);
  const bonus = sim.units.enemy.extraMove || 0;
  actions.push({ type: "roll", value, bonus });
  sim.units.enemy.extraMove = 0;

  let mp = value + bonus;
  const enemy = sim.units.enemy;
  const player = sim.units.player;
  let guard = 0;
  while (mp > 0 && guard < 8 && enemy.hp > 0 && player.hp > 0) {
    guard += 1;
    if (isAdjacent(enemy, player)) break;
    const step = stepToward(sim, enemy, player);
    if (!step) break;
    enemy.row = step.row;
    enemy.col = step.col;
    mp -= 1;
    actions.push({ type: "move", row: step.row, col: step.col });
  }

  if (enemy.hp > 0 && player.hp > 0 && isAdjacent(enemy, player)) {
    actions.push({ type: "attack" });
  }
  actions.push({ type: "end" });
  return actions;
}
