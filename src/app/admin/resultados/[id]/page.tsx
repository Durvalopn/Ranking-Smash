"use client";

import { FormEvent, Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Navigation from "@/components/Navigation";
import { createClient } from "@/lib/supabase/client";
import { calculateMatchPoints } from "@/lib/match-points";
import { classLabel, isBye, isPending, resultSummary } from "@/lib/match-result";

type Match = { id: string; season_id: string; round_id: string; class_number: number; status: string; result_type: string | null; athlete_one_id: string; athlete_two_id: string | null; athlete_one_sets: number | null; athlete_two_sets: number | null; athlete_one_games: number | null; athlete_two_games: number | null; athlete_one_points: number | null; athlete_two_points: number | null; winner_athlete_id: string | null };
type Round = { id: string; season_id: string; round_number: number; name: string; status: string };
type Season = { id: string; name: string; year: number; season_type: string | null; status: string };
type Athlete = { id: string; user_id: string };
type Profile = { id: string; full_name: string | null };
const ADMIN_EMAIL = "eng.durvalneto@gmail.com";

export default function AdminResultPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const supabase = createClient();
  const db: any = supabase;
  const matchId = params.id;
  const [match, setMatch] = useState<Match | null>(null); const [round, setRound] = useState<Round | null>(null); const [season, setSeason] = useState<Season | null>(null); const [names, setNames] = useState<Record<string, string>>({}); const [authorized, setAuthorized] = useState(false); const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [resultType, setResultType] = useState("normal"); const [winner, setWinner] = useState(""); const [oneSets, setOneSets] = useState("0"); const [twoSets, setTwoSets] = useState("0"); const [oneGames, setOneGames] = useState("0"); const [twoGames, setTwoGames] = useState("0"); 

  useEffect(() => { let active = true; (async () => { const { data: { user } } = await supabase.auth.getUser(); const email = user?.email?.toLowerCase() ?? ""; if (!user || (email !== ADMIN_EMAIL && user.app_metadata?.role !== "admin")) { if (active) { setError("Acesso permitido somente ao administrador."); setLoading(false); } return; } const matchQuery = await supabase.from("matches").select("id,season_id,round_id,class_number,status,result_type,athlete_one_id,athlete_two_id,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,athlete_one_points,athlete_two_points,winner_athlete_id").eq("id", matchId).maybeSingle(); if (matchQuery.error || !matchQuery.data) { if (active) { setError("Partida não encontrada."); setLoading(false); } return; } const loadedMatch = matchQuery.data as Match; const [roundQuery, seasonQuery, athletesQuery] = await Promise.all([supabase.from("rounds").select("id,season_id,round_number,name,status").eq("id", loadedMatch.round_id).maybeSingle(),supabase.from("seasons").select("id,name,year,season_type,status").eq("id", loadedMatch.season_id).maybeSingle(),supabase.from("athletes").select("id,user_id").in("id", [loadedMatch.athlete_one_id, loadedMatch.athlete_two_id].filter(Boolean))]); const athletes = (athletesQuery.data ?? []) as Athlete[]; const userIds = athletes.map((athlete) => athlete.user_id); const profilesQuery = userIds.length ? await supabase.from("profiles").select("id,full_name").in("id", userIds) : { data: [], error: null }; const profiles = (profilesQuery.data ?? []) as Profile[]; const profileMap = Object.fromEntries(profiles.map((profile) => [profile.id, profile.full_name || "Atleta"])); const nameMap: Record<string, string> = {}; for (const athlete of athletes) nameMap[athlete.id] = profileMap[athlete.user_id] || "Atleta"; if (active) { setAuthorized(true); setMatch(loadedMatch); setRound((roundQuery.data ?? null) as Round | null); setSeason((seasonQuery.data ?? null) as Season | null); setNames(nameMap); setResultType(loadedMatch.result_type === "walkover" || loadedMatch.result_type === "double_walkover" ? loadedMatch.result_type : "normal"); setWinner(loadedMatch.winner_athlete_id ?? ""); setOneSets(String(loadedMatch.athlete_one_sets ?? 0)); setTwoSets(String(loadedMatch.athlete_two_sets ?? 0)); setOneGames(String(loadedMatch.athlete_one_games ?? 0)); setTwoGames(String(loadedMatch.athlete_two_games ?? 0)); setLoading(false); } })(); return () => { active = false; }; }, [matchId, supabase]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!match || !round || !season) return;
    setError("");
    setMessage("");
    if (["finished", "closed", "cancelled"].includes(season.status)) {
      setError("Só é possível corrigir partidas de temporadas ainda não encerradas.");
      return;
    }
    if (resultType !== "double_walkover" && winner !== match.athlete_one_id && winner !== match.athlete_two_id) {
      setError("Selecione o vencedor.");
      return;
    }
    if (resultType !== "normal" && resultType !== "walkover" && resultType !== "double_walkover") {
      setError("Tipo de resultado inválido.");
      return;
    }
    const hasScore = resultType === "normal";
    const points = calculateMatchPoints(resultType, winner === match.athlete_one_id ? "one" : winner === match.athlete_two_id ? "two" : null);
    const values = {
      athlete_one_sets: hasScore ? Number(oneSets) || 0 : 0, athlete_two_sets: hasScore ? Number(twoSets) || 0 : 0,
      athlete_one_games: hasScore ? Number(oneGames) || 0 : 0, athlete_two_games: hasScore ? Number(twoGames) || 0 : 0,
      athlete_one_points: points.one, athlete_two_points: points.two,
    };
    if (Object.values(values).some((value) => value < 0)) { setError("Os valores não podem ser negativos."); return; }
    setSaving(true);
    const update = await db.from("matches").update({ ...values, result_type: resultType, winner_athlete_id: resultType === "double_walkover" ? null : winner, status: resultType === "walkover" || resultType === "double_walkover" ? "walkover" : "completed", updated_at: new Date().toISOString(), confirmed_at: new Date().toISOString() }).eq("id", match.id).select("id,season_id,round_id,class_number,status,result_type,athlete_one_id,athlete_two_id,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,athlete_one_points,athlete_two_points,winner_athlete_id").single();
    if (update.error) { setError(`Não foi possível salvar a correção do resultado: ${update.error.message}`); setSaving(false); return; }
    const { error: standingsError } = await db.rpc("refresh_season_standings", { p_season_id: match.season_id });
    if (standingsError) { setMatch(update.data as Match); setError(`Resultado salvo, mas não foi possível atualizar a classificação: ${standingsError.message}`); setSaving(false); return; }
    setMatch(update.data as Match);
    setMessage("Resultado salvo. A classificação e a página Partidas já usam o novo placar.");
    setSaving(false);
    router.refresh();
  };

  if (loading) return <><Navigation /><main className="page-container py-10"><p className="text-green-600">Carregando partida...</p></main></>;
  if (!authorized || !match) return <><Navigation /><main className="page-container py-10"><section className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-red-200">{error || "Não foi possível carregar a partida."}</section></main></>;
  const oneName = names[match.athlete_one_id] || "Atleta";
  const twoName = match.athlete_two_id ? names[match.athlete_two_id] || "Atleta" : "BYE";
  const listHref = `/admin/resultados?temporada=${match.season_id}&rodada=${match.round_id}&classe=${match.class_number}`;
  const listLabel = `Rodada ${round?.round_number ?? ""} · ${classLabel(match.class_number)}`;
  const backLink = <Link href={listHref} className="text-sm font-medium text-green-700 hover:underline">← Voltar para {listLabel}</Link>;

  if (isBye(match)) {
    return <><Navigation /><main className="page-container py-10"><div className="mx-auto max-w-3xl">{backLink}<p className="mt-4 rounded-2xl border border-green-200 bg-green-50 p-5 text-green-800">{oneName} teve BYE nesta rodada. Não há resultado para corrigir.</p></div></main></>;
  }

  const pending = isPending(match);
  const winnerSide = winner === match.athlete_one_id ? "one" : winner && winner === match.athlete_two_id ? "two" : null;
  const preview = resultType === "double_walkover" || winnerSide
    ? calculateMatchPoints(resultType as "normal" | "walkover" | "double_walkover", winnerSide)
    : null;
  const winnerName = match.winner_athlete_id ? names[match.winner_athlete_id] || "Atleta" : null;
  const choice = (active: boolean) => `min-h-11 min-w-0 break-words rounded-xl border px-3 py-2 text-sm font-semibold transition ${active ? "border-green-700 bg-green-700 text-white" : "border-green-300 bg-white text-green-800 hover:border-green-500"}`;
  const edit = <T,>(setter: (value: T) => void) => (value: T) => { setter(value); setMessage(""); };
  const typeOptions = [["normal", "Normal"], ["walkover", "WO"], ["double_walkover", "WO duplo"]] as const;
  const athleteOptions = [[match.athlete_one_id, oneName], [match.athlete_two_id ?? "", twoName]] as const;
  const scoreRows = [
    [oneName, oneSets, setOneSets, oneGames, setOneGames],
    [twoName, twoSets, setTwoSets, twoGames, setTwoGames],
  ] as const;
  const inputClass = "w-full rounded-lg border border-green-300 bg-white px-2 py-2 text-center text-lg font-semibold text-green-950 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none";

  return (
    <>
      <Navigation />
      <main className="page-container py-10">
        <div className="mx-auto max-w-3xl">
          {backLink}
          <h1 className="mt-4 text-3xl font-bold text-green-900">{oneName} × {twoName}</h1>
          <p className="mt-2 text-green-700">{season?.name} {season?.year} · {listLabel}</p>
          <div className={`mt-5 rounded-xl border p-4 ${pending ? "border-amber-400 bg-amber-50" : "border-green-200 bg-green-50"}`}>
            <p className="text-sm font-semibold text-green-900">Resultado atual</p>
            <p className="mt-1 text-sm text-green-800">{winnerName ? `Venceu: ${winnerName} · ` : ""}{resultSummary(match)}</p>
          </div>

          <form onSubmit={save} className="mt-5 space-y-6 rounded-2xl border border-green-200 bg-green-50/70 p-4 sm:p-6">
            <fieldset>
              <legend className="text-sm font-semibold text-green-900">1. Tipo de resultado</legend>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {typeOptions.map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={resultType === value} onClick={() => edit(setResultType)(value)} className={choice(resultType === value)}>{label}</button>
                ))}
              </div>
            </fieldset>

            {resultType !== "double_walkover" && (
              <fieldset>
                <legend className="text-sm font-semibold text-green-900">2. Quem venceu</legend>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {athleteOptions.map(([id, name]) => (
                    <button key={id} type="button" aria-pressed={winner === id} onClick={() => edit(setWinner)(id)} className={choice(winner === id)}>{name}</button>
                  ))}
                </div>
              </fieldset>
            )}

            {resultType === "normal" ? (
              <fieldset>
                <legend className="text-sm font-semibold text-green-900">3. Placar</legend>
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-x-3 gap-y-2 rounded-xl border border-green-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
                  <span />
                  <span className="text-center text-sm text-green-700">Sets</span>
                  <span className="text-center text-sm text-green-700">Games</span>
                  {scoreRows.map(([name, sets, setSets, games, setGames], index) => (
                    <Fragment key={index}>
                      <span className="break-words font-medium text-green-950">{name}</span>
                      <input aria-label={`Sets de ${name}`} type="number" min="0" value={sets} onChange={(event) => edit(setSets)(event.target.value)} className={inputClass} />
                      <input aria-label={`Games de ${name}`} type="number" min="0" value={games} onChange={(event) => edit(setGames)(event.target.value)} className={inputClass} />
                    </Fragment>
                  ))}
                </div>
              </fieldset>
            ) : (
              <p className="text-sm text-green-800">{resultType === "walkover" ? "No WO" : "No WO duplo"}, sets e games ficam zerados.</p>
            )}

            <div className="border-t border-green-200 pt-5">
              <p className="text-sm font-semibold text-green-900">Pontos no ranking</p>
              <p className="mt-1 text-green-800">{preview ? `${oneName}: ${preview.one} · ${twoName}: ${preview.two}` : "Escolha quem venceu para ver os pontos."}</p>
            </div>

            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            {message && <p role="status" className="rounded-lg bg-green-100 p-3 text-sm font-medium text-green-900">{message}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-green-700 px-5 py-2 font-semibold text-white transition hover:bg-green-800 disabled:opacity-50">
                {saving ? "Salvando..." : pending ? "Salvar resultado" : "Salvar correção"}
              </button>
              <Link href={listHref} className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-green-800 hover:underline">{message ? "Voltar para a lista" : "Cancelar"}</Link>
            </div>
          </form>
        </div>
      </main>
    </>
  );
}
