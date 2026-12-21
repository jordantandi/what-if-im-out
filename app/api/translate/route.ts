import { z } from "zod";
import { createGemini } from "@/lib/ai/gemini";
import { RunError } from "@/lib/ai/model";
import { MAX_RULE_TEXT, translateRule } from "@/lib/ai/translate";
import { business } from "@/lib/data";

const bodySchema = z.object({ text: z.string().trim().min(1).max(MAX_RULE_TEXT) });

/** Turns a rule in the owner's words into a menu rule. `answer` is null when it does not fit. */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  if (process.env.LIVE_RUNS_ENABLED !== "true") {
    return Response.json({ error: "Live AI is turned off." }, { status: 503 });
  }
  try {
    return Response.json({ answer: await translateRule(parsed.data.text, business, createGemini()) });
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
    return Response.json({ error: error.message }, { status: 503 });
  }
}
