import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    // Load user athlete info
    const { data: athleteData } = await supabase
      .from("athletes")
      .select("id,user_id,current_class,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!athleteData) {
      return NextResponse.json({ error: "No athlete found for user" }, { status: 404 });
    }

    const athlete = athleteData as { id: string; user_id: string; current_class: number | null; status: string };

    // Load seasons
    const { data: seasonData } = await supabase
      .from("seasons")
      .select("id,name,year,status,rounds_count")
      .in("status", ["active", "registration", "planned", "open", "closed"])
      .order("year", { ascending: false })
      .order("created_at", { ascending: false });

    const seasons = (seasonData ?? []) as Array<{ id: string; name: string; year: number; status: string; rounds_count: number }>;
    const season = seasons.find(s => s.status === "open") ?? seasons[0];

    if (!season) {
      return NextResponse.json({ error: "No season found" }, { status: 404 });
    }

    // Load rounds
    const { data: roundData } = await supabase
      .from("rounds")
      .select("id,season_id,round_number,status,closes_at")
      .eq("season_id", season.id)
      .order("round_number", { ascending: true });

    const rounds = (roundData ?? []) as Array<{ id: string; season_id: string; round_number: number; status: string; closes_at: string | null }>;

    // Load all matches for this athlete
    const { data: matchData } = await supabase
      .from("matches")
      .select("id,round_id,athlete_one_id,athlete_two_id,draw_order")
      .or(`athlete_one_id.eq.${athlete.id},athlete_two_id.eq.${athlete.id}`)
      .order("draw_order", { ascending: true });

    const matches = (matchData ?? []) as Array<{ id: string; round_id: string; athlete_one_id: string; athlete_two_id: string | null; draw_order: number | null }>;

    // Find current round
    const currentRound = rounds.find(r => r.status === "open") ?? rounds[rounds.length - 1];
    const currentMatches = currentRound ? matches.filter(m => m.round_id === currentRound.id) : [];

    // Load all athletes and profiles
    const { data: allAthletesData } = await supabase.from("athletes").select("id,user_id,status");
    const { data: allProfilesData } = await supabase.from("profiles").select("id,full_name,phone,email");

    const allAthletes = (allAthletesData ?? []) as Array<{ id: string; user_id: string; status: string }>;
    const allProfiles = (allProfilesData ?? []) as Array<{ id: string; full_name: string | null; phone: string | null; email: string | null }>;

    // Create maps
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

    // Populate matches with names and phones
    const dashboardMatches = currentMatches.map(m => ({
      ...m,
      athlete_one_name: namesMap.get(m.athlete_one_id) ?? "Atleta",
      athlete_two_name: m.athlete_two_id ? namesMap.get(m.athlete_two_id) ?? "Atleta" : "Adversário",
      athlete_one_phone: phonesMap.get(m.athlete_one_id) ?? null,
      athlete_two_phone: m.athlete_two_id ? phonesMap.get(m.athlete_two_id) ?? null : null,
      _in_namesMap: {
        athlete_one: namesMap.has(m.athlete_one_id),
        athlete_two: m.athlete_two_id ? namesMap.has(m.athlete_two_id) : false,
      },
      _in_phonesMap: {
        athlete_one: phonesMap.has(m.athlete_one_id),
        athlete_two: m.athlete_two_id ? phonesMap.has(m.athlete_two_id) : false,
      },
    }));

    return NextResponse.json({
      user: { id: user.id, email: user.email },
      athlete: { id: athlete.id, user_id: athlete.user_id, status: athlete.status },
      season: { id: season.id, name: season.name, year: season.year, status: season.status },
      rounds: {
        total: rounds.length,
        list: rounds,
        currentRound: currentRound ? { id: currentRound.id, number: currentRound.round_number, status: currentRound.status } : null,
      },
      matches: {
        total_all_rounds: matches.length,
        current_round_count: currentMatches.length,
        current_round_matches: currentMatches,
      },
      maps: {
        allAthletes_count: allAthletes.length,
        allProfiles_count: allProfiles.length,
        namesMap_size: namesMap.size,
        phonesMap_size: phonesMap.size,
      },
      dashboard_matches: dashboardMatches,
    }, { status: 200 });
  } catch (error) {
    console.error("Debug endpoint error:", error);
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
