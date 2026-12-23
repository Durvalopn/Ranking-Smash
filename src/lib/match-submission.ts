import { calculateMatchPoints } from "./match-points.ts";

export type ResultType = "normal" | "walkover" | "double_walkover";
export type Winner = "me" | "opponent";

export type ResultInput = {
  type: ResultType;
  myGames: number;
  opponentGames: number;
  /** Pontos do tiebreak: só valem quando o placar é 7 × 6. */
  myTiebreak: number;
  opponentTiebreak: number;
  /** Só é usado no WO: no jogo normal o vencedor sai do placar. */
  walkoverWinner: Winner | null;
};

export const MAX_GAMES = 7;

/** O 7 × 6 é o único placar decidido no tiebreak. */
export function hasTiebreak(one: number, two: number): boolean {
  return Math.max(one, two) === 7 && Math.min(one, two) === 6;
}

/** Jogo de 6 games: 6 × 0 a 6 × 4, 7 × 5 ou 7 × 6. */
function isValidScore(one: number, two: number): boolean {
  const [high, low] = [Math.max(one, two), Math.min(one, two)];
  if (!Number.isInteger(high) || !Number.isInteger(low) || low < 0) return false;
  return (high === 6 && low <= 4) || (high === 7 && (low === 5 || low === 6));
}

/** Tiebreak de 7 pontos com dois de vantagem: 7 × 0 a 7 × 5, 8 × 6, 9 × 7... */
function isValidTiebreak(one: number, two: number): boolean {
  const [high, low] = [Math.max(one, two), Math.min(one, two)];
  if (!Number.isInteger(high) || !Number.isInteger(low) || low < 0) return false;
  return (high === 7 && low <= 5) || (high > 7 && high - low === 2);
}

function scoreProblem({ myGames, opponentGames, myTiebreak, opponentTiebreak }: ResultInput): string | null {
  if (myGames === 0 && opponentGames === 0) return "Informe o placar.";
  if (myGames === 6 && opponentGames === 6) return "O 6 × 6 vai para o tiebreak. Coloque 7 games para quem venceu o tiebreak.";
  if (!isValidScore(myGames, opponentGames)) return "Placar inválido. O jogo termina em 6 × 0 a 6 × 4, 7 × 5 ou 7 × 6.";
  if (!hasTiebreak(myGames, opponentGames)) return null;
  if (myTiebreak === 0 && opponentTiebreak === 0) return "Informe o resultado do tiebreak.";
  if (!isValidTiebreak(myTiebreak, opponentTiebreak)) return "Tiebreak inválido. Ele vai até 7 pontos, com dois de vantagem: 7 × 5, 8 × 6, 9 × 7.";
  if (myTiebreak > opponentTiebreak !== myGames > opponentGames) return "Quem fez 7 games precisa ser quem venceu o tiebreak.";
  return null;
}

export function resultWinner(input: ResultInput): Winner | null {
  if (input.type === "double_walkover") return null;
  if (input.type === "walkover") return input.walkoverWinner;
  if (input.myGames === input.opponentGames) return null;
  return input.myGames > input.opponentGames ? "me" : "opponent";
}

/** Motivo que impede salvar, ou null quando o resultado está completo. */
export function resultProblem(input: ResultInput): string | null {
  if (input.type === "double_walkover") return null;
  if (input.type === "walkover") return input.walkoverWinner ? null : "Escolha quem venceu por WO.";
  return scoreProblem(input);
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
  const tiebreak = normal && hasTiebreak(input.myGames, input.opponentGames);
  const mine = { sets: normal && winner === "me" ? 1 : 0, games: normal ? input.myGames : 0, points: points.mine, tiebreak: tiebreak ? input.myTiebreak : null };
  const other = { sets: normal && winner === "opponent" ? 1 : 0, games: normal ? input.opponentGames : 0, points: points.opponent, tiebreak: tiebreak ? input.opponentTiebreak : null };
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
    athlete_one_tiebreak: one.tiebreak,
    athlete_two_tiebreak: two.tiebreak,
    athlete_one_points: one.points,
    athlete_two_points: two.points,
    winner_athlete_id: winner === null ? null : winner === "me" ? athleteId : opponentId,
  };
}
