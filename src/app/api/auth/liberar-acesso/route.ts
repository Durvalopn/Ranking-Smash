import { NextResponse } from "next/server";
import { createRateLimiter, isEmailNotConfirmed, isReservedEmail, normalizeEmail } from "@/lib/registration";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const allowRelease = createRateLimiter(60, 10 * 60 * 1000);

// Libera quem se cadastrou quando a confirmação de e-mail ainda era exigida.
// Só age quando o próprio Supabase responde que a senha está certa e que falta
// apenas a confirmação.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { email?: unknown; password?: unknown } | null;
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  const denied = () => NextResponse.json({ error: "Não foi possível liberar o acesso." }, { status: 403 });
  if (!email || !password || isReservedEmail(email)) return denied();
  if (!allowRelease()) {
    return NextResponse.json({ error: "Muitas tentativas foram realizadas. Aguarde alguns minutos." }, { status: 429 });
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (!signInError) return NextResponse.json({ released: true });
  if (!isEmailNotConfirmed(signInError)) return denied();

  let adminClient: ReturnType<typeof createAdminClient>;
  try {
    adminClient = createAdminClient();
  } catch {
    return NextResponse.json({ error: "O serviço está indisponível no momento." }, { status: 503 });
  }

  // generateLink localiza a conta pelo e-mail e não envia mensagem alguma.
  const { data, error: lookupError } = await adminClient.auth.admin.generateLink({ type: "magiclink", email });
  const user = data?.user;
  if (lookupError || !user || normalizeEmail(user.email) !== email) {
    console.error("[auth/liberar-acesso] conta não localizada", { code: lookupError?.code });
    return denied();
  }

  const { error: confirmError } = await adminClient.auth.admin.updateUserById(user.id, { email_confirm: true });
  if (confirmError) {
    console.error("[auth/liberar-acesso] falha ao liberar conta", { code: confirmError.code });
    return NextResponse.json({ error: "Não foi possível liberar o acesso." }, { status: 500 });
  }
  return NextResponse.json({ released: true });
}
