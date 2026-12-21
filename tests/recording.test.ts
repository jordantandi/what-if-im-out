import { describe, expect, test } from "vitest";
import { RunError, type AskModel } from "@/lib/ai/model";
import { business } from "@/lib/data";
import { MAX_ATTEMPTS, recordAll } from "@/lib/recording";
import { findingSchema, staffActionSchema } from "@/lib/schemas";
import { scenarioOf } from "./helpers";

const FINDING = { label: "write_rule", whatHappened: "x", reason: "x", proposal: "x", questionForOwner: "x", suggestedRules: [] };

/** The employee always waits, so every finished run fails. The first `broken` staff calls hit an API error. */
function record(broken: number) {
  let staffCalls = 0;
  let pauses = 0;
  const log: string[] = [];
  const ask: AskModel = async ({ schema }) => {
    if (schema === staffActionSchema) {
      if (staffCalls++ < broken) throw new RunError("No quota.");
      return JSON.stringify({ type: "wait_for_owner", ruleId: null, rationale: "Test." });
    }
    return JSON.stringify(schema === findingSchema ? FINDING : { message: "Hi." });
  };
  const result = recordAll({
    scenarios: [scenarioOf("discount_request")],
    business,
    ask,
    model: "test-model",
    pause: async () => void pauses++,
    log: (line) => log.push(line),
  });
  return { result, log, pauses: () => pauses };
}

describe("recordAll", () => {
  test("keeps failed runs as they are, with a pause between runs", async () => {
    const { result, log, pauses } = record(0);
    const [recording] = await result;
    expect(recording.before.outcome.status).toBe("failed");
    expect(recording.after.outcome.status).toBe("failed");
    expect(recording.after.rules).toHaveLength(business.rules.length + 1);
    expect(recording.before.guideVersion).not.toBe(recording.after.guideVersion);
    expect(log).toHaveLength(2);
    expect(pauses()).toBe(1);
  });

  test("repeats only runs that end as an error", async () => {
    const { result, log, pauses } = record(2);
    await result;
    expect(log.map((line) => line.split(" ").slice(1, 3).join(" "))).toEqual([
      "before: error",
      "before: error",
      "before: failed",
      "after: failed",
    ]);
    expect(pauses()).toBe(3);
  });

  test("gives up after too many errors instead of saving an error", async () => {
    const { result, log } = record(Infinity);
    await expect(result).rejects.toThrow("ended as an error");
    expect(log).toHaveLength(MAX_ATTEMPTS);
  });
});
