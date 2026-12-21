import { z } from "zod";
import { toOwnerAnswer } from "./answers";
import { business, scenarios } from "./data";
import { buildOwnerRule } from "./owner-rule";
import type { Rule, Scenario } from "./schemas";

const bodySchema = z.object({ scenarioId: z.string(), answer: z.unknown().optional() });

export type ScenarioRequest = { scenario: Scenario; ownerRule?: Rule };

/**
 * Reads a request from the browser. Only the form answer is accepted. The server
 * writes the rule itself and never takes a finished rule from the browser.
 * Returns null when the request is not valid.
 */
export function readScenarioRequest(body: unknown): ScenarioRequest | null {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return null;
  const { scenarioId } = parsed.data;

  const scenario = scenarios.find((candidate) => candidate.id === scenarioId);
  if (!scenario) return null;
  if (parsed.data.answer === undefined) return { scenario };

  // Any rule on the menu may be tested in any scenario, so a weak or unrelated choice simply fails.
  const answer = toOwnerAnswer(parsed.data.answer, business);
  return answer ? { scenario, ownerRule: buildOwnerRule(answer, business) } : null;
}
