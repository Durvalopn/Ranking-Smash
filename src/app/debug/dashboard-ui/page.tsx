import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

type Profile = { full_name: string | null; email?: string };
type Athlete = { id: string; user_id: string; current_class: number | null; status: string };
type Season = { id: string; name: string; year: number; status: string; rounds_count: number };
type Round = { id: string; season_id: string; round_number: number; status: string; closes_at: string | null };
type Match = { id: string; round_id: string; athlete_one_id: string; athlete_two_id: string | null; draw_order: number | null };

export default async function DebugDashboardUI() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Load user profile and athlete info
  const profileQuery = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const athleteQuery = await supabase.from("athletes").select("id,user_id,current_class,status").eq("user_id", user.id).maybeSingle();

  const profile = profileQuery.data as Profile | null;
  const athlete = athleteQuery.data as Athlete | null;

  if (!athlete) {
    return (
      <div className="min-h-screen bg-white p-8">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-3xl font-bold text-red-400">❌ Erro</h1>
          <p className="mt-4 text-green-700">Nenhum atleta encontrado para este usuário.</p>
        </div>
      </div>
    );
  }

  // Load seasons
  const { data: seasonData } = await supabase
    .from("seasons")
    .select("id,name,year,status,rounds_count")
    .in("status", ["active", "registration", "planned", "open", "closed"])
    .order("year", { ascending: false })
    .order("created_at", { ascending: false });

  const seasons = (seasonData ?? []) as Season[];
  const season = seasons.find(s => s.status === "open") ?? seasons[0];

  if (!season) {
    return (
      <div className="min-h-screen bg-white p-8">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-3xl font-bold text-red-400">❌ Erro</h1>
          <p className="mt-4 text-green-700">Nenhuma temporada encontrada.</p>
        </div>
      </div>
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

  // Populate matches
  const dashboardMatches = currentMatches.map(m => ({
    ...m,
    athlete_one_name: namesMap.get(m.athlete_one_id) ?? "Atleta",
    athlete_two_name: m.athlete_two_id ? namesMap.get(m.athlete_two_id) ?? "Atleta" : "Adversário",
    athlete_one_phone: phonesMap.get(m.athlete_one_id) ?? null,
    athlete_two_phone: m.athlete_two_id ? phonesMap.get(m.athlete_two_id) ?? null : null,
  }));

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 to-slate-900 p-8">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-4xl font-bold text-emerald-400 mb-8">🔍 DEBUG DASHBOARD</h1>

        {/* User Info */}
        <div className="mb-8 rounded-lg bg-green-100 p-6 border border-green-300">
          <h2 className="text-xl font-bold text-green-900 mb-4">👤 Seu Perfil</h2>
          <div className="space-y-2 text-green-700">
            <p><span className="font-semibold">Email:</span> {user.email}</p>
            <p><span className="font-semibold">Nome:</span> {profile?.full_name || "Não definido"}</p>
            <p><span className="font-semibold">Athlete ID:</span> <code className="bg-green-50 px-2 py-1 rounded text-xs">{athlete.id}</code></p>
            <p><span className="font-semibold">Status:</span> <span className="bg-blue-500/20 text-blue-300 px-2 py-1 rounded">{athlete.status}</span></p>
          </div>
        </div>

        {/* Season & Round Info */}
        <div className="mb-8 rounded-lg bg-green-100 p-6 border border-green-300">
          <h2 className="text-xl font-bold text-green-900 mb-4">📅 Temporada & Rodada</h2>
          <div className="space-y-2 text-green-700">
            <p><span className="font-semibold">Temporada:</span> {season.name} ({season.year})</p>
            <p><span className="font-semibold">Status:</span> <span className="bg-purple-500/20 text-purple-300 px-2 py-1 rounded">{season.status}</span></p>
            <p><span className="font-semibold">Total de Rodadas:</span> {season.rounds_count}</p>
            <p><span className="font-semibold">Rodada Atual:</span> <span className="bg-emerald-500/20 text-emerald-300 px-2 py-1 rounded font-bold">Rodada {currentRound?.round_number || "N/A"}</span></p>
            <p><span className="font-semibold">Status da Rodada:</span> <span className="bg-yellow-500/20 text-yellow-300 px-2 py-1 rounded">{currentRound?.status || "N/A"}</span></p>
          </div>
        </div>

        {/* Matches Info */}
        <div className="mb-8 rounded-lg bg-green-100 p-6 border border-green-300">
          <h2 className="text-xl font-bold text-green-900 mb-4">🎮 Matches</h2>
          <div className="space-y-2 text-green-700 mb-4">
            <p><span className="font-semibold">Total de Matches (todas as rodadas):</span> <span className="bg-cyan-500/20 text-cyan-300 px-2 py-1 rounded font-bold">{matches.length}</span></p>
            <p><span className="font-semibold">Matches na rodada atual:</span> <span className="bg-cyan-500/20 text-cyan-300 px-2 py-1 rounded font-bold">{currentMatches.length}</span></p>
          </div>

          {currentMatches.length === 0 ? (
            <div className="mt-4 p-4 bg-red-500/10 border border-red-500/30 rounded text-red-300">
              ⚠️ Nenhum match encontrado para esta rodada!
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {dashboardMatches.map((match, idx) => (
                <div key={match.id} className="bg-green-200/50 p-4 rounded border border-green-400">
                  <p className="font-semibold text-green-900 mb-2">Match {idx + 1}</p>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-green-600">Athlete 1</p>
                      <p className="text-emerald-300 font-semibold">{match.athlete_one_name}</p>
                      {match.athlete_one_phone && (
                        <p className="text-green-600 text-xs mt-1">{match.athlete_one_phone}</p>
                      )}
                    </div>
                    <div>
                      <p className="text-green-600">Athlete 2</p>
                      <p className={match.athlete_two_id ? "text-blue-300 font-semibold" : "text-orange-300 font-semibold"}>{match.athlete_two_name}</p>
                      {match.athlete_two_phone && (
                        <p className="text-green-600 text-xs mt-1">{match.athlete_two_phone}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Maps Info */}
        <div className="mb-8 rounded-lg bg-green-100 p-6 border border-green-300">
          <h2 className="text-xl font-bold text-green-900 mb-4">📊 Data Maps</h2>
          <div className="space-y-2 text-green-700">
            <p><span className="font-semibold">Total de Atletas no banco:</span> {allAthletes.length}</p>
            <p><span className="font-semibold">Total de Perfis no banco:</span> {allProfiles.length}</p>
            <p><span className="font-semibold">Nomes Map Size:</span> {namesMap.size}</p>
            <p><span className="font-semibold">Telefones Map Size:</span> {phonesMap.size}</p>
          </div>
        </div>

        {/* Summary */}
        <div className="mb-8 rounded-lg bg-gradient-to-r from-emerald-900/30 to-blue-900/30 p-6 border border-emerald-500/30">
          <h2 className="text-xl font-bold text-emerald-300 mb-4">✅ Status</h2>
          <div className="space-y-2 text-green-700">
            {currentMatches.length === 0 && (
              <p className="text-orange-300">⚠️ Nenhum match na rodada atual. Verifique o status da rodada.</p>
            )}
            {currentMatches.length > 0 && dashboardMatches[0]?.athlete_two_id && dashboardMatches[0]?.athlete_two_phone && (
              <p className="text-emerald-300">✅ Dados de adversário com telefone encontrados!</p>
            )}
            {currentMatches.length > 0 && (!dashboardMatches[0]?.athlete_two_id || !dashboardMatches[0]?.athlete_two_phone) && (
              <p className="text-orange-300">⚠️ Match existe mas dados de adversário/telefone podem estar incompletos.</p>
            )}
            {namesMap.size === 0 || phonesMap.size === 0 && (
              <p className="text-red-300">❌ Mapas vazios! Problema no carregamento de dados.</p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-green-600 text-sm">
          <p>Última atualização: {new Date().toLocaleString('pt-BR')}</p>
          <p className="mt-2">
            <a href="/dashboard" className="text-emerald-400 hover:text-emerald-300 underline">Voltar ao Dashboard</a>
          </p>
        </div>
      </div>
    </div>
  );
}
