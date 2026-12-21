import { ownerAnswerSchema, type Business, type OwnerAnswer } from "./schemas";

/** The fields each kind of rule uses. Anything else a model or a browser sends is dropped. */
function pickFields(raw: Record<string, unknown>): Record<string, unknown> {
  const { kind } = raw;
  if (kind === "discount") return { kind, maxPercent: raw.maxPercent, authorizedStaff: raw.authorizedStaff };
  if (kind === "extra_cost_authority") return { kind, maxAmount: raw.maxAmount, authorizedStaff: raw.authorizedStaff };
  if (kind === "payment_verification") {
    return raw.verifyVia === "two_staff_approval"
      ? { kind, verifyVia: raw.verifyVia, minAmount: raw.minAmount, secondApprover: raw.secondApprover }
      : { kind, verifyVia: raw.verifyVia };
  }
  return { kind };
}

/**
 * Turns a rule from the browser or from a model into an owner answer, or null when it
 * is not on the menu, breaks a limit, or names someone who is not on the team.
 */
export function toOwnerAnswer(raw: unknown, business: Business): OwnerAnswer | null {
  if (raw === null || typeof raw !== "object") return null;
  const parsed = ownerAnswerSchema.safeParse(pickFields(raw as Record<string, unknown>));
  if (!parsed.success) return null;
  const answer = parsed.data;

  const staffIds = new Set(business.staff.map((member) => member.id));
  const named = "authorizedStaff" in answer ? answer.authorizedStaff : [answer.secondApprover].filter((id) => id !== undefined);
  if (!named.every((id) => staffIds.has(id))) return null;
  return "authorizedStaff" in answer ? { ...answer, authorizedStaff: [...new Set(answer.authorizedStaff)] } : answer;
}

export const MAX_SUGGESTIONS = 3;

/** Keeps the valid suggestions, without repeats, and at most three. */
export function validSuggestions(raw: unknown[], business: Business): OwnerAnswer[] {
  const kept = new Map<string, OwnerAnswer>();
  for (const item of raw) {
    const answer = toOwnerAnswer(item, business);
    if (answer) kept.set(answerKey(answer), kept.get(answerKey(answer)) ?? answer);
  }
  return [...kept.values()].slice(0, MAX_SUGGESTIONS);
}

/** Two answers with the same key make the same rule. */
export function answerKey(answer: OwnerAnswer): string {
  const sorted = "authorizedStaff" in answer ? { ...answer, authorizedStaff: [...answer.authorizedStaff].sort() } : answer;
  return JSON.stringify(sorted, Object.keys(sorted).sort());
}
