export function isVisibleInStandings(status: string | undefined, includeInactive = false) {
  return status !== "pendente" && (includeInactive || status !== "inactive");
}
