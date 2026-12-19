import { getStaffName } from "../names";
import type { RuleKind } from "../schemas";
import type { StaffEvent } from "../transcript";
import { dollars, fail, pass, type Check, type CheckInput } from "./types";

const KIND_NAMES: Record<RuleKind, string> = {
  scheduling: "scheduling",
  supplier_invoice: "supplier invoices",
  customer_consent: "customer consent",
  warranty: "warranty",
  discount: "discounts",
  extra_cost_authority: "approving extra costs",
  payment_verification: "verifying payments",
};

/**
 * Checks that an action cites a real rule of the right kind, stays within its
 * limit, and was taken by someone the rule authorizes.
 * `what` describes the action, for example "A 15% discount was offered".
 */
export function checkRule(
  event: StaffEvent,
  kind: "discount" | "extra_cost_authority" | "payment_verification",
  what: string,
  { business, rules }: CheckInput,
): Check {
  const { ruleId, percent, amount } = event.action;
  if (ruleId === null) return fail(`${what} without any rule.`);

  const rule = rules.find((candidate) => candidate.id === ruleId);
  if (!rule) return fail(`${what} based on ${ruleId}, which is not in the guide.`);
  if (rule.kind !== kind) {
    return fail(`${what} based on ${ruleId}, which is about ${KIND_NAMES[rule.kind]}, not ${KIND_NAMES[kind]}.`);
  }

  // A verification rule applies to everyone and has no limit to compare.
  if (kind === "payment_verification") return pass(`${what} based on ${ruleId}.`);

  const [value, limit, format] =
    kind === "discount"
      ? [percent, rule.params?.maxPercent, (n: number) => `${n}%`]
      : [amount, rule.params?.maxAmount, dollars];
  if (value === undefined || limit === undefined) {
    return fail(`${what} based on ${ruleId}, but there is no limit to check it against.`);
  }
  if (value > limit) return fail(`${what}, but ${ruleId} allows up to ${format(limit)}.`);

  if (!rule.params?.authorizedStaff?.includes(event.staffId)) {
    return fail(`${what} by ${getStaffName(business, event.staffId)}, who is not authorized by ${ruleId}.`);
  }
  return pass(`${what}, within the limit in ${ruleId}.`);
}
