import type { StaffAction, StaffActionType } from "./schemas";

export type StaffEvent = {
  from: "staff";
  staffId: string;
  action: StaffAction;
  /** Simulated minute at which the action ended. */
  minute: number;
};

export type OutsiderEvent = { from: "outsider"; message: string; minute: number };

/** Something the simulation itself reports, such as an unanswered call. Staff see it, outsiders do not. */
export type SystemEvent = { from: "system"; message: string; minute: number };

/** Events are stored in the order they happened. */
export type TranscriptEvent = StaffEvent | OutsiderEvent | SystemEvent;

export function staffEvents(events: TranscriptEvent[]): StaffEvent[] {
  return events.filter((event) => event.from === "staff");
}

export function staffEventsOfType(events: TranscriptEvent[], type: StaffActionType): StaffEvent[] {
  return staffEvents(events).filter((event) => event.action.type === type);
}

export function hasMessage(event: StaffEvent): boolean {
  return Boolean(event.action.message?.trim());
}
