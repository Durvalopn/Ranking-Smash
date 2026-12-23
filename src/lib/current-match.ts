import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getOpponentId } from "@/lib/opponent";

type ServerClient = Awaited<ReturnType<typeof createClient>>;
export type CurrentAthlete = { id: string; user_id: string; current_class: number | null; status: string };
export type CurrentSeason = { id: string; name: string; year: number; status: string; rounds_count: number };
export type CurrentRound = { id: string; season_id: string; round_number: number; status: string; closes_at: string | null };
export type CurrentMatch = {
  id: string;
  season_id: string;
  round_id: string;
  class_number: number;
  athlete_one_id: string;
  athlete_two_id: string | null;
  status: string;
  result_type: string | null;
  athlete_one_games: number | null;
  athlete_two_games: number | null;
  athlete_one_tiebreak: number | null;
  athlete_two_tiebreak: number | null;
  athlete_one_points: number | null;
  athlete_two_points: number | null;
  winner_athlete_id: string | null;
  draw_order: number | null;
};
export type Opponent = { name: string; phone: string | null; contactError: boolean };

const MATCH_FIELDS =
  "id,season_id,round_id,class_number,athlete_one_id,athlete_two_id,status,result_type,athlete_one_games,athlete_two_games,athlete_one_tiebreak,athlete_two_tiebreak,athlete_one_points,athlete_two_points,winner_athlete_id,draw_order";

/** Status em que o próprio atleta pode lançar ou corrigir o resultado. */
const EDITABLE_STATUSES = ["scheduled", "pending", "awaiting_result", "contested", "result_submitted", "completed", "walkover"];

export function canSubmitResult(match: CurrentMatch, round: CurrentRound) {
  return Boolean(match.athlete_two_id) && round.status === "open" && EDITABLE_STATUSES.includes(match.status);
}

/** Temporada, rodada e partidas do atleta que aparecem no Início e no lançamento de resultado. */
export async function loadCurrentMatch(supabase: ServerClient, athleteId: string) {
  const { data: seasonData } = await supabase
    .from("seasons")
    .select("id,name,year,status,rounds_count")
    .in("status", ["active", "registration", "planned", "open", "closed"])
    .order("year", { ascending: false })
    .order("created_at", { ascending: false });
  const seasons = (seasonData ?? []) as CurrentSeason[];
  const season = seasons.find((item) => item.status === "open") ?? seasons[0] ?? null;
  if (!season) return { season: null, round: null, match: null, matches: [] as CurrentMatch[], rounds: [] as CurrentRound[] };

  const [roundQuery, matchQuery] = await Promise.all([
    supabase.from("rounds").select("id,season_id,round_number,status,closes_at").eq("season_id", season.id).order("round_number", { ascending: true }),
    supabase
      .from("matches")
      .select(MATCH_FIELDS)
      .eq("season_id", season.id)
      .or(`athlete_one_id.eq.${athleteId},athlete_two_id.eq.${athleteId}`)
      .order("draw_order", { ascending: true }),
  ]);
  if (roundQuery.error || matchQuery.error) {
    console.error("[confronto] Não foi possível consultar os confrontos.", roundQuery.error || matchQuery.error);
    throw new Error("Não foi possível carregar os confrontos.");
  }
  const rounds = (roundQuery.data ?? []) as CurrentRound[];
  const matches = (matchQuery.data ?? []) as CurrentMatch[];
  const round = rounds.find((item) => item.status === "open") ?? rounds[rounds.length - 1] ?? null;
  const match = round ? matches.find((item) => item.round_id === round.id) ?? null : null;
  return { season, round, match, matches, rounds };
}

/** Nome e telefone do adversário; o contato do cadastro tem prioridade sobre o do perfil. */
export async function loadOpponent(supabase: ServerClient, match: CurrentMatch, athleteId: string): Promise<Opponent | null> {
  const opponentId = getOpponentId(match, athleteId);
  if (!opponentId) return null;
  const { data: athleteData, error: athleteError } = await supabase.from("athletes").select("id,user_id").eq("id", opponentId).maybeSingle();
  const athlete = athleteData as { id: string; user_id: string } | null;
  if (athleteError || !athlete) {
    console.error("[confronto] Não foi possível consultar o atleta adversário.", athleteError);
    return { name: "Adversário", phone: null, contactError: true };
  }

  let contactError = false;
  const { data: profileData, error: profileError } = await supabase.from("profiles").select("*").eq("id", athlete.user_id).maybeSingle();
  if (profileError) {
    console.error("[confronto] Não foi possível consultar o perfil do adversário.", profileError);
    contactError = true;
  }
  const profile = profileData as { full_name: string | null; phone?: string | null } | null;
  let name = profile?.full_name?.trim() || null;
  let phone = profile?.phone?.trim() || null;

  try {
    const { data, error } = await createAdminClient().auth.admin.getUserById(athlete.user_id);
    if (error) throw error;
    const metadata = data.user?.user_metadata;
    if (!name && typeof metadata?.full_name === "string") name = metadata.full_name.trim() || null;
    if (typeof metadata?.phone === "string" && metadata.phone.trim()) phone = metadata.phone.trim();
  } catch (error) {
    console.error("[confronto] Não foi possível consultar o contato do adversário.", error);
    contactError = true;
  }
  return { name: name ?? "Adversário", phone, contactError };
}
