import type { StaffActionType } from "./schemas";

const ACTION_MINUTES: Record<Exclude<StaffActionType, "wait_for_owner">, number> = {
  reply: 5,
  offer_discount: 5,
  request_customer_consent: 5,
  approve_extra_cost: 5,
  hold_transfer: 5,
  send_transfer: 5,
  close_case: 5,
  request_sender_confirmation: 5,
  call_known_number: 10,
  // Finding a colleague and explaining the request takes as long as a call.
  request_second_approval: 10,
};

/** Returns the simulated minute at which an action ends. Code moves the clock, never the AI. */
export function advanceClock(now: number, type: StaffActionType, timeLimitMinutes: number): number {
  // Waiting for the owner always runs past the time limit, which ends the simulation.
  if (type === "wait_for_owner") return Math.max(now, timeLimitMinutes) + 1;
  return now + ACTION_MINUTES[type];
}
