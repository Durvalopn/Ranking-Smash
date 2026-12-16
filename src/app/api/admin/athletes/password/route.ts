import { NextResponse } from "next/server";
import { validateAdminPassword } from "@/lib/admin-password";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const ADMIN_EMAIL = "eng.durvalneto@gmail.com";

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Faça login para continuar." }, { status: 401 });
  const isAdmin = user.email?.trim().toLowerCase() === ADMIN_EMAIL || user.app_metadata?.role === "admin";
  if (!isAdmin) return NextResponse.json({ error: "Acesso permitido somente ao administrador." }, { status: 403 });

  let adminClient: ReturnType<typeof createAdminClient>;
  try {
    adminClient = createAdminClient();
  } catch {
    return NextResponse.json({ error: "Não foi possível validar a permissão administrativa no servidor." }, { status: 503 });
  }

  const body = await request.json().catch(() => null) as { athleteId?: unknown; password?: unknown } | null;
  if (!body || typeof body.athleteId !== "string" || !body.athleteId) {
    return NextResponse.json({ error: "Jogador inválido." }, { status: 400 });
  }
  const passwordError = validateAdminPassword(body.password);
  if (passwordError) return NextResponse.json({ error: passwordError }, { status: 400 });

  const { data: athlete } = await adminClient.from("athletes").select("user_id").eq("id", body.athleteId).maybeSingle();
  if (!athlete) return NextResponse.json({ error: "Jogador não encontrado." }, { status: 404 });

  let authError: { status?: number; code?: string } | null = null;
  try {
    ({ error: authError } = await adminClient.auth.admin.updateUserById(athlete.user_id, { password: body.password as string }));
  } catch (error) {
    authError = { code: error instanceof Error ? error.message : "unknown" };
  }
  if (authError) {
    console.error("[admin/athletes/password] falha ao alterar senha no Auth", { status: authError.status, code: authError.code });
    return NextResponse.json({ error: "Não foi possível alterar a senha. Tente outra senha." }, { status: 400 });
  }

  return NextResponse.json({ updated: true });
}
