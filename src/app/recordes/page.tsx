"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, CircleDot, Flame, Medal, Star, Swords, Target } from "lucide-react";
import { AthletePage, BackLink, Card, Notice, PageTitle } from "@/components/athlete/ui";
import { classTitle } from "@/lib/athlete-view";
import { loadRankingHistory } from "@/lib/load-ranking-history";
import { buildPersonalRecords, type PersonalRecords } from "@/lib/ranking-history";

function wins(count: number) {
  return `${count} ${count === 1 ? "vitória" : "vitórias"}`;
}

function StreakCard({ records }: { records: PersonalRecords }) {
  const best = records.bestStreak?.count ?? 0;
  const current = records.currentStreak;
  const missing = best - current + 1;
  return (
    <section className="rounded-2xl bg-green-900 p-5 text-white">
      <h2 className="flex items-center gap-2 text-sm font-normal text-green-100"><Flame aria-hidden className="h-5 w-5 text-[#dcfc6b]" />Maior sequência de vitórias</h2>
      <p className="mt-2 text-5xl font-bold text-[#dcfc6b]">{best}</p>
      <p className="mt-1 text-sm text-green-100">{records.bestStreak?.period ?? "Sua primeira vitória começa a sequência."}</p>
      {best > 0 && (
        <div className="mt-4 border-t border-white/20 pt-4">
          <p className="flex justify-between text-sm"><span>Sequência atual</span><strong>{wins(current)}</strong></p>
          <div aria-hidden className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-[#dcfc6b]" style={{ width: `${(current / best) * 100}%` }} /></div>
          <p className="mt-2 text-xs text-green-100">{current === best ? "Você está na sua melhor sequência." : `${missing === 1 ? "Falta" : "Faltam"} ${wins(missing)} para um novo recorde.`}</p>
        </div>
      )}
    </section>
  );
}

function recordRows(records: PersonalRecords) {
  const { biggestWin, bestSeason, bestPosition, highestClass, favoriteOpponent } = records;
  return [
    { icon: Target, title: "Maior vitória", detail: biggestWin ? `Contra ${biggestWin.opponent} · ${biggestWin.season}, rodada ${biggestWin.round}` : "Ainda sem vitórias em quadra", value: biggestWin?.score ?? "–" },
    { icon: CircleDot, title: "Pneus aplicados", detail: "Vitórias por 6 × 0", value: String(records.bagels) },
    { icon: Star, title: "Melhor temporada", detail: bestSeason?.season ?? "Ainda sem pontos", value: bestSeason ? `${bestSeason.points} pts` : "–" },
    { icon: Medal, title: "Melhor colocação final", detail: bestPosition ? `${bestPosition.season} · ${classTitle(bestPosition.classNumber)}` : "Aparece no fim da temporada", value: bestPosition ? `${bestPosition.position}º` : "–" },
    ...(highestClass ? [{ icon: ArrowUpRight, title: "Classe mais alta", detail: `Desde ${highestClass.season}`, value: `${highestClass.classNumber}ª` }] : []),
    { icon: Swords, title: "Adversário mais vencido", detail: favoriteOpponent?.name ?? "Ainda sem vitórias em quadra", value: favoriteOpponent ? `${favoriteOpponent.wins} ${favoriteOpponent.wins === 1 ? "vez" : "vezes"}` : "–" },
  ];
}

export default function RecordesPage() {
  const [records, setRecords] = useState<PersonalRecords | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = () =>
      loadRankingHistory(5_000)
        .then((history) => {
          if (!active) return;
          setError(history.athleteId ? "" : "Nenhum atleta foi encontrado para esta conta.");
          if (history.athleteId) setRecords(buildPersonalRecords(history, history.athleteId));
        })
        .catch((cause) => {
          console.error("[recordes]", cause);
          if (active) setError("Não foi possível carregar seus recordes.");
        });
    void load();
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, []);

  return (
    <AthletePage>
      <BackLink href="/dashboard">Início</BackLink>
      <PageTitle>Recordes pessoais</PageTitle>
      {error && <Notice tone="error">{error}</Notice>}
      {!records ? !error && <Notice>Carregando seus recordes...</Notice> : (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
            <StreakCard records={records} />
            <Card>
              <ul className="divide-y divide-green-100">
                {recordRows(records).map(({ icon: Icon, title, detail, value }) => (
                  <li key={title} className="flex items-center gap-3 py-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-green-100 text-green-900"><Icon aria-hidden className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-bold">{title}</p><p className="text-xs text-slate-600">{detail}</p></div>
                    <strong className="whitespace-nowrap text-lg">{value}</strong>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <p className="text-xs text-slate-600">Atualiza assim que o resultado é lançado. WO e folga não aumentam nem interrompem a sequência.</p>
        </>
      )}
    </AthletePage>
  );
}
