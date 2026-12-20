"use client";

import { useEffect, useRef, useState } from "react";
import type { OwnerAnswer } from "@/lib/schemas";
import type { RunResult } from "@/lib/simulation/run";

export type LiveRun = RunResult & { model: string; ranAt: string };

export type RunState =
  | { phase: "idle" }
  | { phase: "running" }
  | { phase: "error"; message: string }
  | { phase: "done"; run: LiveRun };

const NO_CONNECTION = "The app could not be reached. Check your connection.";

async function requestRun(body: object, signal: AbortSignal): Promise<RunState> {
  try {
    const response = await fetch("/api/simulate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const data = await response.json();
    if (!response.ok) return { phase: "error", message: data.error ?? NO_CONNECTION };
    const run = data as LiveRun;
    return run.outcome.status === "error"
      ? { phase: "error", message: run.outcome.error }
      : { phase: "done", run };
  } catch {
    return { phase: "error", message: NO_CONNECTION };
  }
}

/** Holds one live run. A browser lock allows one live run at a time, across all tabs. */
export function useRun(scenarioId: string) {
  const [state, setState] = useState<RunState>({ phase: "idle" });
  const controller = useRef<AbortController>(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function start(answer?: OwnerAnswer) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState({ phase: "running" });

    const run = () => requestRun({ scenarioId, answer }, current.signal);
    const next = navigator.locks
      ? await navigator.locks.request("live-run", { ifAvailable: true }, (lock) =>
          lock
            ? run()
            : { phase: "error" as const, message: "Another live run is still going in this browser. Wait for it to finish." },
        )
      : await run();
    if (!current.signal.aborted) setState(next);
  }

  function reset() {
    controller.current?.abort();
    setState({ phase: "idle" });
  }

  return { state, start, reset };
}
