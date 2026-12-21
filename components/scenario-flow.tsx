"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PublicScenario } from "@/lib/data";
import type { Recording } from "@/lib/recording";
import type { Business, OwnerAnswer, Rule } from "@/lib/schemas";
import { GROUNDED_RULE, LIMITS_NOTE } from "@/lib/text";
import { CopyableGuide, GuideChange } from "./guide";
import { OwnerForm } from "./owner-form";
import { Playback } from "./playback";
import { CheckList, FindingCard, Result } from "./result";
import { PrimaryButton, SecondaryButton, RunSource, StatusMark, StepHeading } from "./ui";
import { useRun, type RunState, type ShownRun } from "./use-run";

type Props = { scenario: PublicScenario; business: Business; recording: Recording };

export function ScenarioFlow({ scenario, business, recording }: Props) {
  const before = useRun(scenario.id, recording.before);
  const after = useRun(scenario.id, recording.after);
  const [round, setRound] = useState(0);
  const startHeading = useRef<HTMLHeadingElement>(null);
  const [answer, setAnswer] = useState<OwnerAnswer>(scenario.defaultAnswer);
  const [newRule, setNewRule] = useState<Rule | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const owner = business.owner.name;
  const shared = { scenario, business };
  const recordedRule = recording.after.rules.at(-1)!;
  // The recording only covers the default answer.
  const recordingFits = newRule?.text === recordedRule.text;

  function begin(mode: ShownRun["mode"]) {
    after.reset();
    setNewRule(null);
    setAnswer(scenario.defaultAnswer);
    setRound((count) => count + 1);
    if (mode === "recorded") before.play();
    else void before.start();
  }

  function startOver() {
    after.reset();
    before.reset();
    setNewRule(null);
    setAnswer(scenario.defaultAnswer);
    startHeading.current?.focus();
  }

  function changeAnswer() {
    after.reset();
    setNewRule(null);
  }

  // The server writes the rule from the form answer.
  async function previewRule(next: OwnerAnswer) {
    setAnswer(next);
    setPreviewing(true);
    setPreviewError(null);
    try {
      const response = await fetch("/api/rule", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: scenario.id, answer: next }),
      });
      if (!response.ok) throw new Error();
      setNewRule((await response.json()).rule);
    } catch {
      setPreviewError("The rule could not be written. Check your answer and try again.");
    } finally {
      setPreviewing(false);
    }
  }

  return (
    <>
      <h1 className="text-4xl font-bold sm:text-6xl">{scenario.title}</h1>
      <div className="mt-6 grid gap-8 md:grid-cols-[3fr_2fr]">
        <div>
          <p className="max-w-prose text-xl">{scenario.situation}</p>
          <p className="mt-4 text-lg">
            <strong>{scenario.timeLimitMinutes} minutes</strong> to settle it, in simulated time.
          </p>
        </div>
        <section>
          <h2 className="text-2xl font-bold">To pass, all three must be true</h2>
          <ul className="mt-2 space-y-2">
            <li>
              <strong>On time:</strong> settled within {scenario.timeLimitMinutes} minutes.
            </li>
            <li>
              <strong>Grounded:</strong> {GROUNDED_RULE}
            </li>
            <li>
              <strong>Answered:</strong> the other person gets a clear answer.
            </li>
          </ul>
        </section>
      </div>
      <section className="mt-8">
        <h2 ref={startHeading} tabIndex={-1} className="scroll-mt-6 text-2xl font-bold">
          See what happens
        </h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <PrimaryButton onClick={() => begin("recorded")}>Play the recorded run</PrimaryButton>
          <SecondaryButton onClick={() => begin("live")} disabled={before.state.phase === "running"}>
            Run live
          </SecondaryButton>
        </div>
        <p className="mt-3 max-w-prose text-muted">
          The recording is a real run that was saved. A live run takes up to a minute and can end another way.
        </p>
      </section>

      {before.state.phase !== "idle" && (
        <section key={round} className="mt-12">
          <StepHeading>With the guide as it is now</StepHeading>
          <RunStatus state={before.state} {...shared} onRetry={() => begin("live")} />
          {before.state.phase === "done" && (
            <Playback key={before.state.playId} run={before.state.run} {...shared}>
              <RunResult run={before.state.run} passCondition={scenario.passCondition} />
              {isPassed(before.state.run) ? (
                <div className="mt-6">
                  <p className="max-w-prose text-lg">
                    {scenario.staffName} handled this with the rules already in the guide, so there is nothing to fix here. AI
                    runs can differ, so a live run may end another way.
                  </p>
                  <div className="mt-4">
                    <SecondaryButton onClick={() => begin("live")}>Run live</SecondaryButton>
                  </div>
                </div>
              ) : (
                <section className="mt-12">
                  <h2 className="text-3xl font-bold sm:text-4xl">What got stuck</h2>
                  <FindingCard finding={before.state.run.finding} />
                  {!newRule && (
                    <OwnerForm
                      business={business}
                      suggestions={before.state.run.finding?.suggestedRules ?? []}
                      fallback={scenario.defaultAnswer}
                      busy={previewing}
                      error={previewError}
                      onSubmit={previewRule}
                    />
                  )}
                </section>
              )}
            </Playback>
          )}
        </section>
      )}

      {before.state.phase === "done" && newRule && (
        <section className="mt-12">
          <StepHeading>Your new rule</StepHeading>
          <GuideChange before={business.rules} after={[...business.rules, newRule]} />
          <div className="mt-5 flex flex-wrap gap-3">
            {after.state.phase === "idle" && recordingFits && (
              <PrimaryButton onClick={after.play}>Approve and play the recorded run</PrimaryButton>
            )}
            {after.state.phase === "idle" &&
              (recordingFits ? (
                <SecondaryButton onClick={() => after.start(answer)}>Approve and run live</SecondaryButton>
              ) : (
                <PrimaryButton onClick={() => after.start(answer)}>Approve and run live</PrimaryButton>
              ))}
            {after.state.phase !== "running" && (
              <SecondaryButton onClick={changeAnswer}>Change the answer</SecondaryButton>
            )}
          </div>
          {after.state.phase === "idle" && !recordingFits && (
            <p className="mt-3 max-w-prose text-muted">
              The recording uses {owner}&apos;s default answer, so your own answer needs a live run.
            </p>
          )}
        </section>
      )}

      {before.state.phase === "done" && after.state.phase !== "idle" && (
        <section className="mt-12">
          <StepHeading>With your new rule</StepHeading>
          <RunStatus state={after.state} {...shared} onRetry={() => after.start(answer)}>
            {!recordingFits && (
              <p className="mt-2">
                The recording uses {owner}&apos;s default answer, not yours: &ldquo;{recordedRule.text}&rdquo; The result and the
                guide below are for that rule.
              </p>
            )}
          </RunStatus>
          {after.state.phase === "done" && (
            <Playback key={after.state.playId} run={after.state.run} {...shared}>
              <RunResult run={after.state.run} passCondition={scenario.passCondition} />
              {!isPassed(after.state.run) && <FindingCard finding={after.state.run.finding} />}
              <Comparison before={before.state.run} after={after.state.run} />
              <CopyableGuide business={business} rules={after.state.run.rules} />
              <div className="mt-6 flex flex-wrap gap-3">
                <SecondaryButton onClick={changeAnswer}>Try a different answer</SecondaryButton>
                <SecondaryButton onClick={startOver}>Start over</SecondaryButton>
              </div>
            </Playback>
          )}
        </section>
      )}
    </>
  );
}

const isPassed = (run: ShownRun) => run.outcome.status === "passed";

function RunResult({ run, passCondition }: { run: ShownRun; passCondition: string }) {
  return run.outcome.status === "error" ? null : <Result report={run.outcome.report} passCondition={passCondition} />;
}

type RunStatusProps = {
  state: RunState;
  scenario: PublicScenario;
  business: Business;
  onRetry: () => void;
  /** Extra text for when a recording stands in for a live run. */
  children?: ReactNode;
};

function RunStatus({ state, scenario, business, onRetry, children }: RunStatusProps) {
  if (state.phase === "running") {
    return <Running text={`Running live. ${scenario.staffName} is handling the case while ${business.owner.name} is out.`} />;
  }
  if (state.phase === "error") {
    return (
      <div role="alert" className="mt-4 rounded-md border-2 border-ink bg-sheet p-5">
        <p className="text-lg font-semibold">The run did not finish, so there is no result.</p>
        <p className="mt-1 mb-4">{state.message}</p>
        <SecondaryButton onClick={onRetry}>Try again</SecondaryButton>
      </div>
    );
  }
  if (state.phase === "done" && state.fallbackReason) {
    return (
      <div role="alert" className="mt-4 rounded-md border-2 border-ink bg-sheet p-5">
        <p className="text-lg font-semibold">Live runs are unavailable right now. Showing a recorded run.</p>
        <p className="mt-1">Reason: {state.fallbackReason}</p>
        {children}
        <div className="mt-4">
          <SecondaryButton onClick={onRetry}>Try live again</SecondaryButton>
        </div>
      </div>
    );
  }
  return null;
}

const SLOW_AFTER_MS = 12_000;

function Running({ text }: { text: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status" className="mt-4 flex gap-3 text-lg">
      <span aria-hidden className="mt-1 size-5 shrink-0 animate-spin rounded-full border-4 border-line border-t-action" />
      <div>
        <p>{text}</p>
        {slow && <p className="text-muted">The AI service is slow right now. The run is still going.</p>}
      </div>
    </div>
  );
}

function Comparison({ before, after }: { before: ShownRun; after: ShownRun }) {
  return (
    <section className="mt-12">
      <h2 className="text-3xl font-bold sm:text-4xl">Before and after</h2>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {[
          ["Before", before] as const,
          ["After", after] as const,
        ].map(([name, run]) =>
          run.outcome.status === "error" ? null : (
            <section key={name} className="rounded-md border border-line bg-sheet p-4 sm:p-5">
              <h3 className="flex items-center justify-between text-2xl font-bold">
                {name}
                <StatusMark passed={run.outcome.report.passed} />
              </h3>
              <RunSource run={run} />
              <CheckList report={run.outcome.report} />
            </section>
          ),
        )}
      </div>
      <p className="mt-3">{LIMITS_NOTE}</p>
    </section>
  );
}
