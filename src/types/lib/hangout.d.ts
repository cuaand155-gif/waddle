// Types for /lib/hangout.js (plain JavaScript, loaded outside the bundle). Only what the React screens use.
export interface Plan {
  id: string;
  activity: string;
  chosen?: string;
  chosenEnd?: string;
  repeat?: string;
  timeZone?: string;
  createdAt?: string;
  updatedAt?: string;
}
export function orderPlans<T extends Plan>(plans: T[] | undefined, now?: Date): T[];
export function nextOccurrence(plan: Plan, now?: Date): { start: Date; end: Date } | null;
