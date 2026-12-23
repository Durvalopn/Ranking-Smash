/**
 * Recordes pessoais e notificações, calculados a partir dos resultados lançados.
 * Nada é gravado: quando um placar é corrigido, os recordes e avisos mudam junto.
 */
import { classTitle, seasonTitle } from "./athlete-view.ts";
import { isBye, isPending } from "./match-result.ts";
import { getOpponentId } from "./opponent.ts";
import { isFinishedMatch, sideTotals, type StandingsAssignment, type StandingsEvent, type StandingsMatch } from "./standings.ts";

export type HistorySeason = { id: string; name: string; year: number; status: string; season_type: string | null; created_at: string };
export type HistoryRound = { id: string; season_id: string; round_number: number; status: string; closes_at: string | null };
export type HistoryMovement = { id: string; season_id: string; athlete_id: string; from_class: number; to_class: number; movement_status: string; final_position: number | null };
export type RankingHistory = {
  /** Atleta da conta conectada; null quando a conta não está ligada a um atleta. */
  athleteId: string | null;
  seasons: HistorySeason[];
  rounds: HistoryRound[];
  matches: StandingsMatch[];
  events: StandingsEvent[];
  assignments: StandingsAssignment[];
  movements: HistoryMovement[];
  names: Record<string, string>;
};

type PlayedMatch = { match: StandingsMatch; season: HistorySeason; round: HistoryRound };

const CLOSED_ROUND_STATUSES = ["closed", "finished"];
const STREAK_STEP = 5;

/** Jogo disputado em quadra: WO, WO duplo e folga ficam fora de sequências, placares e pneus. */
function isPlayed(match: StandingsMatch) {
  return isFinishedMatch(match.status) && !isBye(match) && Boolean(match.athlete_two_id && match.winner_athlete_id) && !["walkover", "double_walkover"].includes(match.result_type ?? "");
}

function winnerGames(match: StandingsMatch) {
  const totals = sideTotals(match, match.winner_athlete_id === match.athlete_one_id ? "one" : "two");
  return { won: totals.gamesWon, lost: totals.gamesLost };
}

export function isBagel(match: StandingsMatch) {
  if (!isPlayed(match)) return false;
  const games = winnerGames(match);
  return games.won === 6 && games.lost === 0;
}

function playedMatches(history: RankingHistory): PlayedMatch[] {
  const seasons = new Map(history.seasons.map((season) => [season.id, season]));
  const rounds = new Map(history.rounds.map((round) => [round.id, round]));
  return history.matches
    .filter(isPlayed)
    .flatMap((match) => {
      const season = seasons.get(match.season_id);
      const round = rounds.get(match.round_id);
      return season && round ? [{ match, season, round }] : [];
    })
    .sort((a, b) => a.season.created_at.localeCompare(b.season.created_at) || a.season.id.localeCompare(b.season.id) || a.round.round_number - b.round.round_number || a.match.id.localeCompare(b.match.id));
}

/* ------------------------------------------------------------------ */
/* Recordes pessoais                                                   */
/* ------------------------------------------------------------------ */

export type PersonalRecords = {
  currentStreak: number;
  bestStreak: { count: number; period: string } | null;
  biggestWin: { score: string; opponent: string; season: string; round: number } | null;
  bagels: number;
  bestSeason: { points: number; season: string } | null;
  bestPosition: { position: number; season: string; classNumber: number } | null;
  highestClass: { classNumber: number; season: string } | null;
  favoriteOpponent: { name: string; wins: number } | null;
};

function streakPeriod(first: PlayedMatch, last: PlayedMatch) {
  if (first.season.id !== last.season.id) return `Do ${seasonTitle(first.season)}, rodada ${first.round.round_number}, ao ${seasonTitle(last.season)}, rodada ${last.round.round_number}`;
  const rounds = first.round.id === last.round.id ? `rodada ${first.round.round_number}` : `rodadas ${first.round.round_number} a ${last.round.round_number}`;
  return `${seasonTitle(first.season)}, ${rounds}`;
}

function bestSeason(history: RankingHistory, athleteId: string) {
  let best: PersonalRecords["bestSeason"] = null;
  for (const season of history.seasons) {
    if (season.season_type === "finals") continue;
    let points = 0;
    for (const match of history.matches) {
      if (match.season_id !== season.id || !isFinishedMatch(match.status)) continue;
      if (match.athlete_one_id === athleteId) points += sideTotals(match, "one").points;
      else if (match.athlete_two_id === athleteId) points += sideTotals(match, "two").points;
    }
    for (const event of history.events) if (event.season_id === season.id && event.athlete_id === athleteId) points += event.points;
    if (points > (best?.points ?? 0)) best = { points, season: seasonTitle(season) };
  }
  return best;
}

export function buildPersonalRecords(history: RankingHistory, athleteId: string): PersonalRecords {
  const own = playedMatches(history).filter(({ match }) => match.athlete_one_id === athleteId || match.athlete_two_id === athleteId);
  const seasons = [...history.seasons].sort((a, b) => a.created_at.localeCompare(b.created_at));
  let run: PlayedMatch[] = [];
  let bestStreak: PersonalRecords["bestStreak"] = null;
  let biggest: { margin: number; item: PlayedMatch } | null = null;
  let bagels = 0;
  const winsByOpponent = new Map<string, number>();

  for (const item of own) {
    if (item.match.winner_athlete_id !== athleteId) {
      run = [];
      continue;
    }
    run = [...run, item];
    if (run.length > (bestStreak?.count ?? 0)) bestStreak = { count: run.length, period: streakPeriod(run[0], item) };
    const games = winnerGames(item.match);
    if (!biggest || games.won - games.lost >= biggest.margin) biggest = { margin: games.won - games.lost, item };
    if (isBagel(item.match)) bagels += 1;
    const opponentId = getOpponentId(item.match, athleteId)!;
    winsByOpponent.set(opponentId, (winsByOpponent.get(opponentId) ?? 0) + 1);
  }

  let bestPosition: PersonalRecords["bestPosition"] = null;
  let highestClass: PersonalRecords["highestClass"] = null;
  for (const season of seasons) {
    const movement = history.movements.find((entry) => entry.season_id === season.id && entry.athlete_id === athleteId);
    const position = movement?.final_position;
    if (movement && position) {
      const better = !bestPosition || position < bestPosition.position || (position === bestPosition.position && movement.from_class <= bestPosition.classNumber);
      if (better) bestPosition = { position, season: seasonTitle(season), classNumber: movement.from_class };
    }
    for (const assignment of history.assignments) {
      // A classe 7 é o Feminino, que não faz parte da escada de classes.
      if (assignment.season_id !== season.id || assignment.athlete_id !== athleteId || assignment.class_number === 7) continue;
      if (!highestClass || assignment.class_number < highestClass.classNumber) highestClass = { classNumber: assignment.class_number, season: seasonTitle(season) };
    }
  }

  const favorite = [...winsByOpponent].sort((a, b) => b[1] - a[1] || (history.names[a[0]] ?? "").localeCompare(history.names[b[0]] ?? ""))[0];
  const biggestGames = biggest ? winnerGames(biggest.item.match) : null;
  return {
    currentStreak: run.length,
    bestStreak,
    biggestWin: biggest && biggestGames
      ? {
          score: `${biggestGames.won} × ${biggestGames.lost}`,
          opponent: history.names[getOpponentId(biggest.item.match, athleteId)!] ?? "Atleta",
          season: seasonTitle(biggest.item.season),
          round: biggest.item.round.round_number,
        }
      : null,
    bagels,
    bestSeason: bestSeason(history, athleteId),
    bestPosition,
    highestClass,
    favoriteOpponent: favorite ? { name: history.names[favorite[0]] ?? "Atleta", wins: favorite[1] } : null,
  };
}

/* ------------------------------------------------------------------ */
/* Notificações                                                        */
/* ------------------------------------------------------------------ */

export type FeedKind = "record" | "bagel" | "round-open" | "round-closed";
export type FeedItem = { id: string; kind: FeedKind; title: string; text: string };
export type FeedRound = { round: HistoryRound; items: FeedItem[] };
export type ClassMoves = { classNumber: number; up: string[]; down: string[]; upTo: number; downTo: number };
export type SeasonFeed = {
  season: HistorySeason;
  /** Trocas de classe da temporada; null enquanto ela não terminou. */
  moves: { id: string; own: { up: boolean; toClass: number; position: number | null; classNumber: number } | null; classes: ClassMoves[] } | null;
  rounds: FeedRound[];
};

type StreakNews = { match: StandingsMatch; athleteId: string; count: number; record: boolean };

/**
 * Sequências que viram aviso: 5, 10, 15... vitórias seguidas, ou a vitória em que o
 * atleta passa a maior sequência que outro atleta já teve. Cada rodada é comparada
 * com o recorde das rodadas anteriores, para a ordem dos jogos não importar.
 */
function streakNews(history: RankingHistory): StreakNews[] {
  const runs = new Map<string, number>();
  const news: StreakNews[] = [];
  let record = 0;
  let holders = new Set<string>();
  const byRound = new Map<string, PlayedMatch[]>();
  for (const item of playedMatches(history)) byRound.set(item.round.id, [...(byRound.get(item.round.id) ?? []), item]);

  for (const items of byRound.values()) {
    const wins: { match: StandingsMatch; athleteId: string; count: number }[] = [];
    for (const { match } of items) {
      const winner = match.winner_athlete_id!;
      const count = (runs.get(winner) ?? 0) + 1;
      runs.set(winner, count);
      runs.set(getOpponentId(match, winner)!, 0);
      wins.push({ match, athleteId: winner, count });
    }
    const top = Math.max(record, ...wins.map((win) => win.count));
    for (const win of wins) {
      const beats = top > record && win.count === top && win.count >= STREAK_STEP && !holders.has(win.athleteId);
      if (beats || win.count % STREAK_STEP === 0) news.push({ ...win, record: top > record && win.count === top });
    }
    if (top > record) {
      record = top;
      holders = new Set(wins.filter((win) => win.count === top).map((win) => win.athleteId));
    }
  }
  return news;
}

function roundItem(history: RankingHistory, round: HistoryRound, deadline: string | null): FeedItem {
  const open = round.status === "open";
  const base = { id: `round-${open ? "open" : "closed"}:${round.id}`, kind: (open ? "round-open" : "round-closed") as FeedKind, title: `Rodada ${round.round_number} ${open ? "aberta" : "encerrada"}` };
  const own = history.athleteId;
  const match = own ? history.matches.find((item) => item.round_id === round.id && (item.athlete_one_id === own || item.athlete_two_id === own)) : undefined;
  if (!own || !match) return { ...base, text: open ? "Você não tem jogo nesta rodada." : "A classificação foi atualizada. Você não teve jogo nesta rodada." };
  if (isBye(match)) return { ...base, text: "Você folgou nesta rodada (BYE)." };
  const opponent = history.names[getOpponentId(match, own) ?? ""] ?? "seu adversário";
  if (isPending(match)) return { ...base, text: open ? `Você enfrenta ${opponent}.${deadline ? ` ${deadline}.` : ""}` : `Seu jogo contra ${opponent} ficou sem resultado.` };
  if (!match.winner_athlete_id) return { ...base, text: `Seu jogo contra ${opponent} terminou em WO duplo.` };
  const points = sideTotals(match, match.athlete_one_id === own ? "one" : "two").points;
  return { ...base, text: `Você ${match.winner_athlete_id === own ? "venceu" : "perdeu para"} ${opponent} e somou ${points} pontos.` };
}

const isUp = (movement: HistoryMovement) => movement.movement_status === "promoted" || movement.to_class < movement.from_class;
const isDown = (movement: HistoryMovement) => !isUp(movement) && (movement.movement_status === "relegated" || movement.to_class > movement.from_class);

function buildMoves(history: RankingHistory, season: HistorySeason): SeasonFeed["moves"] {
  if (season.status !== "finished") return null;
  const changed = history.movements
    .filter((movement) => movement.season_id === season.id && (isUp(movement) || isDown(movement)))
    .sort((a, b) => a.from_class - b.from_class || (a.final_position ?? 999) - (b.final_position ?? 999));
  if (!changed.length) return null;
  const label = (movement: HistoryMovement) => (movement.athlete_id === history.athleteId ? "Você" : history.names[movement.athlete_id] ?? "Atleta");
  const classes = [...new Set(changed.map((movement) => movement.from_class))].map((classNumber) => {
    const up = changed.filter((movement) => movement.from_class === classNumber && isUp(movement));
    const down = changed.filter((movement) => movement.from_class === classNumber && isDown(movement));
    return { classNumber, up: up.map(label), down: down.map(label), upTo: up[0]?.to_class ?? classNumber - 1, downTo: down[0]?.to_class ?? classNumber + 1 };
  });
  const own = changed.find((movement) => movement.athlete_id === history.athleteId);
  return {
    id: `moves:${season.id}`,
    own: own ? { up: isUp(own), toClass: own.to_class, position: own.final_position, classNumber: own.from_class } : null,
    classes,
  };
}

/** Avisos de cada temporada, na ordem recebida; dentro dela, da rodada mais nova para a mais antiga. */
export function buildFeed(history: RankingHistory, deadlineOf: (closesAt: string | null) => string | null = () => null): SeasonFeed[] {
  const who = (id: string) => (id === history.athleteId ? "Você" : history.names[id] ?? "Atleta");
  const itemsByRound = new Map<string, FeedItem[]>();
  const add = (roundId: string, item: FeedItem) => itemsByRound.set(roundId, [...(itemsByRound.get(roundId) ?? []), item]);

  for (const { match, athleteId, count, record } of streakNews(history)) {
    add(match.round_id, {
      id: `streak:${match.id}:${athleteId}:${count}`,
      kind: "record",
      title: record ? `${who(athleteId)} bateu um recorde` : `${who(athleteId)} chegou a ${count} seguidas`,
      text: `${count} vitórias seguidas${record ? ", a maior sequência do ranking" : ""}. ${classTitle(match.class_number)}.`,
    });
  }
  for (const { match } of playedMatches(history)) {
    if (!isBagel(match)) continue;
    const winner = match.winner_athlete_id!;
    const loser = getOpponentId(match, winner)!;
    const winnerName = winner === history.athleteId ? "você" : who(winner);
    add(match.round_id, { id: `bagel:${match.id}:${loser}`, kind: "bagel", title: `${who(loser)} tomou um pneu`, text: `Perdeu de 6 × 0 para ${winnerName}. ${classTitle(match.class_number)}.` });
  }

  return history.seasons.map((season) => ({
    season,
    moves: buildMoves(history, season),
    rounds: history.rounds
      .filter((round) => round.season_id === season.id && (round.status === "open" || CLOSED_ROUND_STATUSES.includes(round.status)))
      .sort((a, b) => b.round_number - a.round_number)
      .map((round) => ({ round, items: [...(itemsByRound.get(round.id) ?? []), roundItem(history, round, deadlineOf(round.closes_at))] })),
  }));
}

/** Temporada mostrada ao abrir: a que está em andamento ou, sem ela, a mais recente que tem avisos. */
export function currentFeed(feeds: SeasonFeed[]): SeasonFeed | null {
  return feeds.find((feed) => feed.season.status === "open") ?? feeds.find((feed) => feed.moves || feed.rounds.length) ?? feeds[0] ?? null;
}

export function feedIds(feed: SeasonFeed | null) {
  if (!feed) return [];
  return [...(feed.moves ? [feed.moves.id] : []), ...feed.rounds.flatMap((entry) => entry.items.map((item) => item.id))];
}

/** Sem histórico de leitura neste aparelho, só as trocas de classe e a rodada mais recente contam como novas. */
export function unreadIds(feed: SeasonFeed | null, seen: string[] | null) {
  if (!feed) return [];
  if (seen) return feedIds(feed).filter((id) => !seen.includes(id));
  return feedIds({ ...feed, rounds: feed.rounds.slice(0, 1) });
}
