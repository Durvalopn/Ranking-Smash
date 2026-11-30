import { test } from "node:test";
import assert from "node:assert/strict";
import { getOpponentId } from "../src/lib/opponent.ts";
import { whatsappUrl } from "../src/lib/whatsapp.ts";

test("encontra somente o adversário do atleta participante", () => {
  const match = { athlete_one_id: "one", athlete_two_id: "two" };
  assert.equal(getOpponentId(match, "one"), "two");
  assert.equal(getOpponentId(match, "two"), "one");
  assert.equal(getOpponentId(match, "other"), null);
  assert.equal(getOpponentId({ ...match, athlete_two_id: null }, "one"), null);
});

test("gera links WhatsApp com DDI e rejeita telefones incompletos", () => {
  assert.equal(whatsappUrl("(11) 99999-1234"), "https://wa.me/5511999991234");
  assert.equal(whatsappUrl("+55 (11) 99999-1234"), "https://wa.me/5511999991234");
  assert.equal(whatsappUrl("5511999991234"), "https://wa.me/5511999991234");
  assert.equal(whatsappUrl("123"), null);
  assert.equal(whatsappUrl(null), null);
});
