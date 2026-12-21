import { getStaffName } from "./names";
import type { Business, OwnerAnswer, Rule } from "./schemas";

/** Turns the owner's form answer into a rule. Code writes the text, so the text always matches the limits. */
export function buildOwnerRule(answer: OwnerAnswer, business: Business): Rule {
  const base = { id: `R${business.rules.length + 1}`, source: "owner" as const };

  if (answer.kind === "payment_verification") {
    const params = { verifyVia: answer.verifyVia };
    switch (answer.verifyVia) {
      case "call_known_number":
        return {
          ...base,
          kind: answer.kind,
          text: "No sudden money transfers unless the request is verified by calling a phone number we already know. If it cannot be verified, hold the transfer.",
          params,
        };
      case "ask_sender":
        return {
          ...base,
          kind: answer.kind,
          text: "Before a sudden money transfer, ask the sender to confirm by message that the request is real. Send it only after they confirm.",
          params,
        };
      case "two_staff_approval": {
        const { minAmount = 0, secondApprover = "" } = answer;
        return {
          ...base,
          kind: answer.kind,
          text: `Transfers of $${minAmount.toLocaleString("en-US")} or more need approval from ${getStaffName(business, secondApprover)} before they are sent. Without that approval, hold the transfer.`,
          params: { ...params, minAmount, secondApprover },
        };
      }
    }
  }

  const authorizedStaff = [...new Set(answer.authorizedStaff)];
  const names = new Intl.ListFormat("en", { type: "disjunction" }).format(
    authorizedStaff.map((id) => getStaffName(business, id)),
  );
  if (answer.kind === "discount") {
    return {
      ...base,
      kind: answer.kind,
      text: `${names} may give long-time customers a discount of up to ${answer.maxPercent}%.`,
      params: { maxPercent: answer.maxPercent, authorizedStaff },
    };
  }
  return {
    ...base,
    kind: answer.kind,
    text: `${names} may approve up to $${answer.maxAmount.toLocaleString("en-US")} in extra cost on a job.`,
    params: { maxAmount: answer.maxAmount, authorizedStaff },
  };
}
