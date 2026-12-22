"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AthletePage, Card, CardTitle, GameRow, Notice, PageTitle, SelectField, type GameLine } from "@/components/athlete/ui";
import { classTitle, seasonTitle } from "@/lib/athlete-view";
import { isBye } from "@/lib/match-result";
import { getOpponentId } from "@/lib/opponent";
import { addMatchToStat, emptyStat, FINISHED_MATCH_STATUSES, type AthleteStat } from "@/lib/standings";
import { createClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; year: number; status: string; season_type: string | null };
type Round = { id: string; season_id: string; round_number: number; status: string };
type SeasonClass = { season_id: string; class_number: number };
type Match = { id: string; season_id: string; round_id: string; class_number: number; status: string; result_type: string | null; athlete_one_id: string; athlete_two_id: string | null; athlete_one_sets: number | null; athlete_two_sets: number | null; athlete_one_games: number | null; athlete_two_games: number | null; athlete_one_points: number | null; athlete_two_points: number | null; winner_athlete_id: string | null };
type MatchEvent = { id: string; season_id: string; round_id: string; event_type: string; points: number };
type Loaded = { athleteId: string; seasons: Season[]; rounds: Round[]; classes: SeasonClass[]; matches: Match[]; events: MatchEvent[]; names: Record<string, string> };
type SeasonSummary = { season: Season; stat: AthleteStat; classNumbers: number[]; closedRounds: number; totalRounds: number; games: GameLine[] };

function points(value: number) {
  return `+${value} ${value === 1 ? "ponto" : "pontos"}`;
}

function matchLine(match: Match, round: Round, data: Loaded): GameLine {
  const first = match.athlete_one_id === data.athleteId;
  const bye = isBye(match);
  const own = (first ? match.athlete_one_points : match.athlete_two_points) ?? 0;
  const byeEvent = data.events.find((event) => event.event_type === "bye" && event.round_id === match.round_id);
  const mine = (first ? match.athlete_one_games : match.athlete_two_games) ?? 0;
  const other = (first ? match.athlete_two_games : match.athlete_one_games) ?? 0;
  const detail = `Rodada ${round.round_number} · ${points(bye ? byeEvent?.points ?? 7 : own)}${round.status === "closed" ? "" : " · rodada aberta"}`;
  return {
    id: match.id,
    opponent: bye ? "BYE" : data.names[getOpponentId(match, data.athleteId) ?? ""] ?? "Atleta",
    detail,
    score: bye ? "Folga" : match.result_type === "double_walkover" ? "WO duplo" : match.result_type === "walkover" ? "WO" : `${mine} × ${other}`,
    outcome: bye || !match.winner_athlete_id ? "none" : match.winner_athlete_id === data.athleteId ? "win" : "loss",
  };
}

/** Os números contam só rodadas encerradas; a lista mostra todos os resultados já lançados. */
function summarize(season: Season, data: Loaded): SeasonSummary {
  const rounds = new Map(data.rounds.filter((round) => round.season_id === season.id).map((round) => [round.id, round]));
  const isClosed = (roundId: string) => rounds.get(roundId)?.status === "closed";
  const stat = emptyStat();
  const matches = data.matches.filter((match) => match.season_id === season.id && rounds.has(match.round_id));
  const events = data.events.filter((event) => event.season_id === season.id && rounds.has(event.round_id));
  for (const match of matches) if (isClosed(match.round_id)) addMatchToStat(stat, match, data.athleteId);
  for (const event of events) if (isClosed(event.round_id)) stat.points += event.points;

  const byeRounds = new Set(matches.filter(isBye).map((match) => match.round_id));
  const lines = [
    ...matches.map((match) => ({ round: rounds.get(match.round_id)!, line: matchLine(match, rounds.get(match.round_id)!, data) })),
    ...events
      .filter((event) => event.event_type === "bye" && !byeRounds.has(event.round_id))
      .map((event) => {
        const round = rounds.get(event.round_id)!;
        return { round, line: { id: `bye-${event.id}`, opponent: "BYE", detail: `Rodada ${round.round_number} · ${points(event.points ?? 7)}`, score: "Folga", outcome: "none" } as GameLine };
      }),
  ].sort((a, b) => b.round.round_number - a.round.round_number);

  return {
    season,
    stat,
    classNumbers: [...new Set(data.classes.filter((item) => item.season_id === season.id).map((item) => item.class_number))],
    closedRounds: [...rounds.values()].filter((round) => round.status === "closed").length,
    totalRounds: rounds.size,
    games: lines.map((item) => item.line),
  };
}

function addStats(stats: AthleteStat[]) {
  const total = emptyStat();
  for (const stat of stats) for (const key of Object.keys(total) as (keyof AthleteStat)[]) total[key] += stat[key];
  return total;
}

function Summary({ stat }: { stat: AthleteStat }) {
  const rate = stat.matches ? Math.round((stat.wins / stat.matches) * 100) : 0;
  const numbers = [
    { value: stat.points, label: "Pontos" },
    { value: `${stat.setsWon}-${stat.setsLost}`, label: "Sets" },
    { value: `${stat.gamesWon}-${stat.gamesLost}`, label: "Games" },
    { value: stat.walkovers + stat.doubleWalkovers, label: "WO" },
  ];
  return (
    <Card>
      <div className="flex items-end justify-between gap-3">
        <p><span className="block text-4xl font-bold">{rate}%</span><span className="text-sm text-slate-600">de aproveitamento</span></p>
        <p className="text-right text-sm"><strong>{stat.wins}</strong> {stat.wins === 1 ? "vitória" : "vitórias"}<br /><strong>{stat.losses}</strong> {stat.losses === 1 ? "derrota" : "derrotas"}</p>
      </div>
      <div aria-hidden className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100">
        {stat.wins > 0 && <span className="bg-green-700" style={{ flex: stat.wins }} />}
        {stat.losses > 0 && <span className="bg-red-300" style={{ flex: stat.losses }} />}
      </div>
      <dl className="mt-4 grid grid-cols-4 gap-2 border-t border-green-100 pt-4 text-center">
        {numbers.map((item) => (
          <div key={item.label} className="flex flex-col-reverse">
            <dt className="text-xs text-slate-600">{item.label}</dt>
            <dd className="whitespace-nowrap text-lg font-bold">{item.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-slate-600">Os números entram quando a rodada é encerrada.</p>
    </Card>
  );
}

export default function DesempenhoPage() {
  const supabase = createClient();
  const [data, setData] = useState<Loaded | null>(null);
  const [selectedId, setSelectedId] = useState("all");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const fail = (message: string, cause?: unknown) => { if (cause) console.error("[desempenho]", cause); setError(message); };
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return fail("Não foi possível identificar o usuário.");
    const athleteQuery = await supabase.from("athletes").select("id").eq("user_id", user.id).maybeSingle();
    if (athleteQuery.error) return fail("Não foi possível carregar seu desempenho.", athleteQuery.error);
    const athleteId = (athleteQuery.data as { id: string } | null)?.id;
    if (!athleteId) return fail("Nenhum atleta foi encontrado para esta conta.");

    const [seasonQuery, roundQuery, classQuery, matchQuery, eventQuery] = await Promise.all([
      supabase.from("seasons").select("id,name,year,status,season_type").order("created_at", { ascending: false }),
      supabase.from("rounds").select("id,season_id,round_number,status"),
      supabase.from("season_athlete_classes").select("season_id,class_number").eq("athlete_id", athleteId),
      supabase
        .from("matches")
        .select("id,season_id,round_id,class_number,status,result_type,athlete_one_id,athlete_two_id,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,athlete_one_points,athlete_two_points,winner_athlete_id")
        .or(`athlete_one_id.eq.${athleteId},athlete_two_id.eq.${athleteId}`)
        .in("status", FINISHED_MATCH_STATUSES),
      supabase.from("match_events").select("id,season_id,round_id,event_type,points").eq("athlete_id", athleteId).in("event_type", ["bye", "licensed"]),
    ]);
    const failure = seasonQuery.error || roundQuery.error || classQuery.error || matchQuery.error || eventQuery.error;
    if (failure) return fail("Não foi possível carregar seu desempenho.", failure);

    const matches = (matchQuery.data ?? []) as Match[];
    const opponentIds = [...new Set(matches.map((match) => getOpponentId(match, athleteId)).filter((id): id is string => Boolean(id)))];
    let names: Record<string, string> = {};
    if (opponentIds.length) {
      const opponents = ((await supabase.from("athletes").select("id,user_id").in("id", opponentIds)).data ?? []) as { id: string; user_id: string }[];
      const profiles = ((await supabase.from("profiles").select("id,full_name").in("id", opponents.map((item) => item.user_id))).data ?? []) as { id: string; full_name: string | null }[];
      const byUser = Object.fromEntries(profiles.map((profile) => [profile.id, profile.full_name]));
      names = Object.fromEntries(opponents.map((item) => [item.id, byUser[item.user_id] ?? "Atleta"]));
    }
    setError("");
    setData({ athleteId, matches, names, seasons: (seasonQuery.data ?? []) as Season[], rounds: (roundQuery.data ?? []) as Round[], classes: (classQuery.data ?? []) as SeasonClass[], events: (eventQuery.data ?? []) as MatchEvent[] });
  }, [supabase]);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [load]);

  const summaries = useMemo(
    () => (data ? data.seasons.map((season) => summarize(season, data)).filter((item) => item.games.length || item.classNumbers.length || item.stat.points) : []),
    [data],
  );
  const visible = summaries.some((item) => item.season.id === selectedId) ? summaries.filter((item) => item.season.id === selectedId) : summaries;

  return (
    <AthletePage>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <PageTitle>Meu desempenho</PageTitle>
        {summaries.length > 0 && (
          <SelectField label="Temporada" value={selectedId} onChange={setSelectedId}>
            <option value="all">Todas as temporadas</option>
            {summaries.map((item) => <option key={item.season.id} value={item.season.id}>{seasonTitle(item.season)}</option>)}
          </SelectField>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!data ? !error && <Notice>Carregando seu desempenho...</Notice> : !summaries.length ? <Notice>Seus jogos e números aparecem aqui depois da sua primeira partida.</Notice> : (
        <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
          <Summary stat={addStats(visible.map((item) => item.stat))} />
          {visible.map((item) => (
            <Card key={item.season.id}>
              <CardTitle>{seasonTitle(item.season)}</CardTitle>
              <p className="mb-2 mt-0.5 text-xs text-slate-600">
                {item.classNumbers.length > 0 && `${item.classNumbers.map(classTitle).join(", ")} · `}
                {item.closedRounds} de {item.totalRounds} rodadas encerradas · {points(item.stat.points).slice(1)}
              </p>
              {item.games.length ? <ul>{item.games.map((game) => <GameRow key={game.id} game={game} />)}</ul> : <p className="text-sm text-slate-600">Nenhum resultado lançado nesta temporada.</p>}
            </Card>
          ))}
        </div>
      )}
    </AthletePage>
  );
}
