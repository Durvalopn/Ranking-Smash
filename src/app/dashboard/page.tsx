import { redirect } from "next/navigation";
import AthleteDashboard from "@/components/AthleteDashboard";
import Navigation from "@/components/Navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Dashboard", description: "Acompanhe seus confrontos, resultados e classificação." };

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Profile = { full_name: string | null; email?: string };
type Athlete = { id: string; user_id: string; current_class: number | null; status: string };
type Season = { id: string; name: string; year: number; status: string; rounds_count: number };
type Round = { id: string; season_id: string; round_number: number; status: string; closes_at: string | null };
type Match = { id: string; round_id: string; athlete_one_id: string; athlete_two_id: string | null; draw_order: number | null };
type OpponentAthlete = { id: string; user_id: string };
type OpponentProfile = { id: string; full_name: string | null; phone: string | null; email?: string };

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

  console.log("🔍 DASHBOARD DEBUG - Season:", season?.id, "Status:", season?.status);

  if (!season || !athlete) {
    console.log("⚠️ DASHBOARD - Sem season ou athlete, retornando com matches vazio");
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

  const [{ data: roundData }, { data: matchData }] = await Promise.all([roundsQuery, matchesQuery]);

  const rounds = (roundData ?? []) as Round[];
  const matches = (matchData ?? []) as Match[];
  const currentRound = rounds.find(r => r.status === "open") ?? rounds[rounds.length - 1];
  const currentMatches = currentRound ? matches.filter(m => m.round_id === currentRound.id) : [];

  console.log("🔍 DASHBOARD - Athlete ID:", athlete.id);
  console.log("🔍 DASHBOARD - Rounds carregados:", rounds.length, "Rounds:", rounds.map(r => ({ id: r.id, number: r.round_number, status: r.status })));
  console.log("🔍 DASHBOARD - Matches carregados:", matches.length);
  console.log("🔍 DASHBOARD - Matches raw:", matches.map(m => ({ id: m.id, round_id: m.round_id, athlete_one_id: m.athlete_one_id, athlete_two_id: m.athlete_two_id })));
  console.log("🔍 DASHBOARD - CurrentRound:", currentRound?.id, "Number:", currentRound?.round_number, "Status:", currentRound?.status);
  console.log("🔍 DASHBOARD - CurrentMatches:", currentMatches.length);
  if (currentMatches.length > 0) {
    console.log("🔍 DASHBOARD - CurrentMatches raw:", JSON.stringify(currentMatches, null, 2));
  }

  // Load all athletes and profiles (como a Classificação faz)
  const { data: allAthletesData } = await supabase.from("athletes").select("id,user_id,status");
  const { data: allProfilesData } = await supabase.from("profiles").select("id,full_name,phone,email");
  
  const allAthletes = (allAthletesData ?? []) as Array<{ id: string; user_id: string; status: string }>;
  const allProfiles = (allProfilesData ?? []) as Array<{ id: string; full_name: string | null; phone: string | null; email: string | null }>;
  
  // Criar mapas como a Classificação faz
  const profileMap = new Map<string, { id: string; full_name: string | null; phone: string | null; email: string | null }>();
  for (const p of allProfiles) {
    profileMap.set(p.id, p);
  }
  
  const namesMap = new Map<string, string>();
  for (const a of allAthletes) {
    const prof = profileMap.get(a.user_id);
    namesMap.set(a.id, prof?.full_name ?? "Atleta");
  }
  
  const phonesMap = new Map<string, string | null>();
  for (const a of allAthletes) {
    const prof = profileMap.get(a.user_id);
    const phone = prof?.phone?.trim() || null;
    phonesMap.set(a.id, phone);
  }

  console.log("🔍 DASHBOARD - Estratégia Classificação:");
  console.log("  - Todos os athletes carregados:", allAthletes.length);
  console.log("  - Todos os profiles carregados:", allProfiles.length);
  console.log("  - namesMap size:", namesMap.size);
  console.log("  - phonesMap size:", phonesMap.size);

  // Usar mapas para populate matches
  let dashboardMatches: any[] = currentMatches.map(m => {
    const athlete1_name = namesMap.get(m.athlete_one_id) ?? "Atleta";
    const athlete2_name = m.athlete_two_id ? namesMap.get(m.athlete_two_id) ?? "Atleta" : "Adversário";
    const athlete1_phone = phonesMap.get(m.athlete_one_id) ?? null;
    const athlete2_phone = m.athlete_two_id ? phonesMap.get(m.athlete_two_id) ?? null : null;
    
    return {
      ...m,
      athlete_one_name: athlete1_name,
      athlete_two_name: athlete2_name,
      athlete_one_phone: athlete1_phone,
      athlete_two_phone: athlete2_phone,
      _debug: {
        athlete_two_id_exists: !!m.athlete_two_id,
        athlete_two_id_value: m.athlete_two_id,
        athlete2_in_namesMap: namesMap.has(m.athlete_two_id!),
        athlete2_in_phonesMap: phonesMap.has(m.athlete_two_id!),
      }
    };
  });

  console.log("🔍 DASHBOARD - CurrentMatches:", currentMatches.length);
  console.log("🔍 DASHBOARD - NamesMap size:", namesMap.size, "entries:", Array.from(namesMap.entries()).slice(0, 5));
  console.log("🔍 DASHBOARD - Matches finais:", JSON.stringify(dashboardMatches, null, 2));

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
      />
    </>
  );
}
