import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

type Profile = { id: string; full_name: string | null; phone: string | null; email: string | null };
type Athlete = { id: string; user_id: string; status: string; current_class: number | null };
type Season = { id: string; name: string; year: number; status: string };
type Round = { id: string; season_id: string; round_number: number; status: string };
type Match = { id: string; round_id: string; athlete_one_id: string; athlete_two_id: string | null; status: string };

export default async function DebugPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect("/login?next=/debug");

  // Load all data
  const [profileResult, athleteResult, seasonResult, roundResult, matchResult, allProfilesResult] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id),
    supabase.from("athletes").select("*").eq("user_id", user.id),
    supabase.from("seasons").select("*").order("year", { ascending: false }).limit(5),
    supabase.from("rounds").select("*").limit(10),
    supabase.from("matches").select("*").limit(20),
    supabase.from("profiles").select("*").limit(10),
  ]);

  const profileData = (profileResult.data ?? []) as Profile[];
  const athleteData = (athleteResult.data ?? []) as Athlete[];
  const seasonData = (seasonResult.data ?? []) as Season[];
  const roundData = (roundResult.data ?? []) as Round[];
  const matchData = (matchResult.data ?? []) as Match[];
  const allProfilesData = (allProfilesResult.data ?? []) as Profile[];

  const userProfile = profileData?.[0];
  const userAthlete = athleteData?.[0];

  return (
    <div className="min-h-screen bg-slate-950 p-8">
      <div className="max-w-6xl mx-auto text-white font-mono text-sm">
        <h1 className="text-3xl font-bold mb-8">🔍 DEBUG PAGE</h1>

        {/* User Profile */}
        <section className="mb-8 border border-slate-700 rounded-lg p-4 bg-slate-900">
          <h2 className="text-xl font-bold mb-4 text-emerald-400">👤 Seu Perfil</h2>
          <div className="grid gap-2">
            <div><span className="text-slate-400">ID:</span> {user.id}</div>
            <div><span className="text-slate-400">Email:</span> {user.email}</div>
            <div><span className="text-slate-400">Full Name:</span> {userProfile?.full_name || "❌ VAZIO"}</div>
            <div><span className="text-slate-400">Phone:</span> {userProfile?.phone || "❌ VAZIO"}</div>
          </div>
        </section>

        {/* User Athlete */}
        <section className="mb-8 border border-slate-700 rounded-lg p-4 bg-slate-900">
          <h2 className="text-xl font-bold mb-4 text-emerald-400">🏃 Seu Athlete Record</h2>
          {userAthlete ? (
            <div className="grid gap-2">
              <div><span className="text-slate-400">Athlete ID:</span> {userAthlete.id}</div>
              <div><span className="text-slate-400">User ID:</span> {userAthlete.user_id}</div>
              <div><span className="text-slate-400">Status:</span> {userAthlete.status}</div>
              <div><span className="text-slate-400">Current Class:</span> {userAthlete.current_class}</div>
            </div>
          ) : (
            <div className="text-red-400">❌ Sem athlete record!</div>
          )}
        </section>

        {/* Seasons */}
        <section className="mb-8 border border-slate-700 rounded-lg p-4 bg-slate-900">
          <h2 className="text-xl font-bold mb-4 text-emerald-400">📅 Temporadas ({seasonData?.length || 0})</h2>
          {seasonData && seasonData.length > 0 ? (
            <div className="space-y-3">
              {seasonData.map((s: Season) => (
                <div key={s.id} className="border border-slate-800 p-3 rounded">
                  <div><span className="text-slate-400">ID:</span> {s.id}</div>
                  <div><span className="text-slate-400">Name:</span> {s.name}</div>
                  <div><span className="text-slate-400">Status:</span> <span className={s.status === "open" ? "text-emerald-400" : "text-slate-400"}>{s.status}</span></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-red-400">❌ Sem temporadas!</div>
          )}
        </section>

        {/* Rounds */}
        <section className="mb-8 border border-slate-700 rounded-lg p-4 bg-slate-900">
          <h2 className="text-xl font-bold mb-4 text-emerald-400">🔄 Rodadas ({roundData?.length || 0})</h2>
          {roundData && roundData.length > 0 ? (
            <div className="space-y-3">
              {roundData.map((r: Round) => (
                <div key={r.id} className="border border-slate-800 p-3 rounded">
                  <div><span className="text-slate-400">Round:</span> {r.round_number}</div>
                  <div><span className="text-slate-400">Status:</span> <span className={r.status === "open" ? "text-emerald-400" : "text-slate-400"}>{r.status}</span></div>
                  <div><span className="text-slate-400">Season ID:</span> {r.season_id}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-red-400">❌ Sem rodadas!</div>
          )}
        </section>

        {/* Matches */}
        <section className="mb-8 border border-slate-700 rounded-lg p-4 bg-slate-900">
          <h2 className="text-xl font-bold mb-4 text-emerald-400">⚽ Matches ({matchData?.length || 0})</h2>
          {matchData && matchData.length > 0 ? (
            <div className="space-y-3">
              {matchData.map((m: Match) => (
                <div key={m.id} className="border border-slate-800 p-3 rounded">
                  <div><span className="text-slate-400">Match ID:</span> {m.id}</div>
                  <div><span className="text-slate-400">Athlete 1:</span> {m.athlete_one_id}</div>
                  <div><span className="text-slate-400">Athlete 2:</span> {m.athlete_two_id || "❌ VAZIO"}</div>
                  <div><span className="text-slate-400">Round ID:</span> {m.round_id}</div>
                  <div><span className="text-slate-400">Status:</span> {m.status}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-red-400">❌ Sem matches! Este é provavelmente o problema!</div>
          )}
        </section>

        {/* All Profiles Sample */}
        <section className="mb-8 border border-slate-700 rounded-lg p-4 bg-slate-900">
          <h2 className="text-xl font-bold mb-4 text-emerald-400">👥 Perfis de Atletas (sample)</h2>
          {allProfilesData && allProfilesData.length > 0 ? (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {allProfilesData.map((p: Profile) => (
                <div key={p.id} className="border border-slate-800 p-2 rounded text-xs">
                  <span className="text-slate-400">ID:</span> {p.id.substring(0, 8)}... | 
                  <span className="text-slate-400"> Nome:</span> {p.full_name || "❌"} | 
                  <span className="text-slate-400"> Telefone:</span> {p.phone || "❌"}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-red-400">❌ Sem perfis!</div>
          )}
        </section>

        {/* Instructions */}
        <section className="mb-8 border border-emerald-500/30 rounded-lg p-4 bg-emerald-500/10">
          <h2 className="text-xl font-bold mb-4 text-emerald-400">📋 O Que Verificar</h2>
          <div className="space-y-2 text-slate-300">
            <p>✅ Se "Seu Athlete Record" está preenchido</p>
            <p>✅ Se há "Temporadas" com status "open"</p>
            <p>✅ Se há "Rodadas" com status "open"</p>
            <p>✅ Se há "Matches" - <strong>Este é o ponto crítico!</strong></p>
            <p>✅ Se os "Perfis de Atletas" têm nomes e telefones preenchidos</p>
          </div>
        </section>
      </div>
    </div>
  );
}
