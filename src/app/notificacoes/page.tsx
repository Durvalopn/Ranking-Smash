"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { ClassMovesRow, NotificationRow } from "@/components/athlete/notifications";
import { AthletePage, Card, CardTitle, Notice, PageTitle, Pill, SelectField } from "@/components/athlete/ui";
import { classTitle, seasonTitle } from "@/lib/athlete-view";
import { feedsOf, loadRankingHistory, markSeen, unreadNotifications } from "@/lib/load-ranking-history";
import { currentFeed, feedIds, type FeedKind, type SeasonFeed } from "@/lib/ranking-history";

type Filter = "all" | "record" | "bagel" | "classes";

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "record", label: "Recordes" },
  { value: "bagel", label: "Pneus" },
  { value: "classes", label: "Classes" },
];
const emptyText: Record<Filter, string> = {
  all: "Nenhuma notificação por enquanto. Elas aparecem quando uma rodada abrir.",
  record: "Nenhum recorde nesta temporada. Eles aparecem a partir de 5 vitórias seguidas.",
  bagel: "Ninguém tomou pneu nesta temporada.",
  classes: "As subidas e descidas aparecem quando a temporada terminar.",
};

const shows = (filter: Filter, kind: FeedKind) => filter === "all" || filter === kind;

function Moves({ moves }: { moves: NonNullable<SeasonFeed["moves"]> }) {
  const { own } = moves;
  const Icon = own?.up ? ArrowUp : ArrowDown;
  return (
    <div className="space-y-4 lg:space-y-5">
      {own && (
        <section className="rounded-2xl bg-green-900 p-5 text-white">
          <p className="flex items-center gap-2 text-sm text-green-100"><Icon aria-hidden className="h-5 w-5 text-[#dcfc6b]" />Fim da temporada</p>
          <h2 className="mt-1 text-xl font-bold text-white">Você {own.up ? "subiu" : "desceu"} para a {classTitle(own.toClass)}</h2>
          {own.position && <p className="mt-1 text-sm text-green-100">{own.position}º lugar na {classTitle(own.classNumber)}.</p>}
        </section>
      )}
      <Card>
        <CardTitle>Quem mudou de classe</CardTitle>
        <p className="text-sm text-slate-600">Resultado final da temporada</p>
        <ul className="mt-1 divide-y divide-green-100">{moves.classes.map((item) => <ClassMovesRow key={item.classNumber} moves={item} />)}</ul>
      </Card>
    </div>
  );
}

export default function NotificacoesPage() {
  const [feeds, setFeeds] = useState<SeasonFeed[] | null>(null);
  const [unread, setUnread] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = () =>
      loadRankingHistory(5_000)
        .then((history) => {
          if (!active) return;
          const loaded = feedsOf(history);
          const fresh = unreadNotifications(history, loaded);
          setFeeds(loaded);
          setError("");
          // As novas continuam marcadas enquanto a tela estiver aberta.
          if (fresh.length) setUnread((current) => [...new Set([...current, ...fresh])]);
          markSeen(history, feedIds(currentFeed(loaded)));
        })
        .catch((cause) => {
          console.error("[notificações]", cause);
          if (active) setError("Não foi possível carregar as notificações.");
        });
    void load();
    const refresh = () => void load();
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);

  const available = (feeds ?? []).filter((feed) => feed.moves || feed.rounds.length);
  const feed = available.find((item) => item.season.id === selectedId) ?? currentFeed(available);
  const moves = feed && (filter === "all" || filter === "classes") ? feed.moves : null;
  const rounds = (feed?.rounds ?? []).map((entry) => ({ ...entry, items: entry.items.filter((item) => shows(filter, item.kind)) })).filter((entry) => entry.items.length);

  return (
    <AthletePage>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <PageTitle description={feed && available.length === 1 ? seasonTitle(feed.season) : undefined}>Notificações</PageTitle>
        {feed && available.length > 1 && (
          <SelectField label="Temporada" value={feed.season.id} onChange={setSelectedId}>
            {available.map((item) => <option key={item.season.id} value={item.season.id}>{seasonTitle(item.season)}</option>)}
          </SelectField>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!feeds ? !error && <Notice>Carregando notificações...</Notice> : (
        <>
          <div role="group" aria-label="Tipo de notificação" className="flex flex-wrap gap-2 max-sm:[&>button]:flex-auto max-sm:[&>button]:px-2.5">
            {filters.map((item) => <Pill key={item.value} active={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</Pill>)}
          </div>
          {!moves && !rounds.length ? <Notice>{emptyText[filter]}</Notice> : (
            <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
              {moves && <Moves moves={moves} />}
              {rounds.length > 0 && (
                <div className="space-y-4 lg:space-y-5">
                  {rounds.map(({ round, items }) => (
                    <Card key={round.id}>
                      <CardTitle>Rodada {round.round_number}</CardTitle>
                      <ul className="divide-y divide-green-100">{items.map((item) => <NotificationRow key={item.id} item={item} unread={unread.includes(item.id)} />)}</ul>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </AthletePage>
  );
}
