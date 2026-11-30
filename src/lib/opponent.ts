export function getOpponentId(
  match: { athlete_one_id: string; athlete_two_id: string | null },
  athleteId: string,
): string | null {
  if (!match.athlete_two_id) return null;
  if (match.athlete_one_id === athleteId) return match.athlete_two_id;
  if (match.athlete_two_id === athleteId) return match.athlete_one_id;
  return null;
}
