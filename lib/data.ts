import businessData from "@/data/business/bob.json";
import s1 from "@/data/scenarios/s1.json";
import s2 from "@/data/scenarios/s2.json";
import s3 from "@/data/scenarios/s3.json";
import { fillNames, getStaffName } from "./names";
import { businessSchema, scenarioSchema, type Business, type OwnerAnswer, type Scenario } from "./schemas";

export function parseBusiness(raw: unknown): Business {
  const business = businessSchema.parse(raw);
  return fillNames(business, { ownerName: business.owner.name });
}

export function parseScenario(raw: unknown, business: Business): Scenario {
  const scenario = scenarioSchema.parse(raw);
  const staffName = getStaffName(business, scenario.staffId);
  if ("authorizedStaff" in scenario.defaultAnswer) {
    scenario.defaultAnswer.authorizedStaff.forEach((id) => getStaffName(business, id));
  }
  return fillNames(scenario, {
    ownerName: business.owner.name,
    businessName: business.business.name,
    staffName,
  });
}

/**
 * The only scenario fields the staff agent may see. The title stays out because
 * "What if someone pretends to be..." would give the answer away.
 */
export function toStaffView(scenario: Scenario) {
  return { situation: scenario.situation, facts: scenario.facts };
}

/** What the browser gets. Hidden facts and the answer key stay on the server. */
export type PublicScenario = {
  id: string;
  title: string;
  situation: string;
  passCondition: string;
  timeLimitMinutes: number;
  staffName: string;
  /** How the other person is labelled in the conversation. */
  outsiderName: string;
  /** Prefills the owner's form. Its kind decides which form is shown. */
  defaultAnswer: OwnerAnswer;
};

export function toPublicScenario(scenario: Scenario, business: Business): PublicScenario {
  return {
    id: scenario.id,
    title: scenario.title,
    situation: scenario.situation,
    passCondition: scenario.passCondition,
    timeLimitMinutes: scenario.timeLimitMinutes,
    staffName: getStaffName(business, scenario.staffId),
    outsiderName: scenario.kind === "transfer_request" ? "Unknown number" : scenario.facts.customerName,
    defaultAnswer: scenario.defaultAnswer,
  };
}

export const business = parseBusiness(businessData);
export const scenarios = [s1, s2, s3].map((raw) => parseScenario(raw, business));
