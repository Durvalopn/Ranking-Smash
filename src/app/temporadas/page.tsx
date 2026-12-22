"use client";

import { useEffect, useState } from "react";
import { AthletePage, BackLink, Badge, Card, CardTitle, Notice, PageTitle } from "@/components/athlete/ui";
import { seasonStatusLabel, seasonTitle } from "@/lib/athlete-view";
import { createClient } from "@/lib/supabase/client";

type Season = { id: string; name: string; year: number; status: string; rounds_count: number };

export default function TemporadasPage() {
  const supabase = createClient();
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error: queryError } = await supabase.from("seasons").select("id,name,year,status,rounds_count").neq("season_type", "finals").order("created_at", { ascending: true });
      if (!active) return;
      if (queryError) setError("Não foi possível carregar as temporadas.");
      setSeasons((data ?? []) as Season[]);
      setLoading(false);
    })();
    return () => { active = false; };
  }, [supabase]);

  return (
    <AthletePage narrow>
      <BackLink href="/perfil">Perfil</BackLink>
      <PageTitle>Temporadas</PageTitle>
      {loading ? <Notice>Carregando temporadas...</Notice> : error ? <Notice tone="error">{error}</Notice> : !seasons.length ? <Notice>Nenhuma temporada cadastrada.</Notice> : seasons.map((season) => {
        const label = seasonStatusLabel(season.status);
        return (
          <Card key={season.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>{seasonTitle(season)}</CardTitle>
                <p className="text-sm text-slate-600">{season.rounds_count} {season.rounds_count === 1 ? "rodada" : "rodadas"}</p>
              </div>
              <Badge tone={label === "Em andamento" ? "warning" : label === "Encerrada" ? "success" : "info"}>{label}</Badge>
            </div>
          </Card>
        );
      })}
    </AthletePage>
  );
}
