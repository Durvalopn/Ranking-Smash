"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QuickMatchResult from "@/components/QuickMatchResult";

type Match = {
  id: string;
  athlete_one_id: string;
  athlete_two_id: string | null;
  athlete_one_name?: string;
  athlete_two_name?: string | null;
  athlete_one_phone?: string | null;
  athlete_two_phone?: string | null;
};

type Props = {
  athleteId?: string;
  athleteName: string;
  athleteClass: number;
  athleteStatus: string;
  seasonName?: string;
  currentRound?: number;
  totalRounds?: number;
  roundDeadline?: string | null;
  matches: Match[];
};

export default function AthleteDashboard({
  athleteId,
  athleteName,
  athleteClass,
  athleteStatus,
  seasonName = "Nenhuma temporada ativa",
  currentRound = 0,
  totalRounds = 0,
  roundDeadline = null,
  matches,
}: Props) {
  const [status, setStatus] = useState(athleteStatus);
  const [canChoosePending, setCanChoosePending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/athlete/status")
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        if (active && typeof result?.canChoosePending === "boolean") {
          setCanChoosePending(result.canChoosePending);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const deadline = roundDeadline
    ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(new Date(roundDeadline))
    : null;

  async function changeStatus(next: "active" | "licensed" | "pendente") {
    if (next === status || saving) return;
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/athlete/status", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        throw new Error(result?.error ?? "Não foi possível atualizar o status.");
      }

      setStatus(next);
      setMessage(
        next === "licensed"
          ? "Você está licenciado."
          : next === "pendente"
            ? "Você está pendente e não participará dos sorteios."
            : "Você está ativo e poderá participar do próximo sorteio.",
      );
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Não foi possível atualizar o status.");
    } finally {
      setSaving(false);
    }
  }

  const match = matches[0];
  const userIsFirst = Boolean(match && (!athleteId || match.athlete_one_id === athleteId));
  const isBye = Boolean(match && !match.athlete_two_id);
  const isLicensedWithoutMatch = !match && status === "licensed";
  const opponent = match?.athlete_two_id
    ? userIsFirst
      ? match.athlete_two_name ?? "Adversário"
      : match.athlete_one_name ?? "Adversário"
    : "BYE";
  const opponentPhone = match?.athlete_two_id
    ? userIsFirst
      ? match.athlete_two_phone
      : match.athlete_one_phone
    : null;

  // Debug: render raw match data
  const debugMatch = match ? {
    id: match.id,
    athleteId: athleteId,
    userIsFirst: userIsFirst,
    athlete_one_id: match.athlete_one_id,
    athlete_one_name: match.athlete_one_name,
    athlete_one_phone: match.athlete_one_phone,
    athlete_two_id: match.athlete_two_id,
    athlete_two_name: match.athlete_two_name,
    athlete_two_phone: match.athlete_two_phone,
    calculated_opponent: opponent,
    calculated_opponentPhone: opponentPhone,
    server_debug: (match as any)._debug,
  } : {
    hasMatches: Boolean(matches && matches.length > 0),
    matchesLength: matches?.length ?? 0,
    athleteId: athleteId,
    message: "Nenhum match encontrado"
  };

  return (
    <main className="page-container py-10">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-400">Painel do atleta</p>
            <h1 className="mt-3 text-4xl font-bold text-white">Olá, {athleteName}</h1>
            <p className="mt-2 text-slate-400">Acompanhe seus jogos, resultados e classificação.</p>
          </div>
          <Link href="/perfil" className="rounded-lg border border-slate-700 px-5 py-3 font-semibold text-white">
            Meu perfil
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Temporada atual</p>
            <p className="mt-3 font-semibold text-white">{seasonName}</p>
          </div>
          <div className="rounded-2xl bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Classe</p>
            <p className="mt-3 text-2xl font-bold text-emerald-400">
              {athleteClass === 7 ? "Feminino" : `${athleteClass}ª classe`}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Rodada</p>
            <p className="mt-3 text-2xl font-bold text-white">{currentRound} de {totalRounds}</p>
            {deadline && (
              <p className="mt-2 text-sm text-slate-400">
                Data limite: <strong className="text-amber-300">{deadline}</strong>
              </p>
            )}
          </div>
          <div className="rounded-2xl bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Status</p>
            <select
              value={status}
              onChange={(event) => void changeStatus(event.target.value as "active" | "licensed" | "pendente")}
              disabled={saving}
              className="mt-3 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-semibold text-white"
            >
              <option value="active">Ativo</option>
              <option value="licensed">Licenciado</option>
              <option value="pendente" disabled={!canChoosePending}>Pendente</option>
            </select>
            <p className="mt-2 text-xs text-slate-500">
              {status === "licensed"
                ? "Recebe 3 pontos por rodada encerrada."
                : status === "pendente"
                  ? "Permanece na classe e fica fora dos sorteios e da classificação."
                  : "Participa dos sorteios e da classificação."}
            </p>
          </div>
        </div>

        {message && <div className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</div>}
        {error && <div className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}

        {/* DEBUG: Show raw match data - ALWAYS VISIBLE */}
        <div className="mt-4 rounded-lg bg-yellow-900/40 p-4 text-xs text-yellow-200 font-mono border border-yellow-700">
          <p className="font-bold text-yellow-300 mb-2">🔍 DEBUG DADOS DO MATCH:</p>
          <pre className="whitespace-pre-wrap break-words text-yellow-100">{JSON.stringify(debugMatch, null, 2)}</pre>
          <p className="mt-2 text-yellow-400 font-semibold">opponent renderizado: "{opponent}"</p>
          <p className="text-yellow-400 font-semibold">opponentPhone renderizado: {opponentPhone || "null"}</p>
          <div className="mt-3 border-t border-yellow-700 pt-2">
            <p className="text-yellow-300 font-bold">📱 TESTE WHATSAPP:</p>
            {opponentPhone && (
              <a
                href={`https://wa.me/${opponentPhone.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-yellow-200 underline"
              >
                Clique aqui para testar WhatsApp: wa.me/{opponentPhone.replace(/\D/g, '')}
              </a>
            )}
            {!opponentPhone && (
              <p className="text-yellow-500">❌ Sem telefone disponível</p>
            )}
          </div>
        </div>

        <section className="mt-8 rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
                Rodada {currentRound}
              </p>
              <h2 className="mt-1 text-2xl font-bold text-white">Seu confronto</h2>
            </div>
            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-sm text-emerald-300">
              {match ? "1 jogo" : "Nenhum jogo"}
            </span>
          </div>

          {match ? (
            isBye ? (
              <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <p className="font-semibold text-emerald-300">BYE nesta rodada</p>
                <p className="mt-1 text-sm text-slate-300">
                  Você foi escolhido para folgar nesta rodada. Os pontos previstos para o BYE serão contabilizados
                  sem alterar seu saldo de sets ou games. Não precisa lançar resultado.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-sm text-slate-400">
                  <span className="font-semibold text-white">Adversário:</span> {opponent}
                </p>
                {opponentPhone && (
                  <div className="flex items-center gap-2">
                    <a
                      href={`https://wa.me/${opponentPhone.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-green-600 hover:bg-green-700 px-4 py-2 font-semibold text-white transition"
                      title={`Contatar ${opponent} no WhatsApp`}
                    >
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.272-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.67-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421-7.403h-.004a9.87 9.87 0 00-9.746 9.798c0 2.734.744 5.413 2.176 7.732L2.07 23.994l8.351-2.187c2.267 1.237 4.834 1.891 7.422 1.891 5.582 0 10.324-4.629 10.324-10.296 0-2.757-.704-5.367-2.04-7.646a9.847 9.847 0 00-9.258-5.159z" />
                      </svg>
                      WhatsApp: {opponentPhone}
                    </a>
                  </div>
                )}
              </div>
            )
          ) : isLicensedWithoutMatch ? (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <p className="font-semibold text-amber-200">Você está licenciado nesta rodada</p>
              <p className="mt-1 text-sm text-slate-300">
                Você não participa do sorteio e receberá 3 pontos quando a rodada for encerrada.
              </p>
            </div>
          ) : (
            <p className="mt-4 text-slate-400">Nenhum confronto disponível na rodada atual.</p>
          )}
        </section>

        {!isBye && !isLicensedWithoutMatch && (
          <section className="mt-8">
            <QuickMatchResult />
          </section>
        )}

      </div>
    </main>
  );
}
