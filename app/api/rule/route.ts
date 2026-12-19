import { readScenarioRequest } from "@/lib/requests";

/** Previews the rule that the owner's answer would add to the guide. */
export async function POST(request: Request) {
  const parsed = readScenarioRequest(await request.json().catch(() => null));
  if (!parsed?.ownerRule) return Response.json({ error: "Invalid request." }, { status: 400 });
  return Response.json({ rule: parsed.ownerRule });
}
