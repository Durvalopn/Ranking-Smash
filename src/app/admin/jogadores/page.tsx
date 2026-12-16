"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, RefreshCw } from "lucide-react";
import Navigation from "@/components/Navigation";
import { validateAdminPassword } from "@/lib/admin-password";
import { createClient } from "@/lib/supabase/client";
import type { AthleteStatus, Database } from "@/types/database";

const ADMIN_EMAIL = "eng.durvalneto@gmail.com";
const statusLabels: Record<AthleteStatus, string> = {
  active: "Ativo",
  licensed: "Licenciado",
  inactive: "Inativo",
  pendente: "Pendente",
};

type Athlete = Pick<Database["public"]["Tables"]["athletes"]["Row"], "id" | "user_id" | "current_class" | "status"> & {
  name: string;
  email: string | null;
  phone: string | null;
};
type Season = Pick<Database["public"]["Tables"]["seasons"]["Row"], "id" | "name" | "year" | "status">;
type Round = Pick<Database["public"]["Tables"]["rounds"]["Row"], "id" | "season_id" | "round_number" | "status">;
type Match = Pick<Database["public"]["Tables"]["matches"]["Row"], "round_id" | "athlete_one_id" | "athlete_two_id">;

function classLabel(classNumber: number) {
  return classNumber === 7 ? "Feminino" : `${classNumber}ª Classe`;
}

function sanitizeDiagnosticString(value: string) {
  return value
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, "[redigido]")
    .replace(/\bsb_(?:secret|publishable)_[\w-]+\b/gi, "[redigido]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [redigido]")
    .replace(/\b(?:SUPABASE|NEXT_PUBLIC_SUPABASE)_[A-Z0-9_]+\s*=\s*\S+/gi, "[variável de ambiente redigida]")
    .replace(/\b(api[_-]?key|service[_-]?role|secret|password|access[_-]?token|refresh[_-]?token)([ "'=:]+)\S+/gi, "$1$2[redigido]");
}

function sanitizeDiagnosticBody(value: unknown): unknown {
  if (typeof value === "string") return sanitizeDiagnosticString(value);
  if (Array.isArray(value)) return value.map(sanitizeDiagnosticBody);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        /(token|secret|password|credential|api.?key|service.?role|authorization|^env$)/i.test(key)
          ? "[redigido]"
          : sanitizeDiagnosticBody(entry),
      ]),
    );
  }
  return value;
}

export default function AdminPlayersPage() {
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);
  const [currentRound, setCurrentRound] = useState<Round | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [athleteLoadError, setAthleteLoadError] = useState("");
  const [seasonLoadError, setSeasonLoadError] = useState(false);
  const [roundLoadError, setRoundLoadError] = useState(false);
  const [matchesLoadError, setMatchesLoadError] = useState(false);
  const [actionError, setActionError] = useState("");
  const [savingId, setSavingId] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [passwordTarget, setPasswordTarget] = useState<Athlete | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  async function load() {
    setLoading(true);
    setAthleteLoadError("");
    setSeasonLoadError(false);
    setRoundLoadError(false);
    setMatchesLoadError(false);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const isAdmin = Boolean(user && (
      user.email?.trim().toLowerCase() === ADMIN_EMAIL ||
      user.app_metadata?.role === "admin"
    ));
    setAuthorized(isAdmin);
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    let athleteResponse: Response;
    try {
      athleteResponse = await fetch("/api/admin/athletes/identities", { cache: "no-store" });
    } catch {
      console.error("[admin/jogadores] falha de rede ao carregar atletas", {
        status: "network-error",
        body: null,
        athleteCount: 0,
      });
      setAthleteLoadError("Não foi possível conectar à rota de identidades.");
      setLoading(false);
      return;
    }
    const athleteResult = await athleteResponse.json().catch(() => null) as {
      athletes?: Athlete[];
      error?: unknown;
      message?: unknown;
    } | null;
    const athleteCount = Array.isArray(athleteResult?.athletes) ? athleteResult.athletes.length : 0;
    console.info("[admin/jogadores] resposta da rota de identidades", {
      status: athleteResponse.status,
      body: athleteResult?.athletes ? { athleteCount } : sanitizeDiagnosticBody(athleteResult),
      athleteCount,
    });
    if (!athleteResponse.ok) {
      const responseMessage = typeof athleteResult?.message === "string"
        ? athleteResult.message
        : typeof athleteResult?.error === "string"
          ? athleteResult.error
          : athleteResponse.statusText || "Erro sem mensagem da rota.";
      setAthleteLoadError(
        `HTTP ${athleteResponse.status}: ${sanitizeDiagnosticString(responseMessage)}`,
      );
      setLoading(false);
      return;
    }
    const loadedAthletes = athleteResult?.athletes ?? [];
    setAthletes(loadedAthletes);

    const seasonQuery = await supabase
      .from("seasons")
      .select("id,name,year,status,season_type,created_at")
      .neq("season_type", "finals")
      .in("status", ["active", "registration"])
      .order("created_at", { ascending: false });

    if (seasonQuery.error) {
      console.error("[admin/jogadores] falha ao consultar temporadas", { code: seasonQuery.error.code });
      setSeasonLoadError(true);
      setLoading(false);
      return;
    }

    const seasons = (seasonQuery.data ?? []) as Season[];
    const season = seasons.find((item) => item.status === "active") ?? seasons[0] ?? null;
    setCurrentSeason(season);
    if (!season) {
      setLoading(false);
      return;
    }

    const roundQuery = await supabase
      .from("rounds")
      .select("id,season_id,round_number,status")
      .eq("season_id", season.id)
      .order("round_number", { ascending: true });
    if (roundQuery.error) {
      console.error("[admin/jogadores] falha ao consultar rodadas", { code: roundQuery.error.code });
      setRoundLoadError(true);
      setLoading(false);
      return;
    }

    const rounds = (roundQuery.data ?? []) as Round[];
    const eligibleRounds = rounds.filter((round) => round.status !== "draft" && round.status !== "cancelled");
    const round = eligibleRounds.find((item) => item.status === "open") ?? eligibleRounds[eligibleRounds.length - 1] ?? null;
    setCurrentRound(round);
    if (!round) {
      setLoading(false);
      return;
    }

    const matchQuery = await supabase
      .from("matches")
      .select("round_id,athlete_one_id,athlete_two_id")
      .eq("round_id", round.id);
    if (matchQuery.error) {
      console.error("[admin/jogadores] falha ao carregar participação na rodada", { code: matchQuery.error.code });
      setMatchesLoadError(true);
    } else {
      setMatches((matchQuery.data ?? []) as Match[]);
    }
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  const participants = useMemo(
    () => new Set(matches.flatMap((match) => [match.athlete_one_id, match.athlete_two_id].filter((id): id is string => Boolean(id)))),
    [matches],
  );
  const grouped = useMemo(() => Array.from({ length: 7 }, (_, index) => index + 1).map((classNumber) => ({
    classNumber,
    athletes: athletes
      .filter((athlete) => athlete.current_class === classNumber)
      .sort((left, right) => left.name.localeCompare(right.name)),
  })), [athletes]);

  async function changeStatus(athleteId: string, status: Athlete["status"]) {
    setSavingId(athleteId);
    setActionError("");
    try {
      const response = await fetch("/api/athlete/status", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId, status }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) setActionError(result?.error ?? "Não foi possível atualizar o status.");
      else setAthletes((current) => current.map((athlete) => athlete.id === athleteId ? { ...athlete, status } : athlete));
    } catch {
      setActionError("Não foi possível atualizar o status.");
    } finally {
      setSavingId("");
    }
  }

  async function changeClass(athleteId: string, currentClass: number) {
    setSavingId(athleteId);
    setActionError("");
    try {
      const response = await fetch("/api/admin/athletes/class", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId, currentClass }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) setActionError(result?.error ?? "Não foi possível atualizar a classe.");
      else setAthletes((current) => current.map((athlete) => athlete.id === athleteId ? { ...athlete, current_class: currentClass } : athlete));
    } catch {
      setActionError("Não foi possível atualizar a classe.");
    } finally {
      setSavingId("");
    }
  }

  async function changeEmail(athlete: Athlete) {
    const email = window.prompt(`Novo e-mail de ${athlete.name}:`, athlete.email ?? "")?.trim();
    if (!email || email === athlete.email) return;
    setSavingId(athlete.id);
    setActionError("");
    try {
      const response = await fetch("/api/admin/athletes/account", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId: athlete.id, email }),
      });
      const result = await response.json().catch(() => null) as { error?: string; email?: string } | null;
      if (!response.ok) setActionError(result?.error ?? "Não foi possível alterar o e-mail.");
      else setAthletes((current) => current.map((item) => item.id === athlete.id ? { ...item, email: result?.email ?? email } : item));
    } catch {
      setActionError("Não foi possível alterar o e-mail.");
    } finally {
      setSavingId("");
    }
  }

  function openPasswordDialog(athlete: Athlete) {
    setActionError("");
    setActionSuccess("");
    setPasswordError("");
    setNewPassword("");
    setPasswordConfirmation("");
    setShowNewPassword(false);
    setPasswordTarget(athlete);
  }

  function closePasswordDialog() {
    if (savingPassword) return;
    setPasswordTarget(null);
    setNewPassword("");
    setPasswordConfirmation("");
    setPasswordError("");
  }

  async function submitPasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!passwordTarget) return;
    const validationError = validateAdminPassword(newPassword, passwordConfirmation);
    if (validationError) {
      setPasswordError(validationError);
      return;
    }
    const athlete = passwordTarget;
    setSavingPassword(true);
    setSavingId(athlete.id);
    setPasswordError("");
    try {
      const response = await fetch("/api/admin/athletes/password", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId: athlete.id, password: newPassword }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setPasswordError(result?.error ?? "Não foi possível alterar a senha.");
      } else {
        setPasswordTarget(null);
        setNewPassword("");
        setPasswordConfirmation("");
        setActionSuccess(`Senha de ${athlete.name} alterada com sucesso.`);
      }
    } catch {
      setPasswordError("Não foi possível alterar a senha.");
    } finally {
      setSavingPassword(false);
      setSavingId("");
    }
  }

  async function deleteAthlete(athlete: Athlete) {
    if (!window.confirm(`Excluir definitivamente ${athlete.name} (${athlete.email ?? "sem e-mail"})? Esta ação não pode ser desfeita.`)) return;
    setSavingId(athlete.id);
    setActionError("");
    try {
      const response = await fetch("/api/admin/athletes/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId: athlete.id }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) setActionError(result?.error ?? "Não foi possível excluir o jogador.");
      else setAthletes((current) => current.filter((item) => item.id !== athlete.id));
    } catch {
      setActionError("Não foi possível excluir o jogador.");
    } finally {
      setSavingId("");
    }
  }

  const seasonLabel = seasonLoadError
    ? "Temporada indisponível"
    : currentSeason
      ? `${currentSeason.name} ${currentSeason.year}`
      : "Sem temporada vigente";
  const roundLabel = roundLoadError
    ? "Rodada indisponível"
    : currentRound
      ? `Rodada ${currentRound.round_number}`
      : "Sem rodada vigente";

  return (
    <>
      <Navigation />
      <main className="page-container py-10">
        <div className="mx-auto max-w-6xl">
          <Link href="/admin" className="text-sm text-emerald-400">← Voltar à Administração</Link>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-green-900">Jogadores</h1>
              <p className="mt-2 text-green-600">Atletas organizados por classe e participação na rodada vigente.</p>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => void load()}
                disabled={!authorized || loading}
                aria-label="Atualizar jogadores"
                title="Atualizar jogadores"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-green-300 text-green-700 transition hover:border-emerald-500 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              </button>
              <div className="text-right text-sm text-green-600">
                <p>{seasonLabel}</p>
                <p>{roundLabel}</p>
              </div>
            </div>
          </div>
          {loading ? (
            <p className="mt-8 text-green-600">Carregando jogadores...</p>
          ) : !authorized ? (
            <p className="mt-8 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">Acesso permitido somente ao administrador.</p>
          ) : athleteLoadError ? (
            <p className="mt-8 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">Falha ao carregar jogadores: {athleteLoadError}</p>
          ) : (
            <div className="mt-6">
              {actionError && <p className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{actionError}</p>}
              {actionSuccess && <p className="mb-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700">{actionSuccess}</p>}
              {grouped.map(({ classNumber, athletes: classAthletes }) => (
                <section key={classNumber} className="border-t border-green-200 py-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-green-900">{classLabel(classNumber)}</h2>
                    <span className="text-sm text-green-500">{classAthletes.length}</span>
                  </div>
                  {classAthletes.length === 0 ? (
                    <p className="mt-3 text-sm text-green-500">Nenhum jogador nesta classe.</p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[1280px] text-left text-sm">
                        <thead className="text-xs uppercase text-green-500">
                          <tr>
                            <th className="py-2 pr-4">Nome</th>
                            <th className="py-2 pr-4">E-mail</th>
                            <th className="py-2 pr-4">Telefone</th>
                            <th className="py-2 pr-4">Classe</th>
                            <th className="py-2 pr-4">Status</th>
                            <th className="py-2 pr-4">Rodada vigente</th>
                            <th className="py-2">Ações</th>
                          </tr>
                        </thead>
                        <tbody>
                          {classAthletes.map((athlete) => {
                            const participates = participants.has(athlete.id);
                            const participationLabel = matchesLoadError
                              ? "Indisponível"
                              : currentRound
                                ? participates ? "Participa" : "Não sorteado"
                                : "Sem rodada vigente";
                            return (
                              <tr key={athlete.id} className="border-t border-green-200 text-green-700">
                                <td className="py-3 pr-4 font-medium text-green-900">{athlete.name}</td>
                                <td className="py-3 pr-4">{athlete.email || "E-mail indisponível"}</td>
                                <td className="py-3 pr-4">{athlete.phone || "Telefone indisponível"}</td>
                                <td className="py-3 pr-4">
                                  <select
                                    value={athlete.current_class}
                                    disabled={savingId === athlete.id}
                                    onChange={(event) => void changeClass(athlete.id, Number(event.target.value))}
                                    aria-label={`Classe de ${athlete.name}`}
                                    className="rounded-md border border-green-300 bg-white px-2 py-1.5 text-sm text-green-900 disabled:opacity-50"
                                  >
                                    {Array.from({ length: 7 }, (_, index) => index + 1).map((classNumber) => (
                                      <option key={classNumber} value={classNumber}>{classLabel(classNumber)}</option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-3 pr-4">
                                  <select
                                    value={athlete.status}
                                    disabled={savingId === athlete.id}
                                    onChange={(event) => void changeStatus(athlete.id, event.target.value as Athlete["status"])}
                                    className="rounded-md border border-green-300 bg-white px-2 py-1.5 text-sm text-green-900 disabled:opacity-50"
                                  >
                                    {Object.entries(statusLabels).map(([value, label]) => (
                                      <option key={value} value={value}>{label}</option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-3 pr-4">
                                  <span className={participates ? "text-emerald-300" : "text-green-500"}>{participationLabel}</span>
                                </td>
                                <td className="py-3">
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={savingId === athlete.id}
                                      onClick={() => void changeEmail(athlete)}
                                      className="rounded-md border border-green-300 px-2 py-1.5 text-xs text-green-800 hover:border-emerald-500 disabled:opacity-50"
                                    >
                                      Alterar e-mail
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingId === athlete.id}
                                      onClick={() => openPasswordDialog(athlete)}
                                      className="rounded-md border border-green-300 px-2 py-1.5 text-xs text-green-800 hover:border-emerald-500 disabled:opacity-50"
                                    >
                                      Alterar senha
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingId === athlete.id}
                                      onClick={() => void deleteAthlete(athlete)}
                                      className="rounded-md border border-red-500/40 px-2 py-1.5 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                                    >
                                      Excluir
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
      </main>
      {passwordTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="password-dialog-title"
          onKeyDown={(event) => { if (event.key === "Escape") closePasswordDialog(); }}
        >
          <form onSubmit={(event) => void submitPasswordChange(event)} className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 id="password-dialog-title" className="text-lg font-semibold text-green-900">Alterar senha</h2>
            <p className="mt-1 text-sm text-green-600">
              Defina uma nova senha para {passwordTarget.name}{passwordTarget.email ? ` (${passwordTarget.email})` : ""}. A senha atual não é necessária.
            </p>
            <label htmlFor="admin-new-password" className="mt-4 block text-sm font-semibold text-green-800">Nova senha</label>
            <div className="relative mt-1">
              <input
                id="admin-new-password"
                type={showNewPassword ? "text" : "password"}
                autoComplete="new-password"
                autoFocus
                required
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                disabled={savingPassword}
                className="w-full rounded-md border border-green-300 bg-white py-2 pl-3 pr-10 text-sm text-green-900 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((current) => !current)}
                aria-label={showNewPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={showNewPassword}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-green-600 hover:text-green-900"
              >
                {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <label htmlFor="admin-password-confirmation" className="mt-3 block text-sm font-semibold text-green-800">Confirme a nova senha</label>
            <input
              id="admin-password-confirmation"
              type={showNewPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              value={passwordConfirmation}
              onChange={(event) => setPasswordConfirmation(event.target.value)}
              disabled={savingPassword}
              className="mt-1 w-full rounded-md border border-green-300 bg-white px-3 py-2 text-sm text-green-900 disabled:opacity-50"
            />
            <p className="mt-2 text-xs text-green-600">Mínimo de 8 caracteres, com letra maiúscula, letra minúscula e número.</p>
            {passwordError && <p className="mt-3 rounded-md bg-red-500/10 p-2 text-sm text-red-600">{passwordError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closePasswordDialog}
                disabled={savingPassword}
                className="rounded-md border border-green-300 px-3 py-2 text-sm text-green-800 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingPassword}
                className="rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {savingPassword ? "Salvando..." : "Salvar nova senha"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
