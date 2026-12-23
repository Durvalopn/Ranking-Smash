"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { NotificationRow } from "@/components/athlete/notifications";
import { Card, CardTitle } from "@/components/athlete/ui";
import { feedsOf, loadRankingHistory, unreadNotifications } from "@/lib/load-ranking-history";
import { buildPersonalRecords, currentFeed, type FeedItem, type PersonalRecords } from "@/lib/ranking-history";

type Highlights = { records: PersonalRecords | null; latest: FeedItem[]; unread: string[]; moves: string | null };

const linkClass = "inline-flex min-h-11 items-center text-sm font-semibold text-green-700 hover:text-green-900";

/** Recordes pessoais e últimas notificações do Início. */
export default function HomeHighlights() {
  const [data, setData] = useState<Highlights | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadRankingHistory(5_000)
      .then((history) => {
        if (!active) return;
        const feeds = feedsOf(history);
        const feed = currentFeed(feeds);
        const news = (feed?.rounds ?? []).flatMap((entry) => entry.items).filter((item) => item.kind === "record" || item.kind === "bagel");
        const own = feed?.moves?.own;
        setData({
          records: history.athleteId ? buildPersonalRecords(history, history.athleteId) : null,
          latest: news.slice(0, 2),
          unread: unreadNotifications(history, feeds),
          moves: !feed?.moves ? null : own ? `Você ${own.up ? "subiu" : "desceu"} de classe. Veja quem mais mudou.` : "A temporada terminou. Veja quem mudou de classe.",
        });
      })
      .catch((error) => {
        console.error("[início] Não foi possível carregar recordes e notificações.", error);
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, []);

  const status = failed ? "Não foi possível carregar agora." : "Carregando...";
  const records = data?.records;
  const numbers = records?.bestStreak
    ? [
        { value: records.bestStreak.count, label: records.bestStreak.count === 1 ? "vitória seguida" : "vitórias seguidas" },
        { value: records.biggestWin?.score ?? "–", label: "maior vitória" },
        { value: records.bestSeason?.points ?? 0, label: "pontos em uma temporada" },
      ]
    : null;

  return (
    <>
      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Recordes pessoais</CardTitle>
          <Link href="/recordes" className={linkClass}>Ver todos</Link>
        </div>
        {numbers ? (
          <dl className="mt-1 grid grid-cols-3 gap-2 text-center">
            {numbers.map((item) => (
              <div key={item.label} className="flex flex-col-reverse justify-end rounded-xl bg-green-50 px-1 py-3">
                <dt className="mt-1 text-xs text-slate-600">{item.label}</dt>
                <dd className="whitespace-nowrap text-2xl font-bold">{item.value}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="text-sm text-slate-600">{data ? "Seus recordes aparecem aqui depois da sua primeira vitória." : status}</p>}
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Notificações</CardTitle>
          <Link href="/notificacoes" className={linkClass}>Ver todas</Link>
        </div>
        {data?.moves && <p className="text-sm font-semibold text-green-950">{data.moves}</p>}
        {data?.latest.length ? (
          <ul className="divide-y divide-green-100">{data.latest.map((item) => <NotificationRow key={item.id} item={item} unread={data.unread.includes(item.id)} />)}</ul>
        ) : !data?.moves && <p className="text-sm text-slate-600">{data ? "Recordes e pneus da temporada aparecem aqui." : status}</p>}
      </Card>
    </>
  );
}
