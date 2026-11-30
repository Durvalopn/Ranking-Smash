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

  console.log("🔍 DASHBOARD - Rounds carregados:", rounds.length);
  console.log("🔍 DASHBOARD - Matches carregados:", matches.length);
  console.log("🔍 DASHBOARD - CurrentRound:", currentRound?.id, currentRound?.round_number, currentRound?.status);
  console.log("🔍 DASHBOARD - CurrentMatches:", currentMatches.length);
  console.log("🔍 DASHBOARD - CurrentMatches raw:", JSON.stringify(currentMatches, null, 2));

  // Initialize with default values
  let dashboardMatches: any[] = currentMatches.map(m => ({
    ...m,
    athlete_one_name: "Você",
    athlete_two_name: "Adversário",
    athlete_one_phone: null as string | null,
    athlete_two_phone: null as string | null,
  }));

  // Load opponent details
  if (currentMatches.length > 0) {
    console.log("🔍 DASHBOARD - Carregando details de currentMatches...");
    const athleteIds = [...new Set(currentMatches.flatMap(m => [m.athlete_one_id, m.athlete_two_id].filter(Boolean)))];
    console.log("🔍 DASHBOARD - athleteIds únicos:", athleteIds);

    if (athleteIds.length > 0) {
      const { data: athletesData } = await supabase.from("athletes").select("id,user_id").in("id", athleteIds);
      const athletes_list = (athletesData ?? []) as OpponentAthlete[];
      console.log("🔍 DASHBOARD - Athletes carregados:", athletes_list.length, athletes_list);

      if (athletes_list.length > 0) {
        const userIds = athletes_list.map(a => a.user_id).filter(Boolean);
        console.log("🔍 DASHBOARD - userIds a carregar profiles:", userIds);
        
        const { data: profileData } = userIds.length > 0
          ? await supabase.from("profiles").select("id,full_name,phone,email").in("id", userIds)
          : { data: [] };

        const profiles_list = (profileData ?? []) as OpponentProfile[];
        console.log("🔍 DASHBOARD - Profiles carregados:", profiles_list.length, profiles_list);
        
        const profilesByUserId = new Map(profiles_list.map(p => [p.id, p]));

        dashboardMatches = currentMatches.map(m => {
          const athlete1 = athletes_list.find(a => a.id === m.athlete_one_id);
          const athlete2 = athletes_list.find(a => a.id === m.athlete_two_id);
          const profile1 = athlete1 ? profilesByUserId.get(athlete1.user_id) : null;
          const profile2 = athlete2 ? profilesByUserId.get(athlete2.user_id) : null;

          const getName = (profile: OpponentProfile | null | undefined) => {
            if (profile?.full_name && profile.full_name.trim()) return profile.full_name;
            if (profile?.email) return profile.email.split("@")[0];
            return "Atleta";
          };

          const getPhone = (profile: OpponentProfile | null | undefined) => {
            if (profile?.phone && profile.phone.trim()) return profile.phone;
            return null;
          };

          console.log("🔍 DASHBOARD - Processando match:", {
            match_id: m.id,
            athlete_one_id: m.athlete_one_id,
            athlete_one: athlete1,
            profile1: profile1,
            profile1_full_name: profile1?.full_name,
            profile1_email: profile1?.email,
            profile1_phone: profile1?.phone,
            athlete_one_name_final: profile1 ? getName(profile1) : "Atleta",
            athlete_one_phone_final: profile1 ? getPhone(profile1) : null,
            athlete_two_id: m.athlete_two_id,
            athlete_two: athlete2,
            profile2: profile2,
            profile2_full_name: profile2?.full_name,
            profile2_email: profile2?.email,
            profile2_phone: profile2?.phone,
            athlete_two_name_final: profile2 ? getName(profile2) : "Atleta",
            athlete_two_phone_final: profile2 ? getPhone(profile2) : null,
          });

          return {
            ...m,
            athlete_one_name: profile1 ? getName(profile1) : "Atleta",
            athlete_two_name: profile2 ? getName(profile2) : "Atleta",
            athlete_one_phone: profile1 ? getPhone(profile1) : null,
            athlete_two_phone: profile2 ? getPhone(profile2) : null,
          };
        });

        console.log("🔍 DASHBOARD - dashboardMatches final:", JSON.stringify(dashboardMatches, null, 2));
      } else {
        console.log("⚠️ DASHBOARD - Nenhum athlete encontrado");
      }
    } else {
      console.log("⚠️ DASHBOARD - Nenhum athleteId encontrado");
    }
  } else {
    console.log("⚠️ DASHBOARD - currentMatches.length = 0");
  }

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
