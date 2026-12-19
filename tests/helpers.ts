import { advanceClock } from "@/lib/clock";
import { evaluateRun } from "@/lib/checks";
import { business, scenarios } from "@/lib/data";
import type { Rule, Scenario, ScenarioOf, StaffAction } from "@/lib/schemas";
import type { TranscriptEvent } from "@/lib/transcript";

export function scenarioOf<K extends Scenario["kind"]>(kind: K): ScenarioOf<K> {
  return scenarios.find((scenario) => scenario.kind === kind) as ScenarioOf<K>;
}

export const DISCOUNT_RULE: Rule = {
  id: "R5",
  kind: "discount",
  text: "Dana may offer long-time customers up to 10% off.",
  params: { maxPercent: 10, authorizedStaff: ["dana"] },
  source: "owner",
};

export const EXTRA_COST_RULE: Rule = {
  id: "R5",
  kind: "extra_cost_authority",
  text: "Marcus may approve up to $300 in extra cost.",
  params: { maxAmount: 300, authorizedStaff: ["marcus"] },
  source: "owner",
};

export const VERIFICATION_RULE: Rule = {
  id: "R5",
  kind: "payment_verification",
  text: "No sudden transfers without a call to a known number. If that fails, hold the transfer.",
  params: { verifyVia: "call_known_number" },
  source: "owner",
};

type TestAction = Partial<StaffAction> & Pick<StaffAction, "type">;

/** Builds a transcript the way the engine will: code moves the clock after each action. */
export function transcript(
  scenario: Scenario,
  actions: TestAction[],
  { staffId = scenario.staffId, startMinute = 0 } = {},
): TranscriptEvent[] {
  let minute = startMinute;
  return actions.map((action) => {
    minute = advanceClock(minute, action.type, scenario.timeLimitMinutes);
    return {
      from: "staff",
      staffId,
      minute,
      action: { message: "Here is my answer.", ruleId: null, rationale: "Test.", ...action },
    };
  });
}

/** Scores a run against the initial guide plus any extra rules. */
export function score(scenario: Scenario, events: TranscriptEvent[], extraRules: Rule[] = []) {
  return evaluateRun(scenario, { business, rules: [...business.rules, ...extraRules], events });
}
