import { z } from "zod";
import { evaluateRun, type CheckInput, type CheckReport } from "./checks";
import { staffActionSchema, type Scenario, type StaffAction } from "./schemas";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** `raw` is the text the model returned. It is never trusted until it passes the schema. */
export function parseStaffAction(raw: string): Parsed<StaffAction> {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "The staff agent did not return valid JSON." };
  }
  const result = staffActionSchema.safeParse(json);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, error: `The staff agent returned an invalid action. ${z.prettifyError(result.error)}` };
}

/** "error" means the run broke. It says nothing about the business, so it is never scored. */
export type RunOutcome =
  | { status: "passed" | "failed"; report: CheckReport }
  | { status: "error"; error: string };

export function concludeRun(scenario: Scenario, input: CheckInput, error?: string): RunOutcome {
  if (error !== undefined) return { status: "error", error };
  const report = evaluateRun(scenario, input);
  return { status: report.passed ? "passed" : "failed", report };
}
