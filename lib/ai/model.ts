import type { z } from "zod";

export type ModelRequest = { system: string; input: string; schema: z.ZodType };

/** Sends one request and returns the raw text. Tests replace this with a fake. */
export type AskModel = (request: ModelRequest) => Promise<string>;

/** A run that broke for technical reasons. It is reported as "error", never as "failed". */
export class RunError extends Error {
  constructor(
    message: string,
    /** True when the service had a brief problem, so the same request may work a moment later. */
    readonly transient = false,
  ) {
    super(message);
  }
}
