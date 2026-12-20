import "server-only";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { RunError, type AskModel } from "./model";

const CALL_TIMEOUT_MS = 15_000;

export function geminiModel(): string {
  return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
}

export function createGemini(): AskModel {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new RunError("The Gemini API key is not configured.");
  const client = new GoogleGenAI({ apiKey });
  const model = geminiModel();

  return async ({ system, input, schema }) => {
    const jsonSchema = z.toJSONSchema(schema, { io: "input" });
    delete jsonSchema.$schema;
    try {
      const interaction = await client.interactions.create(
        {
          model,
          system_instruction: system,
          input,
          response_format: { type: "text", mime_type: "application/json", schema: jsonSchema },
          generation_config: { thinking_level: "low" },
          store: false,
        },
        // The orchestrator counts every call, so the SDK must not retry on its own.
        { timeout_ms: CALL_TIMEOUT_MS, retries: { strategy: "none" } },
      );
      return interaction.output_text ?? "";
    } catch (error) {
      const status = (error as { status?: number }).status;
      // Log the status and error type only. The browser gets a generic message.
      console.error(`Gemini call failed: status=${status ?? "none"} type=${(error as Error).name}`);
      throw new RunError(
        status === 429
          ? "The Gemini API quota is used up for now."
          : status === undefined
            ? "The Gemini API did not respond."
            : "The Gemini API returned an error.",
        status !== undefined && status >= 500,
      );
    }
  };
}
