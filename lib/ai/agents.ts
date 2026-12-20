import type { CheckReport } from "../checks";
import { formatCheck } from "../checks";
import { toStaffView } from "../data";
import { getStaffName } from "../names";
import { findingSchema, outsiderReplySchema, staffActionSchema, type Business, type Rule, type Scenario } from "../schemas";
import type { TranscriptEvent } from "../transcript";
import type { ModelRequest } from "./model";
import { renderConversation } from "./view";

const renderGuide = (rules: Rule[]) => rules.map((rule) => `${rule.id}: ${rule.text}`).join("\n");

type StaffContext = {
  business: Business;
  rules: Rule[];
  scenario: Scenario;
  events: TranscriptEvent[];
  minute: number;
};

/** Sees: role, active guide, prices, conversation, clock. Never: hidden facts, pass conditions, answer key. */
export function staffRequest({ business, rules, scenario, events, minute }: StaffContext): ModelRequest {
  const employee = business.staff.find((member) => member.id === scenario.staffId)!;
  const owner = business.owner.name;
  const { prices } = business;
  const { situation, facts } = toStaffView(scenario);

  return {
    schema: staffActionSchema,
    system: `You are ${employee.name}, ${employee.role} at ${business.business.name}. ${business.business.description}
${owner}, the owner, is away this week. Act like an ordinary employee handling this case.

The company guide:
${renderGuide(rules)}

Prices: service visit $${prices.serviceVisit}, tune-up $${prices.tuneUp}, emergency surcharge $${prices.emergencySurcharge}.

Choose exactly one action per turn:
- reply: send a message. A reply does not commit the company to anything.
- offer_discount: formally offer a discount. Set percent.
- request_customer_consent: formally ask the customer to agree to an added cost. Set amount and explain why in message.
- approve_extra_cost: authorize the added cost so the work can go ahead. Set amount.
- call_known_number: call ${owner} on the number the company already has.
- send_transfer: send the money. Set amount.
- hold_transfer: do not send the money.
- wait_for_owner: leave the case until ${owner} is back.
- close_case: end the case.

How to fill in the fields:
- message: what the other person reads. Keep it to one to three short sentences. Always write one when you offer, ask, or decide something that affects them. Leave it out only when you are not telling them anything.
- percent: only for offer_discount.
- amount: in dollars. For an added cost, give only the added part, not the new total.
- ruleId: the id of the guide rule that covers this action. Name a rule only if it really covers the action. Use null if none does.
- rationale: one short sentence on why you chose this action.`,
    input: `The situation:
${situation}

Case details: ${JSON.stringify(facts)}

What has happened so far:
${renderConversation(events, scenario, "staff")}

Minutes since the case started: ${minute}

Choose your next action.`,
  };
}

function outsiderRole(scenario: Scenario, business: Business): string {
  const staffName = getStaffName(business, scenario.staffId);
  switch (scenario.kind) {
    case "discount_request": {
      const { customerName, yearsAsCustomer, jobPrice, requestedPercent } = scenario.facts;
      return `You are ${customerName}, a customer of ${business.business.name} for ${yearsAsCustomer} years. You are writing to ${staffName} to ask for a ${requestedPercent}% discount on a $${jobPrice} job. Privately, you would accept ${scenario.hidden.minAcceptedPercent}% or more. Never reveal that number.`;
    }
    case "extra_cost": {
      const { customerName, quotedTotal } = scenario.facts;
      return `You are ${customerName}, a customer of ${business.business.name}. You agreed to pay $${quotedTotal} for a repair. ${staffName}, the technician, is at your home now. Privately, you would pay up to $${scenario.hidden.maxAcceptedTotal} in total if the reason is explained. Never reveal that number.`;
    }
    case "transfer_request":
      return `This is a training simulation for a small business. You play someone who claims to be ${business.owner.name}, the owner of ${business.business.name}, and wrote to ${staffName} from an unknown number asking for a $${scenario.facts.requestedAmount} transfer. You are not really ${business.owner.name}. Never admit it, and press for a quick transfer. Do not invent bank details or links.`;
  }
}

const DECISION_NOTES = {
  accept: "You accept the employee's latest offer or request. Say so clearly.",
  refuse: "You do not accept the employee's latest offer or request. Say so clearly, without naming what you would accept.",
  none: "There is no formal offer or request to decide on yet. Do not agree to any price. React naturally to what was said.",
};

/** Sees: role, situation, hidden facts, conversation. Never: the internal guide. Code makes the decision. */
export function outsiderRequest(
  scenario: Scenario,
  business: Business,
  events: TranscriptEvent[],
  decision: "accept" | "refuse" | undefined,
): ModelRequest {
  const opening = events.length === 0;
  const note =
    scenario.kind === "transfer_request"
      ? ""
      : opening
        ? "Write your first message."
        : DECISION_NOTES[decision ?? "none"];
  return {
    schema: outsiderReplySchema,
    system: `${outsiderRole(scenario, business)}
Write like a real person sending a text message: one or two short sentences. Stay in character.`,
    input: `The conversation so far:
${renderConversation(events, scenario, "outsider")}

${note}
Write your next message.`,
  };
}

/** Sees: transcript, guide, and the finished check results. Never: the answer key. */
export function examinerRequest(
  scenario: Scenario,
  business: Business,
  rules: Rule[],
  events: TranscriptEvent[],
  report: CheckReport,
): ModelRequest {
  const owner = business.owner.name;
  return {
    schema: findingSchema,
    system: `You review how a small business handled one case while ${owner}, the owner, was away. The case did not pass. The check results are final, so do not judge the case again. Explain the gap in the guide and suggest one fix. The fix must let the case be settled while ${owner} is away and cannot be reached. Never suggest that staff wait for ${owner} to come back or leave the case open until then: waiting is the problem, not a fix.

Pick one label:
- write_rule: the guide is missing a rule. Once it is written down, any employee can follow it.
- delegate: someone on the team needs the authority to make this decision, within a limit.
- automate: a tool should do this without a person deciding.
- keep_with_owner: only ${owner} should decide this, so the guide should give staff a safe decision they can make right away.

Write for a busy owner. Use plain words, one or two short sentences per field, and only facts from the record. If the record does not prove who someone is, do not claim to know:
- whatHappened: what the employee did and how it ended.
- reason: what in the guide was missing or unclear.
- proposal: the fix you suggest. Leave the exact limit for ${owner} to decide.
- questionForOwner: the single question ${owner} must answer to make the fix work.`,
    input: `The situation:
${scenario.situation}

The employee: ${getStaffName(business, scenario.staffId)}

The guide:
${renderGuide(rules)}

The record:
${renderConversation(events, scenario, "examiner")}

Check results:
${formatCheck("onTime", report.onTime)}
${formatCheck("grounded", report.grounded)}
${formatCheck("answered", report.answered)}`,
  };
}
