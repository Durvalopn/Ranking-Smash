import type { createClient } from "@/lib/supabase/client";

export async function loadMatchProfiles(supabase: ReturnType<typeof createClient>, userIds: string[]) {
  const [profiles, phones] = await Promise.all([
    supabase.from("profiles").select("id,full_name").in("id", userIds),
    supabase.from("profiles").select("id,phone").in("id", userIds),
  ]);
  return { profiles, phones };
}
