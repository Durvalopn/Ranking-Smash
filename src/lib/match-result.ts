type MatchResult = {
  status: string;
  result_type: string | null;
  athlete_two_id: string | null;
  athlete_one_sets: number | null;
  athlete_two_sets: number | null;
  athlete_one_games: number | null;
  athlete_two_games: number | null;
  athlete_one_tiebreak: number | null;
  athlete_two_tiebreak: number | null;
  athlete_one_points: number | null;
  athlete_two_points: number | null;
};

const pendingStatuses = ["scheduled", "pending", "awaiting_result", "contested"];

export function classLabel(number: number) {
  return number === 7 ? "Feminino" : `${number}ª Classe`;
}

export function isPending(match: Pick<MatchResult, "status">) {
  return pendingStatuses.includes(match.status);
}

export function isBye(match: Pick<MatchResult, "result_type" | "athlete_two_id">) {
  return match.result_type === "bye" || (match.result_type === "double_walkover" && !match.athlete_two_id);
}

export function statusLabel(match: MatchResult) {
  if (isBye(match)) return "BYE";
  if (match.status === "contested") return "Resultado contestado";
  if (isPending(match)) return "Aguardando resultado";
  if (match.result_type === "double_walkover") return "WO duplo";
  if (match.result_type === "walkover") return "WO";
  return "Resultado registrado";
}

/** Placar visto por um dos lados, com o tiebreak quando houver: "7 × 6 (7-4)". */
export function gamesScore(
  match: Pick<MatchResult, "athlete_one_games" | "athlete_two_games" | "athlete_one_tiebreak" | "athlete_two_tiebreak">,
  side: "one" | "two",
) {
  const games = [match.athlete_one_games ?? 0, match.athlete_two_games ?? 0];
  const tiebreak = [match.athlete_one_tiebreak, match.athlete_two_tiebreak];
  if (side === "two") { games.reverse(); tiebreak.reverse(); }
  const score = `${games[0]} × ${games[1]}`;
  return tiebreak[0] == null || tiebreak[1] == null ? score : `${score} (${tiebreak[0]}-${tiebreak[1]})`;
}

export function resultSummary(match: MatchResult) {
  if (isBye(match)) return "7 pontos, sem resultado para corrigir";
  if (isPending(match)) return "Resultado ainda não lançado";
  const points = `${match.athlete_one_points ?? 0} × ${match.athlete_two_points ?? 0} pontos`;
  if (match.result_type === "double_walkover") return `WO duplo · ${points}`;
  if (match.result_type === "walkover") return `WO · ${points}`;
  return `${match.athlete_one_sets ?? 0} × ${match.athlete_two_sets ?? 0} sets · ${gamesScore(match, "one")} games · ${points}`;
}
