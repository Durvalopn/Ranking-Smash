/**
 * Cálculo da classificação compartilhado pelas telas de Classificação,
 * Estatísticas e pela prévia de troca de classes do painel administrativo.
 *
 * As funções foram extraídas das telas sem mudar regras: cada tela continua
 * com os mesmos filtros, critérios de ordenação e desempate que já usava.
 */
import { isVisibleInStandings } from "./standings-visibility.ts";

/** Status de partida que entram no cálculo da classificação. */
export const FINISHED_MATCH_STATUSES = ["result_submitted", "completed", "confirmed", "walkover"];

export function isFinishedMatch(status: string) {
  return FINISHED_MATCH_STATUSES.includes(status);
}

export type MatchScore = {
  athlete_one_points: number | null;
  athlete_two_points: number | null;
  athlete_one_sets: number | null;
  athlete_two_sets: number | null;
  athlete_one_games: number | null;
  athlete_two_games: number | null;
};

export type MatchSide = "one" | "two";

/** Pontos, sets e games de um lado da partida (valores nulos contam como 0). */
export function sideTotals(match: MatchScore, side: MatchSide) {
  const one = side === "one";
  return {
    points: one ? match.athlete_one_points ?? 0 : match.athlete_two_points ?? 0,
    setsWon: one ? match.athlete_one_sets ?? 0 : match.athlete_two_sets ?? 0,
    setsLost: one ? match.athlete_two_sets ?? 0 : match.athlete_one_sets ?? 0,
    gamesWon: one ? match.athlete_one_games ?? 0 : match.athlete_two_games ?? 0,
    gamesLost: one ? match.athlete_two_games ?? 0 : match.athlete_one_games ?? 0,
  };
}

/* ------------------------------------------------------------------ */
/* Tela Classificação (temporada, ranking anual e elegíveis ao Finals) */
/* ------------------------------------------------------------------ */

export type StandingsSeason = { id: string; name: string; year: number; status: string; season_type: string | null };
export type StandingsAssignment = { season_id: string; athlete_id: string; class_number: number };
export type StandingsMatch = MatchScore & {
  id: string;
  season_id: string;
  round_id: string;
  class_number: number;
  status: string;
  result_type: string | null;
  athlete_one_id: string;
  athlete_two_id: string | null;
  winner_athlete_id: string | null;
};
export type StandingsEvent = { season_id: string; round_id: string; athlete_id: string; event_type: string; points: number };
export type MovementPosition = { season_id: string; athlete_id: string; from_class: number; final_position: number | null };
export type StandingRow = {
  key: string;
  athleteId: string;
  classNumber: number;
  name: string;
  points: number;
  setBalance: number;
  gameBalance: number;
  officialPosition: number | null;
  wins: number;
  losses: number;
  matches: number;
  championSeasons: string[];
};

/** Ordem do ranking anual e do Finals: pontos, vitórias, menos derrotas, nome. */
export const sortRows = (rows: StandingRow[]) =>
  [...rows].sort((a, b) => b.points - a.points || b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name));

/** Ordem da temporada: posição oficial (se houver), pontos, saldo de sets, saldo de games, id. */
export const sortSeasonRows = (rows: StandingRow[]) =>
  [...rows].sort((a, b) => {
    if (a.officialPosition !== null || b.officialPosition !== null) {
      if (a.officialPosition === null) return 1;
      if (b.officialPosition === null) return -1;
      if (a.officialPosition !== b.officialPosition) return a.officialPosition - b.officialPosition;
    }
    return b.points - a.points || b.setBalance - a.setBalance || b.gameBalance - a.gameBalance || a.athleteId.localeCompare(b.athleteId);
  });

export function addMatchToRow(row: StandingRow, m: StandingsMatch, id: string) {
  const totals = sideTotals(m, m.athlete_one_id === id ? "one" : "two");
  row.matches++;
  row.points += totals.points;
  row.setBalance += totals.setsWon - totals.setsLost;
  row.gameBalance += totals.gamesWon - totals.gamesLost;
  if (m.result_type !== "double_walkover" && m.winner_athlete_id) {
    if (m.winner_athlete_id === id) row.wins++;
    else row.losses++;
  }
}

function emptyRow(athleteId: string, classNumber: number, name: string, officialPosition: number | null): StandingRow {
  return { key: `${athleteId}:${classNumber}`, athleteId, classNumber, name, points: 0, setBalance: 0, gameBalance: 0, officialPosition, wins: 0, losses: 0, matches: 0, championSeasons: [] };
}

/** Mapa `temporada:atleta:classe` → posição final oficial gravada na troca de classes. */
export function buildOfficialPositions(movementPositions: MovementPosition[]) {
  return new Map(
    movementPositions
      .filter((m) => m.final_position !== null)
      .map((m) => [`${m.season_id}:${m.athlete_id}:${m.from_class}`, m.final_position as number]),
  );
}

export function buildSeasonRows(
  seasonId: string,
  assignments: StandingsAssignment[],
  matches: StandingsMatch[],
  events: StandingsEvent[],
  names: Record<string, string>,
  statuses: Record<string, string>,
  positionByKey: Map<string, number>,
  includeInactive = false,
) {
  const map = new Map<string, StandingRow>();
  for (const a of assignments.filter((x) => x.season_id === seasonId && isVisibleInStandings(statuses[x.athlete_id], includeInactive))) {
    const key = `${a.athlete_id}:${a.class_number}`;
    map.set(key, emptyRow(a.athlete_id, a.class_number, names[a.athlete_id] ?? "Atleta", positionByKey.get(`${seasonId}:${a.athlete_id}:${a.class_number}`) ?? null));
  }
  for (const m of matches.filter((x) => x.season_id === seasonId && isFinishedMatch(x.status))) {
    const a = map.get(`${m.athlete_one_id}:${m.class_number}`);
    if (a) addMatchToRow(a, m, m.athlete_one_id);
    if (m.athlete_two_id) {
      const b = map.get(`${m.athlete_two_id}:${m.class_number}`);
      if (b) addMatchToRow(b, m, m.athlete_two_id);
    }
  }
  for (const event of events.filter((x) => x.season_id === seasonId)) {
    const assignment = assignments.find((x) => x.season_id === seasonId && x.athlete_id === event.athlete_id);
    const row = assignment ? map.get(`${event.athlete_id}:${assignment.class_number}`) : undefined;
    if (row) row.points += event.points;
  }
  return [...map.values()];
}

/** Chaves `atleta:classe` dos campeões (1º lugar por classe 1–6) das temporadas regulares encerradas. */
export function findChampionKeys(
  regularSeasons: StandingsSeason[],
  assignments: StandingsAssignment[],
  matches: StandingsMatch[],
  events: StandingsEvent[],
  names: Record<string, string>,
  statuses: Record<string, string>,
  positionByKey: Map<string, number>,
) {
  const out = new Set<string>();
  for (const s of regularSeasons.filter((x) => x.status === "finished")) {
    const rows = buildSeasonRows(s.id, assignments, matches, events, names, statuses, positionByKey, true);
    for (let c = 1; c <= 6; c++) {
      const winner = sortSeasonRows(rows.filter((r) => r.classNumber === c))[0];
      if (winner) out.add(winner.key);
    }
  }
  return out;
}

export function buildAnnualRows(
  regularSeasons: StandingsSeason[],
  assignments: StandingsAssignment[],
  matches: StandingsMatch[],
  events: StandingsEvent[],
  names: Record<string, string>,
  statuses: Record<string, string>,
  championKeys: Set<string>,
) {
  const map = new Map<string, StandingRow>();
  for (const a of assignments.filter((x) => regularSeasons.some((s) => s.id === x.season_id) && isVisibleInStandings(statuses[x.athlete_id]))) {
    const key = `${a.athlete_id}:${a.class_number}`;
    if (!map.has(key)) map.set(key, emptyRow(a.athlete_id, a.class_number, names[a.athlete_id] ?? "Atleta", null));
  }
  for (const m of matches.filter((x) => regularSeasons.some((s) => s.id === x.season_id) && isFinishedMatch(x.status))) {
    const a = map.get(`${m.athlete_one_id}:${m.class_number}`);
    if (a) addMatchToRow(a, m, m.athlete_one_id);
    if (m.athlete_two_id) {
      const b = map.get(`${m.athlete_two_id}:${m.class_number}`);
      if (b) addMatchToRow(b, m, m.athlete_two_id);
    }
  }
  for (const event of events.filter((x) => regularSeasons.some((s) => s.id === x.season_id))) {
    const assignment = assignments.find((x) => x.season_id === event.season_id && x.athlete_id === event.athlete_id);
    const row = assignment ? map.get(`${event.athlete_id}:${assignment.class_number}`) : undefined;
    if (row) row.points += event.points;
  }
  for (const row of map.values()) if (championKeys.has(row.key)) row.championSeasons.push("Campeão de temporada");
  return [...map.values()];
}

/** Até 8 por classe (1–6): campeões primeiro, depois pontuação anual, sem repetir atleta entre classes. */
export function buildFinalsRows(annualRows: StandingRow[], championKeys: Set<string>) {
  const result: StandingRow[] = [];
  const used = new Set<string>();
  for (let c = 1; c <= 6; c++) {
    const ranked = sortRows(annualRows.filter((r) => r.classNumber === c));
    const ordered = [...ranked.filter((r) => championKeys.has(r.key)), ...ranked.filter((r) => !championKeys.has(r.key))];
    for (const row of ordered) {
      if (result.filter((x) => x.classNumber === c).length >= 8) break;
      if (used.has(row.athleteId)) continue;
      used.add(row.athleteId);
      result.push(row);
    }
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Tela Estatísticas                                                   */
/* ------------------------------------------------------------------ */

export type AthleteStat = {
  matches: number;
  wins: number;
  losses: number;
  points: number;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
  walkovers: number;
  doubleWalkovers: number;
};

export type StatMatch = MatchScore & {
  result_type: string | null;
  athlete_one_id: string;
  athlete_two_id: string | null;
  winner_athlete_id: string | null;
};

export const emptyStat = (): AthleteStat => ({ matches: 0, wins: 0, losses: 0, points: 0, setsWon: 0, setsLost: 0, gamesWon: 0, gamesLost: 0, walkovers: 0, doubleWalkovers: 0 });

export function addMatchToStat(stat: AthleteStat, match: StatMatch, athleteId: string) {
  const totals = sideTotals(match, match.athlete_one_id === athleteId ? "one" : "two");
  stat.matches += 1;
  stat.points += totals.points;
  stat.setsWon += totals.setsWon;
  stat.setsLost += totals.setsLost;
  stat.gamesWon += totals.gamesWon;
  stat.gamesLost += totals.gamesLost;
  if (match.result_type === "walkover") stat.walkovers += 1;
  if (match.result_type === "double_walkover" && match.athlete_two_id) stat.doubleWalkovers += 1;
  if (!["double_walkover", "bye"].includes(match.result_type ?? "") && match.winner_athlete_id) {
    if (match.winner_athlete_id === athleteId) stat.wins += 1;
    else stat.losses += 1;
  }
}

/* ------------------------------------------------------------------ */
/* Prévia de troca de classes do painel administrativo                 */
/* ------------------------------------------------------------------ */

export type PreviewAthlete = { id: string; user_id: string; current_class: number; status: string };
export type PreviewRound = { id: string; season_id: string; status: string };
export type PreviewMatch = MatchScore & { season_id: string; round_id: string; athlete_one_id: string; athlete_two_id: string | null; status: string };
export type PreviewEvent = { season_id: string; round_id: string; athlete_id: string; points: number };
export type MovementPreview = {
  athleteId: string;
  name: string;
  fromClass: number;
  toClass: number;
  movementStatus: "promoted" | "relegated";
  position: number;
  points: number;
};

/**
 * Prévia exibida no painel "Troca de classes": soma as rodadas encerradas da
 * temporada para atletas ativos/licenciados na classe atual e marca 20% (arredondado
 * para cima) no topo para acesso e na base para rebaixamento.
 */
export function previewClassMovement(
  seasonId: string,
  rounds: PreviewRound[],
  athletes: PreviewAthlete[],
  matches: PreviewMatch[],
  matchEvents: PreviewEvent[],
  profileMap: Record<string, string>,
) {
  const closedRoundIds = new Set(rounds.filter((round) => round.season_id === seasonId && round.status === "closed").map((round) => round.id));
  const rows = new Map<string, { id: string; name: string; classNumber: number; points: number; sets: number; games: number }>();
  for (const athlete of athletes) {
    if (athlete.status !== "active" && athlete.status !== "licensed") continue;
    rows.set(athlete.id, { id: athlete.id, name: profileMap[athlete.user_id] || "Atleta", classNumber: athlete.current_class, points: 0, sets: 0, games: 0 });
  }
  for (const match of matches) {
    if (match.season_id !== seasonId || !closedRoundIds.has(match.round_id) || !isFinishedMatch(match.status)) continue;
    const one = rows.get(match.athlete_one_id);
    const two = match.athlete_two_id ? rows.get(match.athlete_two_id) : null;
    if (!one) continue;
    const oneTotals = sideTotals(match, "one");
    one.points += oneTotals.points;
    one.sets += oneTotals.setsWon - oneTotals.setsLost;
    one.games += oneTotals.gamesWon - oneTotals.gamesLost;
    if (two) {
      const twoTotals = sideTotals(match, "two");
      two.points += twoTotals.points;
      two.sets += twoTotals.setsWon - twoTotals.setsLost;
      two.games += twoTotals.gamesWon - twoTotals.gamesLost;
    }
  }
  for (const event of matchEvents) {
    if (event.season_id !== seasonId || !closedRoundIds.has(event.round_id)) continue;
    const row = rows.get(event.athlete_id);
    if (row) row.points += event.points;
  }
  const result: MovementPreview[] = [];
  for (let classNumber = 1; classNumber <= 7; classNumber += 1) {
    const ranking = [...rows.values()]
      .filter((row) => row.classNumber === classNumber)
      .sort((a, b) => b.points - a.points || b.sets - a.sets || b.games - a.games || a.name.localeCompare(b.name));
    const slots = Math.ceil(ranking.length * 0.2);
    ranking.forEach((row, index) => {
      if (index < slots && classNumber > 1 && classNumber < 7) result.push({ athleteId: row.id, name: row.name, fromClass: classNumber, toClass: classNumber - 1, movementStatus: "promoted", position: index + 1, points: row.points });
      if (index >= ranking.length - slots && classNumber < 7) result.push({ athleteId: row.id, name: row.name, fromClass: classNumber, toClass: classNumber + 1, movementStatus: "relegated", position: index + 1, points: row.points });
    });
  }
  return result;
}
