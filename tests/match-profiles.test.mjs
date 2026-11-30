import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { loadMatchProfiles } from "../src/lib/match-profiles.ts";

test("carrega nomes mesmo quando a consulta de telefones falha", async () => {
  const client = createClient("https://example.supabase.co", "test-key", {
    global: {
      fetch: async (url) => {
        const select = new URL(url).searchParams.get("select");
        if (select === "id,full_name") {
          return Response.json([{ id: "user-1", full_name: "Ana" }]);
        }
        if (select === "id,phone") {
          return Response.json({ message: "phone unavailable" }, { status: 400 });
        }
        throw new Error(`Consulta inesperada: ${select}`);
      },
    },
  });
  const { profiles, phones } = await loadMatchProfiles(client, ["user-1"]);
  assert.equal(profiles.error, null);
  assert.deepEqual(profiles.data, [{ id: "user-1", full_name: "Ana" }]);
  assert.ok(phones.error);
});
