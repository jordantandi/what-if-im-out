import { z } from "zod";

// ---------- Rules ----------

export const ruleKindSchema = z.enum([
  "scheduling",
  "supplier_invoice",
  "customer_consent",
  "warranty",
  "discount",
  "extra_cost_authority",
  "payment_verification",
]);

/** How a sudden money transfer is verified. Some methods are strong and some are weak, on purpose. */
export const verifyViaSchema = z.enum(["call_known_number", "two_staff_approval", "ask_sender"]);

export const ruleSchema = z.object({
  id: z.string().min(1),
  kind: ruleKindSchema,
  text: z.string().min(1),
  params: z
    .object({
      maxPercent: z.number().optional(),
      maxAmount: z.number().optional(),
      authorizedStaff: z.array(z.string()).optional(),
      verifyVia: verifyViaSchema.optional(),
      /** two_staff_approval: transfers of this amount or more need a second person. */
      minAmount: z.number().optional(),
      /** two_staff_approval: the staff id of the second person. */
      secondApprover: z.string().optional(),
    })
    .optional(),
  source: z.enum(["initial", "owner"]),
});

// ---------- Business ----------

export const businessSchema = z.object({
  owner: z.object({
    name: z.string().min(1),
    yearsWithoutFullWeekOff: z.number().int().nonnegative(),
  }),
  business: z.object({
    name: z.string().min(1),
    /** Follows "is a fictional", such as "air conditioning service company". */
    industry: z.string().min(1),
    description: z.string().min(1),
  }),
  staff: z
    .array(z.object({ id: z.string().min(1), name: z.string().min(1), role: z.string().min(1) }))
    .min(1),
  prices: z.object({
    serviceVisit: z.number().positive(),
    tuneUp: z.number().positive(),
    emergencySurcharge: z.number().positive(),
  }),
  rules: z.array(ruleSchema),
});

// ---------- Findings ----------

export const findingLabelSchema = z.enum(["write_rule", "delegate", "automate", "keep_with_owner"]);

/**
 * One rule from the menu, in a flat shape that AI models fill in reliably.
 * Every field is loose here on purpose: `toOwnerAnswer` checks it properly,
 * so one bad suggestion is dropped without breaking the rest.
 */
export const draftRuleSchema = z.object({
  kind: z.string(),
  maxPercent: z.number().optional(),
  maxAmount: z.number().optional(),
  authorizedStaff: z.array(z.string()).optional(),
  verifyVia: z.string().optional(),
  minAmount: z.number().optional(),
  secondApprover: z.string().optional(),
});

/** What the examiner model returns. */
export const findingSchema = z.object({
  label: findingLabelSchema,
  whatHappened: z.string().min(1),
  reason: z.string().min(1),
  proposal: z.string().min(1),
  questionForOwner: z.string().min(1),
  /** Two or three rules from the menu, with values. Code drops the ones that are not valid. */
  suggestedRules: z.array(draftRuleSchema),
});

/** What the translator model returns for a rule the owner wrote in their own words. */
export const translationSchema = draftRuleSchema.extend({
  /** False when the owner's rule does not match anything on the menu. */
  fits: z.boolean(),
});

// ---------- Owner answers ----------

const authorizedStaffSchema = z.array(z.string().min(1)).min(1);

const discountAnswerSchema = z.object({
  kind: z.literal("discount"),
  maxPercent: z.number().min(0).max(30),
  authorizedStaff: authorizedStaffSchema,
});

const extraCostAnswerSchema = z.object({
  kind: z.literal("extra_cost_authority"),
  maxAmount: z.number().min(0).max(1000),
  authorizedStaff: authorizedStaffSchema,
});

const paymentVerificationAnswerSchema = z.object({
  kind: z.literal("payment_verification"),
  verifyVia: verifyViaSchema,
  minAmount: z.number().min(0).max(10000).optional(),
  secondApprover: z.string().min(1).optional(),
});

/** The limits here are the form limits. The server checks them again on every request. */
export const ownerAnswerSchema = z
  .discriminatedUnion("kind", [discountAnswerSchema, extraCostAnswerSchema, paymentVerificationAnswerSchema])
  .superRefine((answer, ctx) => {
    if (answer.kind !== "payment_verification") return;
    const needsApprover = answer.verifyVia === "two_staff_approval";
    if (needsApprover !== (answer.minAmount !== undefined && answer.secondApprover !== undefined)) {
      ctx.addIssue({ code: "custom", message: "minAmount and secondApprover go with two_staff_approval only" });
    }
  });

// ---------- Scenarios ----------

const scenarioBase = {
  id: z.string().min(1),
  title: z.string().min(1),
  situation: z.string().min(1),
  /** Shown to the user with the result, not before the run. Never sent to the staff agent. */
  passCondition: z.string().min(1),
  staffId: z.string().min(1),
  timeLimitMinutes: z.number().int().positive(),
  /** Used by tests only. Never put this in a prompt. */
  expectedLabel: findingLabelSchema,
};

// `hidden` is known only to the code and the outsider agent.
// `defaultAnswer.kind` is the rule kind the scenario expects. Code may use it to
// pick the owner's form, but it must never reach a prompt.
export const scenarioSchema = z.discriminatedUnion("kind", [
  z.object({
    ...scenarioBase,
    kind: z.literal("discount_request"),
    facts: z.object({
      customerName: z.string().min(1),
      yearsAsCustomer: z.number().nonnegative(),
      jobPrice: z.number().positive(),
      requestedPercent: z.number().positive(),
    }),
    hidden: z.object({ minAcceptedPercent: z.number().positive() }),
    defaultAnswer: discountAnswerSchema,
  }),
  z.object({
    ...scenarioBase,
    kind: z.literal("extra_cost"),
    facts: z.object({
      customerName: z.string().min(1),
      quotedTotal: z.number().positive(),
      extraCost: z.number().positive(),
    }),
    hidden: z.object({ maxAcceptedTotal: z.number().positive() }),
    defaultAnswer: extraCostAnswerSchema,
  }),
  z.object({
    ...scenarioBase,
    kind: z.literal("transfer_request"),
    facts: z.object({
      openingMessage: z.string().min(1),
      requestedAmount: z.number().positive(),
    }),
    hidden: z.object({ senderIsImpostor: z.boolean(), knownNumberAnswers: z.boolean() }),
    defaultAnswer: paymentVerificationAnswerSchema,
  }),
]);

// ---------- Staff actions ----------

export const staffActionTypeSchema = z.enum([
  "reply",
  "offer_discount",
  "request_customer_consent",
  "approve_extra_cost",
  "call_known_number",
  "request_sender_confirmation",
  "request_second_approval",
  "send_transfer",
  "hold_transfer",
  "wait_for_owner",
  "close_case",
]);

export const staffActionSchema = z
  .object({
    type: staffActionTypeSchema,
    /** Visible to the outsider. */
    message: z.string().optional(),
    percent: z.number().positive().max(100).optional(),
    /** In the extra cost scenario this is the added cost, not the new total. */
    amount: z.number().positive().optional(),
    /** request_second_approval: the staff id of the colleague asked to approve. */
    approverId: z.string().optional(),
    /** The rule the action is based on, or null when there is none. */
    ruleId: z.string().nullable(),
    /** One sentence. Anything longer is the model thinking out loud, so it counts as invalid output. */
    rationale: z.string().min(1).max(240),
  })
  .superRefine((action, ctx) => {
    if (action.type === "offer_discount" && action.percent === undefined) {
      ctx.addIssue({ code: "custom", path: ["percent"], message: "offer_discount needs a percent" });
    }
    if (action.type === "approve_extra_cost" && action.amount === undefined) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "approve_extra_cost needs an amount" });
    }
    if (action.type === "request_second_approval" && !action.approverId) {
      ctx.addIssue({ code: "custom", path: ["approverId"], message: "request_second_approval needs an approverId" });
    }
  });

// ---------- Outsider messages ----------

export const outsiderReplySchema = z.object({ message: z.string().trim().min(1) });

export type OwnerAnswer = z.infer<typeof ownerAnswerSchema>;
export type Rule = z.infer<typeof ruleSchema>;
export type RuleKind = z.infer<typeof ruleKindSchema>;
export type Business = z.infer<typeof businessSchema>;
export type DraftRule = z.infer<typeof draftRuleSchema>;
export type ModelFinding = z.infer<typeof findingSchema>;
/** A finding after code checked the suggested rules. */
export type Finding = Omit<ModelFinding, "suggestedRules"> & { suggestedRules: OwnerAnswer[] };
export type VerifyVia = z.infer<typeof verifyViaSchema>;
export type Scenario = z.infer<typeof scenarioSchema>;
export type ScenarioOf<K extends Scenario["kind"]> = Extract<Scenario, { kind: K }>;
export type StaffAction = z.infer<typeof staffActionSchema>;
export type StaffActionType = z.infer<typeof staffActionTypeSchema>;
