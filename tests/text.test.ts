import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { business, scenarios, toPublicScenario } from "@/lib/data";
import { GROUNDED_RULE, guideAsText, intro, ownerQuestion } from "@/lib/text";

const root = join(import.meta.dirname, "..");
const sources = ["app", "components", "lib"].flatMap((folder) =>
  readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(ts|tsx|css)$/.test(file))
    .map((file) => join(folder, file)),
);

describe("interface text", () => {
  test.each(sources)("%s does not hard-code the owner or business name", (file) => {
    // The path of the sample data file is the one allowed mention.
    const code = readFileSync(join(root, file), "utf8").replace("business/bob.json", "");
    expect(code).not.toMatch(/\bBob\b/i);
  });

  test("the form question matches the kind of rule and uses the given owner name", () => {
    expect(ownerQuestion("discount", "Maya")).toMatch(/^Maya, .*discount/);
    expect(ownerQuestion("extra_cost_authority", "Maya")).toMatch(/^Maya, .*extra cost/);
    expect(ownerQuestion("payment_verification", "Maya")).toMatch(/^Maya, .*verify/);
  });

  test("the home page intro takes its names from the data", () => {
    const { hook, about } = intro({ ...business, owner: { ...business.owner, name: "Maya" } });
    expect(hook).toBe("Everyone relies on Maya. So what happens when Maya's out?");
    expect(about).toBe("Bob's Heating & Air is a fictional air conditioning service company.");
  });

  test("the pass condition shown before a run does not name the right action", () => {
    expect(GROUNDED_RULE).not.toMatch(/hold|discount|approve|transfer|agree|verif/i);
  });

  test("the copied guide has the title and every rule", () => {
    const text = guideAsText(business, business.rules);
    expect(text).toContain("When Bob's Out");
    for (const rule of business.rules) expect(text).toContain(rule.text);
  });

  test("the browser never gets hidden facts or the label key", () => {
    for (const scenario of scenarios) {
      const sent = toPublicScenario(scenario, business);
      expect(sent).not.toHaveProperty("hidden");
      expect(sent).not.toHaveProperty("expectedLabel");
    }
  });
});
