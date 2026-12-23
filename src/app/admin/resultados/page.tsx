"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Navigation from "@/components/Navigation";
import { createClient } from "@/lib/supabase/client";
import { classLabel, isBye, isPending, resultSummary, statusLabel } from "@/lib/match-result";

type Season = { id: string; name: string; year: number; status: string };
type Round = { id: string; season_id: string; round_number: number; name: string; status: string };
type Match = {
  id: string;
  round_id: string;
  class_number: number;
  draw_order: number | null;
  athlete_one_id: string;
  athlete_two_id: string | null;
  status: string;
  result_type: string | null;
  athlete_one_sets: number | null;
  athlete_two_sets: number | null;
  athlete_one_games: number | null;
  athlete_two_games: number | null;
  athlete_one_tiebreak: number | null;
  athlete_two_tiebreak: number | null;
  athlete_one_points: number | null;
  athlete_two_points: number | null;
  winner_athlete_id: string | null;
};
type Athlete = { id: string; user_id: string };
type Profile = { id: string; full_name: string | null };

const ADMIN_EMAIL = "eng.durvalneto@gmail.com";
const editableSeasonStatuses = ["registration", "active", "planned", "open"];
const endedRoundStatuses = ["closed", "finished", "completed", "cancelled"];
const matchColumns = "id,round_id,class_number,draw_order,athlete_one_id,athlete_two_id,status,result_type,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,athlete_one_tiebreak,athlete_two_tiebreak,athlete_one_points,athlete_two_points,winner_athlete_id";
const pill = (active: boolean) => `min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold transition ${active ? "border-green-700 bg-green-700 text-white shadow-md" : "border-green-300 bg-white text-green-800 hover:border-green-500 hover:bg-green-50"}`;

function MatchCard({ match, names }: { match: Match; names: Record<string, string> }) {
  const bye = isBye(match);
  const pending = isPending(match);
  const nameClass = (id: string | null) => `min-w-0 break-words font-semibold ${id && id === match.winner_athlete_id ? "text-green-700" : "text-green-950"}`;
  const winnerMark = (id: string | null) => id && id === match.winner_athlete_id ? <span className="block text-xs font-medium text-green-700">Venceu</span> : null;
  return (
    <article className={`flex flex-col rounded-xl border p-4 ${pending ? "border-amber-400 bg-amber-50" : "border-green-200 bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-green-700">Confronto {match.draw_order ?? "-"}</span>
        <span className={`rounded-full px-2.5 py-1 font-semibold ${pending ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-800"}`}>{statusLabel(match)}</span>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-start gap-3">
        <div className={nameClass(match.athlete_one_id)}>{names[match.athlete_one_id] ?? "Atleta"}{winnerMark(match.athlete_one_id)}</div>
        <span className="text-sm text-green-700">×</span>
        <div className={`text-right ${nameClass(match.athlete_two_id)}`}>{match.athlete_two_id ? names[match.athlete_two_id] ?? "Atleta" : "BYE"}{winnerMark(match.athlete_two_id)}</div>
      </div>
      <div className="mt-4 flex flex-1 flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-green-800">{resultSummary(match)}</p>
        {!bye && (
          <Link
            href={`/admin/resultados/${match.id}`}
            className={`inline-flex min-h-11 items-center rounded-lg px-4 py-2 text-sm font-semibold transition ${pending ? "bg-green-700 text-white hover:bg-green-800" : "border border-green-700 bg-white text-green-800 hover:bg-green-50"}`}
          >
            {pending ? "Lançar resultado" : "Corrigir resultado"}
          </Link>
        )}
      </div>
    </article>
  );
}

export default function AdminResultsPage() {
  return <Suspense><AdminResults /></Suspense>;
}

function AdminResults() {
  const db = createClient();
  const searchParams = useSearchParams();
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [seasonId, setSeasonId] = useState(searchParams.get("temporada") ?? "");
  const [roundId, setRoundId] = useState(searchParams.get("rodada") ?? "");
  const [classNumber, setClassNumber] = useState(Number(searchParams.get("classe")) || 0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      const { data: { user } } = await db.auth.getUser();
      if (!user || (user.email?.trim().toLowerCase() !== ADMIN_EMAIL && user.app_metadata?.role !== "admin")) {
        if (active) {
          setError("Acesso permitido somente ao administrador.");
          setLoading(false);
        }
        return;
      }

      const { data, error: seasonsError } = await db
        .from("seasons")
        .select("id,name,year,status")
        .in("status", editableSeasonStatuses)
        .eq("season_type", "regular")
        .order("created_at", { ascending: false });
      if (seasonsError) {
        if (active) {
          setError(`Não foi possível carregar as temporadas: ${seasonsError.message}`);
          setLoading(false);
        }
        return;
      }

      if (active) {
        const available = (data ?? []) as Season[];
        setAuthorized(true);
        setSeasons(available);
        setSeasonId((current) => current && available.some((season) => season.id === current)
          ? current
          : available.find((season) => season.status === "active")?.id ?? available[0]?.id ?? "");
      }
    }

    void load().catch((loadError) => {
      if (active) {
        setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar as temporadas.");
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [db]);

  useEffect(() => {
    if (!authorized) return;
    if (!seasonId) {
      setRounds([]);
      setMatches([]);
      setRoundId("");
      setLoading(false);
      return;
    }

    let active = true;
    async function loadSeasonMatches() {
      setLoading(true);
      setError("");
      const roundResult = await db
        .from("rounds")
        .select("id,season_id,round_number,name,status")
        .eq("season_id", seasonId)
        .order("round_number", { ascending: true });
      if (roundResult.error) throw new Error(`Não foi possível carregar as rodadas: ${roundResult.error.message}`);

      const loadedMatches: Match[] = [];
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data, error: matchesError } = await db
          .from("matches")
          .select(matchColumns)
          .eq("season_id", seasonId)
          .order("draw_order", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + pageSize - 1);
        if (matchesError) throw new Error(`Não foi possível carregar as partidas: ${matchesError.message}`);
        loadedMatches.push(...((data ?? []) as Match[]));
        if ((data ?? []).length < pageSize) break;
      }

      const loadedRounds = ((roundResult.data ?? []) as Round[]).filter((round) => loadedMatches.some((match) => match.round_id === round.id));
      const athleteIds = [...new Set(loadedMatches.flatMap((match) => [match.athlete_one_id, match.athlete_two_id].filter(Boolean)))];
      const { data: athleteRows, error: athletesError } = athleteIds.length
        ? await db.from("athletes").select("id,user_id").in("id", athleteIds)
        : { data: [], error: null };
      if (athletesError) throw new Error(`Não foi possível carregar os atletas: ${athletesError.message}`);
      const userIds = ((athleteRows ?? []) as Athlete[]).map((athlete) => athlete.user_id);
      const { data: profileRows, error: profilesError } = userIds.length
        ? await db.from("profiles").select("id,full_name").in("id", userIds)
        : { data: [], error: null };
      if (profilesError) throw new Error(`Não foi possível carregar os nomes dos atletas: ${profilesError.message}`);
      const profileById = Object.fromEntries(((profileRows ?? []) as Profile[]).map((profile) => [profile.id, profile.full_name || "Atleta"]));
      const athleteNames = Object.fromEntries(((athleteRows ?? []) as Athlete[]).map((athlete) => [athlete.id, profileById[athlete.user_id] || "Atleta"]));

      if (active) {
        setRounds(loadedRounds);
        setMatches(loadedMatches);
        setNames(athleteNames);
        setRoundId((current) => current && loadedRounds.some((round) => round.id === current)
          ? current
          : loadedRounds.find((round) => !endedRoundStatuses.includes(round.status))?.id ?? loadedRounds[loadedRounds.length - 1]?.id ?? "");
        setLoading(false);
      }
    }

    void loadSeasonMatches().catch((loadError) => {
      if (active) {
        setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar as partidas.");
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [authorized, db, seasonId]);

  const selectedRound = rounds.find((round) => round.id === roundId);
  const roundMatches = useMemo(
    () => matches.filter((match) => match.round_id === roundId),
    [matches, roundId],
  );
  const classes = [1, 2, 3, 4, 5, 6, 7]
    .map((number) => ({ number, matches: roundMatches.filter((match) => match.class_number === number) }))
    .filter((item) => item.matches.length);
  const selectedClass = classes.find((item) => item.number === classNumber) ?? classes[0];
  const shown = selectedClass?.matches ?? [];
  const pendingCount = shown.filter(isPending).length;

  return (
    <>
      <Navigation />
      <main className="page-container py-10">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Link href="/admin" className="text-sm font-medium text-green-700 hover:underline">← Voltar à administração</Link>
              <h1 className="mt-4 text-3xl font-bold text-green-900">Corrigir resultados</h1>
              <p className="mt-2 text-green-700">Escolha a rodada e a classe para lançar ou corrigir um resultado.</p>
            </div>
            {seasons.length > 0 && (
              <label className="text-sm text-green-700">
                Temporada
                <select value={seasonId} onChange={(event) => { setSeasonId(event.target.value); setRoundId(""); }} className="mt-2 block min-w-56 rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-green-900">
                  {seasons.map((season) => <option key={season.id} value={season.id}>{season.name} {season.year}</option>)}
                </select>
              </label>
            )}
          </div>

          {!authorized && loading ? (
            <p className="mt-8 text-green-700">Verificando acesso...</p>
          ) : error ? (
            <p className="mt-8 rounded-lg bg-red-50 p-4 text-red-800">{error}</p>
          ) : !seasons.length ? (
            <p className="mt-8 rounded-lg bg-green-50 p-4 text-green-700">Não há temporadas abertas para correção.</p>
          ) : loading ? (
            <p className="mt-8 text-green-700">Carregando partidas...</p>
          ) : !selectedRound || !selectedClass ? (
            <p className="mt-8 rounded-lg bg-green-50 p-4 text-green-700">Nenhuma partida encontrada nesta temporada.</p>
          ) : (
            <>
              <section className="mt-6 space-y-5 rounded-2xl border border-green-200 bg-green-50/70 p-4 sm:p-5">
                <div>
                  <h2 className="text-sm font-semibold text-green-900">1. Escolha a rodada</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {rounds.map((round) => (
                      <button key={round.id} type="button" aria-pressed={round.id === roundId} onClick={() => setRoundId(round.id)} className={pill(round.id === roundId)}>
                        Rodada {round.round_number}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="border-t border-green-200 pt-5">
                  <h2 className="text-sm font-semibold text-green-900">2. Escolha a classe</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {classes.map((item) => (
                      <button key={item.number} type="button" aria-pressed={item.number === selectedClass.number} onClick={() => setClassNumber(item.number)} className={pill(item.number === selectedClass.number)}>
                        {classLabel(item.number)}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="mt-8">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                  <h2 className="text-2xl font-bold text-green-900">Rodada {selectedRound.round_number} · {classLabel(selectedClass.number)}</h2>
                  <p className="text-sm text-green-700">
                    Rodada {endedRoundStatuses.includes(selectedRound.status) ? "encerrada" : "aberta"} · {shown.length} {shown.length === 1 ? "confronto" : "confrontos"} · {pendingCount} aguardando resultado
                  </p>
                </div>
                <div className="grid gap-3 lg:grid-cols-2">
                  {shown.map((match) => <MatchCard key={match.id} match={match} names={names} />)}
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}
