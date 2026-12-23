import { ArrowDown, ArrowUp, CalendarClock, CircleDot, Flame, Trophy, type LucideIcon } from "lucide-react";
import clsx from "clsx";
import { classTitle } from "@/lib/athlete-view";
import type { ClassMoves, FeedItem, FeedKind } from "@/lib/ranking-history";

const looks: Record<FeedKind, { icon: LucideIcon; tone: string }> = {
  record: { icon: Flame, tone: "bg-green-900 text-[#dcfc6b]" },
  bagel: { icon: CircleDot, tone: "bg-red-100 text-red-900" },
  "round-open": { icon: CalendarClock, tone: "bg-amber-100 text-amber-900" },
  "round-closed": { icon: Trophy, tone: "bg-green-100 text-green-900" },
};

export function NotificationRow({ item, unread }: { item: FeedItem; unread: boolean }) {
  const { icon: Icon, tone } = looks[item.kind];
  return (
    <li className="flex gap-3 py-3">
      <span className={clsx("grid h-10 w-10 shrink-0 place-items-center rounded-full", tone)}><Icon aria-hidden className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-green-950">{item.title}</p>
        <p className="mt-0.5 text-sm text-slate-600">{item.text}</p>
      </div>
      {unread && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-red-600"><span className="sr-only">Nova</span></span>}
    </li>
  );
}

function Move({ up, to, names }: { up: boolean; to: number; names: string[] }) {
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <div className="mt-2 flex gap-3">
      <span className={clsx("grid h-8 w-8 shrink-0 place-items-center rounded-full", up ? "bg-green-100 text-green-900" : "bg-red-100 text-red-900")}><Icon aria-hidden className="h-4 w-4" /></span>
      <div className="min-w-0">
        <p className="text-xs text-slate-600">{up ? "Acesso" : "Rebaixamento"} para a {classTitle(to)}</p>
        <p className="text-sm font-semibold text-green-950">{names.join(", ")}</p>
      </div>
    </div>
  );
}

export function ClassMovesRow({ moves }: { moves: ClassMoves }) {
  return (
    <li className="py-3">
      <h3 className="text-sm font-bold text-green-950">{classTitle(moves.classNumber)}</h3>
      {moves.up.length > 0 && <Move up to={moves.upTo} names={moves.up} />}
      {moves.down.length > 0 && <Move up={false} to={moves.downTo} names={moves.down} />}
    </li>
  );
}
