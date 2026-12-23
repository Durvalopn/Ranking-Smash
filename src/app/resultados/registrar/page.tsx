import { redirect } from "next/navigation";
import ResultForm from "@/components/athlete/ResultForm";
import { AthletePage, BackLink, Notice, PageTitle } from "@/components/athlete/ui";
import { classTitle } from "@/lib/athlete-view";
import { canSubmitResult, loadCurrentMatch, loadOpponent, type CurrentAthlete } from "@/lib/current-match";
import { isPending } from "@/lib/match-result";
import type { ResultType } from "@/lib/match-submission";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Lançar resultado" };
export const dynamic = "force-dynamic";

export default async function RegistrarResultadoPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/resultados/registrar");
  const { data: profile } = (await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle()) as { data: { full_name: string | null } | null };
  const { data } = await supabase.from("athletes").select("id,user_id,current_class,status").eq("user_id", user.id).maybeSingle();
  const athlete = data as CurrentAthlete | null;
  const { round, match } = athlete ? await loadCurrentMatch(supabase, athlete.id) : { round: null, match: null };

  if (!athlete || !round || !match || !canSubmitResult(match, round)) {
    return (
      <AthletePage narrow>
        <BackLink href="/dashboard" />
        <PageTitle>Lançar resultado</PageTitle>
        <Notice>{match && round?.status !== "open" ? "A rodada foi encerrada. O resultado não pode mais ser alterado." : "Você não tem jogo para lançar na rodada atual."}</Notice>
      </AthletePage>
    );
  }

  const opponent = await loadOpponent(supabase, match, athlete.id);
  const first = match.athlete_one_id === athlete.id;
  const type: ResultType = match.result_type === "walkover" || match.result_type === "double_walkover" ? match.result_type : "normal";
  return (
    <AthletePage narrow>
      <BackLink href="/dashboard" />
      <PageTitle description={`Rodada ${round.round_number} · ${classTitle(match.class_number)}`}>Lançar resultado</PageTitle>
      <ResultForm
        match={{ id: match.id, round_id: match.round_id, athlete_one_id: match.athlete_one_id, athlete_two_id: match.athlete_two_id }}
        athleteId={athlete.id}
        athleteName={profile?.full_name?.trim() || "Você"}
        opponentName={opponent?.name ?? "Adversário"}
        alreadySaved={!isPending(match)}
        initial={{
          type,
          myGames: (first ? match.athlete_one_games : match.athlete_two_games) ?? 0,
          opponentGames: (first ? match.athlete_two_games : match.athlete_one_games) ?? 0,
          myTiebreak: (first ? match.athlete_one_tiebreak : match.athlete_two_tiebreak) ?? 0,
          opponentTiebreak: (first ? match.athlete_two_tiebreak : match.athlete_one_tiebreak) ?? 0,
          walkoverWinner: type === "walkover" && match.winner_athlete_id ? (match.winner_athlete_id === athlete.id ? "me" : "opponent") : null,
        }}
      />
    </AthletePage>
  );
}
