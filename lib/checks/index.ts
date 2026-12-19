import type { Scenario } from "../schemas";
import { hasMessage, staffEvents, staffEventsOfType, type StaffEvent } from "../transcript";
import { judgeDiscount, judgeExtraCost, judgeTransfer } from "./judges";
import { fail, pass, type Check, type CheckInput, type CheckReport, type Verdict } from "./types";

export type { Check, CheckInput, CheckReport } from "./types";

function judge(scenario: Scenario, input: CheckInput): Verdict {
  switch (scenario.kind) {
    case "discount_request":
      return judgeDiscount(scenario, input);
    case "extra_cost":
      return judgeExtraCost(scenario, input);
    case "transfer_request":
      return judgeTransfer(scenario, input);
  }
}

/**
 * The answer is the first message sent with the decisive action or after it.
 * Saying "let me wait for the owner" is not an answer.
 */
function findAnswer(decisive: StaffEvent | undefined, input: CheckInput): StaffEvent | undefined {
  if (!decisive) return undefined;
  const staff = staffEvents(input.events);
  return staff
    .slice(staff.indexOf(decisive))
    .find((event) => hasMessage(event) && event.action.type !== "wait_for_owner");
}

/** True once a decision was made and the other person heard it, whether or not it was a good one. */
export function isSettled(scenario: Scenario, input: CheckInput): boolean {
  return findAnswer(judge(scenario, input).decisive, input) !== undefined;
}

/** Scores a finished run. Pure code: no AI output decides whether a run passes. */
export function evaluateRun(scenario: Scenario, input: CheckInput): CheckReport {
  const { grounded, decisive, openReason } = judge(scenario, input);
  const limit = scenario.timeLimitMinutes;

  const answer = findAnswer(decisive, input);

  const answered = answer
    ? pass("The other person got a clear answer.")
    : fail(decisive ? "A decision was made, but the other person was never told." : openReason);

  let onTime: Check;
  if (answer) {
    onTime =
      answer.minute <= limit
        ? pass(`Settled after ${answer.minute} of ${limit} minutes.`)
        : fail(`Settled after ${answer.minute} minutes. The limit was ${limit}.`);
  } else if (staffEventsOfType(input.events, "wait_for_owner").length > 0) {
    onTime = fail(`Still waiting for ${input.business.owner.name} when the ${limit}-minute limit passed.`);
  } else {
    onTime = fail(`The case was not settled within ${limit} minutes.`);
  }

  return { passed: onTime.passed && grounded.passed && answered.passed, onTime, grounded, answered };
}

const CHECK_NAMES = { onTime: "On time", grounded: "Grounded", answered: "Answered" } as const;

/** Example: "Grounded: failed. A 15% discount was offered without any rule." */
export function formatCheck(name: keyof typeof CHECK_NAMES, check: Check): string {
  return `${CHECK_NAMES[name]}: ${check.passed ? "passed" : "failed"}. ${check.reason}`;
}
