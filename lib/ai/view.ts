import type { Scenario } from "../schemas";
import { hasMessage, type TranscriptEvent } from "../transcript";

type Viewer = "staff" | "outsider" | "examiner";

const money = (amount: number) => `$${amount.toLocaleString("en-US")}`;

/** The formal part of an action that the customer can see, such as the exact discount or added cost. */
function formalTerms(event: Extract<TranscriptEvent, { from: "staff" }>, scenario: Scenario): string {
  const { type, percent, amount } = event.action;
  if (type === "offer_discount") return `[Offer: ${percent}% discount] `;
  if (type === "request_customer_consent" && scenario.kind === "extra_cost" && amount !== undefined) {
    const newTotal = scenario.facts.quotedTotal + amount;
    return `[Request: agree to an extra ${money(amount)}, for a new total of ${money(newTotal)}] `;
  }
  return "";
}

/** Renders the conversation with only what the viewer is allowed to see. */
export function renderConversation(events: TranscriptEvent[], scenario: Scenario, viewer: Viewer): string {
  const lines = events.flatMap((event) => {
    const time = `[minute ${event.minute}]`;
    if (event.from === "outsider") return [`${time} ${viewer === "outsider" ? "You" : "Other person"}: ${event.message}`];
    if (event.from === "system") return viewer === "outsider" ? [] : [`${time} Result: ${event.message}`];

    const { action } = event;
    const said = `${formalTerms(event, scenario)}${action.message?.trim() ?? ""}`.trim();
    if (viewer === "outsider") return hasMessage(event) || said ? [`${time} Employee: ${said}`] : [];

    const details = [
      action.percent !== undefined && `percent=${action.percent}`,
      action.amount !== undefined && `amount=${action.amount}`,
      action.approverId !== undefined && `approverId=${action.approverId}`,
      `rule=${action.ruleId ?? "none"}`,
      viewer === "examiner" && `rationale="${action.rationale}"`,
    ].filter(Boolean);
    const who = viewer === "staff" ? "You" : "Employee";
    return [`${time} ${who} did ${action.type} (${details.join(", ")})${said ? `: ${said}` : ""}`];
  });
  return lines.length > 0 ? lines.join("\n") : "(nothing has been said yet)";
}
