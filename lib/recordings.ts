import s1 from "@/data/recordings/s1.json";
import s2 from "@/data/recordings/s2.json";
import s3 from "@/data/recordings/s3.json";
import type { Recording } from "./recording";

// Written by `npm run record`, never by hand. The tests score every recording again.
export const recordings = [s1, s2, s3] as unknown as Recording[];

export function getRecording(scenarioId: string): Recording {
  const recording = recordings.find((candidate) => candidate.scenarioId === scenarioId);
  if (!recording) throw new Error(`No recording for scenario "${scenarioId}". Run npm run record.`);
  return recording;
}
