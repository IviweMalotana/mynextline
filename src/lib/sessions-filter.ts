// Filtering for the Calls page. A call is "coached" when its mode is
// recorded as "coach"; calls with any other or missing status are excluded
// from the Coached view. "all" applies no predicate at all.

export type CoachingFilter = "all" | "coached";

export function parseCoachingFilter(
  value: string | string[] | undefined
): CoachingFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "coached" ? "coached" : "all";
}

/** Prisma `where` fragment for the coaching status filter. */
export function coachingWhere(filter: CoachingFilter): { mode?: string } {
  return filter === "coached" ? { mode: "coach" } : {};
}

/** Combine the coaching filter with the workspace scope (AND). */
export function combineWhere(
  companyId: string,
  filter: CoachingFilter
): { companyId: string; mode?: string } {
  return { companyId, ...coachingWhere(filter) };
}
