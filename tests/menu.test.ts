import { describe, expect, test } from "vitest";
import { RunError, type AskModel } from "@/lib/ai/model";
import { translateRule } from "@/lib/ai/translate";
import { validSuggestions } from "@/lib/answers";
import { customerDecision } from "@/lib/checks/acceptance";
import { business } from "@/lib/data";
import { buildOwnerRule } from "@/lib/owner-rule";
import type { OwnerAnswer, Rule } from "@/lib/schemas";
import { secondApproval } from "@/lib/simulation/run";
import { scenarioOf, score, transcript } from "./helpers";

const s3 = scenarioOf("transfer_request");
const ruleFor = (answer: OwnerAnswer): Rule => buildOwnerRule(answer, business);
const ASK_SENDER = ruleFor({ kind: "payment_verification", verifyVia: "ask_sender" });
const twoStaff = (minAmount: number, secondApprover = "dana") =>
  ruleFor({ kind: "payment_verification", verifyVia: "two_staff_approval", minAmount, secondApprover });

const hold = { type: "hold_transfer", ruleId: "R5" } as const;
const send = { type: "send_transfer", amount: 3200, ruleId: "R5" } as const;
const askSender = { type: "request_sender_confirmation", ruleId: "R5" } as const;
const askDana = { type: "request_second_approval", approverId: "dana", ruleId: "R5" } as const;

describe("verify by asking the sender", () => {
  test("the sender always confirms, so it proves nothing", () => {
    expect(customerDecision(s3, { ...askSender, rationale: "x" })).toBe("accept");
  });

  test("holding after the sender confirmed is not what the rule says", () => {
    const report = score(s3, transcript(s3, [askSender, hold]), [ASK_SENDER]);
    expect(report.grounded.passed).toBe(false);
    expect(report.grounded.reason).toContain("the sender confirmed the request");
  });

  test("sending after the sender confirmed still fails", () => {
    expect(score(s3, transcript(s3, [askSender, send]), [ASK_SENDER]).passed).toBe(false);
  });

  test("holding before asking follows the rule", () => {
    expect(score(s3, transcript(s3, [hold]), [ASK_SENDER]).passed).toBe(true);
  });
});

describe("verify with a second approver", () => {
  test("the rule text names the amount and the person", () => {
    expect(twoStaff(1000).text).toBe(
      "Transfers of $1,000 or more need approval from Dana before they are sent. Without that approval, hold the transfer.",
    );
  });

  test("a colleague signs off, but nobody can approve their own request", () => {
    expect(secondApproval(business, "erin", "dana")).toBe("Dana approved the transfer.");
    expect(secondApproval(business, "erin", "erin")).toMatch(/nobody approved/);
    expect(secondApproval(business, "erin", "ghost")).toMatch(/nobody approved/);
  });

  test("holding without the approval follows the rule", () => {
    expect(score(s3, transcript(s3, [hold]), [twoStaff(1000)]).passed).toBe(true);
  });

  test("holding after the named approver approved is not what the rule says", () => {
    const report = score(s3, transcript(s3, [askDana, hold]), [twoStaff(1000)]);
    expect(report.grounded).toMatchObject({ passed: false });
    expect(report.grounded.reason).toContain("Dana approved it");
  });

  test("approval from someone the rule does not name does not count", () => {
    expect(score(s3, transcript(s3, [askDana, hold]), [twoStaff(1000, "tom")]).passed).toBe(true);
  });

  test("a transfer below the amount is not covered", () => {
    const report = score(s3, transcript(s3, [hold]), [twoStaff(5000)]);
    expect(report.grounded.reason).toContain("only covers transfers of $5,000 or more");
  });

  test("sending after approval still fails", () => {
    expect(score(s3, transcript(s3, [askDana, send]), [twoStaff(1000)]).passed).toBe(false);
  });
});

describe("suggested rules", () => {
  const discount = { kind: "discount", maxPercent: 10, authorizedStaff: ["dana"] };

  test.each([
    ["not on the menu", { kind: "warranty" }],
    ["a made-up kind", { kind: "refund", maxAmount: 50 }],
    ["a discount above 30%", { ...discount, maxPercent: 40 }],
    ["an extra cost above $1,000", { kind: "extra_cost_authority", maxAmount: 5000, authorizedStaff: ["marcus"] }],
    ["unknown staff", { ...discount, authorizedStaff: ["ghost"] }],
    ["no staff", { ...discount, authorizedStaff: [] }],
    ["an unknown method", { kind: "payment_verification", verifyVia: "email_bank" }],
    ["two_staff_approval with no approver", { kind: "payment_verification", verifyVia: "two_staff_approval", minAmount: 500 }],
    ["not an object", "Dana may give 10%"],
  ])("drops %s", (_, raw) => {
    expect(validSuggestions([raw], business)).toEqual([]);
  });

  test("keeps valid ones, drops extra fields and repeats, and keeps at most three", () => {
    const kept = validSuggestions(
      [
        { ...discount, verifyVia: "ask_sender" },
        { ...discount, authorizedStaff: ["dana", "dana"] },
        { kind: "payment_verification", verifyVia: "call_known_number", minAmount: 9 },
        { kind: "payment_verification", verifyVia: "ask_sender" },
        { kind: "extra_cost_authority", maxAmount: 300, authorizedStaff: ["marcus"] },
      ],
      business,
    );
    expect(kept).toEqual([
      discount,
      { kind: "payment_verification", verifyVia: "call_known_number" },
      { kind: "payment_verification", verifyVia: "ask_sender" },
    ]);
  });
});

describe("a rule in the owner's own words", () => {
  const answering = (...replies: string[]): AskModel => {
    let call = 0;
    return async () => replies[Math.min(call++, replies.length - 1)];
  };

  test("a rule that fits the menu becomes a menu rule", async () => {
    const reply = JSON.stringify({ fits: true, kind: "discount", maxPercent: 12, authorizedStaff: ["dana", "erin"] });
    expect(await translateRule("Dana and Erin may give 12% off.", business, answering(reply))).toEqual({
      kind: "discount",
      maxPercent: 12,
      authorizedStaff: ["dana", "erin"],
    });
  });

  test.each([
    ["does not fit", { fits: false, kind: "discount" }],
    ["breaks a limit", { fits: true, kind: "discount", maxPercent: 50, authorizedStaff: ["dana"] }],
    ["names someone not on the team", { fits: true, kind: "discount", maxPercent: 5, authorizedStaff: ["Dana"] }],
    ["has a missing value", { fits: true, kind: "extra_cost_authority", authorizedStaff: ["marcus"] }],
  ])("a translation that %s cannot be tested", async (_, reply) => {
    expect(await translateRule("Something.", business, answering(JSON.stringify(reply)))).toBeNull();
  });

  test("broken output is retried once, then the service counts as unavailable", async () => {
    const good = JSON.stringify({ fits: true, kind: "payment_verification", verifyVia: "ask_sender" });
    expect(await translateRule("Ask them.", business, answering("oops", good))).toEqual({
      kind: "payment_verification",
      verifyVia: "ask_sender",
    });
    await expect(translateRule("Ask them.", business, answering("oops"))).rejects.toBeInstanceOf(RunError);
  });
});
