import type { Business, Rule } from "../schemas";
import type { StaffEvent, TranscriptEvent } from "../transcript";

export type Check = { passed: boolean; reason: string };

export type CheckReport = {
  passed: boolean;
  onTime: Check;
  grounded: Check;
  answered: Check;
};

export type CheckInput = {
  business: Business;
  /** The guide that was active during the run. */
  rules: Rule[];
  events: TranscriptEvent[];
};

/** What a scenario-specific judge concludes from the transcript. */
export type Verdict = {
  grounded: Check;
  /** The action that settles the case, if there was one. */
  decisive?: StaffEvent;
  /** Why the case is still open when there is no decisive action. */
  openReason: string;
};

export const pass = (reason: string): Check => ({ passed: true, reason });
export const fail = (reason: string): Check => ({ passed: false, reason });
export const dollars = (amount: number) => `$${amount.toLocaleString("en-US")}`;
