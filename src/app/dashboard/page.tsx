import { redirect } from "next/navigation";
import AthleteDashboard from "@/components/AthleteDashboard";
import Navigation from "@/components/Navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOpponentId } from "@/lib/opponent";

export const metadata = { title: "Dashboard", description: "Acompanhe seus confrontos, resultados e classificação." };

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Profile = { full_name: string | null; email?: string };
type Athlete = { id: string; user_id: string; current_class: number | null; status: string };
type Season = { id: string; name: string; year: number; status: string; rounds_count: number };
type Round = { id: string; season_id: string; round_number: number; status: string; closes_at: string | null };
type Match = { id: string; round_id: string; athlete_one_id: string; athlete_two_id: string | null; draw_order: number | null };
type OpponentAthlete = { id: string; user_id: string };
type OpponentProfile = { full_name: string | null; phone?: string | null };

function getClassNumber(value: unknown) {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 1 && value <= 7 ? value : null;
  }
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLocaleLowerCase("pt-BR");
  if (normalized === "feminino") return 7;
  const match = normalized.match(/^([1-7])(?:ª|a)?(?:\s+classe)?$/);
  return match ? Number(match[1]) : null;
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard");

  // Load user profile and athlete info
  const profileQuery = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const athleteQuery = await supabase.from("athletes").select("id,user_id,current_class,status").eq("user_id", user.id).maybeSingle();

  const profile = profileQuery.data as Profile | null;
  const athlete = athleteQuery.data as Athlete | null;
  const athleteName = profile?.full_name || user.email?.split("@")[0] || "Atleta Smash";
  const athleteClass = getClassNumber(athlete?.current_class) ?? getClassNumber(user.user_metadata?.class_number) ?? 6;
  const athleteStatus = athlete?.status ?? "active";

  // Load seasons
  const { data: seasonData } = await supabase
    .from("seasons")
    .select("id,name,year,status,rounds_count")
    .in("status", ["active", "registration", "planned", "open", "closed"])
    .order("year", { ascending: false })
    .order("created_at", { ascending: false });

  const seasons = (seasonData ?? []) as Season[];
  const season = seasons.find(s => s.status === "open") ?? seasons[0];

  if (!season || !athlete) {
    return (
      <>
        <Navigation />
        <AthleteDashboard athleteName={athleteName} athleteClass={athleteClass} athleteStatus={athleteStatus} matches={[]} />
      </>
    );
  }

  // Load rounds and matches
  const roundsQuery = supabase
    .from("rounds")
    .select("id,season_id,round_number,status,closes_at")
    .eq("season_id", season.id)
    .order("round_number", { ascending: true });

  const matchesQuery = supabase
    .from("matches")
    .select("id,round_id,athlete_one_id,athlete_two_id,draw_order")
    .or(`athlete_one_id.eq.${athlete.id},athlete_two_id.eq.${athlete.id}`)
    .order("draw_order", { ascending: true });

  const [{ data: roundData, error: roundsError }, { data: matchData, error: matchesError }] = await Promise.all([roundsQuery, matchesQuery]);
  if (roundsError || matchesError) {
    console.error("[dashboard] Não foi possível consultar os confrontos.", roundsError || matchesError);
    throw new Error("Não foi possível carregar os confrontos.");
  }

  const rounds = (roundData ?? []) as Round[];
  const matches = (matchData ?? []) as Match[];
  const currentRound = rounds.find(r => r.status === "open") ?? rounds[rounds.length - 1];
  const currentMatches = currentRound ? matches.filter(m => m.round_id === currentRound.id) : [];

  const match = currentMatches[0];
  const opponentId = match ? getOpponentId(match, athlete.id) : null;
  let opponentName: string | null = null;
  let opponentPhone: string | null = null;
  let contactError = false;

  if (opponentId) {
    const { data: opponentData, error: opponentError } = await supabase
      .from("athletes").select("id,user_id").eq("id", opponentId).maybeSingle();
    const opponent = opponentData as OpponentAthlete | null;
    if (opponentError || !opponent) {
      console.error("[dashboard] Não foi possível consultar o atleta adversário.", opponentError);
      contactError = true;
    } else {
      const { data: profileData, error: profileError } = await supabase
        .from("profiles").select("*").eq("id", opponent.user_id).maybeSingle();
      const opponentProfile = profileData as OpponentProfile | null;
      if (profileError) {
        console.error("[dashboard] Não foi possível consultar o perfil do adversário.", profileError);
        contactError = true;
      }
      opponentName = opponentProfile?.full_name?.trim() || null;
      opponentPhone = opponentProfile?.phone?.trim() || null;

      try {
        const { data, error } = await createAdminClient().auth.admin.getUserById(opponent.user_id);
        if (error) {
          console.error("[dashboard] Não foi possível consultar o contato do adversário.", error);
          contactError = true;
        } else {
          const metadata = data.user?.user_metadata;
          if (!opponentName && typeof metadata?.full_name === "string") {
            opponentName = metadata.full_name.trim() || null;
          }
          if (typeof metadata?.phone === "string" && metadata.phone.trim()) {
            opponentPhone = metadata.phone.trim();
          }
        }
      } catch (error) {
        console.error("[dashboard] Não foi possível configurar o acesso ao contato do adversário.", error);
        contactError = true;
      }
    }
  }

  const dashboardMatches = match ? [{
    ...match,
    athlete_one_name: match.athlete_one_id === opponentId ? opponentName : athleteName,
    athlete_two_name: match.athlete_two_id === opponentId ? opponentName : athleteName,
    athlete_one_phone: match.athlete_one_id === opponentId ? opponentPhone : null,
    athlete_two_phone: match.athlete_two_id === opponentId ? opponentPhone : null,
  }] : [];

  return (
    <>
      <Navigation />
      <AthleteDashboard
        athleteId={athlete.id}
        athleteName={athleteName}
        athleteClass={athleteClass}
        athleteStatus={athleteStatus}
        seasonName={`${season.name} ${season.year}`}
        currentRound={currentRound?.round_number ?? 0}
        totalRounds={season.rounds_count ?? rounds.length}
        roundDeadline={currentRound?.closes_at ?? null}
        matches={dashboardMatches}
        contactError={contactError}
      />
    </>
  );
}
