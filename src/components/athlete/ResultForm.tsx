"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, Trophy } from "lucide-react";
import clsx from "clsx";
import { Avatar, Card, Notice, primaryButton, secondaryButton } from "@/components/athlete/ui";
import { buildResultFields, hasTiebreak, MAX_GAMES, resultPoints, resultProblem, resultWinner, type ResultInput, type ResultType, type Winner } from "@/lib/match-submission";
import { createClient } from "@/lib/supabase/client";

const types: { value: ResultType; label: string }[] = [
  { value: "normal", label: "Jogamos" },
  { value: "walkover", label: "WO" },
  { value: "double_walkover", label: "WO duplo" },
];
const MAX_TIEBREAK = 99;

const choice = (active: boolean) =>
  clsx("min-h-11 rounded-xl border px-2 text-sm font-semibold transition", active ? "border-green-700 bg-green-700 text-white" : "border-green-300 bg-white text-green-800 hover:border-green-500 hover:bg-green-50");

function ScoreStepper({ unit, name, label, own, value, max, onChange }: { unit: string; name?: string; label: string; own?: boolean; value: number; max: number; onChange: (value: number) => void }) {
  const set = (next: number) => onChange(Math.min(max, Math.max(0, next)));
  return (
    <div className="flex min-w-0 flex-col items-center">
      {name && <Avatar name={name} own={own} />}
      <p className="mt-2 text-center text-sm font-bold">{label}</p>
      <div className="mt-auto flex items-center gap-1 pt-3">
        <button type="button" aria-label={`Diminuir ${unit}: ${label}`} disabled={value === 0} onClick={() => set(value - 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-green-300 text-green-800 hover:bg-green-50 disabled:opacity-40">
          <Minus aria-hidden className="h-5 w-5" />
        </button>
        <input
          aria-label={`${unit[0].toUpperCase()}${unit.slice(1)}: ${label}`}
          inputMode="numeric"
          value={value}
          onFocus={(event) => event.target.select()}
          onChange={(event) => set(Number(event.target.value.replace(/\D/g, "").slice(-String(max).length)) || 0)}
          className="h-11 w-12 rounded-lg bg-transparent text-center text-4xl font-bold text-green-950"
        />
        <button type="button" aria-label={`Aumentar ${unit}: ${label}`} disabled={value === max} onClick={() => set(value + 1)} className="grid h-11 w-11 place-items-center rounded-xl bg-green-700 text-white hover:bg-green-800 disabled:opacity-40">
          <Plus aria-hidden className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

export default function ResultForm({
  match,
  athleteId,
  athleteName,
  opponentName,
  alreadySaved,
  initial,
}: {
  match: { id: string; round_id: string; athlete_one_id: string; athlete_two_id: string | null };
  athleteId: string;
  athleteName: string;
  opponentName: string;
  alreadySaved: boolean;
  initial: ResultInput;
}) {
  const router = useRouter();
  const [input, setInput] = useState<ResultInput>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const update = (change: Partial<ResultInput>) => {
    setInput((current) => ({ ...current, ...change }));
    setSaved(false);
    setError("");
  };
  const problem = resultProblem(input);
  const tiebreak = hasTiebreak(input.myGames, input.opponentGames);
  const winner = resultWinner(input);
  const points = problem ? null : resultPoints(input);
  const opponentFirstName = opponentName.split(/\s+/)[0];
  const headline =
    input.type === "double_walkover"
      ? "Ninguém venceu esta partida"
      : input.type === "walkover"
        ? winner === "me" ? "Você venceu por WO" : `${opponentName} venceu por WO`
        : winner === "me"
          ? `Você venceu por ${input.myGames} × ${input.opponentGames}${tiebreak ? ` (${input.myTiebreak}-${input.opponentTiebreak})` : ""}`
          : `${opponentName} venceu por ${input.opponentGames} × ${input.myGames}${tiebreak ? ` (${input.opponentTiebreak}-${input.myTiebreak})` : ""}`;

  async function save() {
    if (saving || problem) return;
    setSaving(true);
    setError("");
    try {
      const db = createClient() as any;
      const { data: { user } } = await db.auth.getUser();
      const { data: updated, error: updateError } = await db
        .from("matches")
        .update({ ...buildResultFields(match, athleteId, input), submitted_by: user?.id ?? null, submitted_at: new Date().toISOString() })
        .eq("id", match.id)
        .eq("round_id", match.round_id)
        .select("id");
      if (updateError) throw updateError;
      if (!updated?.length) throw new Error("O banco não alterou a partida.");
      setSaved(true);
      router.refresh();
    } catch (saveError) {
      console.error("[resultado] Não foi possível salvar.", saveError);
      setError("Não foi possível salvar o resultado. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card>
        <h2 className="text-sm font-semibold text-green-950">Como foi o jogo?</h2>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {types.map((type) => (
            <button key={type.value} type="button" aria-pressed={input.type === type.value} onClick={() => update({ type: type.value })} className={choice(input.type === type.value)}>
              {type.label}
            </button>
          ))}
        </div>
      </Card>

      {input.type === "normal" && (
        <Card>
          <h2 className="text-sm font-semibold text-green-950">Quantos games cada um fez?</h2>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <ScoreStepper unit="games" max={MAX_GAMES} name={athleteName} label="Você" own value={input.myGames} onChange={(myGames) => update({ myGames })} />
            <ScoreStepper unit="games" max={MAX_GAMES} name={opponentName} label={opponentName} value={input.opponentGames} onChange={(opponentGames) => update({ opponentGames })} />
          </div>
          {tiebreak && (
            <div className="mt-5 border-t border-green-100 pt-4">
              <h2 className="text-sm font-semibold text-green-950">Quanto foi o tiebreak?</h2>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <ScoreStepper unit="pontos do tiebreak" max={MAX_TIEBREAK} label="Você" value={input.myTiebreak} onChange={(myTiebreak) => update({ myTiebreak })} />
                <ScoreStepper unit="pontos do tiebreak" max={MAX_TIEBREAK} label={opponentName} value={input.opponentTiebreak} onChange={(opponentTiebreak) => update({ opponentTiebreak })} />
              </div>
            </div>
          )}
        </Card>
      )}

      {input.type === "walkover" && (
        <Card>
          <h2 className="text-sm font-semibold text-green-950">Quem venceu por WO?</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["me", "opponent"] as Winner[]).map((value) => (
              <button key={value} type="button" aria-pressed={input.walkoverWinner === value} onClick={() => update({ walkoverWinner: value })} className={choice(input.walkoverWinner === value)}>
                {value === "me" ? "Você" : opponentName}
              </button>
            ))}
          </div>
        </Card>
      )}

      <div aria-live="polite" className="space-y-4">
        {points ? (
          <section className="rounded-2xl bg-green-100 p-4 text-green-950">
            <p className="flex items-center gap-2 font-bold">
              <Trophy aria-hidden className="h-5 w-5 shrink-0" />
              {headline}
            </p>
            <p className="mt-1 text-sm">
              {input.type === "double_walkover" ? "Os dois ficam sem pontos nesta partida." : `Você recebe ${points.mine} pontos e ${opponentFirstName} recebe ${points.opponent}.`}
            </p>
          </section>
        ) : (
          <p className="text-sm text-slate-700">{problem}</p>
        )}
        {saved && <Notice tone="success"><strong>Resultado salvo.</strong> Ele pode ser corrigido enquanto a rodada estiver aberta.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
      </div>

      {saved ? (
        <Link href="/dashboard" className={secondaryButton}>Voltar ao Início</Link>
      ) : (
        <button type="button" disabled={saving || Boolean(problem)} onClick={() => void save()} className={primaryButton}>
          {saving ? "Salvando..." : alreadySaved ? "Salvar correção" : "Salvar resultado"}
        </button>
      )}
      {!saved && <p className="text-center text-xs text-slate-600">Dá para corrigir enquanto a rodada estiver aberta.</p>}
    </>
  );
}
