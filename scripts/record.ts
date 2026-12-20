import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { createGemini, geminiModel } from "@/lib/ai/gemini";
import { business, scenarios } from "@/lib/data";
import { recordAll } from "@/lib/recording";

// One run makes up to 10 calls, and the free quota is counted per minute.
const PAUSE_MS = 65_000;
const FOLDER = "data/recordings";

async function main() {
  const recordings = await recordAll({
    scenarios,
    business,
    ask: createGemini(),
    model: geminiModel(),
    pause: () => sleep(PAUSE_MS),
    log: console.log,
  });
  // Written only when every run has a result, so all recordings come from the same version of the app.
  await mkdir(FOLDER, { recursive: true });
  for (const recording of recordings) {
    await writeFile(`${FOLDER}/${recording.scenarioId}.json`, `${JSON.stringify(recording, null, 2)}\n`);
  }
  console.log(`Saved ${recordings.length} recordings to ${FOLDER}.`);
}

main().catch((error: Error) => {
  console.error(`Nothing was saved. ${error.message}`);
  process.exitCode = 1;
});
