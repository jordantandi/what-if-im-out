import { createGemini, geminiModel } from "@/lib/ai/gemini";
import { RunError } from "@/lib/ai/model";
import { business } from "@/lib/data";
import { readScenarioRequest } from "@/lib/requests";
import { runSimulation } from "@/lib/simulation/run";

export const maxDuration = 120;

/** Runs one scenario live. Without an answer it uses the initial guide, with one it adds the owner's rule. */
export async function POST(request: Request) {
  const parsed = readScenarioRequest(await request.json().catch(() => null));
  if (!parsed) return Response.json({ error: "Invalid request." }, { status: 400 });
  if (process.env.LIVE_RUNS_ENABLED !== "true") {
    return Response.json({ error: "Live runs are turned off." }, { status: 503 });
  }

  const { scenario, ownerRule } = parsed;
  try {
    const result = await runSimulation({
      scenario,
      business,
      rules: ownerRule ? [...business.rules, ownerRule] : business.rules,
      ask: createGemini(),
    });
    return Response.json({ ...result, model: geminiModel(), ranAt: new Date().toISOString() });
  } catch (error) {
    if (!(error instanceof RunError)) throw error;
    return Response.json({ error: error.message }, { status: 503 });
  }
}
