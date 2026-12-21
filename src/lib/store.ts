import { useSyncExternalStore } from "react";
import { act, getSnapshot, subscribe } from "/lib/store.js";
import type { Plan } from "/lib/hangout.js";

/** What app.js publishes after each render (see /lib/store.js). */
export interface WaddleSnapshot {
  plans: Plan[];
  currentPlanId: string | null;
  guest: boolean;
}

/** The latest snapshot from app.js, or null before its first render. */
export function useWaddle(): WaddleSnapshot | null {
  return useSyncExternalStore(subscribe, getSnapshot as () => WaddleSnapshot | null, () => null);
}

/** The actions app.js provides to the React screens. */
export const actions = {
  selectPlan: (id: string) => act("selectPlan", id),
  newPlan: () => act("newPlan"),
};
