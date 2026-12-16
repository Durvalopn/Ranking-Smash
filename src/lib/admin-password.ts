// Mesmas regras de senha usadas no cadastro de atletas.
export const ADMIN_PASSWORD_MAX_LENGTH = 72;

export function validateAdminPassword(password: unknown, confirmation?: unknown): string | null {
  if (typeof password !== "string" || password.length === 0) return "Informe a nova senha.";
  if (password.length < 8) return "A senha precisa ter no mínimo 8 caracteres.";
  if (password.length > ADMIN_PASSWORD_MAX_LENGTH) return `A senha pode ter no máximo ${ADMIN_PASSWORD_MAX_LENGTH} caracteres.`;
  if (!/[A-ZÀ-Ý]/.test(password)) return "A senha precisa ter uma letra maiúscula.";
  if (!/[a-zà-ÿ]/.test(password)) return "A senha precisa ter uma letra minúscula.";
  if (!/\d/.test(password)) return "A senha precisa ter um número.";
  if (confirmation !== undefined && confirmation !== password) return "A confirmação não corresponde à nova senha.";
  return null;
}
