"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Athlete = { id: string; user_id: string; current_class: number; status: string };
type Profile = { id: string; full_name: string | null };
type Season = { id: string; name: string; year: number; status: string; class_movement_applied_at: string | null };
type Round = { id: string; season_id: string; round_number: number; status: string };
type Match = { season_id: string; round_id: string; athlete_one_id: string; athlete_two_id: string | null; status: string; result_type: string | null; athlete_one_points: number | null; athlete_two_points: number | null; athlete_one_sets: number | null; athlete_two_sets: number | null; athlete_one_games: number | null; athlete_two_games: number | null };
type MatchEvent = { season_id: string; round_id: string; athlete_id: string; event_type: string; points: number };
type Decision = { athleteId: string; name: string; fromClass: number; toClass: number; movementStatus: "promoted" | "relegated"; position: number; points: number };
type QueryTable = any;

const completedStatuses = ["result_submitted", "completed", "confirmed", "walkover"];
const className = (value: number) => value === 7 ? "Feminino" : `${value}ª Classe`;

export default function ClassMovementPanel() {
  const supabase = createClient();
  const [tab, setTab] = useState<"rounds" | "movement">("rounds");
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchEvents, setMatchEvents] = useState<MatchEvent[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const tables: QueryTable = supabase;
    const [athleteResult, seasonResult, roundResult, matchResult, profileResult, eventResult] = await Promise.all([
      tables.from("athletes").select("id,user_id,current_class,status"),
      tables.from("seasons").select("id,name,year,status,class_movement_applied_at").order("year", { ascending: false }),
      tables.from("rounds").select("id,season_id,round_number,status"),
      tables.from("matches").select("season_id,round_id,athlete_one_id,athlete_two_id,status,result_type,athlete_one_points,athlete_two_points,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games"),
      tables.from("profiles").select("id,full_name"),
      tables.from("match_events").select("season_id,round_id,athlete_id,event_type,points").in("event_type", ["bye", "licensed"]),
    ]);
    if (athleteResult.error || seasonResult.error || roundResult.error || matchResult.error || profileResult.error || eventResult.error) {
      setError("Não foi possível atualizar os dados administrativos.");
      setLoading(false);
      return;
    }
    const loadedSeasons = (seasonResult.data ?? []) as Season[];
    setAthletes((athleteResult.data ?? []) as Athlete[]);
    setSeasons(loadedSeasons);
    setRounds((roundResult.data ?? []) as Round[]);
    setMatches((matchResult.data ?? []) as Match[]);
    setMatchEvents((eventResult.data ?? []) as MatchEvent[]);
    setProfiles((profileResult.data ?? []) as Profile[]);
    const pending = loadedSeasons.find((item) => item.status === "finished" && !item.class_movement_applied_at);
    setSelectedSeasonId((current) => current || pending?.id || loadedSeasons[0]?.id || "");
    setLoading(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  const selectedSeason = seasons.find((item) => item.id === selectedSeasonId) ?? null;
  const pendingMovement = Boolean(selectedSeason && selectedSeason.status === "finished" && !selectedSeason.class_movement_applied_at);
  const profileMap = useMemo(() => Object.fromEntries(profiles.map((profile) => [profile.id, profile.full_name || "Atleta"])), [profiles]);

  const decisions = useMemo<Decision[]>(() => {
    if (!selectedSeason) return [];
    const closedRoundIds = new Set(rounds.filter((round) => round.season_id === selectedSeason.id && round.status === "closed").map((round) => round.id));
    const rows = new Map<string, { id: string; name: string; classNumber: number; points: number; sets: number; games: number }>();
    for (const athlete of athletes) {
      if (athlete.status !== "active" && athlete.status !== "licensed") continue;
      rows.set(athlete.id, { id: athlete.id, name: profileMap[athlete.user_id] || "Atleta", classNumber: athlete.current_class, points: 0, sets: 0, games: 0 });
    }
    for (const match of matches) {
      if (match.season_id !== selectedSeason.id || !closedRoundIds.has(match.round_id) || !completedStatuses.includes(match.status)) continue;
      const one = rows.get(match.athlete_one_id);
      const two = match.athlete_two_id ? rows.get(match.athlete_two_id) : null;
      if (!one) continue;
      one.points += match.athlete_one_points ?? 0;
      one.sets += (match.athlete_one_sets ?? 0) - (match.athlete_two_sets ?? 0);
      one.games += (match.athlete_one_games ?? 0) - (match.athlete_two_games ?? 0);
      if (two) {
        two.points += match.athlete_two_points ?? 0;
        two.sets += (match.athlete_two_sets ?? 0) - (match.athlete_one_sets ?? 0);
        two.games += (match.athlete_two_games ?? 0) - (match.athlete_one_games ?? 0);
      }
    }
    for (const event of matchEvents) {
      if (event.season_id !== selectedSeason.id || !closedRoundIds.has(event.round_id)) continue;
      const row = rows.get(event.athlete_id);
      if (row) row.points += event.points;
    }
    const result: Decision[] = [];
    for (let classNumber = 1; classNumber <= 7; classNumber += 1) {
      const ranking = [...rows.values()].filter((row) => row.classNumber === classNumber).sort((a, b) => b.points - a.points || b.sets - a.sets || b.games - a.games || a.name.localeCompare(b.name));
      const slots = Math.ceil(ranking.length * 0.2);
      ranking.forEach((row, index) => {
        if (index < slots && classNumber > 1 && classNumber < 7) result.push({ athleteId: row.id, name: row.name, fromClass: classNumber, toClass: classNumber - 1, movementStatus: "promoted", position: index + 1, points: row.points });
        if (index >= ranking.length - slots && classNumber < 7) result.push({ athleteId: row.id, name: row.name, fromClass: classNumber, toClass: classNumber + 1, movementStatus: "relegated", position: index + 1, points: row.points });
      });
    }
    return result;
  }, [selectedSeason, rounds, athletes, matches, matchEvents, profileMap]);

  const metrics = useMemo(() => ({
    active: athletes.filter((athlete) => athlete.status === "active").length,
    licensed: athletes.filter((athlete) => athlete.status === "licensed").length,
    pending: matches.filter((match) => !completedStatuses.includes(match.status)).length,
    closed: rounds.filter((round) => round.status === "closed").length,
  }), [athletes, matches, rounds]);

  return <section className="mt-8 rounded-2xl border border-green-200 bg-green-50/70 p-5">
    <div className="flex flex-wrap gap-2 border-b border-green-200 pb-4">
      <button onClick={() => setTab("rounds")} className={`rounded-lg px-4 py-2 text-sm ${tab === "rounds" ? "bg-emerald-500 text-green-900" : "bg-green-100 text-green-700"}`}>Atualização por rodada</button>
      <button onClick={() => setTab("movement")} className={`rounded-lg px-4 py-2 text-sm ${tab === "movement" ? "bg-emerald-500 text-green-900" : "bg-green-100 text-green-700"}`}>Troca de classes</button>
    </div>
    {loading ? <p className="py-8 text-center text-green-600">Atualizando Administração...</p> : error ? <p className="py-6 text-red-300">{error}</p> : tab === "rounds" ? <div className="pt-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-green-50 p-4"><p className="text-xs text-green-600">Atletas ativos</p><strong className="text-2xl text-green-900">{metrics.active}</strong></div>
        <div className="rounded-xl bg-green-50 p-4"><p className="text-xs text-green-600">Licenciados</p><strong className="text-2xl text-green-900">{metrics.licensed}</strong></div>
        <div className="rounded-xl bg-green-50 p-4"><p className="text-xs text-green-600">Partidas abertas</p><strong className="text-2xl text-green-900">{metrics.pending}</strong></div>
        <div className="rounded-xl bg-green-50 p-4"><p className="text-xs text-green-600">Rodadas encerradas</p><strong className="text-2xl text-green-900">{metrics.closed}</strong></div>
      </div>
      <div className="mt-5 space-y-2">{seasons.map((season) => <div key={season.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 p-4"><div><strong className="text-green-900">{season.name} {season.year}</strong><p className="text-sm text-green-600">{rounds.filter((round) => round.season_id === season.id && round.status === "closed").length} rodada(s) encerrada(s) · {season.status}</p></div><span className={`rounded-full px-3 py-1 text-xs ${season.status === "finished" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-200"}`}>{season.class_movement_applied_at ? "Classes atualizadas" : season.status === "finished" ? "Movimentação automática pendente" : "Em andamento"}</span></div>)}</div>
    </div> : <div className="pt-5">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h3 className="text-xl font-semibold text-green-900">Prévia da movimentação automática</h3><p className="mt-1 text-sm text-green-600">Acompanhe o acesso e rebaixamento calculados para cada temporada finalizada.</p></div><select value={selectedSeasonId} onChange={(event) => setSelectedSeasonId(event.target.value)} className="rounded-lg border border-green-300 bg-white px-3 py-2 text-green-900">{seasons.filter((item) => item.status === "finished").map((item) => <option key={item.id} value={item.id}>{item.name} {item.year}</option>)}</select></div>
      {selectedSeason && !pendingMovement && <p className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200">A troca de classes desta temporada já foi concluída.</p>}
      {pendingMovement && <div className="mt-5 grid gap-3 md:grid-cols-2">{(["promoted", "relegated"] as const).map((kind) => <div key={kind} className="rounded-xl border border-green-200 bg-green-50 p-4"><h4 className={`font-semibold ${kind === "promoted" ? "text-emerald-300" : "text-red-300"}`}>{kind === "promoted" ? "Acesso" : "Rebaixamento"}</h4>{decisions.filter((decision) => decision.movementStatus === kind).length ? <ul className="mt-2 space-y-1 text-sm text-green-700">{decisions.filter((decision) => decision.movementStatus === kind).map((decision) => <li key={decision.athleteId}>{decision.name}: {className(decision.fromClass)} → {className(decision.toClass)}</li>)}</ul> : <p className="mt-2 text-sm text-green-9000">Nenhum atleta</p>}</div>)}</div>}
    </div>}
  </section>;
}
