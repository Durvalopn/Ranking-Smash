import { test } from "node:test";
import assert from "node:assert/strict";
import { validateAdminPassword } from "../src/lib/admin-password.ts";

test("aceita senha que segue as regras do cadastro", () => {
  assert.equal(validateAdminPassword("Smash2026"), null);
  assert.equal(validateAdminPassword("Smash2026", "Smash2026"), null);
  assert.equal(validateAdminPassword("Ação1234"), null);
});

test("rejeita senhas fracas, vazias ou com tipo inválido", () => {
  assert.match(validateAdminPassword(""), /Informe/);
  assert.match(validateAdminPassword(undefined), /Informe/);
  assert.match(validateAdminPassword(12345678), /Informe/);
  assert.match(validateAdminPassword("Ab1"), /mínimo 8/);
  assert.match(validateAdminPassword("smash2026"), /maiúscula/);
  assert.match(validateAdminPassword("SMASH2026"), /minúscula/);
  assert.match(validateAdminPassword("SmashSmash"), /número/);
  assert.match(validateAdminPassword("A1" + "a".repeat(80)), /no máximo 72/);
});

test("exige confirmação igual quando informada", () => {
  assert.match(validateAdminPassword("Smash2026", "Smash2027"), /confirmação/);
});
