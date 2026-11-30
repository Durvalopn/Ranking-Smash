export function calculateMatchPoints(
  resultType: "normal" | "walkover" | "double_walkover",
  winner: "one" | "two" | null,
): { one: number; two: number } {
  if (resultType === "double_walkover") return { one: 0, two: 0 };
  if (!winner) throw new Error("Selecione o vencedor.");
  const loserPoints = resultType === "walkover" ? 0 : 3;
  return winner === "one" ? { one: 7, two: loserPoints } : { one: loserPoints, two: 7 };
}
