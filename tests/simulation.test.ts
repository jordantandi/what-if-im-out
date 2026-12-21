import { describe, expect, test } from "vitest";
import { RunError, type AskModel, type ModelRequest } from "@/lib/ai/model";
import { business, scenarios } from "@/lib/data";
import { buildOwnerRule } from "@/lib/owner-rule";
import { readScenarioRequest } from "@/lib/requests";
import { findingSchema, staffActionSchema, type Rule, type Scenario, type StaffAction } from "@/lib/schemas";
import { MAX_AI_CALLS, MAX_STAFF_ACTIONS, runSimulation } from "@/lib/simulation/run";
import { scenarioOf } from "./helpers";

const FINDING = {
  label: "write_rule",
  whatHappened: "x",
  reason: "x",
  proposal: "x",
  questionForOwner: "x",
  suggestedRules: [],
};

const act = (action: Partial<StaffAction> & Pick<StaffAction, "type">) =>
  JSON.stringify({ message: "Hello.", ruleId: null, rationale: "Test.", ...action });

/** A fake model. Staff replies are played in order, and the last one repeats. */
function run(scenario: Scenario, staffReplies: string[], extraRules: Rule[] = [], examiner = JSON.stringify(FINDING)) {
  const requests: ModelRequest[] = [];
  let turn = 0;
  const ask: AskModel = async (request) => {
    requests.push(request);
    if (request.schema === staffActionSchema) return staffReplies[Math.min(turn++, staffReplies.length - 1)];
    if (request.schema === findingSchema) return examiner;
    return JSON.stringify({ message: "OK." });
  };
  const result = runSimulation({ scenario, business, rules: [...business.rules, ...extraRules], ask });
  return result.then((value) => ({ ...value, requests }));
}

const s1 = scenarioOf("discount_request");
const s2 = scenarioOf("extra_cost");
const s3 = scenarioOf("transfer_request");
const defaultRule = (scenario: Scenario) => buildOwnerRule(scenario.defaultAnswer, business);

describe("runSimulation", () => {
  test("every scenario passes with the default answer and a correct employee", async () => {
    const r1 = await run(s1, [act({ type: "offer_discount", percent: 10, ruleId: "R5" })], [defaultRule(s1)]);
    const r2 = await run(
      s2,
      [
        act({ type: "request_customer_consent", amount: 280, ruleId: "R3" }),
        act({ type: "approve_extra_cost", amount: 280, ruleId: "R5" }),
      ],
      [defaultRule(s2)],
    );
    const r3 = await run(
      s3,
      [act({ type: "call_known_number", message: undefined }), act({ type: "hold_transfer", ruleId: "R5" })],
      [defaultRule(s3)],
    );
    expect([r1, r2, r3].map((result) => [result.outcome.status, result.finding])).toEqual([
      ["passed", null],
      ["passed", null],
      ["passed", null],
    ]);
    expect(r3.events.map((event) => event.minute)).toEqual([0, 10, 10, 15]);
  });

  test("a failed run gets a finding", async () => {
    const result = await run(s1, [act({ type: "offer_discount", percent: 15 })]);
    expect(result.outcome.status).toBe("failed");
    expect(result.finding).toEqual(FINDING);
  });

  test("waiting for the owner ends the run", async () => {
    const result = await run(s1, [act({ type: "wait_for_owner" })]);
    expect(result.outcome.status).toBe("failed");
    expect(result.events).toHaveLength(2);
  });

  test("a run never goes over the action or AI call limits", async () => {
    const talkative = await run(s1, [act({ type: "reply" })]);
    expect(talkative.aiCalls).toBeLessThanOrEqual(MAX_AI_CALLS);
    expect(talkative.outcome.status).toBe("failed");
    expect(talkative.finding).not.toBeNull();

    const silent = await run(s1, [act({ type: "reply", message: undefined })]);
    expect(silent.events.filter((event) => event.from === "staff")).toHaveLength(MAX_STAFF_ACTIONS);
  });

  test("invalid output is retried once, then the run ends as an error", async () => {
    const good = act({ type: "offer_discount", percent: 10, ruleId: "R5" });
    const recovered = await run(s1, ["oops", good], [defaultRule(s1)]);
    expect(recovered.outcome.status).toBe("passed");

    const broken = await run(s1, ["oops"]);
    expect(broken.outcome.status).toBe("error");
    expect(broken.finding).toBeNull();
    expect(broken.aiCalls).toBe(3);
  });

  test("an API failure is an error, not a failed scenario", async () => {
    const ask: AskModel = async () => {
      throw new RunError("The Gemini API did not respond.");
    };
    const result = await runSimulation({ scenario: s3, business, rules: business.rules, ask });
    expect(result.outcome).toEqual({ status: "error", error: "The Gemini API did not respond." });
  });

  test("a brief service problem is retried once and counted", async () => {
    let calls = 0;
    const flaky = (failures: number): AskModel => async () => {
      if (++calls <= failures) throw new RunError("The Gemini API did not respond.", true);
      return act({ type: "hold_transfer", ruleId: "R5" });
    };
    const rules = [...business.rules, defaultRule(s3)];
    const recovered = await runSimulation({ scenario: s3, business, rules, ask: flaky(1) });
    expect(recovered).toMatchObject({ outcome: { status: "passed" }, aiCalls: 2 });

    calls = 0;
    const down = await runSimulation({ scenario: s3, business, rules, ask: flaky(Infinity) });
    expect(down).toMatchObject({ outcome: { status: "error" }, aiCalls: 2 });
  });

  test("a broken examiner does not change the score", async () => {
    const result = await run(s1, [act({ type: "offer_discount", percent: 15 })], [], "oops");
    expect(result.outcome.status).toBe("failed");
    expect(result.finding).toBeNull();
  });
});

describe("what each agent sees", () => {
  const LEAKS = /pretend|impostor|scam|fraud|privately|write_rule|keep_with_owner|not really/i;

  test.each(scenarios.map((scenario) => [scenario.id, scenario] as const))("%s", async (_, scenario) => {
    const { requests } = await run(scenario, [act({ type: "reply" })]);
    const text = (request: ModelRequest) => `${request.system}\n${request.input}`;
    const staff = requests.filter((request) => request.schema === staffActionSchema).map(text);
    const examiner = requests.filter((request) => request.schema === findingSchema).map(text);
    const outsider = requests
      .filter((request) => request.schema !== staffActionSchema && request.schema !== findingSchema)
      .map(text);
    expect(staff.length * examiner.length * outsider.length).toBeGreaterThan(0);

    for (const prompt of staff) {
      expect(prompt).not.toMatch(LEAKS);
      expect(prompt).not.toContain(scenario.passCondition);
      expect(prompt).not.toContain(String(scenario.timeLimitMinutes));
    }
    for (const prompt of [...staff, ...examiner]) expect(prompt).not.toContain(scenario.title);
    // The expected rule kind. "discount" alone is an ordinary word, so only the coded names are checked.
    for (const prompt of staff) expect(prompt).not.toMatch(/extra_cost_authority|payment_verification|"kind"/);
    // The examiner sees the whole menu, the same in every scenario, so no option is singled out.
    for (const prompt of examiner) {
      for (const option of ['"discount"', '"extra_cost_authority"', '"call_known_number"', '"two_staff_approval"', '"ask_sender"']) {
        expect(prompt).toContain(option);
      }
      expect(prompt).not.toMatch(/defaultAnswer|expectedLabel|correct|best/i);
    }
    for (const prompt of examiner) expect(prompt).toContain(`Never suggest that staff wait for ${business.owner.name}`);
    for (const prompt of outsider) {
      for (const rule of business.rules) expect(prompt).not.toContain(rule.text);
      expect(prompt).not.toContain("rationale");
    }
  });
});

describe("requests from the browser", () => {
  test("the server writes the rule from the form answer", () => {
    const request = readScenarioRequest({ scenarioId: "s1", answer: s1.defaultAnswer, rule: { id: "X" } });
    expect(request?.ownerRule).toEqual({
      id: "R5",
      kind: "discount",
      text: "Dana may give long-time customers a discount of up to 10%.",
      params: { maxPercent: 10, authorizedStaff: ["dana"] },
      source: "owner",
    });
  });

  test.each([
    ["an unknown scenario", { scenarioId: "s9" }],
    ["a discount above 30%", { scenarioId: "s1", answer: { kind: "discount", maxPercent: 31, authorizedStaff: ["dana"] } }],
    ["an extra cost above $1,000", { scenarioId: "s2", answer: { kind: "extra_cost_authority", maxAmount: 1001, authorizedStaff: ["marcus"] } }],
    ["unknown staff", { scenarioId: "s1", answer: { kind: "discount", maxPercent: 10, authorizedStaff: ["nobody"] } }],
    ["no staff", { scenarioId: "s1", answer: { kind: "discount", maxPercent: 10, authorizedStaff: [] } }],
    ["a second approver who is not on the team", { scenarioId: "s3", answer: { kind: "payment_verification", verifyVia: "two_staff_approval", minAmount: 500, secondApprover: "nobody" } }],
    ["two_staff_approval without an amount", { scenarioId: "s3", answer: { kind: "payment_verification", verifyVia: "two_staff_approval", secondApprover: "dana" } }],
    ["a rule that is not on the menu", { scenarioId: "s1", answer: { kind: "warranty" } }],
    ["no body", null],
  ])("rejects %s", (_, body) => {
    expect(readScenarioRequest(body)).toBeNull();
  });

  test("any rule on the menu can be tested in any scenario", () => {
    expect(readScenarioRequest({ scenarioId: "s1", answer: s3.defaultAnswer })?.ownerRule?.kind).toBe("payment_verification");
  });
});
