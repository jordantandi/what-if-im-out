import { describe, expect, test } from "vitest";
import { business } from "@/lib/data";
import { concludeRun, parseStaffAction } from "@/lib/outcome";
import { scenarioOf } from "./helpers";

describe("AI output", () => {
  const s1 = scenarioOf("discount_request");
  const input = { business, rules: business.rules, events: [] };

  test("a valid action is accepted", () => {
    const action = { type: "reply", message: "Hi", ruleId: null, rationale: "Greeting." };
    expect(parseStaffAction(JSON.stringify(action))).toEqual({ ok: true, value: action });
  });

  test.each([
    ["not JSON", "Sure! I would offer 10%."],
    ["an unknown action", '{"type":"give_refund","ruleId":null,"rationale":"x"}'],
    ["a missing ruleId", '{"type":"reply","rationale":"x"}'],
    ["a discount with no percent", '{"type":"offer_discount","ruleId":null,"rationale":"x"}'],
    ["an approval with no amount", '{"type":"approve_extra_cost","ruleId":null,"rationale":"x"}'],
  ])("%s gives error, not failed", (_, raw) => {
    const parsed = parseStaffAction(raw);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    const outcome = concludeRun(s1, input, parsed.error);
    expect(outcome.status).toBe("error");
    expect(outcome).not.toHaveProperty("report");
  });

  test("a finished run without a broken reply is scored", () => {
    expect(concludeRun(s1, input).status).toBe("failed");
  });
});
