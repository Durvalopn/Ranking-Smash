import { calculateMatchPoints } from "./match-points.ts";

export type ResultType = "normal" | "walkover" | "double_walkover";
export type Winner = "me" | "opponent";

export type ResultInput = {
  type: ResultType;
  myGames: number;
  opponentGames: number;
  /** Só é usado no WO: no jogo normal o vencedor sai do placar. */
  walkoverWinner: Winner | null;
};

export function resultWinner(input: ResultInput): Winner | null {
  if (input.type === "double_walkover") return null;
  if (input.type === "walkover") return input.walkoverWinner;
  if (input.myGames === input.opponentGames) return null;
  return input.myGames > input.opponentGames ? "me" : "opponent";
}

/** Motivo que impede salvar, ou null quando o resultado está completo. */
export function resultProblem(input: ResultInput): string | null {
  if (input.type === "double_walkover") return null;
  if (resultWinner(input)) return null;
  return input.type === "walkover" ? "Escolha quem venceu por WO." : "Informe o placar. Os dois não podem ter o mesmo número de games.";
}

export function resultPoints(input: ResultInput): { mine: number; opponent: number } {
  const winner = resultWinner(input);
  const points = calculateMatchPoints(input.type, winner === null ? null : winner === "me" ? "one" : "two");
  return { mine: points.one, opponent: points.two };
}

/** Campos do resultado gravados em `matches`, na ordem dos atletas da partida. */
export function buildResultFields(
  match: { athlete_one_id: string; athlete_two_id: string | null },
  athleteId: string,
  input: ResultInput,
) {
  const problem = resultProblem(input);
  if (problem) throw new Error(problem);
  const first = match.athlete_one_id === athleteId;
  const winner = resultWinner(input);
  const points = resultPoints(input);
  const normal = input.type === "normal";
  const mine = { sets: normal && winner === "me" ? 1 : 0, games: normal ? input.myGames : 0, points: points.mine };
  const other = { sets: normal && winner === "opponent" ? 1 : 0, games: normal ? input.opponentGames : 0, points: points.opponent };
  const one = first ? mine : other;
  const two = first ? other : mine;
  const opponentId = first ? match.athlete_two_id : match.athlete_one_id;
  return {
    status: "completed",
    result_type: input.type,
    athlete_one_sets: one.sets,
    athlete_two_sets: two.sets,
    athlete_one_games: one.games,
    athlete_two_games: two.games,
    athlete_one_points: one.points,
    athlete_two_points: two.points,
    winner_athlete_id: winner === null ? null : winner === "me" ? athleteId : opponentId,
  };
}
