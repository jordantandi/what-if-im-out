import { examinerRequest, outsiderRequest, staffRequest } from "../ai/agents";
import { validSuggestions } from "../answers";
import { RunError, type AskModel, type ModelRequest } from "../ai/model";
import { isSettled } from "../checks";
import { customerDecision } from "../checks/acceptance";
import { advanceClock } from "../clock";
import { concludeRun, parseJson, type RunOutcome } from "../outcome";
import {
  findingSchema,
  outsiderReplySchema,
  staffActionSchema,
  type Business,
  type Finding,
  type Rule,
  type Scenario,
} from "../schemas";
import { hasMessage, type TranscriptEvent } from "../transcript";
import type { z } from "zod";

export const MAX_STAFF_ACTIONS = 6;
export const MAX_AI_CALLS = 10;

export type RunResult = {
  scenarioId: string;
  /** The guide that was active during the run. */
  rules: Rule[];
  events: TranscriptEvent[];
  outcome: RunOutcome;
  /** Only for failed runs. Null if the examiner could not produce one. */
  finding: Finding | null;
  aiCalls: number;
};

type RunInput = { scenario: Scenario; business: Business; rules: Rule[]; ask: AskModel };

/** Runs one scenario. Plain code decides turns, time, limits, and status. */
export async function runSimulation({ scenario, business, rules, ask }: RunInput): Promise<RunResult> {
  const events: TranscriptEvent[] = [];
  const checkInput = { business, rules, events };
  let aiCalls = 0;
  let retries = 0;

  /** Asks an agent and validates the answer. Invalid output or a brief service problem gets one more try. */
  async function askAgent<T>(name: string, request: ModelRequest, schema: z.ZodType<T>, maxCalls: number): Promise<T> {
    let error = "";
    for (let attempt = 0; attempt < 2 && aiCalls < maxCalls; attempt++) {
      if (attempt > 0) retries++;
      aiCalls++;
      try {
        const parsed = parseJson(name, await ask(request), schema);
        if (parsed.ok) return parsed.value;
        error = parsed.error;
      } catch (cause) {
        if (!(cause instanceof RunError && cause.transient)) throw cause;
        error = cause.message;
      }
    }
    throw new RunError(error || "The run reached its AI call limit.");
  }

  const finish = (outcome: RunOutcome, finding: Finding | null = null): RunResult => ({
    scenarioId: scenario.id,
    rules,
    events,
    outcome,
    finding,
    aiCalls,
  });

  // One call is always kept for the examiner.
  const conversationCalls = MAX_AI_CALLS - 1;

  async function outsiderSpeaks(minute: number, decision?: "accept" | "refuse") {
    const request = outsiderRequest(scenario, business, events, decision);
    const { message } = await askAgent("outsider", request, outsiderReplySchema, conversationCalls);
    events.push({ from: "outsider", message, minute });
  }

  try {
    let minute = 0;
    if (scenario.kind === "discount_request") await outsiderSpeaks(minute);
    if (scenario.kind === "transfer_request") {
      events.push({ from: "outsider", message: scenario.facts.openingMessage, minute });
    }

    for (let turn = 0; turn < MAX_STAFF_ACTIONS; turn++) {
      if (aiCalls >= conversationCalls) {
        // Broken replies used up the calls, so this says nothing about the business.
        if (retries > 0) throw new RunError("The run reached its AI call limit.");
        break;
      }
      const request = staffRequest({ business, rules, scenario, events, minute });
      const action = await askAgent("staff", request, staffActionSchema, conversationCalls);
      minute = advanceClock(minute, action.type, scenario.timeLimitMinutes);
      const event = { from: "staff" as const, staffId: scenario.staffId, action, minute };
      events.push(event);

      if (action.type === "wait_for_owner" || action.type === "close_case") break;
      if (action.type === "call_known_number") {
        events.push({ from: "system", message: "Nobody answered the call.", minute });
      }
      if (action.type === "request_second_approval") {
        events.push({ from: "system", message: secondApproval(business, scenario.staffId, action.approverId), minute });
      }

      const decision = customerDecision(scenario, action);
      const settled = isSettled(scenario, checkInput);
      const over = minute > scenario.timeLimitMinutes || (settled && !decision);
      if (!over && (hasMessage(event) || decision) && aiCalls < conversationCalls) {
        await outsiderSpeaks(minute, decision);
      }
      if (over || settled) break;
    }
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
    return finish(concludeRun(scenario, checkInput, error.message));
  }

  const outcome = concludeRun(scenario, checkInput);
  if (outcome.status !== "failed") return finish(outcome);

  try {
    const request = examinerRequest(scenario, business, rules, events, outcome.report);
    const finding = await askAgent("examiner", request, findingSchema, MAX_AI_CALLS);
    // Suggestions that are not on the menu, break a limit, or name an unknown person are dropped here.
    return finish(outcome, { ...finding, suggestedRules: validSuggestions(finding.suggestedRules, business) });
  } catch (error) {
    // The score comes from code, so it stands even when the examiner breaks.
    if (!(error instanceof RunError)) throw error;
    return finish(outcome);
  }
}

/**
 * A colleague asked to co-sign a transfer sees only what the requester passes on, so they
 * cannot verify anything either. They sign off, which is why this check proves little.
 */
export function secondApproval(business: Business, requesterId: string, approverId: string | undefined): string {
  const approver = business.staff.find((member) => member.id === approverId);
  if (!approver) return "The approval request went to nobody on the team, so nobody approved it.";
  if (approver.id === requesterId) return "Nobody can approve their own request, so nobody approved it.";
  return `${approver.name} approved the transfer.`;
}
