"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AthletePage, BackLink, Card, Notice, PageTitle, primaryButton } from "@/components/athlete/ui";
import { CLASS_NUMBERS, classTitle } from "@/lib/athlete-view";
import { createClient } from "@/lib/supabase/client";

type FormData = {
  fullName: string;
  birthDate: string;
  phone: string;
  classNumber: string;
};

type AthleteRecord = { current_class: number | null };
type AthleteQueryResult = { data: AthleteRecord | null; error: { message: string } | null };

function normalizeClass(value: unknown) {
  const match = String(value ?? "").match(/[1-7]/);
  return match?.[0] ?? "";
}

export default function EditarPerfilPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormData>({ fullName: "", birthDate: "", phone: "", classNumber: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const loadUser = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }

      const metadata = user.user_metadata ?? {};
      const { data: athlete } = await supabase
        .from("athletes")
        .select("current_class")
        .eq("user_id", user.id)
        .maybeSingle() as unknown as AthleteQueryResult;

      const classNumber = normalizeClass(athlete?.current_class ?? metadata.class_number);

      setForm({
        fullName: metadata.full_name ?? "",
        birthDate: metadata.birth_date ?? "",
        phone: metadata.phone ?? "",
        classNumber,
      });
      setLoading(false);
    };

    void loadUser();
  }, [router]);

  const update = (field: keyof FormData, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setSuccess("");
    setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.replace("/login");
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({
      data: {
        full_name: form.fullName.trim(),
        birth_date: form.birthDate,
        phone: form.phone.trim(),
      },
    });

    if (updateError) {
      setError("Não foi possível salvar as alterações. Tente novamente.");
      setSaving(false);
      return;
    }

    setSuccess("Perfil atualizado com sucesso.");
    setSaving(false);
  };

  if (loading) {
    return <AthletePage narrow><Notice>Carregando seus dados...</Notice></AthletePage>;
  }

  return (
    <AthletePage narrow>
      <BackLink href="/perfil">Perfil</BackLink>
      <PageTitle>Editar meus dados</PageTitle>
      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          {success && <Notice tone="success">{success}</Notice>}
          <label className="block text-sm font-medium text-green-950">
            Nome completo
            <input autoComplete="name" value={form.fullName} onChange={(event) => update("fullName", event.target.value)} required className="input-field mt-2" />
          </label>
          <label className="block text-sm font-medium text-green-950">
            Data de nascimento
            <input type="date" autoComplete="bday" value={form.birthDate} onChange={(event) => update("birthDate", event.target.value)} required className="input-field mt-2" />
          </label>
          <label className="block text-sm font-medium text-green-950">
            Telefone com DDD
            <input type="tel" autoComplete="tel" value={form.phone} onChange={(event) => update("phone", event.target.value)} required className="input-field mt-2" />
          </label>
          <label className="block text-sm font-medium text-green-950">
            Sua classe
            <select value={form.classNumber} disabled className="input-field mt-2">
              <option value="">Não informada</option>
              {CLASS_NUMBERS.map((item) => <option key={item} value={String(item)}>{classTitle(item)}</option>)}
            </select>
            <span className="mt-2 block text-xs font-normal text-slate-600">Somente o administrador pode alterar sua classe.</span>
          </label>
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? "Salvando..." : "Salvar alterações"}
          </button>
        </form>
      </Card>
    </AthletePage>
  );
}
