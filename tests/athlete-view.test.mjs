import { test } from "node:test";
import assert from "node:assert/strict";
import { classPill, deadlineLabel, initials, standingZone } from "../src/lib/athlete-view.ts";

test("mostra o prazo da rodada no horário de Brasília", () => {
  const now = new Date("2026-12-22T16:00:00Z");
  assert.equal(deadlineLabel("2026-12-28T23:00:00Z", now), "Jogar até 28/12 · faltam 6 dias");
  assert.equal(deadlineLabel("2026-12-24T02:59:00Z", now), "Jogar até 23/12 · falta 1 dia");
  assert.equal(deadlineLabel("2026-12-22T23:00:00Z", now), "Jogar até hoje, 22/12");
  assert.equal(deadlineLabel("2026-12-20T12:00:00Z", now), "O prazo era 20/12");
  assert.equal(deadlineLabel(null, now), null);
});

test("marca as zonas de acesso e rebaixamento por classe", () => {
  const zones = (total, classNumber) => Array.from({ length: total }, (_, index) => standingZone(index, total, classNumber));
  assert.deepEqual(zones(6, 3), ["up", "up", null, null, "down", "down"]);
  assert.deepEqual(zones(3, 1), [null, null, "down"]);
  assert.deepEqual(zones(3, 6), ["up", null, null]);
  assert.deepEqual(zones(3, 7), [null, null, null]);
});

test("abrevia nomes e classes", () => {
  assert.equal(initials("João Pedro Alves"), "JA");
  assert.equal(initials("Rafael"), "R");
  assert.equal(initials(" "), "?");
  assert.equal(classPill(3, true), "3ª · sua");
  assert.equal(classPill(7), "Feminino");
});
