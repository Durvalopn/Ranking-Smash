import { validateAdminPassword } from "./admin-password.ts";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// O administrador é reconhecido pelo e-mail. Como o cadastro não confirma mais
// o e-mail, esse endereço nunca pode ser criado ou liberado pelas rotas públicas.
const ADMIN_EMAIL = "eng.durvalneto@gmail.com";

export type Registration = {
  email: string;
  password: string;
  metadata: { full_name: string; phone: string; birth_date: string; class_number: number };
};

export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isReservedEmail(email: string): boolean {
  return normalizeEmail(email) === ADMIN_EMAIL;
}

export function parseRegistration(body: unknown, now = new Date()): { error: string } | { registration: Registration } {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

  const fullName = typeof input.fullName === "string" ? input.fullName.trim().replace(/\s+/g, " ") : "";
  if (fullName.length < 3 || fullName.length > 120 || !fullName.includes(" ")) return { error: "Informe seu nome completo." };

  const birthDate = typeof input.birthDate === "string" ? input.birthDate : "";
  const parsedBirthDate = new Date(`${birthDate}T12:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
    Number.isNaN(parsedBirthDate.getTime()) ||
    parsedBirthDate.toISOString().slice(0, 10) !== birthDate ||
    parsedBirthDate > now
  ) return { error: "Informe uma data de nascimento válida." };

  const phone = typeof input.phone === "string" ? input.phone.replace(/\D/g, "") : "";
  if (phone.length < 10 || phone.length > 11) return { error: "Informe um telefone válido com DDD." };

  const classNumber = Number(input.classNumber);
  if (!Number.isInteger(classNumber) || classNumber < 1 || classNumber > 7) return { error: "Selecione uma classe válida." };

  const email = normalizeEmail(input.email);
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return { error: "Informe um endereço de e-mail válido." };

  const passwordError = validateAdminPassword(input.password);
  if (passwordError) return { error: passwordError };

  if (input.acceptedTerms !== true) return { error: "Você precisa aceitar os Termos de Uso e a Política de Privacidade." };

  return {
    registration: {
      email,
      password: input.password as string,
      metadata: { full_name: fullName, phone, birth_date: birthDate, class_number: classNumber },
    },
  };
}

// Limite geral por processo: contém cadastros em massa feitos por robôs.
export function createRateLimiter(limit: number, windowMs: number) {
  let hits: number[] = [];
  return function allow(now = Date.now()): boolean {
    hits = hits.filter((time) => now - time < windowMs);
    if (hits.length >= limit) return false;
    hits.push(now);
    return true;
  };
}

// Nem toda resposta do Supabase chega com o código do erro, então a mensagem também vale.
export function isEmailNotConfirmed(error: { code?: string; message?: string } | null): boolean {
  return error?.code === "email_not_confirmed" || Boolean(error?.message?.toLowerCase().includes("email not confirmed"));
}
