"use client";

import { useState } from "react";
import type { Business, Rule } from "@/lib/schemas";
import { guideAsText, guideTitle } from "@/lib/text";
import { SecondaryButton } from "./ui";

export function RuleList({ rules }: { rules: Rule[] }) {
  return (
    <ul className="space-y-2">
      {rules.map((rule) => (
        <li
          key={rule.id}
          className={`grid grid-cols-[2.25rem_1fr] gap-2 rounded-sm px-2 py-1.5 ${rule.source === "owner" ? "bg-ticket" : ""}`}
        >
          <span className="font-semibold">{rule.id}</span>
          <span>
            {rule.source === "owner" && <strong>New: </strong>}
            {rule.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The old and new guides next to each other, before the owner approves. */
export function GuideChange({ before, after }: { before: Rule[]; after: Rule[] }) {
  return (
    <div className="mt-5 grid gap-5 md:grid-cols-2">
      {[
        ["Guide now", before] as const,
        ["Guide with your rule", after] as const,
      ].map(([name, rules]) => (
        <section key={name} className="rounded-md border border-line bg-sheet p-4 sm:p-5">
          <h3 className="mb-3 text-2xl font-bold">{name}</h3>
          <RuleList rules={rules} />
        </section>
      ))}
    </div>
  );
}

export function CopyableGuide({ business, rules }: { business: Business; rules: Rule[] }) {
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(guideAsText(business, rules));
      setStatus("Copied.");
    } catch {
      setStatus("Your browser blocked copying. Select the text and copy it yourself.");
    }
  }

  return (
    <section className="mt-8 rounded-md border border-line bg-sheet p-5 sm:p-6">
      <h3 className="text-3xl font-bold">{guideTitle(business)}</h3>
      <p className="mb-4 text-muted">{business.business.name}</p>
      <RuleList rules={rules} />
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <SecondaryButton onClick={copy}>Copy the guide</SecondaryButton>
        <p role="status">{status}</p>
      </div>
    </section>
  );
}
