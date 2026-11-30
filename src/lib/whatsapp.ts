export function whatsappUrl(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (!phone.trim().startsWith("+") && (digits.length === 10 || digits.length === 11)) {
    return `https://wa.me/55${digits}`;
  }
  if (digits.length >= 12 && digits.length <= 15) return `https://wa.me/${digits}`;
  return null;
}
