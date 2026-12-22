import Link from "next/link";
import Navigation from "@/components/Navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Meu perfil", description: "Visualize e edite seus dados de atleta no Ranking Smash.", };

export const dynamic = "force-dynamic";

type ProfileRecord = { full_name: string | null };
type AthleteRecord = { current_class: number | null };

function classLabel(value: unknown) {
  const classNumber = Number(value);
  if (!Number.isInteger(classNumber) || classNumber < 1 || classNumber > 7) return "Não informada";
  return classNumber === 7 ? "Feminino" : `${classNumber}ª Classe`;
}

export default async function PerfilPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = (await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle()) as { data: ProfileRecord | null };
  const { data: athlete } = (await supabase.from("athletes").select("current_class").eq("user_id", user.id).maybeSingle()) as { data: AthleteRecord | null };
  const metadata = user.user_metadata ?? {};
  const fullName = profile?.full_name ?? metadata.full_name ?? user.email?.split("@")[0] ?? "Atleta";
  // A classe oficial é a de athletes; a dos metadados é só a escolhida no cadastro.
  const classNumber = classLabel(athlete?.current_class ?? metadata.class_number);
  const initials = fullName.split(/\s+/).slice(0, 2).map((part: string) => part.charAt(0)).join("").toUpperCase();

  return (
    <>
      <Navigation />
      <main className="page-container py-10">
        <div className="mx-auto max-w-3xl">
          <div className="mb-8">
            <Link href="/dashboard" className="text-sm text-emerald-400 hover:text-emerald-300">← Voltar ao dashboard</Link>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <div><h1 className="text-3xl font-bold text-green-900">Meu perfil</h1><p className="mt-2 text-green-600">Confira e corrija seus dados no Ranking Smash.</p></div>
              <Link href="/editar-perfil" className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-green-900 hover:bg-emerald-400">Editar perfil</Link>
            </div>
          </div>

          <section className="rounded-2xl border border-green-200 bg-green-50/70 p-6 shadow-xl">
            <div className="flex items-center gap-4 border-b border-green-200 pb-6">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-xl font-bold text-green-900">{initials || "AS"}</div>
              <div><h2 className="text-xl font-semibold text-green-900">{fullName}</h2><p className="text-sm text-green-600">{user.email}</p></div>
            </div>
            <dl className="mt-6 grid gap-5 sm:grid-cols-2">
              <div><dt className="text-xs uppercase tracking-wide text-green-500">Nome completo</dt><dd className="mt-1 text-green-800">{fullName}</dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-green-500">Classe</dt><dd className="mt-1 text-green-800">{classNumber}</dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-green-500">E-mail</dt><dd className="mt-1 break-all text-green-800">{user.email}</dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-green-500">Conta criada em</dt><dd className="mt-1 text-green-800">{new Date(user.created_at).toLocaleDateString("pt-BR")}</dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-green-500">Status</dt><dd className="mt-1 text-emerald-400">Conta confirmada</dd></div>
            </dl>
          </section>
        </div>
      </main>
    </>
  );
}
