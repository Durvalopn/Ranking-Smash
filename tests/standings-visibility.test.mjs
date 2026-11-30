import { test } from "node:test";
import assert from "node:assert/strict";
import { isVisibleInStandings } from "../src/lib/standings-visibility.ts";

test("inativos e pendentes não aparecem; atletas reativados voltam a aparecer", () => {
  const statuses = ["active", "licensed", "inactive", "pendente"];
  assert.deepEqual(statuses.filter(status => isVisibleInStandings(status)), ["active", "licensed"]);
  assert.equal(isVisibleInStandings("inactive", true), true);
  assert.equal(isVisibleInStandings("pendente", true), false);
  assert.equal(isVisibleInStandings(undefined), true);
});
