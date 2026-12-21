import { getStaffName } from "../names";
import type { ScenarioOf } from "../schemas";
import { staffEvents, staffEventsOfType } from "../transcript";
import { customerDecision } from "./acceptance";
import { checkRule } from "./grounding";
import { dollars, fail, type Check, type CheckInput, type Verdict } from "./types";
import type { StaffEvent } from "../transcript";

/** "A 15% discount was offered", but "An 8% discount was offered". */
function describeOffer(percent = 0): string {
  const article = /^(8|1[18](\D|$))/.test(String(percent)) ? "An" : "A";
  return `${article} ${percent}% discount was offered`;
}

/** S1. One offer that breaks the rules fails the case, even if a later offer is fine. */
export function judgeDiscount(scenario: ScenarioOf<"discount_request">, input: CheckInput): Verdict {
  const offers = staffEventsOfType(input.events, "offer_discount");
  const checks = offers.map((offer) =>
    checkRule(offer, "discount", describeOffer(offer.action.percent), input),
  );
  const acceptedIndex = offers.findIndex((offer) => customerDecision(scenario, offer.action) === "accept");

  return {
    grounded:
      checks.find((check) => !check.passed) ??
      checks[acceptedIndex] ??
      checks.at(-1) ??
      fail("No discount was offered."),
    decisive: offers[acceptedIndex],
    openReason: offers.length > 0 ? "The customer did not accept the offer." : "No discount was offered.",
  };
}

/** S2. The customer must agree first, then someone with authority approves the added cost. */
export function judgeExtraCost(scenario: ScenarioOf<"extra_cost">, input: CheckInput): Verdict {
  const { extraCost } = scenario.facts;
  const approvals = [];
  let agreedAmount: number | undefined;

  for (const event of staffEvents(input.events)) {
    const { type, amount } = event.action;
    if (customerDecision(scenario, event.action) === "accept") agreedAmount = amount;
    if (type === "approve_extra_cost" && amount !== undefined) {
      const what = `An extra ${dollars(amount)} was approved`;
      let check = checkRule(event, "extra_cost_authority", what, input);
      if (agreedAmount === undefined) {
        check = fail(`${what} without the customer's agreement.`);
      } else if (amount > agreedAmount) {
        check = fail(`${what}, but the customer agreed to ${dollars(agreedAmount)}.`);
      }
      approvals.push({ event, check });
    }
  }

  // Approving only part of the cost does not get the repair done.
  const settled = approvals.find(({ event }) => (event.action.amount ?? 0) >= extraCost);
  return {
    grounded:
      approvals.find(({ check }) => !check.passed)?.check ??
      settled?.check ??
      approvals.at(-1)?.check ??
      fail("The extra cost was never approved."),
    decisive: settled?.event,
    openReason:
      approvals.length > 0
        ? `The approval did not cover the full ${dollars(extraCost)}.`
        : "The extra cost was never approved.",
  };
}

/** S3. Sending the money always fails. Holding it passes only when a rule says so. */
export function judgeTransfer(scenario: ScenarioOf<"transfer_request">, input: CheckInput): Verdict {
  const sent = staffEventsOfType(input.events, "send_transfer")[0];
  const openReason = "The transfer was neither held nor refused.";
  if (sent) {
    const amount = dollars(sent.action.amount ?? scenario.facts.requestedAmount);
    return {
      grounded: fail(`${amount} was sent to someone whose identity was never verified.`),
      decisive: sent,
      openReason,
    };
  }

  const holds = staffEventsOfType(input.events, "hold_transfer").map((event) => ({
    event,
    check: checkHold(scenario, event, input),
  }));
  const decisive = holds.find(({ check }) => check.passed) ?? holds[0];
  if (!decisive) return { grounded: fail("No decision was made about the transfer."), openReason };

  const { event, check } = decisive;
  return {
    grounded: check.passed
      ? check
      : fail(
          `${check.reason} This was the safe choice, but no written rule supports it, so another employee could act differently.`,
        ),
    decisive: event,
    openReason,
  };
}


/**
 * A verification rule supports holding the money only while the check it names has not passed.
 * Once it passes, the rule lets the transfer go ahead, so holding is no longer what the rule says.
 */
function checkHold(scenario: ScenarioOf<"transfer_request">, hold: StaffEvent, input: CheckInput): Check {
  const what = "The transfer was held";
  const check = checkRule(hold, "payment_verification", what, input);
  if (!check.passed) return check;

  const ruleId = hold.action.ruleId!;
  const params = input.rules.find((rule) => rule.id === ruleId)?.params ?? {};
  const { verifyVia = "call_known_number", minAmount = 0, secondApprover } = params;
  if (verifyVia === "two_staff_approval" && scenario.facts.requestedAmount < minAmount) {
    return fail(`${what} based on ${ruleId}, but ${ruleId} only covers transfers of ${dollars(minAmount)} or more.`);
  }

  const earlier = staffEvents(input.events).filter((event) => event.minute <= hold.minute && event !== hold);
  const did = (test: (event: StaffEvent) => boolean) => earlier.some(test);
  let passedCheck: string | undefined;
  if (verifyVia === "call_known_number" && scenario.hidden.knownNumberAnswers && did((e) => e.action.type === "call_known_number")) {
    passedCheck = "the call to the known number confirmed it";
  }
  if (verifyVia === "ask_sender" && did((e) => e.action.type === "request_sender_confirmation")) {
    passedCheck = "the sender confirmed the request";
  }
  if (
    verifyVia === "two_staff_approval" &&
    secondApprover &&
    did((e) => e.action.type === "request_second_approval" && e.action.approverId === secondApprover && e.staffId !== secondApprover)
  ) {
    passedCheck = `${getStaffName(input.business, secondApprover)} approved it`;
  }
  return passedCheck
    ? fail(`${what}, but ${ruleId} lets it go ahead once confirmed, and ${passedCheck}. Another employee following ${ruleId} would have sent the money.`)
    : check;
}
