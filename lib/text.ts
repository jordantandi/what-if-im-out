import type { Business } from "./schemas";

export const APP_NAME = "What If I'm Out?";
export const TAGLINE = "Simulate a week without you. Fix what breaks before you leave.";

export function guideTitle({ owner }: Business): string {
  return `When ${owner.name}'s Out`;
}

export function fictionNotice({ owner, business }: Business): string {
  return `${owner.name} and ${business.name} are fictional.`;
}
