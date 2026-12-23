"use client";

import { deadlineLabel } from "@/lib/athlete-view";
import { buildFeed, currentFeed, unreadIds, type HistoryMovement, type HistoryRound, type HistorySeason, type RankingHistory, type SeasonFeed } from "@/lib/ranking-history";
import type { StandingsAssignment, StandingsEvent, StandingsMatch } from "@/lib/standings";
import { createClient } from "@/lib/supabase/client";

const PAGE_SIZE = 1000;
const MATCH_FIELDS =
  "id,season_id,round_id,class_number,status,result_type,athlete_one_id,athlete_two_id,athlete_one_points,athlete_two_points,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,winner_athlete_id";

type Page = { data: unknown[] | null; error: unknown };

/** O Supabase devolve no máximo 1.000 linhas por consulta. */
async function loadAll<T>(page: (from: number, to: number) => PromiseLike<Page>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PAGE_SIZE) return rows;
  }
}

async function fetchHistory(userId: string): Promise<RankingHistory> {
  const db = createClient();
  const [seasons, rounds, matches, events, assignments, movements, athletes, profiles] = await Promise.all([
    loadAll<HistorySeason>((from, to) => db.from("seasons").select("id,name,year,status,season_type,created_at").order("year", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to)),
    loadAll<HistoryRound>((from, to) => db.from("rounds").select("id,season_id,round_number,status,closes_at").order("id").range(from, to)),
    loadAll<StandingsMatch>((from, to) => db.from("matches").select(MATCH_FIELDS).order("id").range(from, to)),
    loadAll<StandingsEvent>((from, to) => db.from("match_events").select("season_id,round_id,athlete_id,event_type,points").in("event_type", ["bye", "licensed"]).order("id").range(from, to)),
    loadAll<StandingsAssignment>((from, to) => db.from("season_athlete_classes").select("season_id,athlete_id,class_number").order("season_id").order("athlete_id").order("class_number").range(from, to)),
    loadAll<HistoryMovement>((from, to) => db.from("season_class_movements").select("id,season_id,athlete_id,from_class,to_class,movement_status,final_position").order("id").range(from, to)),
    loadAll<{ id: string; user_id: string }>((from, to) => db.from("athletes").select("id,user_id").order("id").range(from, to)),
    loadAll<{ id: string; full_name: string | null }>((from, to) => db.from("profiles").select("id,full_name").order("id").range(from, to)),
  ]);
  const profileNames = new Map(profiles.map((profile) => [profile.id, profile.full_name]));
  return {
    athleteId: athletes.find((athlete) => athlete.user_id === userId)?.id ?? null,
    seasons,
    rounds,
    matches,
    events,
    assignments,
    movements,
    names: Object.fromEntries(athletes.map((athlete) => [athlete.id, profileNames.get(athlete.user_id) || "Atleta"])),
  };
}

let cache: { userId: string; loadedAt: number; history: Promise<RankingHistory> } | null = null;

/** O menu e as telas usam a mesma consulta quando ela tem menos de `maxAge` milissegundos. */
export async function loadRankingHistory(maxAge = 60_000): Promise<RankingHistory> {
  const { data: { user } } = await createClient().auth.getUser();
  if (!user) throw new Error("Não foi possível identificar o usuário.");
  if (!cache || cache.userId !== user.id || Date.now() - cache.loadedAt > maxAge) {
    const entry = { userId: user.id, loadedAt: Date.now(), history: fetchHistory(user.id) };
    cache = entry;
    entry.history.catch(() => { if (cache === entry) cache = null; });
  }
  return cache.history;
}

export function feedsOf(history: RankingHistory) {
  return buildFeed(history, (closesAt) => deadlineLabel(closesAt));
}

/* As notificações já vistas ficam guardadas neste aparelho, por atleta. */

const SEEN_LIMIT = 1000;
export const SEEN_EVENT = "notificacoes-vistas";
const seenKey = (history: RankingHistory) => `notificacoes-vistas:${history.athleteId ?? "sem-atleta"}`;

function readSeen(history: RankingHistory): string[] | null {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(seenKey(history)) ?? "null");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : null;
  } catch {
    return null;
  }
}

export function unreadNotifications(history: RankingHistory, feeds: SeasonFeed[] = feedsOf(history)) {
  return unreadIds(currentFeed(feeds), readSeen(history));
}

export function markSeen(history: RankingHistory, ids: string[]) {
  try {
    const seen = [...new Set([...(readSeen(history) ?? []), ...ids])].slice(-SEEN_LIMIT);
    window.localStorage.setItem(seenKey(history), JSON.stringify(seen));
  } catch {
    // Sem armazenamento no navegador, as notificações apenas continuam como novas.
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}
