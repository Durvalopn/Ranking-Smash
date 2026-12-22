/** Regras de exibição compartilhadas pelas telas do atleta. */

const TIME_ZONE = "America/Sao_Paulo";

export const CLASS_NUMBERS = [1, 2, 3, 4, 5, 6, 7];

export function classTitle(classNumber: number) {
  return classNumber === 7 ? "Feminino" : `${classNumber}ª classe`;
}

/** Rótulo curto dos botões de classe: "3ª", "3ª · sua", "Feminino". */
export function classPill(classNumber: number, own = false) {
  return `${classNumber === 7 ? "Feminino" : `${classNumber}ª`}${own ? " · sua" : ""}`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((part) => part.charAt(0)).join("").toUpperCase() || "?";
}

export function seasonTitle(season: { name: string; year: number }) {
  return `${season.name} ${season.year}`;
}

function calendarDay(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return Date.parse(`${parts}T00:00:00Z`) / 86_400_000;
}

/** Prazo da rodada em texto, comparando dias do calendário no horário de Brasília. */
export function deadlineLabel(closesAt: string | null | undefined, now = new Date()) {
  if (!closesAt) return null;
  const date = new Date(closesAt);
  if (Number.isNaN(date.getTime())) return null;
  const day = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit" }).format(date);
  const days = calendarDay(date) - calendarDay(now);
  if (days < 0) return `O prazo era ${day}`;
  if (days === 0) return `Jogar até hoje, ${day}`;
  return `Jogar até ${day} · ${days === 1 ? "falta 1 dia" : `faltam ${days} dias`}`;
}

export function dateLabel(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, dateStyle: "short" }).format(new Date(value));
}

export type StandingZone = "up" | "down" | null;

/** Zonas de acesso e rebaixamento: 20% da classe, arredondado para cima (mínimo 1). */
export function standingZone(index: number, total: number, classNumber: number): StandingZone {
  const slots = Math.max(1, Math.ceil(total * 0.2));
  if (classNumber > 1 && classNumber < 7 && index < slots) return "up";
  if (classNumber < 6 && index >= total - slots) return "down";
  return null;
}

const SEASON_STATUS: Record<string, string> = {
  planned: "Planejada",
  registration: "Inscrições abertas",
  active: "Em andamento",
  open: "Em andamento",
  closed: "Encerrada",
  finished: "Encerrada",
  cancelled: "Cancelada",
};

export function seasonStatusLabel(status: string) {
  return SEASON_STATUS[status] ?? "Em andamento";
}
