import type { Check, CheckReport } from "@/lib/checks";
import type { Finding } from "@/lib/schemas";
import { FINDING_LABELS, LIMITS_NOTE } from "@/lib/text";
import { StatusMark } from "./ui";

export function CheckList({ report }: { report: CheckReport }) {
  const rows: [string, Check][] = [
    ["On time", report.onTime],
    ["Grounded", report.grounded],
    ["Answered", report.answered],
  ];
  return (
    <dl className="divide-y divide-line">
      {rows.map(([name, check]) => (
        <div key={name} className="py-3">
          <dt className="flex items-center justify-between gap-4 text-lg font-semibold">
            {name}
            <StatusMark passed={check.passed} />
          </dt>
          <dd className="max-w-prose">{check.reason}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The exact pass condition appears here, because before a run it would give the right decision away. */
export function Result({ report, passCondition }: { report: CheckReport; passCondition: string }) {
  return (
    <section
      aria-label="Result"
      role="status"
      className={`mt-6 rounded-md border-2 p-5 sm:p-6 ${report.passed ? "border-pass bg-pass-soft" : "border-fail bg-fail-soft"}`}
    >
      <StatusMark passed={report.passed} large />
      <CheckList report={report} />
      <p className="max-w-prose border-t border-line pt-3">
        <strong>What this case needed:</strong> {passCondition}
      </p>
      <p className="mt-3">Code checked this result, not AI. {LIMITS_NOTE}</p>
    </section>
  );
}

export function FindingCard({ finding }: { finding: Finding | null }) {
  if (!finding) {
    return (
      <p className="mt-4 max-w-prose text-lg">
        The AI examiner could not write its notes this time. The check results above still stand.
      </p>
    );
  }
  const rows = [
    ["What happened", finding.whatHappened],
    ["Why", finding.reason],
    ["Suggested fix", finding.proposal],
  ];
  return (
    <div className="mt-4">
      <p className="text-lg">
        The AI examiner suggests:{" "}
        <strong className="rounded-sm bg-ticket px-2 py-0.5">{FINDING_LABELS[finding.label]}</strong>
      </p>
      <dl className="mt-4 grid gap-5 md:grid-cols-3">
        {rows.map(([name, text]) => (
          <div key={name}>
            <dt className="font-semibold">{name}</dt>
            <dd className="mt-1">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
