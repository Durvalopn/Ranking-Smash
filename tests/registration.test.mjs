import { test } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, isEmailNotConfirmed, isReservedEmail, parseRegistration } from "../src/lib/registration.ts";

const valid = {
  fullName: "  Ana   Souza ", birthDate: "1990-02-28", phone: "(85) 99999-0000", classNumber: "6",
  email: " Ana@Exemplo.com ", password: "Smash2026", acceptedTerms: true,
};

test("normaliza os dados do cadastro", () => {
  assert.deepEqual(parseRegistration(valid), {
    registration: {
      email: "ana@exemplo.com", password: "Smash2026",
      metadata: { full_name: "Ana Souza", phone: "85999990000", birth_date: "1990-02-28", class_number: 6 },
    },
  });
});

test("recusa dados inválidos no servidor", () => {
  const invalid = [
    [{ fullName: "Ana" }, /nome/], [{ birthDate: "1990-02-31" }, /nascimento/], [{ birthDate: "2999-01-01" }, /nascimento/],
    [{ phone: "123" }, /telefone/], [{ classNumber: "8" }, /classe/], [{ classNumber: "" }, /classe/],
    [{ email: "ana" }, /e-mail/], [{ password: "fraca" }, /senha/], [{ acceptedTerms: false }, /Termos/],
  ];
  for (const [change, message] of invalid) assert.match(parseRegistration({ ...valid, ...change }).error, message);
  assert.ok("error" in parseRegistration(null));
});

test("reserva o e-mail do administrador", () => {
  assert.equal(isReservedEmail(" Eng.DurvalNeto@gmail.com "), true);
  assert.equal(isReservedEmail("ana@exemplo.com"), false);
});

test("limita cadastros em massa e volta a liberar depois da janela", () => {
  const allow = createRateLimiter(2, 1000);
  assert.deepEqual([allow(0), allow(1), allow(2), allow(1001)], [true, true, false, true]);
});

test("reconhece conta antiga sem confirmação pelo código ou pela mensagem", () => {
  assert.equal(isEmailNotConfirmed({ code: "email_not_confirmed" }), true);
  assert.equal(isEmailNotConfirmed({ message: "Email not confirmed" }), true);
  assert.equal(isEmailNotConfirmed({ code: "invalid_credentials", message: "Invalid login credentials" }), false);
  assert.equal(isEmailNotConfirmed(null), false);
});
