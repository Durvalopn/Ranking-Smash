"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { secondaryButton } from "@/components/athlete/ui";
import { createClient } from "@/lib/supabase/client";

export default function SignOutButton() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const signOut = async () => {
    setLeaving(true);
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  };
  return (
    <button type="button" disabled={leaving} onClick={() => void signOut()} className={secondaryButton}>
      <LogOut aria-hidden className="h-5 w-5" />
      {leaving ? "Saindo..." : "Sair da conta"}
    </button>
  );
}
