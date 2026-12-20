import { RunError, type AskModel } from "./ai/model";
import { guideVersion } from "./guide-version";
import { buildOwnerRule } from "./owner-rule";
import type { Business, Scenario } from "./schemas";
import { runSimulation, type RunResult } from "./simulation/run";

export type RecordedRun = RunResult & { model: string; ranAt: string; guideVersion: string };

/** Two real runs of one scenario: with the initial guide, then with the owner's default answer added. */
export type Recording = {
  scenarioId: string;
  businessName: string;
  before: RecordedRun;
  after: RecordedRun;
};

export const MAX_ATTEMPTS = 5;

type RecordInput = {
  scenarios: Scenario[];
  business: Business;
  ask: AskModel;
  model: string;
  /** Called between runs, so a free API quota can recover. */
  pause: () => Promise<void>;
  log: (line: string) => void;
};

/**
 * Records every scenario before and after. Only a run that ends as "error" is repeated,
 * because it has no result. A pass or a fail is kept as it is, whatever it says.
 */
export async function recordAll({ scenarios, business, ask, model, pause, log }: RecordInput): Promise<Recording[]> {
  let first = true;

  async function record(scenario: Scenario, name: "before" | "after"): Promise<RecordedRun> {
    const rules = name === "before" ? business.rules : [...business.rules, buildOwnerRule(scenario.defaultAnswer, business)];
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (!first) await pause();
      first = false;
      const result = await runSimulation({ scenario, business, rules, ask });
      const { outcome } = result;
      log(`${scenario.id} ${name}: ${outcome.status}${outcome.status === "error" ? ` (${outcome.error})` : ""}`);
      if (outcome.status !== "error") {
        return { ...result, model, ranAt: new Date().toISOString(), guideVersion: guideVersion(rules) };
      }
    }
    throw new RunError(`${scenario.id} ${name} ended as an error ${MAX_ATTEMPTS} times.`);
  }

  const recordings: Recording[] = [];
  for (const scenario of scenarios) {
    const before = await record(scenario, "before");
    const after = await record(scenario, "after");
    recordings.push({ scenarioId: scenario.id, businessName: business.business.name, before, after });
  }
  return recordings;
}
