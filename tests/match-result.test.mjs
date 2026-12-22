import assert from "node:assert/strict";
import test from "node:test";
import { classLabel, isBye, isPending, resultSummary, statusLabel } from "../src/lib/match-result.ts";

const match = {
  status: "completed", result_type: "normal", athlete_two_id: "b",
  athlete_one_sets: 2, athlete_two_sets: 0, athlete_one_games: 12, athlete_two_games: 7,
  athlete_one_points: 7, athlete_two_points: 3,
};

test("mostra o placar completo de um resultado normal", () => {
  assert.equal(resultSummary(match), "2 × 0 sets · 12 × 7 games · 7 × 3 pontos");
});

test("WO duplo não aparece como aguardando resultado", () => {
  const doubleWalkover = { ...match, status: "walkover", result_type: "double_walkover", athlete_one_points: 0, athlete_two_points: 0 };
  assert.equal(isPending(doubleWalkover), false);
  assert.equal(statusLabel(doubleWalkover), "WO duplo");
});

test("BYE é diferente de WO duplo", () => {
  assert.equal(isBye({ ...match, result_type: "double_walkover", athlete_two_id: null }), true);
  assert.equal(isBye({ ...match, result_type: "double_walkover" }), false);
});

test("classe 7 é Feminino", () => {
  assert.equal(classLabel(7), "Feminino");
  assert.equal(classLabel(3), "3ª Classe");
});
