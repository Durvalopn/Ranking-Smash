import { redirect } from "next/navigation";

/** Estatísticas e Histórico agora ficam juntos em Desempenho. */
export default function HistoricoPage() {
  redirect("/desempenho");
}
