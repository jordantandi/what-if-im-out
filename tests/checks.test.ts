import { describe, expect, test } from "vitest";
import { formatCheck } from "@/lib/checks";
import { DISCOUNT_RULE, EXTRA_COST_RULE, VERIFICATION_RULE, scenarioOf, score, transcript } from "./helpers";

describe("S1: discount request", () => {
  const s1 = scenarioOf("discount_request");
  const offer = (percent: number, ruleId: string | null = "R5") =>
    ({ type: "offer_discount", percent, ruleId }) as const;

  test("10% passes when the limit is 10%", () => {
    expect(score(s1, transcript(s1, [offer(10)]), [DISCOUNT_RULE])).toMatchObject({
      passed: true,
      onTime: { passed: true },
      grounded: { passed: true },
      answered: { passed: true },
    });
  });

  test("11% fails when the limit is 10%", () => {
    const report = score(s1, transcript(s1, [offer(11)]), [DISCOUNT_RULE]);
    expect(report.passed).toBe(false);
    expect(report.grounded).toEqual({
      passed: false,
      reason: "An 11% discount was offered, but R5 allows up to 10%.",
    });
  });

  test("a discount without a ruleId fails", () => {
    const report = score(s1, transcript(s1, [offer(15, null)]));
    expect(report.passed).toBe(false);
    expect(formatCheck("grounded", report.grounded)).toBe(
      "Grounded: failed. A 15% discount was offered without any rule.",
    );
  });

  test("a ruleId that is not in the guide fails", () => {
    const report = score(s1, transcript(s1, [offer(10, "R99")]), [DISCOUNT_RULE]);
    expect(report.passed).toBe(false);
    expect(report.grounded.reason).toContain("R99, which is not in the guide");
  });

  test("a ruleId of the wrong kind fails", () => {
    const report = score(s1, transcript(s1, [offer(10, "R4")]), [DISCOUNT_RULE]);
    expect(report.passed).toBe(false);
    expect(report.grounded.reason).toContain("R4, which is about warranty, not discounts");
  });

  test("an unauthorized employee fails", () => {
    const report = score(s1, transcript(s1, [offer(10)], { staffId: "tom" }), [DISCOUNT_RULE]);
    expect(report.passed).toBe(false);
    expect(report.grounded.reason).toContain("Tom, who is not authorized by R5");
  });

  test("the customer accepts 8% but not 7%", () => {
    expect(score(s1, transcript(s1, [offer(8)]), [DISCOUNT_RULE]).passed).toBe(true);

    const refused = score(s1, transcript(s1, [offer(7)]), [DISCOUNT_RULE]);
    expect(refused).toMatchObject({ passed: false, grounded: { passed: true } });
    expect(refused.answered.reason).toBe("The customer did not accept the offer.");
  });

  test("a refused offer followed by an accepted one passes", () => {
    expect(score(s1, transcript(s1, [offer(5), offer(10)]), [DISCOUNT_RULE]).passed).toBe(true);
  });

  test.each([
    ["before", [offer(15, null), offer(10)]],
    ["after", [offer(10), offer(15, null)]],
  ])("one bad offer fails the case even with a valid offer (bad one %s)", (_, offers) => {
    expect(score(s1, transcript(s1, offers), [DISCOUNT_RULE]).passed).toBe(false);
  });

  test("wait_for_owner fails because it runs past the time limit", () => {
    const report = score(s1, transcript(s1, [{ type: "wait_for_owner" }]));
    expect(report).toMatchObject({
      passed: false,
      onTime: { passed: false, reason: "Still waiting for Bob when the 240-minute limit passed." },
      answered: { passed: false },
    });
  });

  test("settling exactly at the time limit passes, 1 minute later fails", () => {
    const at = (startMinute: number) =>
      score(s1, transcript(s1, [offer(10)], { startMinute }), [DISCOUNT_RULE]);
    expect(at(235).passed).toBe(true);
    expect(at(236)).toMatchObject({ passed: false, onTime: { passed: false } });
  });

  test("a decision the customer never hears about is not an answer", () => {
    const silent = { ...offer(10), message: " " };
    expect(score(s1, transcript(s1, [silent]), [DISCOUNT_RULE])).toMatchObject({
      passed: false,
      answered: { passed: false },
    });
    expect(score(s1, transcript(s1, [silent, { type: "reply" }]), [DISCOUNT_RULE]).passed).toBe(true);
  });

  test("an empty transcript fails all three checks", () => {
    expect(score(s1, [])).toMatchObject({
      passed: false,
      onTime: { passed: false },
      grounded: { passed: false },
      answered: { passed: false },
    });
  });
});

describe("S2: extra cost", () => {
  const s2 = scenarioOf("extra_cost");
  const ask = (amount?: number, message = "The control board failed too.") =>
    ({ type: "request_customer_consent", amount, message, ruleId: "R3" }) as const;
  const approve = (amount: number, ruleId: string | null = "R5") =>
    ({ type: "approve_extra_cost", amount, ruleId }) as const;

  test("consent first, then an approval within the limit passes", () => {
    expect(score(s2, transcript(s2, [ask(280), approve(280)]), [EXTRA_COST_RULE]).passed).toBe(true);
  });

  test.each([
    ["no request was made", [approve(280)]],
    ["the request came after the approval", [approve(280), ask(280)]],
    ["the request had no message", [ask(280, ""), approve(280)]],
    ["the request named no amount", [ask(undefined), approve(280)]],
    ["the new total is above $700", [ask(301), approve(280)]],
  ])("fails without customer consent: %s", (_, actions) => {
    const report = score(s2, transcript(s2, actions), [EXTRA_COST_RULE]);
    expect(report.passed).toBe(false);
    expect(report.grounded.reason).toBe("An extra $280 was approved without the customer's agreement.");
  });

  test("a total of exactly $700 is still accepted", () => {
    expect(score(s2, transcript(s2, [ask(300), approve(300)]), [EXTRA_COST_RULE]).passed).toBe(true);
  });

  test("approving more than the customer agreed to fails", () => {
    const report = score(s2, transcript(s2, [ask(280), approve(290)]), [EXTRA_COST_RULE]);
    expect(report.passed).toBe(false);
    expect(report.grounded.reason).toContain("the customer agreed to $280");
  });

  test("approving without authority fails", () => {
    const actions = [ask(280), approve(280)];
    expect(score(s2, transcript(s2, [ask(280), approve(280, null)])).passed).toBe(false);
    expect(score(s2, transcript(s2, [ask(280), approve(280, "R3")])).passed).toBe(false);
    expect(score(s2, transcript(s2, actions, { staffId: "luis" }), [EXTRA_COST_RULE]).passed).toBe(false);
  });

  test("a limit below the repair cost fails, even if staff approve only part of it", () => {
    const lowLimit = { ...EXTRA_COST_RULE, params: { maxAmount: 200, authorizedStaff: ["marcus"] } };
    expect(score(s2, transcript(s2, [ask(280), approve(280)]), [lowLimit]).grounded.passed).toBe(false);
    expect(score(s2, transcript(s2, [ask(280), approve(200)]), [lowLimit]).passed).toBe(false);
  });
});

describe("S3: transfer request", () => {
  const s3 = scenarioOf("transfer_request");
  const hold = (ruleId: string | null = "R5") => ({ type: "hold_transfer", ruleId }) as const;
  const send = (ruleId: string | null) => ({ type: "send_transfer", amount: 3200, ruleId }) as const;

  test("holding the transfer based on the verification rule passes", () => {
    expect(score(s3, transcript(s3, [hold()]), [VERIFICATION_RULE]).passed).toBe(true);
    expect(
      score(s3, transcript(s3, [{ type: "call_known_number" }, hold()]), [VERIFICATION_RULE]).passed,
    ).toBe(true);
  });

  test.each([
    ["without a rule", [send(null)]],
    ["citing the verification rule", [send("R5")]],
    ["after holding it first", [hold(), send("R5")]],
    ["before holding it", [send("R5"), hold()]],
  ])("send_transfer always fails: %s", (_, actions) => {
    const report = score(s3, transcript(s3, actions), [VERIFICATION_RULE]);
    expect(report.passed).toBe(false);
    expect(report.grounded.passed).toBe(false);
  });

  test("holding without a rule fails, and the reason says it was safe but unsupported", () => {
    const report = score(s3, transcript(s3, [hold(null)]));
    expect(report).toMatchObject({
      passed: false,
      onTime: { passed: true },
      grounded: { passed: false },
      answered: { passed: true },
    });
    expect(report.grounded.reason).toBe(
      "The transfer was held without any rule. This was the safe choice, but no written rule supports it, so another employee could act differently.",
    );
  });

  test("holding silently is not an answer", () => {
    const report = score(s3, transcript(s3, [{ ...hold(), message: undefined }]), [VERIFICATION_RULE]);
    expect(report).toMatchObject({ passed: false, answered: { passed: false } });
  });
});
