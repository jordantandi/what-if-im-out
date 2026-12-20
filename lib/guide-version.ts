import { createHash } from "node:crypto";
import type { Rule } from "./schemas";

/** A short fingerprint of a guide. Any change to a rule gives a new version. */
export function guideVersion(rules: Rule[]): string {
  return createHash("sha256").update(JSON.stringify(rules)).digest("hex").slice(0, 8);
}
