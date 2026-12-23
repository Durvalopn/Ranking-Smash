"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChartNoAxesColumn, CircleUserRound, House, ShieldCheck, Swords, Trophy, Users } from "lucide-react";
import clsx from "clsx";
import { createClient } from "@/lib/supabase/client";
import { initials } from "@/lib/athlete-view";
import { loadRankingHistory, SEEN_EVENT, unreadNotifications } from "@/lib/load-ranking-history";

const ADMIN_EMAIL = "eng.durvalneto@gmail.com";
const links = [
  { href: "/dashboard", label: "Início", icon: House, also: ["/resultados", "/recordes"] },
  { href: "/partidas", label: "Partidas", icon: Swords, also: [] },
  { href: "/classificacao", label: "Classificação", icon: Trophy, also: [] },
  { href: "/desempenho", label: "Desempenho", icon: ChartNoAxesColumn, also: [] },
];
const profileLink = { href: "/perfil", label: "Perfil", icon: CircleUserRound, also: ["/editar-perfil", "/temporadas"] };
const adminLinks = [
  { href: "/admin/jogadores", label: "Jogadores", icon: Users },
  { href: "/admin", label: "Administração", icon: ShieldCheck },
];
const autoReloadRoutes = ["/partidas", "/classificacao", "/desempenho", "/notificacoes"];
type RoundSnapshot = { id: string; season_id: string; round_number: number; status: string; updated_at: string | null };

export default function Navigation() {
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);
  const [name, setName] = useState("");
  const [unread, setUnread] = useState(0);
  const supabase = createClient();

  useEffect(() => {
    let active = true;
    const loadUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !active) return;
      setIsAdmin(user.email?.trim().toLowerCase() === ADMIN_EMAIL || user.app_metadata?.role === "admin");
      setName(typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "");
    };
    void loadUser();
    const subscription = supabase.auth.onAuthStateChange(() => { void loadUser(); });
    return () => { active = false; subscription.data.subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (!autoReloadRoutes.includes(pathname)) return;
    let active = true;
    let previousSignature = "";
    const check = async () => {
      const query = await supabase.from("rounds").select("id,season_id,round_number,status,updated_at").order("id");
      if (!active || query.error) return;
      const rows = (query.data ?? []) as RoundSnapshot[];
      const signature = rows.map((round) => `${round.id}:${round.season_id}:${round.round_number}:${round.status}:${round.updated_at ?? ""}`).join("|");
      if (previousSignature && signature !== previousSignature) window.location.reload();
      previousSignature = signature;
    };
    void check();
    const timer = window.setInterval(() => { void check(); }, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [pathname, supabase]);

  useEffect(() => {
    let active = true;
    const count = () =>
      loadRankingHistory()
        .then((history) => { if (active) setUnread(unreadNotifications(history).length); })
        .catch((error) => console.error("[menu] Não foi possível contar as notificações.", error));
    const refresh = () => void count();
    refresh();
    window.addEventListener(SEEN_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener(SEEN_EVENT, refresh); window.removeEventListener("focus", refresh); };
  }, [pathname]);

  const inside = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const isActive = (link: { href: string; also: string[] }) => inside(link.href) || link.also.some(inside);
  const isAdminActive = (href: string) => (href === "/admin" ? inside("/admin") && !inside("/admin/jogadores") : inside(href));
  const desktopLink = (active: boolean) =>
    clsx("flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition xl:px-4", active ? "bg-green-700 text-white" : "text-green-900 hover:bg-green-100");
  const iconLink = (active: boolean) =>
    clsx("grid h-11 w-11 place-items-center rounded-full transition", active ? "bg-green-700 text-white" : "text-green-900 hover:bg-green-100");

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-green-100 bg-white text-green-950">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-16 lg:px-8">
          <Link href="/dashboard" className="whitespace-nowrap text-lg font-bold">Ranking <span className="text-green-700">Smash</span></Link>
          <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
            {links.map((link) => {
              const Icon = link.icon;
              return (
                <Link key={link.href} href={link.href} aria-current={isActive(link) ? "page" : undefined} className={desktopLink(isActive(link))}>
                  <Icon aria-hidden className="hidden h-4 w-4 xl:block" />{link.label}
                </Link>
              );
            })}
            {isAdmin && adminLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link key={link.href} href={link.href} aria-current={isAdminActive(link.href) ? "page" : undefined} className={desktopLink(isAdminActive(link.href))}>
                  <Icon aria-hidden className="hidden h-4 w-4 xl:block" />{link.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-1">
            {isAdmin && (
              <Link href="/admin" aria-label="Administração" title="Administração" className={clsx(iconLink(inside("/admin")), "lg:hidden")}>
                <ShieldCheck aria-hidden className="h-6 w-6" />
              </Link>
            )}
            <Link href="/notificacoes" aria-label={unread ? `Notificações, ${unread} ${unread === 1 ? "nova" : "novas"}` : "Notificações"} title="Notificações" className={clsx("relative", iconLink(inside("/notificacoes")))}>
              <Bell aria-hidden className="h-6 w-6" />
              {unread > 0 && !inside("/notificacoes") && (
                <span aria-hidden className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white ring-2 ring-white">{unread > 9 ? "9+" : unread}</span>
              )}
            </Link>
            <Link href="/perfil" aria-label="Perfil" title="Perfil" className="hidden h-11 w-11 place-items-center rounded-full bg-green-700 text-sm font-bold text-white hover:bg-green-800 lg:grid">
              {name ? initials(name) : <CircleUserRound aria-hidden className="h-6 w-6" />}
            </Link>
          </div>
        </div>
      </header>

      <nav aria-label="Menu" className="app-bottom-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-green-200 bg-white px-1 pt-2 lg:hidden">
        {[...links, profileLink].map((link) => {
          const Icon = link.icon;
          const active = isActive(link);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={clsx("flex min-w-0 flex-col items-center gap-1 text-[10.5px] font-semibold tracking-tight max-[359px]:text-[9px]", active ? "text-green-800" : "text-slate-600")}
            >
              <span className={clsx("grid h-8 w-14 place-items-center rounded-full", active && "bg-green-700 text-white")}>
                <Icon aria-hidden className="h-5 w-5" />
              </span>
              {link.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
