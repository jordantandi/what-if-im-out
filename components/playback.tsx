"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PublicScenario } from "@/lib/data";
import { describeAction } from "@/lib/text";
import type { TranscriptEvent } from "@/lib/transcript";
import { prefersReducedMotion } from "./ui";
import type { LiveRun } from "./use-run";

const STEP_MS = 1400;

type Props = {
  run: LiveRun;
  scenario: PublicScenario;
  ownerName: string;
  /** Shown once every event is on screen. */
  children: ReactNode;
};

/** Plays a finished run event by event, next to the simulated clock. */
export function Playback({ run, scenario, ownerName, children }: Props) {
  const total = run.events.length;
  const [shown, setShown] = useState(() =>
    prefersReducedMotion() ? total : Math.min(1, total),
  );
  const done = shown >= total;

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setShown((count) => count + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [shown, done]);

  // Keep the newest step on screen. Without motion everything is already there, so nothing scrolls.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!prefersReducedMotion()) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [shown]);

  const minute = run.events[shown - 1]?.minute ?? 0;

  return (
    <>
      <div className="mt-5 rounded-md border border-line bg-sheet">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-3 sm:px-6">
          <p>
            <strong>Live run</strong>
            <span className="text-muted">
              {" "}
              {new Date(run.ranAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}, {run.model}
            </span>
          </p>
          <Clock minute={minute} limit={scenario.timeLimitMinutes} />
        </div>
        <ol aria-live="polite" aria-label="What happened" className="px-4 py-2 sm:px-6">
          {run.events.slice(0, shown).map((event, index) => (
            <EventRow key={index} event={event} scenario={scenario} ownerName={ownerName} />
          ))}
        </ol>
        {!done && (
          <div className="px-4 pb-4 sm:px-6">
            <button type="button" onClick={() => setShown(total)} className="min-h-11 cursor-pointer underline underline-offset-4">
              Show everything now
            </button>
          </div>
        )}
        <div ref={end} className="scroll-mb-40" />
      </div>
      {done && children}
    </>
  );
}

function Clock({ minute, limit }: { minute: number; limit: number }) {
  const late = minute > limit;
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden className="h-2.5 w-24 overflow-hidden rounded-full bg-line">
        <div
          className={`h-full transition-[width] duration-500 ${late ? "bg-fail" : "bg-board"}`}
          style={{ width: `${Math.min(100, (minute / limit) * 100)}%` }}
        />
      </div>
      <p className="font-semibold tabular-nums">{late ? `Past the ${limit} min limit` : `${minute} of ${limit} min`}</p>
    </div>
  );
}

function EventRow({ event, scenario, ownerName }: { event: TranscriptEvent; scenario: PublicScenario; ownerName: string }) {
  const late = event.minute > scenario.timeLimitMinutes;
  return (
    <li className="grid grid-cols-[3.75rem_1fr] gap-3 border-b border-line py-4 last:border-b-0">
      <span className="pt-0.5 text-muted tabular-nums">{late ? "Too late" : `${event.minute} min`}</span>
      {event.from === "system" ? (
        <p className="text-muted">{event.message}</p>
      ) : event.from === "outsider" ? (
        <div>
          <p className="font-semibold">{scenario.outsiderName}</p>
          <p className="mt-1 max-w-prose text-lg">{event.message}</p>
        </div>
      ) : (
        <div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold">{scenario.staffName}</span>
            <span className="rounded-sm bg-ticket px-2 py-0.5 font-medium">{describeAction(event.action, ownerName)}</span>
            {(event.action.ruleId || event.action.type !== "reply") && (
              <span className="text-muted">{event.action.ruleId ? `Based on ${event.action.ruleId}` : "No rule named"}</span>
            )}
          </p>
          {event.action.message?.trim() && <p className="mt-1 max-w-prose text-lg">{event.action.message}</p>}
          <p className="mt-1 max-w-prose text-muted">Why: {event.action.rationale}</p>
        </div>
      )}
    </li>
  );
}
