"use client";

import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { Pill } from "@/components/athlete/ui";

type SelectableStatus = "active" | "licensed" | "pendente";
const options: { value: SelectableStatus; label: string }[] = [
  { value: "active", label: "Ativo" },
  { value: "licensed", label: "Licenciado" },
  { value: "pendente", label: "Pendente" },
];
const names: Record<string, string> = { active: "ativo", licensed: "licenciado", pendente: "pendente", inactive: "inativo" };

export default function StatusControl({ initialStatus }: { initialStatus: string }) {
  const [status, setStatus] = useState(initialStatus);
  const [editing, setEditing] = useState(false);
  const [canChoosePending, setCanChoosePending] = useState(false);
  const [firstRoundDrawn, setFirstRoundDrawn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/athlete/status")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        if (active && typeof result?.canChoosePending === "boolean") {
          setCanChoosePending(result.canChoosePending);
          setFirstRoundDrawn(!result.canChoosePending);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const lockedPending = status === "pendente" && firstRoundDrawn;
  const description =
    status === "licensed"
      ? "Fora dos sorteios. Recebe 3 pontos por rodada encerrada."
      : status === "pendente"
        ? lockedPending
          ? "Fora dos sorteios e da classificação nesta temporada. Só o administrador pode alterar."
          : "Permanece na classe e fica fora dos sorteios e da classificação."
        : status === "inactive"
          ? "Fora dos sorteios e da classificação."
          : "Participa dos sorteios e da classificação.";

  async function changeStatus(next: SelectableStatus) {
    if (next === status || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/athlete/status", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "Não foi possível atualizar o status.");
      setStatus(next);
      setEditing(false);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Não foi possível atualizar o status.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="py-1">
      <div className="flex items-center gap-3">
        <CircleCheck aria-hidden className="h-5 w-5 shrink-0 text-green-700" />
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="text-sm font-bold text-green-950">Você está {names[status] ?? status}</p>
          <p className="text-xs text-slate-600">{description}</p>
        </div>
        {!lockedPending && (
          <button type="button" aria-expanded={editing} onClick={() => setEditing((value) => !value)} className="min-h-11 shrink-0 text-sm font-semibold text-green-700 hover:text-green-900">
            {editing ? "Fechar" : "Mudar status"}
          </button>
        )}
      </div>
      {editing && !lockedPending && (
        <div className="mt-3 flex flex-wrap gap-2">
          {options.map((option) => (
            <Pill key={option.value} active={status === option.value} disabled={saving || (option.value === "pendente" && !canChoosePending)} onClick={() => void changeStatus(option.value)}>
              {option.label}
            </Pill>
          ))}
          {!canChoosePending && <p className="w-full text-xs text-slate-600">Pendente só pode ser escolhido antes do sorteio da primeira rodada.</p>}
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    </div>
  );
}
