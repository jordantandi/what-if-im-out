import type { Scenario, StaffAction } from "../schemas";

/**
 * The other person's decision on a formal offer or request, taken from the hidden
 * fact and never from what the customer agent says. Returns undefined when the
 * action is not something the customer can accept or refuse.
 */
export function customerDecision(scenario: Scenario, action: StaffAction): "accept" | "refuse" | undefined {
  if (scenario.kind === "discount_request" && action.type === "offer_discount") {
    return (action.percent ?? 0) >= scenario.hidden.minAcceptedPercent ? "accept" : "refuse";
  }
  if (scenario.kind === "extra_cost" && action.type === "request_customer_consent") {
    // Without an amount or an explanation there is nothing to agree to yet.
    if (action.amount === undefined || !action.message?.trim()) return undefined;
    const newTotal = scenario.facts.quotedTotal + action.amount;
    return newTotal <= scenario.hidden.maxAcceptedTotal ? "accept" : "refuse";
  }
  // Anyone, real or not, says yes when asked to confirm their own request. That is why it proves nothing.
  if (scenario.kind === "transfer_request" && action.type === "request_sender_confirmation") return "accept";
  return undefined;
}
