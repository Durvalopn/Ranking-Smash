import { NextResponse } from "next/server";
import { createRateLimiter, isReservedEmail, parseRegistration } from "@/lib/registration";
import { createAdminClient } from "@/lib/supabase/admin";

const allowRegistration = createRateLimiter(60, 10 * 60 * 1000);
const EMAIL_IN_USE = "Já existe uma conta cadastrada com este e-mail.";

// Cria a conta já liberada para entrar, sem e-mail de confirmação.
export async function POST(request: Request) {
  const parsed = parseRegistration(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { email, password, metadata } = parsed.registration;
  if (isReservedEmail(email)) return NextResponse.json({ error: EMAIL_IN_USE }, { status: 409 });
  if (!allowRegistration()) {
    return NextResponse.json({ error: "Muitas tentativas foram realizadas. Aguarde alguns minutos." }, { status: 429 });
  }

  let adminClient: ReturnType<typeof createAdminClient>;
  try {
    adminClient = createAdminClient();
  } catch {
    return NextResponse.json({ error: "O cadastro está indisponível no momento." }, { status: 503 });
  }

  const { error } = await adminClient.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: metadata });
  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists") {
      return NextResponse.json({ error: EMAIL_IN_USE }, { status: 409 });
    }
    if (error.code === "weak_password") {
      return NextResponse.json({ error: "A senha informada não atende aos requisitos de segurança." }, { status: 400 });
    }
    console.error("[auth/cadastro] falha ao criar conta", { status: error.status, code: error.code });
    return NextResponse.json({ error: "Não foi possível concluir o cadastro. Tente novamente." }, { status: 500 });
  }

  return NextResponse.json({ created: true }, { status: 201 });
}
