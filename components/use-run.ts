"use client";

import { useEffect, useRef, useState } from "react";
import type { RecordedRun } from "@/lib/recording";
import type { OwnerAnswer } from "@/lib/schemas";
import type { RunResult } from "@/lib/simulation/run";

type LiveRun = RunResult & { model: string; ranAt: string };

/** A run on screen. `mode` is shown to the user, so a recording never looks like a live run. */
export type ShownRun = LiveRun & { mode: "live" | "recorded" };

export type RunState =
  | { phase: "idle" }
  | { phase: "running" }
  | { phase: "error"; message: string }
  /** `fallbackReason` is set when a live run was asked for and the recording is shown instead. */
  | { phase: "done"; run: ShownRun; playId: number; fallbackReason?: string };

type Answer =
  | { kind: "run"; run: LiveRun }
  /** The live service did not give a result, so the recording can stand in. */
  | { kind: "unavailable"; reason: string }
  /** The service may be fine, but this request cannot run. */
  | { kind: "rejected"; message: string };

const NO_CONNECTION = "The app could not be reached.";

async function requestRun(body: object, signal: AbortSignal): Promise<Answer> {
  try {
    const response = await fetch("/api/simulate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const data = await response.json();
    if (response.status === 400) return { kind: "rejected", message: data.error };
    if (!response.ok) return { kind: "unavailable", reason: data.error ?? NO_CONNECTION };
    const run = data as LiveRun;
    return run.outcome.status === "error"
      ? { kind: "unavailable", reason: run.outcome.error }
      : { kind: "run", run };
  } catch {
    return { kind: "unavailable", reason: NO_CONNECTION };
  }
}

/**
 * Holds one run, live or recorded. A browser lock allows one live run at a time, across all tabs.
 * When a live run gives no result, the recording is shown with the reason.
 */
export function useRun(scenarioId: string, recorded: RecordedRun) {
  const [state, setState] = useState<RunState>({ phase: "idle" });
  const controller = useRef<AbortController>(null);
  const plays = useRef(0);

  useEffect(() => () => controller.current?.abort(), []);

  function show(run: LiveRun, mode: ShownRun["mode"], fallbackReason?: string) {
    setState({ phase: "done", run: { ...run, mode }, playId: ++plays.current, fallbackReason });
  }

  function play() {
    controller.current?.abort();
    show(recorded, "recorded");
  }

  async function start(answer?: OwnerAnswer) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState({ phase: "running" });

    const run = () => requestRun({ scenarioId, answer }, current.signal);
    const result: Answer = navigator.locks
      ? await navigator.locks.request("live-run", { ifAvailable: true }, (lock) =>
          lock
            ? run()
            : { kind: "rejected" as const, message: "Another live run is still going in this browser. Wait for it to finish." },
        )
      : await run();
    if (current.signal.aborted) return;

    if (result.kind === "run") show(result.run, "live");
    else if (result.kind === "unavailable") show(recorded, "recorded", result.reason);
    else setState({ phase: "error", message: result.message });
  }

  function reset() {
    controller.current?.abort();
    setState({ phase: "idle" });
  }

  return { state, play, start, reset };
}
