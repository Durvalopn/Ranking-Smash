"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CalendarClock, Trophy } from "lucide-react";
import clsx from "clsx";
import { AthletePage, Card, CardTitle, Notice, PageTitle } from "@/components/athlete/ui";
import { classTitle, deadlineLabel, seasonTitle } from "@/lib/athlete-view";
import { isBye, isPending } from "@/lib/match-result";
import { getOpponentId } from "@/lib/opponent";
import { createClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; year: number; status: string };
type Round = { id: string; season_id: string; round_number: number; status: string; closes_at: string | null };
type Athlete = { id: string; user_id: string };
type Match = { round_id: string; status: string; result_type: string | null; athlete_one_id: string; athlete_two_id: string | null; athlete_one_points: number | null; athlete_two_points: number | null; winner_athlete_id: string | null };
type Movement = { id: string; season_id: string; athlete_id: string; from_class: number; to_class: number; movement_status: string };
type Tone = "good" | "bad" | "attention";

const isPromotion = (movement: Movement) => movement.movement_status === "promoted" || movement.to_class < movement.from_class;
const isRelegation = (movement: Movement) => !isPromotion(movement) && (movement.movement_status === "relegated" || movement.to_class > movement.from_class);

function Item({ icon, title, children, tone }: { icon: ReactNode; title: string; children: ReactNode; tone: Tone }) {
  return (
    <li className="flex gap-3 py-3">
      <span className={clsx("grid h-10 w-10 shrink-0 place-items-center rounded-full", tone === "good" && "bg-green-100 text-green-900", tone === "bad" && "bg-red-100 text-red-900", tone === "attention" && "bg-amber-100 text-amber-900")}>{icon}</span>
      <div className="min-w-0"><p className="text-sm font-bold text-green-950">{title}</p><p className="mt-0.5 text-sm text-slate-600">{children}</p></div>
    </li>
  );
}

function MovementItem({ movement, name, own }: { movement: Movement; name: string; own: boolean }) {
  const up = isPromotion(movement);
  return (
    <Item tone={up ? "good" : "bad"} icon={up ? <ArrowUp aria-hidden className="h-5 w-5" /> : <ArrowDown aria-hidden className="h-5 w-5" />} title={`${own ? "Você" : name} ${up ? "subiu" : "desceu"}`}>
      Da {classTitle(movement.from_class)} para a {classTitle(movement.to_class)}.
    </Item>
  );
}

export default function NotificacoesPage() {
  const supabase = createClient();
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [movements, setMovements] = useState<Movement[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      const [seasonQuery, roundQuery, athleteQuery, profileQuery, movementQuery] = await Promise.all([
        supabase.from("seasons").select("id,name,year,status").order("year", { ascending: false }).order("created_at", { ascending: false }),
        supabase.from("rounds").select("id,season_id,round_number,status,closes_at").order("round_number", { ascending: false }),
        supabase.from("athletes").select("id,user_id"),
        supabase.from("profiles").select("id,full_name"),
        supabase.from("season_class_movements").select("id,season_id,athlete_id,from_class,to_class,movement_status").order("from_class").order("final_position", { ascending: true, nullsFirst: false }),
      ]);
      const athletes = (athleteQuery.data ?? []) as Athlete[];
      const own = athletes.find((athlete) => athlete.user_id === user?.id)?.id ?? null;
      const matchQuery = own
        ? await supabase
            .from("matches")
            .select("round_id,status,result_type,athlete_one_id,athlete_two_id,athlete_one_points,athlete_two_points,winner_athlete_id")
            .or(`athlete_one_id.eq.${own},athlete_two_id.eq.${own}`)
        : { data: [], error: null };
      if (!mounted) return;
      const failure = seasonQuery.error || roundQuery.error || athleteQuery.error || profileQuery.error || movementQuery.error || matchQuery.error;
      if (failure) {
        console.error("[avisos]", failure);
        setError("Não foi possível carregar os avisos.");
        setLoading(false);
        return;
      }
      const profiles = Object.fromEntries(((profileQuery.data ?? []) as { id: string; full_name: string | null }[]).map((profile) => [profile.id, profile.full_name]));
      setSeasons((seasonQuery.data ?? []) as Season[]);
      setRounds((roundQuery.data ?? []) as Round[]);
      setNames(Object.fromEntries(athletes.map((athlete) => [athlete.id, profiles[athlete.user_id] ?? "Atleta"])));
      setMovements((movementQuery.data ?? []) as Movement[]);
      setMatches((matchQuery.data ?? []) as Match[]);
      setAthleteId(own);
      setLoading(false);
    }
    void load();
    return () => { mounted = false; };
  }, [supabase]);

  const currentSeason = seasons.find((season) => season.status === "open") ?? seasons[0];
  const seasonRounds = currentSeason ? rounds.filter((round) => round.season_id === currentSeason.id) : [];
  const notices = [...seasonRounds.filter((round) => round.status === "open"), ...seasonRounds.filter((round) => round.status === "closed").slice(0, 6)];
  const changes = useMemo(
    () => seasons
      .filter((season) => season.status === "finished")
      .map((season) => ({
        season,
        items: movements
          .filter((movement) => movement.season_id === season.id && (isPromotion(movement) || isRelegation(movement)))
          .sort((a, b) => Number(b.athlete_id === athleteId) - Number(a.athlete_id === athleteId)),
      })),
    [seasons, movements, athleteId],
  );

  function roundText(round: Round) {
    const match = matches.find((item) => item.round_id === round.id);
    const deadline = deadlineLabel(round.closes_at);
    if (!match || !athleteId) return round.status === "open" ? "Você não tem jogo nesta rodada." : "A classificação foi atualizada. Você não teve jogo nesta rodada.";
    if (isBye(match)) return "Você folgou nesta rodada (BYE).";
    const opponent = names[getOpponentId(match, athleteId) ?? ""] ?? "seu adversário";
    if (isPending(match)) return round.status === "open" ? `Você enfrenta ${opponent}.${deadline ? ` ${deadline}.` : ""}` : `Seu jogo contra ${opponent} ficou sem resultado.`;
    if (!match.winner_athlete_id) return `Seu jogo contra ${opponent} terminou em WO duplo.`;
    const points = (match.athlete_one_id === athleteId ? match.athlete_one_points : match.athlete_two_points) ?? 0;
    return match.winner_athlete_id === athleteId ? `Você venceu ${opponent} e somou ${points} pontos.` : `Você perdeu para ${opponent} e somou ${points} pontos.`;
  }

  return (
    <AthletePage>
      <PageTitle>Avisos</PageTitle>
      {loading ? <Notice>Carregando avisos...</Notice> : error ? <Notice tone="error">{error}</Notice> : (
        <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
          <Card>
            <CardTitle>Para você</CardTitle>
            {currentSeason && <p className="text-sm text-slate-600">{seasonTitle(currentSeason)}</p>}
            {notices.length ? (
              <ul className="mt-1 divide-y divide-green-100">
                {notices.map((round) => (
                  <Item key={round.id} tone={round.status === "open" ? "attention" : "good"} icon={round.status === "open" ? <CalendarClock aria-hidden className="h-5 w-5" /> : <Trophy aria-hidden className="h-5 w-5" />} title={`Rodada ${round.round_number} ${round.status === "open" ? "aberta" : "encerrada"}`}>
                    {roundText(round)}
                  </Item>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-slate-600">Nenhum aviso por enquanto. Eles aparecem quando uma rodada abrir ou encerrar.</p>}
          </Card>

          <Card>
            <CardTitle>Trocas de classe</CardTitle>
            {!changes.length && <p className="mt-3 text-sm text-slate-600">As subidas e descidas aparecem quando uma temporada terminar.</p>}
            {changes.map(({ season, items }, index) => (
              <details key={season.id} open={index === 0} className="border-t border-green-100 first-of-type:border-t-0">
                <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-green-900">{seasonTitle(season)}</summary>
                {items.length ? (
                  <ul className="divide-y divide-green-100">
                    {items.map((movement) => <MovementItem key={movement.id} movement={movement} name={names[movement.athlete_id] ?? "Atleta"} own={movement.athlete_id === athleteId} />)}
                  </ul>
                ) : <p className="pb-3 text-sm text-slate-600">Ninguém trocou de classe nesta temporada.</p>}
              </details>
            ))}
          </Card>
        </div>
      )}
    </AthletePage>
  );
}
