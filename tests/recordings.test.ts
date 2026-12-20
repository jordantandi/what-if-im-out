import { describe, expect, test } from "vitest";
import { evaluateRun } from "@/lib/checks";
import { business, scenarios } from "@/lib/data";
import { guideVersion } from "@/lib/guide-version";
import { buildOwnerRule } from "@/lib/owner-rule";
import { getRecording } from "@/lib/recordings";

// A failure here means the data or the checks changed after recording. Run `npm run record` again.
describe.each(scenarios.map((scenario) => [scenario.id, scenario] as const))("recording %s", (id, scenario) => {
  const recording = getRecording(id);

  test.each(["before", "after"] as const)("%s matches the current guide and checks", (name) => {
    const run = recording[name];
    const rules = name === "before" ? business.rules : [...business.rules, buildOwnerRule(scenario.defaultAnswer, business)];
    expect(recording.businessName).toBe(business.business.name);
    expect(run.rules).toEqual(rules);
    expect(run.guideVersion).toBe(guideVersion(rules));
    expect(run.model).not.toBe("");
    expect(Number.isNaN(Date.parse(run.ranAt))).toBe(false);

    const report = evaluateRun(scenario, { business, rules, events: run.events });
    expect(run.outcome).toEqual({ status: report.passed ? "passed" : "failed", report });
  });
});
