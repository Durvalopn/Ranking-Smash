"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { whatsappUrl } from "@/lib/whatsapp";

type Match = {
  id: string;
  season_id: string;
  round_id: string;
  athlete_one_id: string;
  athlete_two_id: string | null;
  status: string;
  result_type: string | null;
  athlete_one_sets: number | null;
  athlete_two_sets: number | null;
  athlete_one_games: number | null;
  athlete_two_games: number | null;
  athlete_one_points: number | null;
  athlete_two_points: number | null;
  winner_athlete_id: string | null;
};

type Athlete = { id: string; user_id: string; current_class: number; status: string };
type Round = { id: string; round_number: number; status: string };
type Season = { id: string; name: string; year: number; status: string };
type Profile = { full_name: string | null };

const editableStatuses = ["scheduled", "pending", "awaiting_result", "contested", "result_submitted", "completed", "walkover"];
const savedStatuses = ["result_submitted", "completed", "walkover"];

export default function QuickMatchResult({
  dashboardMatchId,
  dashboardOpponent,
  dashboardPhone,
}: {
  dashboardMatchId?: string;
  dashboardOpponent: string;
  dashboardPhone: string | null;
}) {
  const db = createClient() as any;
  const [match, setMatch] = useState<Match | null>(null);
  const [athlete, setAthlete] = useState<Athlete | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [opponentName, setOpponentName] = useState("Adversário");
  const [opponentPhone, setOpponentPhone] = useState<string | null>(null);
  const [resultType, setResultType] = useState("normal");
  const [winner, setWinner] = useState("me");
  const [myGames, setMyGames] = useState("0");
  const [opponentGames, setOpponentGames] = useState("0");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadMatch() {
    setLoading(true);
    setError("");

    try {
      const { data: { user } } = await db.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      const { data: athleteData } = await db
        .from("athletes")
        .select("id,user_id,current_class,status")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!athleteData) {
        setLoading(false);
        return;
      }
      const currentAthlete = athleteData as unknown as Athlete;
      setAthlete(currentAthlete);

      const { data: seasons } = await db
        .from("seasons")
        .select("id,name,year,status")
        .in("status", ["active", "registration", "planned", "open", "closed"])
        .order("year", { ascending: false })
        .order("created_at", { ascending: false });

      if (!seasons?.length) {
        setLoading(false);
        return;
      }

      const season = (seasons.find((s: Season) => s.status === "open") ?? seasons[0]) as Season;

      const { data: roundsData } = await db
        .from("rounds")
        .select("id,round_number,status")
        .eq("season_id", season.id)
        .in("status", ["open", "closed"])
        .order("round_number", { ascending: false })
        .limit(1);

      if (!roundsData || !Array.isArray(roundsData) || roundsData.length === 0) {
        setLoading(false);
        return;
      }

      const r = (roundsData[0] as any) as Round;
      setRound(r);

      const { data: matchesData } = await db
        .from("matches")
        .select(
          "id,season_id,round_id,athlete_one_id,athlete_two_id,status,result_type,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,athlete_one_points,athlete_two_points,winner_athlete_id"
        )
        .eq("season_id", season.id)
        .eq("round_id", r.id)
        .in("status", editableStatuses)
        .or(`athlete_one_id.eq.${currentAthlete.id},athlete_two_id.eq.${currentAthlete.id}`)
        .order("created_at", { ascending: true })
        .limit(1);

      if (!matchesData?.length) {
        setLoading(false);
        return;
      }

      const m = (matchesData[0] as unknown) as Match;
      setMatch(m);

      setOpponentName("Adversário");
      setOpponentPhone(null);
      if (m.id === dashboardMatchId) {
        setOpponentName(dashboardOpponent);
        setOpponentPhone(dashboardPhone);
      } else if (m.athlete_two_id) {
        const opponentId = m.athlete_one_id === currentAthlete.id ? m.athlete_two_id : m.athlete_one_id;
        const { data: opponentAthlete, error: opponentError } = await db
          .from("athletes")
          .select("user_id")
          .eq("id", opponentId)
          .maybeSingle();

        if (opponentError) throw opponentError;
        const opponent = opponentAthlete as unknown as { user_id: string } | null;
        if (opponent?.user_id) {
          const { data: profile, error: profileError } = await db
            .from("profiles")
            .select("full_name")
            .eq("id", opponent.user_id)
            .maybeSingle();
          if (profileError) throw profileError;
          setOpponentName((profile as Profile | null)?.full_name?.trim() || "Adversário");
        }
      }

      setResultType(m.result_type ?? "normal");
      if (m.winner_athlete_id) {
        setWinner(m.winner_athlete_id === currentAthlete.id ? "me" : "opponent");
      }

      const first = m.athlete_one_id === currentAthlete.id;
      setMyGames(String(first ? m.athlete_one_games ?? 0 : m.athlete_two_games ?? 0));
      setOpponentGames(String(first ? m.athlete_two_games ?? 0 : m.athlete_one_games ?? 0));
    } catch (err) {
      console.error("Error loading match:", err);
      setError("Não foi possível carregar todos os dados do confronto.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMatch();
  }, []);

  async function saveResult() {
    if (!match || !athlete || !round || round.status !== "open") return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const first = match.athlete_one_id === athlete.id;
      const my = Math.max(0, Number(myGames) || 0);
      const opp = Math.max(0, Number(opponentGames) || 0);
      const doubleWalkover = resultType === "double_walkover";
      const walkover = resultType === "walkover";
      const myWin = winner === "me";

      const payload = {
        status: "completed",
        result_type: resultType,
        athlete_one_sets: doubleWalkover ? 0 : first ? (my > opp ? 1 : 0) : opp > my ? 1 : 0,
        athlete_two_sets: doubleWalkover ? 0 : first ? (opp > my ? 1 : 0) : my > opp ? 1 : 0,
        athlete_one_games: walkover || doubleWalkover ? 0 : first ? my : opp,
        athlete_two_games: walkover || doubleWalkover ? 0 : first ? opp : my,
        athlete_one_points: doubleWalkover
          ? 0
          : walkover
          ? first
            ? myWin
              ? 7
              : 0
            : myWin
            ? 0
            : 7
          : first
          ? myWin
            ? 7
            : 3
          : myWin
          ? 3
          : 7,
        athlete_two_points: doubleWalkover
          ? 0
          : walkover
          ? first
            ? myWin
              ? 0
              : 7
            : myWin
            ? 7
            : 0
          : first
          ? myWin
            ? 3
            : 7
          : myWin
          ? 7
          : 3,
        winner_athlete_id: doubleWalkover ? null : myWin ? athlete.id : match.athlete_one_id === athlete.id ? match.athlete_two_id : match.athlete_one_id,
        submitted_by: (await db.auth.getUser()).data.user?.id ?? null,
        submitted_at: new Date().toISOString(),
      };

      const { error: updateError } = await db.from("matches").update(payload).eq("id", match.id).eq("round_id", round.id);

      if (updateError) {
        setError(`Não foi possível salvar o resultado: ${updateError.message}`);
      } else {
        setMessage("Resultado salvo. Ele poderá ser alterado enquanto a rodada estiver aberta.");
        await loadMatch();
      }
    } catch (err) {
      setError("Erro ao salvar resultado");
      console.error("Save error:", err);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-green-200 bg-green-50 p-5">
        <p className="text-sm text-green-600">Carregando seu confronto...</p>
      </section>
    );
  }

  if (!match || !round) {
    return (
      <section className="rounded-2xl border border-green-200 bg-green-50 p-5">
        <h2 className="text-xl font-semibold text-green-900">Seu confronto</h2>
        <p className="mt-2 text-sm text-green-600">Nenhum confronto disponível na rodada atual.</p>
      </section>
    );
  }

  const isBye = !match.athlete_two_id && match.result_type === "double_walkover";
  if (isBye) {
    return (
      <section className="rounded-2xl border border-emerald-500/30 bg-green-50 p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Rodada {round.round_number}</p>
        <h2 className="mt-1 text-xl font-bold text-green-900">Seu confronto</h2>
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <p className="font-semibold text-emerald-300">BYE nesta rodada</p>
          <p className="mt-1 text-sm text-green-700">
            Você participa da rodada sem adversário, recebe 7 pontos e não altera o saldo de sets ou games. Não precisa lançar resultado.
          </p>
        </div>
      </section>
    );
  }

  const canEdit = round.status === "open" && editableStatuses.includes(match.status);
  const opponentWhatsappUrl = whatsappUrl(opponentPhone);
  const scoreEnabled = canEdit && resultType === "normal";
  const hasSaved =
    savedStatuses.includes(match.status) ||
    match.winner_athlete_id !== null ||
    match.result_type === "walkover" ||
    match.result_type === "double_walkover";

  return (
    <section className="rounded-2xl border border-emerald-500/30 bg-green-50 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Rodada {round.round_number}</p>
          <h2 className="mt-1 text-xl font-bold text-green-900">Seu confronto</h2>
          <div className="mt-2">
            <p className="text-sm text-green-700">
              Você <span className="text-green-9000">vs.</span> <span className="font-semibold text-green-900">{opponentName}</span>
            </p>
            {opponentWhatsappUrl && (
              <a
                href={opponentWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-2 rounded-lg bg-green-500/15 px-3 py-2 text-xs text-green-400 hover:bg-green-500/25 hover:text-green-300 transition"
                title={`Contatar ${opponentName} no WhatsApp`}
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.272-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.67-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421-7.403h-.004a9.87 9.87 0 00-9.746 9.798c0 2.734.744 5.413 2.176 7.732L2.07 23.994l8.351-2.187c2.267 1.237 4.834 1.891 7.422 1.891 5.582 0 10.324-4.629 10.324-10.296 0-2.757-.704-5.367-2.04-7.646a9.847 9.847 0 00-9.258-5.159z" />
                </svg>
                <span className="font-semibold">{opponentPhone}</span>
              </a>
            )}
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            hasSaved ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"
          }`}
        >
          {hasSaved ? "Resultado salvo" : "Aguardando resultado"}
        </span>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-green-600">Placar</p>
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <label className="text-xs text-green-600">
              Você
              <input
                aria-label="Meus jogos"
                type="number"
                min="0"
                value={myGames}
                disabled={!scoreEnabled}
                onChange={(e) => setMyGames(e.target.value)}
                className="mt-1 w-full rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-lg font-semibold text-green-900 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </label>
            <span className="pb-2 text-green-9000">x</span>
            <label className="text-xs text-green-600">
              {opponentName}
              <input
                aria-label="Jogos do adversário"
                type="number"
                min="0"
                value={opponentGames}
                disabled={!scoreEnabled}
                onChange={(e) => setOpponentGames(e.target.value)}
                className="mt-1 w-full rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-lg font-semibold text-green-900 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </label>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs text-green-600">
            Vencedor
            <select
              value={winner}
              disabled={!canEdit || resultType === "double_walkover"}
              onChange={(e) => setWinner(e.target.value)}
              className="mt-1 w-full rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-green-900"
            >
              <option value="me">Você</option>
              <option value="opponent">{opponentName}</option>
            </select>
          </label>
          <label className="text-xs text-green-600">
            Tipo
            <select
              value={resultType}
              disabled={!canEdit}
              onChange={(e) => {
                const n = e.target.value;
                setResultType(n);
                if (n !== "normal") {
                  setMyGames("0");
                  setOpponentGames("0");
                }
              }}
              className="mt-1 w-full rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-green-900"
            >
              <option value="normal">Normal</option>
              <option value="walkover">WO</option>
              <option value="double_walkover">WO duplo</option>
            </select>
          </label>
        </div>
      </div>

      {canEdit && (
        <button
          type="button"
          disabled={saving}
          onClick={saveResult}
          className="mt-5 rounded-lg bg-emerald-500 px-5 py-2.5 font-semibold text-green-900 disabled:opacity-50"
        >
          {saving ? "Salvando..." : hasSaved ? "Alterar resultado" : "Salvar resultado"}
        </button>
      )}

      {!canEdit && <p className="mt-4 text-sm text-green-600">A rodada foi encerrada. O resultado não pode mais ser alterado.</p>}

      {message && <p className="mt-3 text-sm text-emerald-300">{message}</p>}
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
    </section>
  );
}
