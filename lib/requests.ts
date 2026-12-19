import { z } from "zod";
import { business, scenarios } from "./data";
import { buildOwnerRule } from "./owner-rule";
import { ownerAnswerSchema, type Rule, type Scenario } from "./schemas";

const bodySchema = z.object({ scenarioId: z.string(), answer: ownerAnswerSchema.optional() });

export type ScenarioRequest = { scenario: Scenario; ownerRule?: Rule };

/**
 * Reads a request from the browser. Only the form answer is accepted. The server
 * writes the rule itself and never takes a finished rule from the browser.
 * Returns null when the request is not valid.
 */
export function readScenarioRequest(body: unknown): ScenarioRequest | null {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return null;
  const { scenarioId, answer } = parsed.data;

  const scenario = scenarios.find((candidate) => candidate.id === scenarioId);
  if (!scenario) return null;
  if (!answer) return { scenario };

  if (answer.kind !== scenario.defaultAnswer.kind) return null;
  const staffIds = new Set(business.staff.map((member) => member.id));
  if ("authorizedStaff" in answer && !answer.authorizedStaff.every((id) => staffIds.has(id))) return null;
  return { scenario, ownerRule: buildOwnerRule(answer, business) };
}
