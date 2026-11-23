/**
 * Chest rule (`CHEST_RULE` = "one-per-turn").
 *
 * Chests are how a hand is filled after tile reveals were removed. There is
 * no timer, no list of mandatory chest tiles, and no numeric cap.
 *
 * At the start of every turn, including the opening turn, place one chest on
 * a uniformly random eligible cell:
 *   revealed land, not a roadblock, not already holding a chest.
 * Index is `min(floor(rng() * count), count - 1)` over cells in board order.
 *
 * Several chests can sit on the board at once (one per cell). If every
 * eligible cell already has one, that turn places none. Opening a chest
 * clears it, so a later turn can place a chest on that cell again.
 * The card comes from the match deck (items, events, curses), not a second deck.
 */
export const CHEST_RULE = "one-per-turn";

export function chestCells(state) {
  return (state?.cells || []).filter((cell) => (
    cell.revealed
    && cell.terrain !== "sea"
    && !cell.roadblock
    && !cell.chest
  ));
}

export function spawnTurnChest(state, rng = Math.random) {
  const cells = chestCells(state);
  if (!cells.length) return null;
  const index = Math.min(cells.length - 1, Math.floor(Number(rng()) * cells.length));
  const cell = cells[index];
  cell.chest = true;
  return cell;
}
