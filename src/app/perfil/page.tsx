import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, ChevronRight, FileText, Lock, ShieldCheck, UserRoundPen, Users, type LucideIcon } from "lucide-react";
import SignOutButton from "@/components/athlete/SignOutButton";
import StatusControl from "@/components/athlete/StatusControl";
import { AthletePage, Avatar, Card } from "@/components/athlete/ui";
import { classTitle, dateLabel } from "@/lib/athlete-view";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Meu perfil", description: "Visualize e edite seus dados de atleta no Ranking Smash." };

export const dynamic = "force-dynamic";

const ADMIN_EMAIL = "eng.durvalneto@gmail.com";

function RowLink({ href, icon: Icon, title, description }: { href: string; icon: LucideIcon; title: string; description?: string }) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 border-t border-green-100 py-2 first:border-t-0 hover:text-green-700">
      <Icon aria-hidden className="h-5 w-5 shrink-0 text-green-700" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{title}</span>
        {description && <span className="block text-xs text-slate-600">{description}</span>}
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-slate-500" />
    </Link>
  );
}

export default async function PerfilPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/perfil");

  const [{ data: profile }, { data: athlete }] = (await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("athletes").select("current_class,status").eq("user_id", user.id).maybeSingle(),
  ])) as unknown as [{ data: { full_name: string | null } | null }, { data: { current_class: number | null; status: string } | null }];
  const metadata = user.user_metadata ?? {};
  const fullName: string = profile?.full_name ?? metadata.full_name ?? user.email?.split("@")[0] ?? "Atleta";
  // A classe oficial é a de athletes; a dos metadados é só a escolhida no cadastro.
  const classNumber = Number(athlete?.current_class ?? metadata.class_number);
  const classText = Number.isInteger(classNumber) && classNumber >= 1 && classNumber <= 7 ? classTitle(classNumber) : "Classe não informada";
  const isAdmin = user.email?.trim().toLowerCase() === ADMIN_EMAIL || user.app_metadata?.role === "admin";

  return (
    <AthletePage narrow>
      <Card>
        <div className="flex items-center gap-4">
          <Avatar name={fullName} own size="lg" />
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-green-950">{fullName}</h1>
            <p className="text-sm text-slate-600">{classText} · no app desde {dateLabel(user.created_at)}</p>
            <p className="break-all text-sm text-slate-600">{user.email}</p>
          </div>
        </div>
      </Card>
      {athlete && <Card><StatusControl initialStatus={athlete.status} /></Card>}
      <Card className="!py-1">
        <RowLink href="/editar-perfil" icon={UserRoundPen} title="Editar meus dados" description="Nome, telefone e nascimento" />
        <RowLink href="/temporadas" icon={CalendarDays} title="Temporadas" description="Calendário e situação de cada uma" />
        <RowLink href="/termos" icon={FileText} title="Termos de uso" />
        <RowLink href="/privacidade" icon={Lock} title="Privacidade" />
      </Card>
      {isAdmin && (
        <Card className="!py-1">
          <RowLink href="/admin" icon={ShieldCheck} title="Administração" />
          <RowLink href="/admin/jogadores" icon={Users} title="Jogadores" />
        </Card>
      )}
      <SignOutButton />
    </AthletePage>
  );
}
