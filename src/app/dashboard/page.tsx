import { redirect } from "next/navigation";
import Link from "next/link";
import { CalendarClock, ClipboardPen } from "lucide-react";
import HomeHighlights from "@/components/athlete/HomeHighlights";
import StatusControl from "@/components/athlete/StatusControl";
import { AthletePage, Avatar, Card, CardTitle, GameRow, Notice, WhatsAppIcon, primaryButton, secondaryButton, type GameLine } from "@/components/athlete/ui";
import { classTitle, deadlineLabel, seasonTitle } from "@/lib/athlete-view";
import { canSubmitResult, loadCurrentMatch, loadOpponent, type CurrentAthlete, type CurrentMatch } from "@/lib/current-match";
import { isBye, isPending } from "@/lib/match-result";
import { getOpponentId } from "@/lib/opponent";
import { buildOfficialPositions, buildSeasonRows, isFinishedMatch, sortSeasonRows, type MovementPosition, type StandingsAssignment, type StandingsEvent, type StandingsMatch } from "@/lib/standings";
import { createClient } from "@/lib/supabase/server";
import { whatsappUrl } from "@/lib/whatsapp";

export const metadata = { title: "Início", description: "Acompanhe seus confrontos, resultados e classificação." };

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Posição do atleta na classe, com o mesmo cálculo da tela Classificação. */
async function loadStanding(supabase: ServerClient, seasonId: string, athleteId: string) {
  const { data: assignmentData, error: assignmentError } = await supabase.from("season_athlete_classes").select("season_id,athlete_id,class_number").eq("season_id", seasonId);
  const assignments = (assignmentData ?? []) as StandingsAssignment[];
  const own = assignments.find((item) => item.athlete_id === athleteId);
  if (assignmentError || !own) return null;
  const [matchQuery, eventQuery, athleteQuery, movementQuery] = await Promise.all([
    supabase
      .from("matches")
      .select("id,season_id,round_id,class_number,status,result_type,athlete_one_id,athlete_two_id,athlete_one_points,athlete_two_points,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,winner_athlete_id")
      .eq("season_id", seasonId)
      .eq("class_number", own.class_number),
    supabase.from("match_events").select("season_id,round_id,athlete_id,event_type,points").eq("season_id", seasonId).in("event_type", ["bye", "licensed"]),
    supabase.from("athletes").select("id,status"),
    supabase.from("season_class_movements").select("season_id,athlete_id,from_class,final_position").eq("season_id", seasonId),
  ]);
  const failure = matchQuery.error || eventQuery.error || athleteQuery.error || movementQuery.error;
  if (failure) {
    console.error("[dashboard] Não foi possível calcular a classificação.", failure);
    return null;
  }
  const statuses = Object.fromEntries(((athleteQuery.data ?? []) as { id: string; status: string }[]).map((item) => [item.id, item.status]));
  const rows = sortSeasonRows(
    buildSeasonRows(
      seasonId,
      assignments.filter((item) => item.class_number === own.class_number),
      (matchQuery.data ?? []) as StandingsMatch[],
      (eventQuery.data ?? []) as StandingsEvent[],
      {},
      statuses,
      buildOfficialPositions((movementQuery.data ?? []) as MovementPosition[]),
    ),
  );
  const index = rows.findIndex((row) => row.athleteId === athleteId);
  if (index < 0) return null;
  const started = rows.some((row) => row.matches > 0 || row.points > 0);
  return { classNumber: own.class_number, position: started ? index + 1 : null, points: rows[index].points, wins: rows[index].wins, losses: rows[index].losses };
}

async function loadNames(supabase: ServerClient, athleteIds: string[]) {
  if (!athleteIds.length) return {} as Record<string, string>;
  const { data: athleteData } = await supabase.from("athletes").select("id,user_id").in("id", athleteIds);
  const athletes = (athleteData ?? []) as { id: string; user_id: string }[];
  const { data: profileData } = await supabase.from("profiles").select("id,full_name").in("id", athletes.map((item) => item.user_id));
  const profiles = Object.fromEntries(((profileData ?? []) as { id: string; full_name: string | null }[]).map((item) => [item.id, item.full_name]));
  return Object.fromEntries(athletes.map((item) => [item.id, profiles[item.user_id] ?? "Atleta"])) as Record<string, string>;
}

function gameLine(match: CurrentMatch, athleteId: string, roundNumber: number, names: Record<string, string>): GameLine {
  const first = match.athlete_one_id === athleteId;
  const bye = isBye(match);
  const points = (first ? match.athlete_one_points : match.athlete_two_points) ?? 0;
  const mine = (first ? match.athlete_one_games : match.athlete_two_games) ?? 0;
  const other = (first ? match.athlete_two_games : match.athlete_one_games) ?? 0;
  return {
    id: match.id,
    opponent: bye ? "BYE" : names[getOpponentId(match, athleteId) ?? ""] ?? "Atleta",
    detail: `Rodada ${roundNumber} · +${bye ? points || 7 : points} pontos`,
    score: bye ? "Folga" : match.result_type === "double_walkover" ? "WO duplo" : match.result_type === "walkover" ? "WO" : `${mine} × ${other}`,
    outcome: bye || !match.winner_athlete_id ? "none" : match.winner_athlete_id === athleteId ? "win" : "loss",
  };
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard");

  const [profileQuery, athleteQuery] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("athletes").select("id,user_id,current_class,status").eq("user_id", user.id).maybeSingle(),
  ]);
  const profile = profileQuery.data as { full_name: string | null } | null;
  const athlete = athleteQuery.data as CurrentAthlete | null;
  const fullName = profile?.full_name?.trim() || user.email?.split("@")[0] || "Atleta Smash";
  const firstName = fullName.split(/\s+/)[0];

  if (!athlete) {
    return (
      <AthletePage>
        <h1 className="text-2xl font-bold text-green-950">Olá, {firstName}</h1>
        <Notice>Sua conta ainda não está ligada a um atleta do ranking. Fale com o administrador.</Notice>
      </AthletePage>
    );
  }

  const { season, round, match, matches, rounds } = await loadCurrentMatch(supabase, athlete.id);
  const roundNumbers = Object.fromEntries(rounds.map((item) => [item.id, item.round_number]));
  const recent = matches
    .filter((item) => item.id !== match?.id && isFinishedMatch(item.status) && roundNumbers[item.round_id])
    .sort((a, b) => roundNumbers[b.round_id] - roundNumbers[a.round_id])
    .slice(0, 3);
  const [standing, opponent, names] = await Promise.all([
    season ? loadStanding(supabase, season.id, athlete.id) : null,
    match ? loadOpponent(supabase, match, athlete.id) : null,
    loadNames(supabase, recent.map((item) => getOpponentId(item, athlete.id)).filter((id): id is string => Boolean(id))),
  ]);

  const classNumber = standing?.classNumber ?? athlete.current_class;
  const deadline = round?.status === "open" ? deadlineLabel(round.closes_at) : null;
  const whatsapp = whatsappUrl(opponent?.phone);
  const bye = Boolean(match && isBye(match));
  const pending = Boolean(match && isPending(match));
  const canSubmit = Boolean(match && round && canSubmitResult(match, round));
  const current = match && !pending && !bye && round ? gameLine(match, athlete.id, round.round_number, opponent ? { [getOpponentId(match, athlete.id) ?? ""]: opponent.name } : {}) : null;
  const numbers = [
    { value: standing?.position ? `${standing.position}º` : "–", label: "Posição" },
    { value: standing?.points ?? 0, label: "Pontos" },
    { value: `${standing?.wins ?? 0}-${standing?.losses ?? 0}`, label: "Vitórias e derrotas" },
  ];

  return (
    <AthletePage>
      <section className="rounded-2xl bg-green-900 p-5 text-white">
        <p className="text-sm text-green-100">
          {season ? seasonTitle(season) : "Nenhuma temporada ativa"}
          {classNumber ? ` · ${classTitle(classNumber)}` : ""}
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">Olá, {firstName}</h1>
        <dl className="mt-5 grid grid-cols-3 gap-2">
          {numbers.map((item, index) => (
            <div key={item.label} className="flex flex-col-reverse justify-end">
              <dt className="text-xs text-green-100">{item.label}</dt>
              <dd className={`text-3xl font-bold ${index === 0 ? "text-[#dcfc6b]" : ""}`}>{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <Card>
          <h2 className="text-lg font-bold text-green-950">{round ? `Seu jogo da rodada ${round.round_number}` : "Seu jogo"}</h2>
          {deadline && pending && !bye && (
            <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-amber-800">
              <CalendarClock aria-hidden className="h-4 w-4 shrink-0" />
              {deadline}
            </p>
          )}
          {!match ? (
            <p className="mt-3 text-sm text-slate-700">
              {athlete.status === "licensed"
                ? "Você está licenciado. Não participa do sorteio e recebe 3 pontos quando a rodada for encerrada."
                : "Você não tem jogo na rodada atual. Quando o sorteio sair, seu adversário aparece aqui."}
            </p>
          ) : bye ? (
            <p className="mt-3 text-sm text-slate-700">
              <strong className="text-green-950">Você folga nesta rodada (BYE).</strong> Os pontos do BYE entram sem mudar seu saldo de sets ou games. Não precisa lançar resultado.
            </p>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
                <div className="flex min-w-0 flex-col items-center gap-2">
                  <Avatar name={fullName} own />
                  <span className="text-sm font-bold">Você</span>
                </div>
                <span className={current ? "text-2xl font-bold" : "text-sm font-bold text-slate-600"}>{current ? current.score : "×"}</span>
                <div className="flex min-w-0 flex-col items-center gap-2">
                  <Avatar name={opponent?.name ?? "Adversário"} />
                  <span className="text-sm font-bold">{opponent?.name ?? "Adversário"}</span>
                </div>
              </div>
              {current && (
                <p className="mt-3 text-center text-sm font-semibold text-green-800">
                  {current.outcome === "win" ? "Você venceu. " : current.outcome === "loss" ? "Você perdeu. " : ""}Resultado registrado.
                </p>
              )}
              <div className="mt-5 flex flex-col gap-2">
                {canSubmit && (
                  <Link href="/resultados/registrar" className={current ? secondaryButton : primaryButton}>
                    <ClipboardPen aria-hidden className="h-5 w-5" />
                    {current ? "Corrigir resultado" : "Lançar resultado"}
                  </Link>
                )}
                {whatsapp && pending && (
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={secondaryButton}>
                    <WhatsAppIcon />
                    Combinar pelo WhatsApp
                  </a>
                )}
                {pending && !whatsapp && (
                  <p className="text-sm text-slate-700">
                    {opponent?.contactError ? "Não foi possível carregar o contato do adversário." : opponent?.phone ? `O telefone cadastrado (${opponent.phone}) não abre no WhatsApp.` : "O adversário não tem telefone cadastrado."}
                  </p>
                )}
                {pending && !canSubmit && <p className="text-sm text-slate-700">A rodada não está aberta para lançar resultado.</p>}
              </div>
            </>
          )}
        </Card>

        <div className="space-y-4 lg:space-y-5">
          <HomeHighlights />
          <Card>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Últimos jogos</CardTitle>
              <Link href="/desempenho" className="inline-flex min-h-11 items-center text-sm font-semibold text-green-700 hover:text-green-900">Ver todos</Link>
            </div>
            {recent.length ? (
              <ul>{recent.map((item) => <GameRow key={item.id} game={gameLine(item, athlete.id, roundNumbers[item.round_id], names)} />)}</ul>
            ) : (
              <p className="text-sm text-slate-600">Seus jogos anteriores nesta temporada aparecem aqui.</p>
            )}
          </Card>
          <Card><StatusControl initialStatus={athlete.status} /></Card>
        </div>
      </div>
    </AthletePage>
  );
}
