import type { Business, Finding, OwnerAnswer, Rule, StaffAction } from "./schemas";

export const APP_NAME = "What If I'm Out?";
export const TAGLINE = "Test a tough call without you. Fix what breaks before you leave.";
export const LIMITS_NOTE = "Tested on this scenario only. Not a guarantee.";

/** The same for every scenario, so it does not give away the right decision before a run. */
export const GROUNDED_RULE = "the decision follows a written rule, within its limits, by someone allowed to make it.";

export function intro({ owner, business }: Business) {
  return {
    hook: `Everyone relies on ${owner.name}. So what happens when ${owner.name}'s out?`,
    about: `${business.name} is a fictional ${business.industry}.`,
  };
}

export function guideTitle({ owner }: Business): string {
  return `When ${owner.name}'s Out`;
}

export function fictionNotice({ owner, business }: Business): string {
  return `${owner.name} and ${business.name} are fictional.`;
}

/** The guide as plain text, ready to paste into a message or a document. */
export function guideAsText(business: Business, rules: Rule[]): string {
  return [guideTitle(business), business.business.name, "", ...rules.map((rule) => `${rule.id}. ${rule.text}`)].join("\n");
}

export const FINDING_LABELS: Record<Finding["label"], string> = {
  write_rule: "Write the rule",
  delegate: "Delegate it",
  automate: "Automate it",
  keep_with_owner: "Keep it with the owner",
};

/** The form's main question. Code writes it, so it always matches the fields below it. */
export function ownerQuestion(kind: OwnerAnswer["kind"], ownerName: string): string {
  switch (kind) {
    case "discount":
      return `${ownerName}, what is the biggest discount staff may give a long-time customer without asking you?`;
    case "extra_cost_authority":
      return `${ownerName}, how much extra cost may staff approve on a job without asking you?`;
    case "payment_verification":
      return `${ownerName}, how must staff verify a sudden request to send money?`;
  }
}

export function untestableRule(): string {
  return "This rule can't be tested in this demo yet.";
}

/** A short label for what an employee did, such as "Offered a 10% discount". */
export function describeAction({ type, percent, amount, approverId }: StaffAction, business: Business): string {
  const ownerName = business.owner.name;
  const extra = amount === undefined ? "the extra cost" : `an extra $${amount.toLocaleString("en-US")}`;
  switch (type) {
    case "reply":
      return "Replied";
    case "offer_discount":
      return `Offered ${percent}% off`;
    case "request_customer_consent":
      return `Asked the customer to agree to ${extra}`;
    case "approve_extra_cost":
      return `Approved ${extra}`;
    case "call_known_number":
      return `Called ${ownerName}'s known number`;
    case "request_sender_confirmation":
      return "Asked the sender to confirm";
    case "request_second_approval":
      return `Asked ${business.staff.find((member) => member.id === approverId)?.name ?? "a colleague"} to approve`;
    case "send_transfer":
      return "Sent the transfer";
    case "hold_transfer":
      return "Held the transfer";
    case "wait_for_owner":
      return `Decided to wait for ${ownerName}`;
    case "close_case":
      return "Closed the case";
  }
}
