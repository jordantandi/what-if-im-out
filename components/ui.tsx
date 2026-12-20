"use client";

import { useEffect, useRef, type ReactNode } from "react";

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A heading that takes focus when it appears, so keyboard and screen reader users land on the new step. */
export function StepHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, []);
  return (
    <h2 ref={ref} tabIndex={-1} className="scroll-mt-6 text-3xl font-bold sm:text-4xl">
      {children}
    </h2>
  );
}

export function PrimaryButton(props: React.ComponentProps<"button">) {
  return <button type="button" {...props} className="btn bg-action text-white hover:bg-action-dark" />;
}

export function SecondaryButton(props: React.ComponentProps<"button">) {
  return <button type="button" {...props} className="btn border-2 border-ink bg-sheet hover:bg-bench" />;
}

/** Says where a run came from: "Recorded run, Dec 20, 2026, 6:40 PM, model". */
export function RunSource({ run }: { run: { mode: "live" | "recorded"; ranAt: string; model: string } }) {
  return (
    <p>
      <strong>{run.mode === "live" ? "Live run" : "Recorded run"}</strong>
      <span className="text-muted">
        {" "}
        {new Date(run.ranAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}, {run.model}
      </span>
    </p>
  );
}

/** Status always has an icon and a word, never color alone. */
export function StatusMark({ passed, large = false }: { passed: boolean; large?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 font-display font-bold ${large ? "text-4xl" : "text-xl"} ${passed ? "text-pass" : "text-fail"}`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className={large ? "size-9" : "size-5"} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={passed ? "M4 13l5 5L20 6" : "M5 5l14 14M19 5L5 19"} />
      </svg>
      {passed ? "Passed" : "Failed"}
    </span>
  );
}
