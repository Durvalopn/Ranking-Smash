import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft } from "lucide-react";
import clsx from "clsx";
import Navigation from "@/components/Navigation";
import { initials } from "@/lib/athlete-view";

export function AthletePage({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return (
    <>
      <Navigation />
      <div className="athlete-page text-green-950">
        <div className={clsx("mx-auto w-full space-y-4 px-4 py-5 sm:px-6 lg:space-y-5 lg:py-8", narrow ? "max-w-2xl" : "max-w-6xl")}>
          {children}
        </div>
      </div>
    </>
  );
}

export function PageTitle({ children, description }: { children: ReactNode; description?: ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-bold text-green-950 lg:text-3xl">{children}</h1>
      {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
    </div>
  );
}

export function BackLink({ href, children = "Voltar" }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="-my-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-green-700 hover:text-green-900">
      <ChevronLeft aria-hidden className="h-4 w-4" />
      {children}
    </Link>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={clsx("rounded-2xl border border-green-200 bg-white p-4 shadow-sm sm:p-5", className)}>{children}</section>;
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-base font-bold text-green-950">{children}</h2>;
}

export function Avatar({ name, own = false, size = "md" }: { name: string; own?: boolean; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={clsx(
        "grid shrink-0 place-items-center rounded-full font-bold",
        own ? "bg-green-700 text-white" : "bg-green-100 text-green-900",
        size === "sm" && "h-10 w-10 text-sm",
        size === "md" && "h-12 w-12 text-base",
        size === "lg" && "h-16 w-16 text-xl",
      )}
    >
      {initials(name)}
    </span>
  );
}

const buttonBase =
  "flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
export const primaryButton = clsx(buttonBase, "bg-green-700 text-white hover:bg-green-800");
export const secondaryButton = clsx(buttonBase, "border border-green-300 bg-white text-green-800 hover:border-green-500 hover:bg-green-50");

export function Pill({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "min-h-11 min-w-11 whitespace-nowrap rounded-xl border px-4 text-sm font-semibold transition",
        active ? "border-green-700 bg-green-700 text-white" : "border-green-300 bg-white text-green-800 hover:border-green-500 hover:bg-green-50",
      )}
    >
      {children}
    </button>
  );
}

export function SelectField({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <span className="relative block w-full lg:w-80">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full appearance-none truncate rounded-xl border border-green-300 bg-white pl-4 pr-11 text-sm font-semibold text-green-950 hover:border-green-500"
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-3 h-5 w-5 text-green-900" />
    </span>
  );
}

export function Notice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "error" | "success" | "warning" }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={clsx(
        "rounded-2xl border p-4 text-sm",
        tone === "neutral" && "border-green-200 bg-white text-slate-700",
        tone === "error" && "border-red-200 bg-red-50 text-red-900",
        tone === "success" && "border-green-300 bg-green-100 text-green-950",
        tone === "warning" && "border-amber-300 bg-amber-50 text-amber-950",
      )}
    >
      {children}
    </div>
  );
}

export function Badge({ children, tone }: { children: ReactNode; tone: "warning" | "success" | "info" }) {
  return (
    <span
      className={clsx(
        "inline-block rounded-full px-3 py-1 text-xs font-semibold",
        tone === "warning" && "bg-amber-100 text-amber-900",
        tone === "success" && "bg-green-100 text-green-900",
        tone === "info" && "bg-blue-100 text-blue-900",
      )}
    >
      {children}
    </span>
  );
}

export type GameLine = {
  id: string;
  opponent: string;
  detail: string;
  score: string;
  outcome: "win" | "loss" | "none";
};

export function GameRow({ game }: { game: GameLine }) {
  return (
    <li className="flex min-h-14 items-center gap-3 border-t border-green-100 py-2 first:border-t-0">
      <span
        className={clsx(
          "grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold",
          game.outcome === "win" && "bg-green-100 text-green-900",
          game.outcome === "loss" && "bg-red-100 text-red-900",
          game.outcome === "none" && "bg-slate-100 text-slate-700",
        )}
      >
        <span aria-hidden>{game.outcome === "win" ? "V" : game.outcome === "loss" ? "D" : "–"}</span>
        <span className="sr-only">{game.outcome === "win" ? "Vitória" : game.outcome === "loss" ? "Derrota" : "Sem vencedor"}</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-green-950">{game.opponent}</p>
        <p className="text-xs text-slate-600">{game.detail}</p>
      </div>
      <span className="whitespace-nowrap font-bold text-green-950">{game.score}</span>
    </li>
  );
}

export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className={clsx("shrink-0", className)}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}
