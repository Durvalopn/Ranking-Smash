import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFeed, buildPersonalRecords, currentFeed, feedIds, isBagel, unreadIds } from "../src/lib/ranking-history.ts";

const season = (id, status, created_at, season_type = "regular") => ({ id, name: `T${id}`, year: 2026, status, season_type, created_at });
const round = (season_id, round_number, status = "closed") => ({ id: `${season_id}${round_number}`, season_id, round_number, status, closes_at: null });
let next = 0;
const match = (roundId, one, two, g1, g2, extra = {}) => ({
  id: `m${String((next += 1)).padStart(4, "0")}`, season_id: roundId[0], round_id: roundId, class_number: 3, status: "completed", result_type: "normal",
  athlete_one_id: one, athlete_two_id: two, athlete_one_games: g1, athlete_two_games: g2,
  athlete_one_sets: g1 > g2 ? 1 : 0, athlete_two_sets: g2 > g1 ? 1 : 0,
  athlete_one_points: g1 > g2 ? 7 : 3, athlete_two_points: g2 > g1 ? 7 : 3, winner_athlete_id: g1 > g2 ? one : two, ...extra,
});
const history = (over) => ({
  athleteId: "a", seasons: [season("s", "open", "2026-01-01")], rounds: [1, 2, 3, 4, 5, 6].map((n) => round("s", n, n === 6 ? "open" : "closed")),
  matches: [], events: [], assignments: [], movements: [], names: { a: "Ana", b: "Bia", c: "Cris", d: "Duda" }, ...over,
});
const items = (feed, kind) => feed.rounds.flatMap((entry) => entry.items).filter((item) => item.kind === kind);

test("pneu é só 6 × 0 jogado em quadra, para os dois lados da partida", () => {
  assert.equal(isBagel(match("s1", "a", "b", 6, 0)), true);
  assert.equal(isBagel(match("s1", "a", "b", 0, 6)), true);
  assert.equal(isBagel(match("s1", "a", "b", 6, 1)), false);
  assert.equal(isBagel(match("s1", "a", "b", 8, 0)), false);
  assert.equal(isBagel(match("s1", "a", "b", 6, 0, { result_type: "walkover" })), false);
  assert.equal(isBagel(match("s1", "a", "b", 6, 0, { status: "scheduled" })), false);
});

test("WO e folga não aumentam nem interrompem a sequência", () => {
  const records = buildPersonalRecords(history({ matches: [
    match("s1", "a", "b", 6, 2),
    match("s2", "b", "a", 0, 0, { result_type: "walkover", winner_athlete_id: "b" }),
    match("s3", "a", null, 0, 0, { result_type: "bye", winner_athlete_id: null }),
    match("s4", "c", "a", 3, 6),
  ] }), "a");
  assert.equal(records.currentStreak, 2);
  assert.deepEqual(records.bestStreak, { count: 2, period: "Ts 2026, rodadas 1 a 4" });
});

test("recordes pessoais somam temporadas e seguem a ordem de criação delas", () => {
  const records = buildPersonalRecords(history({
    seasons: [season("t", "open", "2026-06-01"), season("s", "finished", "2026-01-01")],
    rounds: [round("t", 1, "open"), round("s", 1), round("s", 2)],
    matches: [match("t1", "a", "b", 7, 6), match("s1", "a", "b", 1, 6), match("s2", "b", "a", 0, 6)],
    events: [{ season_id: "t", round_id: "t1", athlete_id: "a", event_type: "licensed", points: 5 }],
    assignments: [{ season_id: "s", athlete_id: "a", class_number: 4 }, { season_id: "t", athlete_id: "a", class_number: 3 }],
    movements: [{ id: "x", season_id: "s", athlete_id: "a", from_class: 4, to_class: 3, movement_status: "promoted", final_position: 2 }],
  }), "a");
  assert.equal(records.currentStreak, 2);
  assert.equal(records.bestStreak.period, "Do Ts 2026, rodada 2, ao Tt 2026, rodada 1");
  assert.deepEqual(records.biggestWin, { score: "6 × 0", opponent: "Bia", season: "Ts 2026", round: 2 });
  assert.equal(records.bagels, 1);
  assert.deepEqual(records.bestSeason, { points: 12, season: "Tt 2026" });
  assert.deepEqual(records.bestPosition, { position: 2, season: "Ts 2026", classNumber: 4 });
  assert.deepEqual(records.highestClass, { classNumber: 3, season: "Tt 2026" });
  assert.deepEqual(records.favoriteOpponent, { name: "Bia", wins: 2 });
});

test("sem jogos não há recordes", () => {
  const records = buildPersonalRecords(history({}), "a");
  assert.equal(records.bestStreak, null);
  assert.equal(records.biggestWin, null);
  assert.equal(records.bestSeason, null);
  assert.equal(records.favoriteOpponent, null);
});

test("pneu aparece com a rodada aberta e some quando o placar é corrigido", () => {
  const bagel = match("s6", "a", "b", 0, 6);
  const [feed] = buildFeed(history({ matches: [bagel] }));
  assert.deepEqual(items(feed, "bagel").map((item) => [item.title, item.text]), [["Você tomou um pneu", "Perdeu de 6 × 0 para Bia. 3ª classe."]]);
  const [fixed] = buildFeed(history({ matches: [{ ...bagel, athlete_one_games: 1 }] }));
  assert.equal(items(fixed, "bagel").length, 0);
});

test("sequência avisa no 5 e quando outro atleta passa o recorde", () => {
  const rounds = Array.from({ length: 12 }, (_, index) => round("s", index + 1));
  const ana = [1, 2, 3, 4, 5, 6].map((n) => match(`s${n}`, "a", "b", 6, 3));
  const cris = [6, 7, 8, 9, 10, 11, 12].map((n) => match(`s${n}`, "c", "d", 6, 3));
  const [feed] = buildFeed(history({ rounds, matches: [...cris, ...ana] }));
  assert.deepEqual(
    items(feed, "record").map((item) => [item.title, item.text]),
    [
      ["Cris bateu um recorde", "7 vitórias seguidas, a maior sequência do ranking. 3ª classe."],
      ["Cris chegou a 5 seguidas", "5 vitórias seguidas. 3ª classe."],
      ["Você bateu um recorde", "5 vitórias seguidas, a maior sequência do ranking. 3ª classe."],
    ],
  );
});

test("trocas de classe só aparecem com a temporada finalizada, por classe", () => {
  const movements = [
    { id: "1", season_id: "s", athlete_id: "a", from_class: 3, to_class: 2, movement_status: "promoted", final_position: 2 },
    { id: "2", season_id: "s", athlete_id: "b", from_class: 3, to_class: 2, movement_status: "promoted", final_position: 1 },
    { id: "3", season_id: "s", athlete_id: "c", from_class: 2, to_class: 3, movement_status: "relegated", final_position: 9 },
    { id: "4", season_id: "s", athlete_id: "d", from_class: 2, to_class: 2, movement_status: "stayed", final_position: 5 },
  ];
  assert.equal(buildFeed(history({ movements }))[0].moves, null);
  const { moves } = buildFeed(history({ movements, seasons: [season("s", "finished", "2026-01-01")] }))[0];
  assert.deepEqual(moves.own, { up: true, toClass: 2, position: 2, classNumber: 3 });
  assert.deepEqual(moves.classes, [
    { classNumber: 2, up: [], down: ["Cris"], upTo: 1, downTo: 3 },
    { classNumber: 3, up: ["Bia", "Você"], down: [], upTo: 2, downTo: 4 },
  ]);
});

test("abre na temporada em andamento ou na última com avisos, e conta as não lidas", () => {
  const feeds = buildFeed(history({ seasons: [season("t", "registration", "2026-06-01"), season("s", "closed", "2026-01-01")] }));
  const feed = currentFeed(feeds);
  assert.equal(feed.season.id, "s");
  assert.deepEqual(unreadIds(feed, null), ["round-open:s6"]);
  assert.equal(unreadIds(feed, []).length, 6);
  assert.deepEqual(unreadIds(feed, feedIds(feed)), []);
});
