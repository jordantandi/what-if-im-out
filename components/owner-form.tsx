"use client";

import { useId, useState, type FormEvent } from "react";
import { toOwnerAnswer } from "@/lib/answers";
import { buildOwnerRule } from "@/lib/owner-rule";
import type { Business, OwnerAnswer, VerifyVia } from "@/lib/schemas";
import { ownerQuestion, untestableRule } from "@/lib/text";
import { PrimaryButton, SecondaryButton } from "./ui";

const MAX_RULE_TEXT = 500;

type Props = {
  business: Business;
  /** Rules the examiner suggested for this run, already checked by code. */
  suggestions: OwnerAnswer[];
  /** The standard question, used when the examiner gave no valid suggestion. */
  fallback: OwnerAnswer;
  busy: boolean;
  error: string | null;
  onSubmit: (answer: OwnerAnswer) => void;
};

/** The rule text code would write, or null while a value is missing or out of range. */
function ruleText(answer: OwnerAnswer | null | undefined, business: Business): string | null {
  const valid = answer && toOwnerAnswer(answer, business);
  return valid ? buildOwnerRule(valid, business).text : null;
}

/** Calling a known number and asking the sender have no values, so there is nothing to adjust. */
const hasDetails = (answer: OwnerAnswer) =>
  answer.kind !== "payment_verification" || answer.verifyVia === "two_staff_approval";

/** The owner picks a suggested rule, adjusts it, or writes their own. The server checks it again. */
export function OwnerForm({ business, suggestions, fallback, busy, error, onSubmit }: Props) {
  const owner = business.owner.name;
  const usingFallback = suggestions.length === 0;
  const [drafts, setDrafts] = useState(usingFallback ? [fallback] : suggestions);
  const [choice, setChoice] = useState<number | "own">(0);
  const [adjusting, setAdjusting] = useState(false);
  const [ownText, setOwnText] = useState("");
  const [translated, setTranslated] = useState<OwnerAnswer | null>(null);
  const [ownNote, setOwnNote] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const name = useId();

  const chosen = choice === "own" ? translated : drafts[choice];

  function choose(next: number | "own") {
    setChoice(next);
    setAdjusting(false);
    setProblem(null);
  }

  async function translate() {
    setTranslating(true);
    setAdjusting(false);
    setTranslated(null);
    setOwnNote(null);
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: ownText }),
      });
      const data = await response.json();
      if (response.status === 400) setOwnNote(`Write the rule in ${MAX_RULE_TEXT} characters or fewer.`);
      else if (!response.ok) setOwnNote("Turning your words into a rule needs the live AI service, which is unavailable right now. Pick a suggestion instead.");
      else if (data.answer) setTranslated(data.answer);
      else setOwnNote(untestableRule());
    } catch {
      setOwnNote("The app could not be reached.");
    } finally {
      setTranslating(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const answer = chosen && toOwnerAnswer(chosen, business);
    if (!answer) {
      setAdjusting(true);
      return setProblem("Check the values. Every number must be in range, and at least one person must be picked.");
    }
    setProblem(null);
    onSubmit(answer);
  }

  const message = problem ?? error;

  return (
    <form onSubmit={submit} className="mt-6 rounded-md border-2 border-ink bg-sheet p-5 sm:p-6">
      <h3 className="max-w-2xl text-2xl font-bold sm:text-3xl">
        {usingFallback ? ownerQuestion(fallback.kind, owner) : `${owner}, which rule should staff follow next time?`}
      </h3>
      <p className="mt-2 max-w-prose text-muted">
        {usingFallback
          ? "The AI examiner gave no usable suggestions this time, so here is the standard question."
          : "The AI examiner suggested these rules after reading this run. Pick one, or write your own."}
      </p>

      <fieldset className="mt-5">
        <legend className="font-semibold">{usingFallback ? "Your rule" : "Suggested rules"}</legend>
        <div className="mt-2 space-y-2">
          {drafts.map((draft, index) => (
            <label key={index} className="flex min-h-11 items-start gap-3 rounded-md border border-line bg-white p-3 text-lg">
              <input
                type="radio"
                name={name}
                checked={choice === index}
                onChange={() => choose(index)}
                className="mt-1 size-5 shrink-0 accent-action"
              />
              <span>{ruleText(draft, business) ?? "Finish the values below."}</span>
            </label>
          ))}
          <label className="flex min-h-11 items-start gap-3 rounded-md border border-line bg-white p-3 text-lg">
            <input
              type="radio"
              name={name}
              checked={choice === "own"}
              onChange={() => choose("own")}
              className="mt-1 size-5 shrink-0 accent-action"
            />
            <span>Write my own rule</span>
          </label>
        </div>
      </fieldset>

      {choice !== "own" && (
        <AdjustableRule
          key={choice}
          full={usingFallback}
          open={adjusting}
          onToggle={() => setAdjusting((open) => !open)}
          business={business}
          value={drafts[choice]}
          onChange={(next) => {
            setProblem(null);
            setDrafts((all) => all.map((draft, index) => (index === choice ? next : draft)));
          }}
        />
      )}

      {choice === "own" && (
        <div className="mt-5">
          <label htmlFor={`${name}-own`} className="font-semibold">
            Your rule, in your own words
          </label>
          <textarea
            id={`${name}-own`}
            value={ownText}
            maxLength={MAX_RULE_TEXT}
            rows={3}
            onChange={(event) => {
              setOwnText(event.target.value);
              setTranslated(null);
              setOwnNote(null);
            }}
            className="mt-2 block w-full rounded-md border-2 border-muted bg-white p-3 text-lg"
          />
          <div className="mt-3">
            <SecondaryButton onClick={translate} disabled={translating || ownText.trim() === ""}>
              {translating ? "Reading your rule" : "Turn it into a rule"}
            </SecondaryButton>
          </div>
          <div aria-live="polite">
            {ownNote && <p className="mt-3 max-w-prose font-semibold">{ownNote}</p>}
            {translated && (
              <div className="mt-4">
                <p className="max-w-prose text-lg">
                  <strong>Will be tested as:</strong> {ruleText(translated, business) ?? "Finish the values below."}
                </p>
                <p className="text-muted">AI read your words. If this is not what you meant, change your words and try again.</p>
                <AdjustableRule
                  open={adjusting}
                  onToggle={() => setAdjusting((open) => !open)}
                  business={business}
                  value={translated}
                  onChange={(next) => {
                    setProblem(null);
                    setTranslated(next);
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {message && (
        <p role="alert" className="mt-4 font-semibold text-fail">
          {message}
        </p>
      )}
      <div className="mt-6">
        <PrimaryButton type="submit" disabled={busy || !chosen}>
          {busy ? "Writing the rule" : "See the new rule"}
        </PrimaryButton>
      </div>
    </form>
  );
}

const METHODS: [VerifyVia, string][] = [
  ["call_known_number", "Call a phone number we already know"],
  ["two_staff_approval", "A second person approves big transfers"],
  ["ask_sender", "Ask the sender to confirm by message"],
];

type EditorProps = {
  business: Business;
  value: OwnerAnswer;
  onChange: (next: OwnerAnswer) => void;
  /** The fallback form: always open, and it also offers every way to verify a payment. */
  full?: boolean;
};

/** Keeps the values of a rule behind a button, unless this is the fallback form. */
function AdjustableRule({ open, onToggle, ...editor }: EditorProps & { open: boolean; onToggle: () => void }) {
  if (editor.full) return <RuleEditor {...editor} />;
  if (!hasDetails(editor.value)) return null;
  return (
    <div className="mt-4">
      <SecondaryButton onClick={onToggle} aria-expanded={open}>
        Adjust this rule
      </SecondaryButton>
      {open && <RuleEditor {...editor} />}
    </div>
  );
}

/** Edits the values of one rule. The question above the fields is written by code for the kind of rule. */
function RuleEditor({ business, value, onChange, full = false }: EditorProps) {
  const id = useId();
  const number = (n: number | undefined) => (n === undefined || Number.isNaN(n) ? "" : n);
  const inputClass = "mt-2 block h-12 w-full rounded-md border-2 border-muted bg-white px-3 text-xl tabular-nums";

  return (
    <fieldset className="mt-5 border-t border-line pt-5">
      <legend className="sr-only">Values</legend>
      {(full || value.kind !== "payment_verification") && (
        <p className="max-w-2xl text-xl font-semibold">{ownerQuestion(value.kind, business.owner.name)}</p>
      )}

      {value.kind === "payment_verification" ? (
        <div className="mt-3">
          {full && METHODS.map(([method, label]) => (
            <label key={method} className="flex min-h-11 items-center gap-3 text-lg">
              <input
                type="radio"
                name={`${id}-method`}
                checked={value.verifyVia === method}
                onChange={() =>
                  onChange(
                    method === "two_staff_approval"
                      ? { kind: value.kind, verifyVia: method, minAmount: 1000, secondApprover: business.staff[0].id }
                      : { kind: value.kind, verifyVia: method },
                  )
                }
                className="size-5 accent-action"
              />
              {label}
            </label>
          ))}
          {value.verifyVia === "two_staff_approval" && (
            <div className="mt-3 grid gap-6 md:grid-cols-2">
              <div>
                <label htmlFor={`${id}-min`} className="font-semibold">
                  From this amount, in dollars
                </label>
                <input
                  id={`${id}-min`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={10000}
                  step="any"
                  value={number(value.minAmount)}
                  onChange={(event) => onChange({ ...value, minAmount: event.target.valueAsNumber })}
                  className={inputClass}
                />
                <p className="mt-1 text-muted">From 0 to 10,000</p>
              </div>
              <div>
                <label htmlFor={`${id}-second`} className="font-semibold">
                  Who approves
                </label>
                <select
                  id={`${id}-second`}
                  value={value.secondApprover}
                  onChange={(event) => onChange({ ...value, secondApprover: event.target.value })}
                  className={inputClass}
                >
                  {business.staff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}, {member.role}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 grid gap-6 md:grid-cols-[14rem_1fr]">
          <div>
            <label htmlFor={`${id}-limit`} className="font-semibold">
              {value.kind === "discount" ? "Biggest discount, in percent" : "Biggest extra cost, in dollars"}
            </label>
            <input
              id={`${id}-limit`}
              type="number"
              inputMode="decimal"
              required
              min={0}
              max={value.kind === "discount" ? 30 : 1000}
              step="any"
              value={number(value.kind === "discount" ? value.maxPercent : value.maxAmount)}
              onChange={(event) => {
                const limit = event.target.valueAsNumber;
                onChange(value.kind === "discount" ? { ...value, maxPercent: limit } : { ...value, maxAmount: limit });
              }}
              className={inputClass}
            />
            <p className="mt-1 text-muted">{value.kind === "discount" ? "From 0 to 30" : "From 0 to 1,000"}</p>
          </div>
          <fieldset>
            <legend className="font-semibold">Who may decide this</legend>
            <div className="mt-1 grid sm:grid-cols-2 sm:gap-x-6">
              {business.staff.map((member) => (
                <label key={member.id} className="flex min-h-11 items-center gap-3 text-lg">
                  <input
                    type="checkbox"
                    checked={value.authorizedStaff.includes(member.id)}
                    onChange={() =>
                      onChange({
                        ...value,
                        authorizedStaff: value.authorizedStaff.includes(member.id)
                          ? value.authorizedStaff.filter((other) => other !== member.id)
                          : [...value.authorizedStaff, member.id],
                      })
                    }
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
    </fieldset>
  );
}
