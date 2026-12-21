import { toOwnerAnswer } from "../answers";
import { parseJson } from "../outcome";
import { translationSchema, type Business, type OwnerAnswer } from "../schemas";
import { translatorRequest } from "./agents";
import { RunError, type AskModel } from "./model";

export const MAX_RULE_TEXT = 500;

/**
 * Turns the owner's own words into a menu rule. Returns null when the rule does not fit the
 * menu or the values break its limits. Throws RunError when the AI service gives no answer.
 */
export async function translateRule(text: string, business: Business, ask: AskModel): Promise<OwnerAnswer | null> {
  let error = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const parsed = parseJson("translator", await ask(translatorRequest(text, business)), translationSchema);
      if (parsed.ok) return parsed.value.fits ? toOwnerAnswer(parsed.value, business) : null;
      error = parsed.error;
    } catch (cause) {
      if (!(cause instanceof RunError && cause.transient)) throw cause;
      error = cause.message;
    }
  }
  throw new RunError(error);
}
