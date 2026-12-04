/**
 * Per-seat view projection (fog of information).
 *
 * The authoritative table state holds every seat's allegiance, hand, and
 * secret trial submissions. Before rendering for a local player or sending a
 * snapshot over the network (Phase 2), project through `projectTableForSeat`
 * so hidden information never leaks to other seats.
 */

export function canSeeTraitor(state, viewer, target) {
  if (!state || !target) return false;
  if (!state.hiddenRoles) return Boolean(state.storyActive);
  if (state.winner || state.phase === "over") return true;
  if (target.revealedTraitor) return true;
  if (viewer && target.id === viewer.id) return true;
  if (viewer?.traitor && target.traitor) return true;
  return false;
}

export function canSeeHand(state, viewer, target) {
  if (!state || !target) return false;
  if (!state.hiddenRoles) return true;
  if (state.winner || state.phase === "over") return true;
  return Boolean(viewer && target.id === viewer.id);
}

function projectTrial(state, viewerSeatId) {
  const trial = state.trial;
  if (!trial) return null;
  const submittedIds = Object.keys(trial.submissions || {});
  const mySubmission = viewerSeatId && Object.prototype.hasOwnProperty.call(trial.submissions || {}, viewerSeatId)
    ? trial.submissions[viewerSeatId]
    : undefined;
  return {
    id: trial.id,
    title: trial.title,
    prompt: trial.prompt,
    target: trial.target,
    status: trial.status,
    participants: [...(trial.participants || [])],
    submittedIds,
    mySubmission,
    fateIncluded: Boolean(trial.fateCardId),
    // Revealed pool is already shuffled and never attributes cards to seats.
    revealedCards: trial.status === "resolved" ? [...(trial.revealedCards || [])] : [],
    total: trial.status === "resolved" ? trial.total : null,
    passed: trial.status === "resolved" ? trial.passed : null,
    summary: trial.status === "resolved" ? trial.summary : "",
  };
}

function projectCouncil(state) {
  const council = state.council;
  if (!council) return null;
  return {
    accuserId: council.accuserId,
    targetId: council.targetId,
    status: council.status,
    voters: [...(council.voters || [])],
    votes: { ...(council.votes || {}) },
    need: council.need,
    yes: council.yes || 0,
    no: council.no || 0,
    passed: council.passed,
  };
}

export function projectTableForSeat(state, viewerSeatId) {
  if (!state) return null;
  const viewer = (state.seats || []).find((seat) => seat.id === viewerSeatId) || null;
  const gameOver = Boolean(state.winner || state.phase === "over");
  const hideDeck = Boolean(state.hiddenRoles && !gameOver);

  const seats = (state.seats || []).map((seat) => {
    const showRole = canSeeTraitor(state, viewer, seat);
    const showHand = canSeeHand(state, viewer, seat);
    return {
      ...seat,
      traitor: showRole ? Boolean(seat.traitor) : null,
      hand: showHand ? [...(seat.hand || [])] : null,
      handCount: (seat.hand || []).length,
    };
  });

  const hideLastCard = Boolean(
    state.hiddenRoles
    && !gameOver
    && state.lastCardHidden
    && state.lastCardSeatId !== viewerSeatId,
  );

  return {
    ...state,
    seats,
    deck: hideDeck ? [] : [...(state.deck || [])],
    deckCount: (state.deck || []).length,
    lastCard: hideLastCard ? null : state.lastCard,
    trial: projectTrial(state, viewerSeatId),
    council: projectCouncil(state),
  };
}
