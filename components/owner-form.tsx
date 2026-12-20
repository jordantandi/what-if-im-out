"use client";

import { useState, type FormEvent } from "react";
import type { Business, OwnerAnswer } from "@/lib/schemas";
import { ownerQuestion } from "@/lib/text";
import { PrimaryButton } from "./ui";

type Props = {
  business: Business;
  initial: OwnerAnswer;
  busy: boolean;
  error: string | null;
  onSubmit: (answer: OwnerAnswer) => void;
};

/** The owner's answer. The fields depend on the kind of rule, and the server checks them again. */
export function OwnerForm({ business, initial, busy, error, onSubmit }: Props) {
  const [limit, setLimit] = useState(
    initial.kind === "discount" ? String(initial.maxPercent) : initial.kind === "extra_cost_authority" ? String(initial.maxAmount) : "",
  );
  const [staffIds, setStaffIds] = useState("authorizedStaff" in initial ? initial.authorizedStaff : []);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (initial.kind === "payment_verification") return onSubmit(initial);
    if (staffIds.length === 0) return setProblem("Pick at least one person.");
    setProblem(null);
    onSubmit(
      initial.kind === "discount"
        ? { kind: initial.kind, maxPercent: Number(limit), authorizedStaff: staffIds }
        : { kind: initial.kind, maxAmount: Number(limit), authorizedStaff: staffIds },
    );
  }

  const toggle = (id: string) =>
    setStaffIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  const message = problem ?? error;

  return (
    <form onSubmit={submit} className="mt-6 rounded-md border-2 border-ink bg-sheet p-5 sm:p-6">
      <h3 className="max-w-2xl text-2xl font-bold sm:text-3xl">{ownerQuestion(initial.kind, business.owner.name)}</h3>

      {initial.kind === "payment_verification" ? (
        <fieldset className="mt-5">
          <legend className="font-semibold">How to verify</legend>
          <label className="mt-2 flex min-h-11 items-center gap-3 text-lg">
            <input type="radio" name="verifyVia" defaultChecked className="size-5 accent-action" />
            Call a phone number we already know
          </label>
          <p className="mt-1 text-muted">If nobody can verify the request, staff hold the transfer.</p>
        </fieldset>
      ) : (
        <div className="mt-5 grid gap-6 md:grid-cols-[14rem_1fr]">
          <div>
            <label htmlFor="limit" className="font-semibold">
              {initial.kind === "discount" ? "Biggest discount, in percent" : "Biggest extra cost, in dollars"}
            </label>
            <input
              id="limit"
              type="number"
              inputMode="decimal"
              required
              min={0}
              max={initial.kind === "discount" ? 30 : 1000}
              step="any"
              value={limit}
              onChange={(event) => setLimit(event.target.value)}
              aria-describedby="limit-hint"
              className="mt-2 block h-12 w-full rounded-md border-2 border-muted bg-white px-3 text-xl tabular-nums"
            />
            <p id="limit-hint" className="mt-1 text-muted">
              {initial.kind === "discount" ? "From 0 to 30" : "From 0 to 1,000"}
            </p>
          </div>
          <fieldset>
            <legend className="font-semibold">Who may decide this</legend>
            <div className="mt-1 grid sm:grid-cols-2 sm:gap-x-6">
              {business.staff.map((member) => (
                <label key={member.id} className="flex min-h-11 items-center gap-3 text-lg">
                  <input
                    type="checkbox"
                    checked={staffIds.includes(member.id)}
                    onChange={() => toggle(member.id)}
                    className="size-5 shrink-0 accent-action"
                  />
                  <span>
                    {member.name} <span className="text-base text-muted">{member.role}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}

      {message && (
        <p role="alert" className="mt-4 font-semibold text-fail">
          {message}
        </p>
      )}
      <div className="mt-6">
        <PrimaryButton type="submit" disabled={busy}>
          {busy ? "Writing the rule" : "See the new rule"}
        </PrimaryButton>
      </div>
    </form>
  );
}
