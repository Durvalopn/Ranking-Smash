import { test } from "node:test";
import assert from "node:assert/strict";
import { buildResultFields, resultProblem, resultWinner } from "../src/lib/match-submission.ts";

const match = { athlete_one_id: "one", athlete_two_id: "two" };
const normal = (myGames, opponentGames, myTiebreak = 0, opponentTiebreak = 0) => ({ type: "normal", myGames, opponentGames, myTiebreak, opponentTiebreak, walkoverWinner: null });

test("define o vencedor pelo placar, dos dois lados da partida", () => {
  assert.deepEqual(buildResultFields(match, "one", normal(6, 3)), {
    status: "completed", result_type: "normal",
    athlete_one_sets: 1, athlete_two_sets: 0, athlete_one_games: 6, athlete_two_games: 3,
    athlete_one_tiebreak: null, athlete_two_tiebreak: null,
    athlete_one_points: 7, athlete_two_points: 3, winner_athlete_id: "one",
  });
  assert.deepEqual(buildResultFields(match, "two", normal(6, 3)), {
    status: "completed", result_type: "normal",
    athlete_one_sets: 0, athlete_two_sets: 1, athlete_one_games: 3, athlete_two_games: 6,
    athlete_one_tiebreak: null, athlete_two_tiebreak: null,
    athlete_one_points: 3, athlete_two_points: 7, winner_athlete_id: "two",
  });
  assert.equal(buildResultFields(match, "two", normal(2, 6)).winner_athlete_id, "one");
});

test("não aceita empate nem WO sem vencedor", () => {
  assert.match(resultProblem(normal(0, 0)), /placar/);
  assert.throws(() => buildResultFields(match, "one", normal(4, 4)), /inválido/);
  assert.match(resultProblem({ ...normal(0, 0), type: "walkover" }), /WO/);
});

test("grava WO e WO duplo sem sets nem games", () => {
  const wo = buildResultFields(match, "two", { ...normal(7, 6, 7, 4), type: "walkover", walkoverWinner: "opponent" });
  assert.deepEqual([wo.athlete_one_points, wo.athlete_two_points, wo.athlete_one_sets, wo.athlete_two_games, wo.winner_athlete_id], [7, 0, 0, 0, "one"]);
  assert.deepEqual([wo.athlete_one_tiebreak, wo.athlete_two_tiebreak], [null, null]);
  const double = buildResultFields(match, "one", { ...normal(7, 6, 7, 4), type: "double_walkover", walkoverWinner: "me" });
  assert.deepEqual([double.athlete_one_points, double.athlete_two_points, double.athlete_one_games, double.winner_athlete_id], [0, 0, 0, null]);
  assert.equal(resultWinner({ ...normal(0, 0), type: "walkover", walkoverWinner: "me" }), "me");
});

test("só aceita placares de um jogo de 6 games", () => {
  const valid = [];
  for (let one = 0; one <= 9; one += 1) for (let two = 0; two < one; two += 1) {
    if (resultProblem(normal(one, two, 7, 5)) === null) valid.push(`${one}-${two}`);
    assert.equal(resultProblem(normal(two, one, 5, 7)) === null, resultProblem(normal(one, two, 7, 5)) === null);
  }
  assert.deepEqual(valid, ["6-0", "6-1", "6-2", "6-3", "6-4", "7-5", "7-6"]);
  assert.match(resultProblem(normal(6, 6)), /tiebreak/);
  assert.match(resultProblem(normal(6, 3.5)), /inválido/);
});

test("7 × 6 exige um tiebreak válido, vencido por quem fez 7 games", () => {
  assert.match(resultProblem(normal(7, 6)), /Informe o resultado do tiebreak/);
  for (const [one, two] of [[7, 0], [7, 5], [8, 6], [12, 10]]) assert.equal(resultProblem(normal(7, 6, one, two)), null);
  for (const [one, two] of [[6, 4], [7, 6], [8, 5], [9, 6], [7, 7]]) assert.match(resultProblem(normal(7, 6, one, two)), /inválido/);
  assert.match(resultProblem(normal(7, 6, 4, 7)), /Quem fez 7 games/);
});

test("grava o tiebreak na ordem dos atletas e só no 7 × 6", () => {
  const second = buildResultFields(match, "two", normal(7, 6, 7, 4));
  assert.deepEqual([second.athlete_one_games, second.athlete_two_games, second.athlete_one_tiebreak, second.athlete_two_tiebreak, second.winner_athlete_id], [6, 7, 4, 7, "two"]);
  const corrected = buildResultFields(match, "one", normal(7, 5, 7, 4));
  assert.deepEqual([corrected.athlete_one_tiebreak, corrected.athlete_two_tiebreak], [null, null]);
});
