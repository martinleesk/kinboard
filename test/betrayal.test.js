import assert from "node:assert/strict";
import test from "node:test";
import {
  callCouncil,
  castCouncilVote,
  commandLesserDemon,
  createTable,
  dismissCouncil,
  dismissTrial,
  endTurn,
  legalMoves,
  perform,
  projectTableForSeat,
  publicTraitor,
  revealTraitor,
  startTrial,
  submitAiTrialCards,
  submitTrialCard,
} from "../js/table.js";

function seats() {
  return [
    { control: "human", heroId: "heracles" },
    { control: "ai", heroId: "perseus" },
    { control: "ai", heroId: "zeus" },
    { control: "ai", heroId: "hades" },
    { control: "ai", heroId: "poseidon" },
    { control: "ai", heroId: "athena" },
  ];
}

test("view projection masks other seats roles, hands, deck, and secret chest draws", () => {
  const state = createTable({
    seats: seats(),
    story: "perseus",
    traitorIds: ["s5", "s6"],
    hiddenRoles: true,
    rng: () => 0.2,
  });
  assert.equal(state.winner, null);
  state.seats[0].hand = ["spear"];
  state.seats[4].hand = ["fog", "salt"];

  const loyalView = projectTableForSeat(state, "s1");
  assert.equal(loyalView.seats[0].traitor, false);
  assert.deepEqual(loyalView.seats[0].hand, ["spear"]);
  assert.equal(loyalView.seats[4].traitor, null);
  assert.equal(loyalView.seats[4].hand, null);
  assert.equal(loyalView.seats[4].handCount, 2);
  assert.equal(loyalView.seats[5].traitor, null);
  assert.equal(loyalView.deck.length, 0);
  assert.ok(loyalView.deckCount > 0);

  // Traitors recognize each other but still cannot see others' hands.
  const traitorView = projectTableForSeat(state, "s5");
  assert.equal(traitorView.seats[4].traitor, true);
  assert.equal(traitorView.seats[5].traitor, true);
  assert.equal(traitorView.seats[0].traitor, null);
  assert.equal(traitorView.seats[0].hand, null);

  // Secret chest draw hides the card name from other seats.
  const cell = state.cells.find((item) => item.realm === state.seats[0].realm && item.x === state.seats[0].x && item.y === state.seats[0].y);
  cell.chest = true;
  state.deck.push("beacon");
  const opened = perform(state, { type: "open-chest" }, () => 0.2);
  assert.equal(opened.ok, true);
  assert.equal(projectTableForSeat(state, "s1").lastCard, "beacon");
  assert.equal(projectTableForSeat(state, "s2").lastCard, null);
  assert.match(state.log.at(-1).text, /暗中收起一張牌/);
});

test("latent traitor stays hidden until reveal-traitor, which unlocks demons and breaks exile", () => {
  const state = createTable({
    seats: seats(),
    story: "perseus",
    traitorIds: ["s1"],
    hiddenRoles: true,
    rng: () => 0.2,
  });
  const s1 = state.seats[0];
  assert.equal(publicTraitor(state, s1), null);
  assert.equal(commandLesserDemon(state, "demon-1", { type: "move", realm: "mortal", x: 1, y: 0 }).ok, false);

  s1.exiled = true;
  const speedBefore = s1.speed;
  const revealed = perform(state, { type: "reveal-traitor" });
  assert.equal(revealed.ok, true);
  assert.equal(revealed.brokeOut, true);
  assert.equal(s1.revealedTraitor, true);
  assert.equal(s1.exiled, false);
  assert.equal(s1.speed, speedBefore + 1);
  assert.equal(publicTraitor(state, s1), true);
  assert.equal(projectTableForSeat(state, "s2").seats[0].traitor, true);
  assert.ok(legalMoves(state, s1).some((move) => move.type === "demon-move" || move.type === "demon-attack"));

  // Loyal hero cannot reveal as traitor.
  assert.equal(revealTraitor(state, "s2").ok, false);
});

test("secret crisis trial shuffles submissions anonymously and applies sabotage penalty", () => {
  const state = createTable({
    seats: seats(),
    story: "perseus",
    traitorIds: ["s6"],
    hiddenRoles: true,
    rng: () => 0.2,
  });
  state.seats[0].hand = ["spear"]; // +2
  state.seats[1].hand = ["aegis"]; // +2
  state.seats[5].hand = ["fog"];   // -2 (traitor sabotage)

  const started = startTrial(state, { target: 3, fateCardId: "rust" }, () => 0.2); // fate = -2
  assert.equal(started.ok, true);

  // Before resolution, other seats cannot see submitted card ids.
  const mid = submitTrialCard(state, "s1", "spear", () => 0.2);
  assert.equal(mid.ok, true);
  assert.equal(mid.resolved, false);
  const view = projectTableForSeat(state, "s2");
  assert.deepEqual(view.trial.submittedIds, ["s1"]);
  assert.equal(view.trial.mySubmission, undefined);
  assert.deepEqual(view.trial.revealedCards, []);

  // AI seats submit: s2 plays +2, s6 (traitor) plays -2, others pass.
  // Total = +2 (s1) + 2 (s2) - 2 (s6) - 2 (fate) = 0 < 3 -> fails!
  const demonSpeedBefore = state.lesserDemons.units[0].speed;
  const aiDone = submitAiTrialCards(state, () => 0.2);
  assert.equal(aiDone.ok, true);
  assert.equal(aiDone.resolved, true);
  assert.equal(state.trial.passed, false);
  assert.equal(state.trial.total, 0);
  assert.equal(state.trial.revealedCards.length, 4);
  assert.equal(state.lesserDemons.units[0].speed, demonSpeedBefore + 1);

  assert.equal(dismissTrial(state).ok, true);
  assert.equal(state.trial, null);
});

test("gods council majority vote exiles suspect, halves speed, and blocks goal actions", () => {
  const state = createTable({
    seats: seats(),
    story: "perseus",
    traitorIds: ["s6"],
    hiddenRoles: true,
    rng: () => 0.2,
  });
  const s2 = state.seats[1];
  const called = callCouncil(state, "s1", "s2");
  assert.equal(called.ok, true);
  assert.equal(state.council.need, 4);

  assert.equal(castCouncilVote(state, "s2", "no").ok, true);
  assert.equal(castCouncilVote(state, "s3", "yes").ok, true);
  assert.equal(castCouncilVote(state, "s4", "yes").ok, true);
  assert.equal(castCouncilVote(state, "s5", "yes").ok, true);
  const finalVote = castCouncilVote(state, "s6", "no");
  assert.equal(finalVote.ok, true);
  assert.equal(finalVote.resolved, true);
  assert.equal(finalVote.passed, true);
  assert.equal(s2.exiled, true);

  assert.equal(dismissCouncil(state).ok, true);

  // Move s2 onto monster cell and advance to s2's turn: speed is halved and defeat-monster is blocked.
  s2.realm = state.goal.monster.realm;
  s2.x = state.goal.monster.x;
  s2.y = state.goal.monster.y;
  assert.equal(endTurn(state).ok, true);
  assert.equal(state.seats[state.active].id, "s2");
  assert.equal(s2.speed, Math.max(1, Math.floor(s2.axes.speed / 2)));
  assert.equal(legalMoves(state, s2).some((move) => move.type === "defeat-monster"), false);
});
