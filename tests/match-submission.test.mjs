import { test } from "node:test";
import assert from "node:assert/strict";
import { buildResultFields, resultProblem, resultWinner } from "../src/lib/match-submission.ts";

const match = { athlete_one_id: "one", athlete_two_id: "two" };
const normal = (myGames, opponentGames) => ({ type: "normal", myGames, opponentGames, walkoverWinner: null });

test("define o vencedor pelo placar, dos dois lados da partida", () => {
  assert.deepEqual(buildResultFields(match, "one", normal(8, 5)), {
    status: "completed", result_type: "normal",
    athlete_one_sets: 1, athlete_two_sets: 0, athlete_one_games: 8, athlete_two_games: 5,
    athlete_one_points: 7, athlete_two_points: 3, winner_athlete_id: "one",
  });
  assert.deepEqual(buildResultFields(match, "two", normal(8, 5)), {
    status: "completed", result_type: "normal",
    athlete_one_sets: 0, athlete_two_sets: 1, athlete_one_games: 5, athlete_two_games: 8,
    athlete_one_points: 3, athlete_two_points: 7, winner_athlete_id: "two",
  });
  assert.equal(buildResultFields(match, "two", normal(2, 8)).winner_athlete_id, "one");
});

test("não aceita empate nem WO sem vencedor", () => {
  assert.match(resultProblem(normal(0, 0)), /placar/);
  assert.throws(() => buildResultFields(match, "one", normal(4, 4)), /mesmo número/);
  assert.match(resultProblem({ ...normal(0, 0), type: "walkover" }), /WO/);
});

test("grava WO e WO duplo sem sets nem games", () => {
  const wo = buildResultFields(match, "two", { type: "walkover", myGames: 8, opponentGames: 1, walkoverWinner: "opponent" });
  assert.deepEqual([wo.athlete_one_points, wo.athlete_two_points, wo.athlete_one_sets, wo.athlete_two_games, wo.winner_athlete_id], [7, 0, 0, 0, "one"]);
  const double = buildResultFields(match, "one", { type: "double_walkover", myGames: 8, opponentGames: 1, walkoverWinner: "me" });
  assert.deepEqual([double.athlete_one_points, double.athlete_two_points, double.athlete_one_games, double.winner_athlete_id], [0, 0, 0, null]);
  assert.equal(resultWinner({ type: "walkover", myGames: 0, opponentGames: 0, walkoverWinner: "me" }), "me");
});
