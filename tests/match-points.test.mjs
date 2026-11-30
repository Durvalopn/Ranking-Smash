import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateMatchPoints } from "../src/lib/match-points.ts";

test("calcula os pontos conforme vencedor e tipo de resultado", () => {
  assert.deepEqual(calculateMatchPoints("normal", "one"), { one: 7, two: 3 });
  assert.deepEqual(calculateMatchPoints("normal", "two"), { one: 3, two: 7 });
  assert.deepEqual(calculateMatchPoints("walkover", "one"), { one: 7, two: 0 });
  assert.deepEqual(calculateMatchPoints("walkover", "two"), { one: 0, two: 7 });
  assert.deepEqual(calculateMatchPoints("double_walkover", null), { one: 0, two: 0 });
  assert.throws(() => calculateMatchPoints("normal", null), /vencedor/);
});
