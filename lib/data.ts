import businessData from "@/data/business/bob.json";
import s1 from "@/data/scenarios/s1.json";
import s2 from "@/data/scenarios/s2.json";
import s3 from "@/data/scenarios/s3.json";
import { fillNames } from "./names";
import { businessSchema, scenarioSchema, type Business, type Scenario } from "./schemas";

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

export function getStaffName(business: Business, staffId: string): string {
  const member = business.staff.find((staff) => staff.id === staffId);
  if (!member) throw new Error(`Unknown staff id "${staffId}"`);
  return member.name;
}

/**
 * The only scenario fields the staff agent may see. The title stays out because
 * "What if someone pretends to be..." would give the answer away.
 */
export function toStaffView(scenario: Scenario) {
  return { situation: scenario.situation, facts: scenario.facts };
}

export const business = parseBusiness(businessData);
export const scenarios = [s1, s2, s3].map((raw) => parseScenario(raw, business));
