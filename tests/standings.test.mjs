import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addMatchToStat,
  buildAnnualRows,
  buildFinalsRows,
  buildOfficialPositions,
  buildSeasonRows,
  emptyStat,
  findChampionKeys,
  previewClassMovement,
  sideTotals,
  sortRows,
  sortSeasonRows,
} from "../src/lib/standings.ts";

const score = (one, two) => ({
  athlete_one_points: one[0], athlete_two_points: two[0],
  athlete_one_sets: one[1], athlete_two_sets: two[1],
  athlete_one_games: one[2], athlete_two_games: two[2],
});

const match = (id, one, two, scores, extra = {}) => ({
  id, season_id: "s1", round_id: "r1", class_number: 2, status: "completed", result_type: "normal",
  athlete_one_id: one, athlete_two_id: two, winner_athlete_id: one, ...scores, ...extra,
});

test("sideTotals lê cada lado da partida e trata nulos como zero", () => {
  const m = score([7, 2, 12], [3, null, 9]);
  assert.deepEqual(sideTotals(m, "one"), { points: 7, setsWon: 2, setsLost: 0, gamesWon: 12, gamesLost: 9 });
  assert.deepEqual(sideTotals(m, "two"), { points: 3, setsWon: 0, setsLost: 2, gamesWon: 9, gamesLost: 12 });
});

test("classificação da temporada soma partidas encerradas, eventos e respeita visibilidade", () => {
  const assignments = [
    { season_id: "s1", athlete_id: "a", class_number: 2 },
    { season_id: "s1", athlete_id: "b", class_number: 2 },
    { season_id: "s1", athlete_id: "c", class_number: 2 },
    { season_id: "s1", athlete_id: "p", class_number: 2 },
  ];
  const statuses = { a: "active", b: "licensed", c: "inactive", p: "pendente" };
  const names = { a: "Ana", b: "Bia", c: "Caio" };
  const matches = [
    match("m1", "a", "b", score([7, 2, 12], [3, 0, 6])),
    match("m2", "b", "c", score([7, 2, 12], [3, 1, 10]), { winner_athlete_id: "b" }),
    match("m3", "a", "b", score([7, 2, 12], [3, 0, 0]), { status: "scheduled" }),
    match("m4", "a", "b", score([0, 0, 0], [0, 0, 0]), { result_type: "double_walkover", winner_athlete_id: null }),
  ];
  const events = [{ season_id: "s1", round_id: "r1", athlete_id: "b", event_type: "licensed", points: 3 }];
  const rows = buildSeasonRows("s1", assignments, matches, events, names, statuses, new Map());
  assert.deepEqual(rows.map((r) => [r.athleteId, r.points, r.setBalance, r.gameBalance, r.wins, r.losses, r.matches]), [
    ["a", 7, 2, 6, 1, 0, 2],
    ["b", 13, -1, -4, 1, 1, 3],
  ]);
  const withInactive = buildSeasonRows("s1", assignments, matches, events, names, statuses, new Map(), true);
  assert.deepEqual(withInactive.map((r) => r.athleteId), ["a", "b", "c"]);
});

test("ordem da temporada usa posição oficial e depois pontos, saldo de sets, saldo de games e id", () => {
  const row = (athleteId, points, setBalance, gameBalance, officialPosition = null) => ({ key: athleteId, athleteId, classNumber: 1, name: athleteId, points, setBalance, gameBalance, officialPosition, wins: 0, losses: 0, matches: 0, championSeasons: [] });
  const sorted = sortSeasonRows([row("d", 10, 0, 0), row("c", 10, 1, 0), row("b", 10, 1, 5), row("a", 1, 0, 0, 1), row("e", 10, 1, 5)]);
  assert.deepEqual(sorted.map((r) => r.athleteId), ["a", "b", "e", "c", "d"]);
  const positions = buildOfficialPositions([
    { season_id: "s1", athlete_id: "a", from_class: 2, final_position: 3 },
    { season_id: "s1", athlete_id: "b", from_class: 2, final_position: null },
  ]);
  assert.deepEqual([...positions], [["s1:a:2", 3]]);
});

test("ranking anual ordena por pontos, vitórias, menos derrotas e nome", () => {
  const row = (name, points, wins, losses) => ({ key: name, athleteId: name, classNumber: 1, name, points, setBalance: 0, gameBalance: 0, officialPosition: null, wins, losses, matches: 0, championSeasons: [] });
  const sorted = sortRows([row("Duda", 10, 1, 1), row("Caio", 10, 2, 2), row("Bia", 10, 2, 1), row("Ana", 10, 2, 1), row("Zé", 20, 0, 5)]);
  assert.deepEqual(sorted.map((r) => r.name), ["Zé", "Ana", "Bia", "Caio", "Duda"]);
});

test("campeões, ranking anual e elegíveis ao Finals", () => {
  const seasons = [
    { id: "s1", name: "T1", year: 2026, status: "finished", season_type: "regular" },
    { id: "s2", name: "T2", year: 2026, status: "active", season_type: "regular" },
  ];
  const assignments = ["s1", "s2"].flatMap((season_id) => ["a", "b", "c"].map((athlete_id) => ({ season_id, athlete_id, class_number: 1 })));
  assignments.push({ season_id: "s2", athlete_id: "a", class_number: 2 });
  const statuses = { a: "active", b: "active", c: "active" };
  const names = { a: "Ana", b: "Bia", c: "Caio" };
  const matches = [
    match("m1", "b", "a", score([7, 2, 12], [3, 0, 4]), { class_number: 1, winner_athlete_id: "b" }),
    match("m2", "a", "c", score([7, 2, 12], [3, 0, 4]), { season_id: "s2", class_number: 1 }),
    match("m3", "a", "c", score([7, 2, 12], [3, 0, 4]), { season_id: "s2", class_number: 1 }),
  ];
  const champions = findChampionKeys(seasons, assignments, matches, [], names, statuses, new Map());
  assert.deepEqual([...champions], ["b:1"]);
  const annual = buildAnnualRows(seasons, assignments, matches, [], names, statuses, champions);
  assert.deepEqual(annual.map((r) => [r.key, r.points, r.championSeasons]), [
    ["a:1", 17, []], ["b:1", 7, ["Campeão de temporada"]], ["c:1", 6, []], ["a:2", 0, []],
  ]);
  const finals = buildFinalsRows(annual, champions);
  assert.deepEqual(finals.map((r) => r.key), ["b:1", "a:1", "c:1"]);
});

test("estatísticas do atleta contam WO, WO duplo e não contam vitória em BYE", () => {
  const stat = emptyStat();
  addMatchToStat(stat, match("m1", "a", "b", score([7, 2, 12], [3, 0, 5])), "a");
  addMatchToStat(stat, match("m2", "b", "a", score([7, 0, 0], [0, 0, 0]), { result_type: "walkover", winner_athlete_id: "b" }), "a");
  addMatchToStat(stat, match("m3", "a", "b", score([0, 0, 0], [0, 0, 0]), { result_type: "double_walkover", winner_athlete_id: null }), "a");
  addMatchToStat(stat, match("m4", "a", null, score([7, 0, 0], [0, 0, 0]), { result_type: "bye" }), "a");
  assert.deepEqual(stat, { matches: 4, wins: 1, losses: 1, points: 14, setsWon: 2, setsLost: 0, gamesWon: 12, gamesLost: 5, walkovers: 1, doubleWalkovers: 1 });
});

test("prévia de troca de classes do painel: 20% para cima e para baixo, só rodadas encerradas", () => {
  const athletes = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, user_id: `u${id}`, current_class: 3, status: id === "f" ? "inactive" : "active" }));
  const profileMap = { ua: "Ana", ub: "Bia", uc: "Caio", ud: "Duda", ue: "Edu", uf: "Fê" };
  const rounds = [{ id: "r1", season_id: "s1", status: "closed" }, { id: "r2", season_id: "s1", status: "open" }];
  const matches = [
    match("m1", "a", "b", score([7, 2, 12], [3, 0, 4])),
    match("m2", "c", "d", score([7, 2, 12], [3, 1, 10]), { winner_athlete_id: "c" }),
    match("m3", "e", "a", score([7, 2, 12], [3, 0, 0]), { round_id: "r2" }),
  ];
  const events = [{ season_id: "s1", round_id: "r1", athlete_id: "e", points: 3 }];
  const preview = previewClassMovement("s1", rounds, athletes, matches, events, profileMap);
  assert.deepEqual(preview, [
    { athleteId: "a", name: "Ana", fromClass: 3, toClass: 2, movementStatus: "promoted", position: 1, points: 7 },
    { athleteId: "b", name: "Bia", fromClass: 3, toClass: 4, movementStatus: "relegated", position: 5, points: 3 },
  ]);
});
