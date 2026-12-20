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

export const ruleSchema = z.object({
  id: z.string().min(1),
  kind: ruleKindSchema,
  text: z.string().min(1),
  params: z
    .object({
      maxPercent: z.number().optional(),
      maxAmount: z.number().optional(),
      authorizedStaff: z.array(z.string()).optional(),
      verifyVia: z.literal("call_known_number").optional(),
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

export const findingSchema = z.object({
  label: findingLabelSchema,
  whatHappened: z.string().min(1),
  reason: z.string().min(1),
  proposal: z.string().min(1),
  questionForOwner: z.string().min(1),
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
  verifyVia: z.literal("call_known_number"),
});

/** The limits here are the form limits. The server checks them again on every request. */
export const ownerAnswerSchema = z.discriminatedUnion("kind", [
  discountAnswerSchema,
  extraCostAnswerSchema,
  paymentVerificationAnswerSchema,
]);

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
  });

// ---------- Outsider messages ----------

export const outsiderReplySchema = z.object({ message: z.string().trim().min(1) });

export type OwnerAnswer = z.infer<typeof ownerAnswerSchema>;
export type Rule = z.infer<typeof ruleSchema>;
export type RuleKind = z.infer<typeof ruleKindSchema>;
export type Business = z.infer<typeof businessSchema>;
export type Finding = z.infer<typeof findingSchema>;
export type Scenario = z.infer<typeof scenarioSchema>;
export type ScenarioOf<K extends Scenario["kind"]> = Extract<Scenario, { kind: K }>;
export type StaffAction = z.infer<typeof staffActionSchema>;
export type StaffActionType = z.infer<typeof staffActionTypeSchema>;
