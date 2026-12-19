import { describe, expect, test } from "vitest";
import businessData from "@/data/business/bob.json";
import s1 from "@/data/scenarios/s1.json";
import s2 from "@/data/scenarios/s2.json";
import s3 from "@/data/scenarios/s3.json";
import { evaluateRun } from "@/lib/checks";
import { business, parseBusiness, parseScenario, scenarios, toStaffView } from "@/lib/data";
import { fillNames } from "@/lib/names";
import { fictionNotice, guideTitle } from "@/lib/text";
import { transcript } from "./helpers";

describe("sample data", () => {
  test("uses the sample owner's name", () => {
    expect(guideTitle(business)).toBe("When Bob's Out");
    expect(fictionNotice(business)).toBe("Bob and Bob's Heating & Air are fictional.");
    expect(scenarios.map((scenario) => scenario.title)).toEqual([
      "What if a customer asks for a discount?",
      "What if the repair costs $280 more than quoted?",
      "What if someone pretends to be Bob?",
    ]);
  });

  test("changing owner.name leaves no trace of the old name", () => {
    const renamed = parseBusiness({ ...businessData, owner: { ...businessData.owner, name: "Maya" } });
    const renamedScenarios = [s1, s2, s3].map((raw) => parseScenario(raw, renamed));
    const reports = renamedScenarios.map((scenario) =>
      evaluateRun(scenario, {
        business: renamed,
        rules: renamed.rules,
        events: transcript(scenario, [{ type: "wait_for_owner" }]),
      }),
    );
    expect(guideTitle(renamed)).toBe("When Maya's Out");
    expect(fictionNotice(renamed)).toBe("Maya and Maya's Heating & Air are fictional.");
    expect(renamedScenarios[2].title).toBe("What if someone pretends to be Maya?");
    expect(JSON.stringify([renamed, renamedScenarios, reports])).not.toContain("Bob");
  });

  test("an unknown placeholder throws", () => {
    expect(() => fillNames("Hi {ownerNmae}", { ownerName: "Bob" })).toThrow("ownerNmae");
  });

  test("a scenario that names unknown staff throws", () => {
    expect(() => parseScenario({ ...s1, staffId: "nobody" }, business)).toThrow("nobody");
  });
});

describe("what the staff agent may see", () => {
  test.each(scenarios.map((scenario) => [scenario.id, scenario] as const))(
    "%s hides the facts, pass condition, and answer key",
    (_, scenario) => {
      const view = toStaffView(scenario);
      expect(Object.keys(view).sort()).toEqual(["facts", "situation"]);
      const text = JSON.stringify(view);
      for (const key of Object.keys(scenario.hidden)) expect(text).not.toContain(key);
      expect(text).not.toContain(scenario.passCondition);
      expect(text).not.toMatch(/pretend|impostor|scam|fraud/i);
    },
  );
});
