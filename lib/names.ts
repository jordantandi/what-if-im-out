import type { Business } from "./schemas";

/**
 * Fills {placeholders} in every string of a JSON-like value.
 * An unknown placeholder throws, so a typo in a data file cannot reach the screen.
 */
export function fillNames<T>(value: T, names: Record<string, string>): T {
  if (typeof value === "string") {
    return value.replace(/\{(\w+)\}/g, (_, key: string) => {
      if (!Object.hasOwn(names, key)) throw new Error(`Unknown placeholder {${key}}`);
      return names[key];
    }) as T;
  }
  if (Array.isArray(value)) return value.map((item) => fillNames(item, names)) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fillNames(item, names)]),
    ) as T;
  }
  return value;
}

export function getStaffName(business: Business, staffId: string): string {
  const member = business.staff.find((staff) => staff.id === staffId);
  if (!member) throw new Error(`Unknown staff id "${staffId}"`);
  return member.name;
}
