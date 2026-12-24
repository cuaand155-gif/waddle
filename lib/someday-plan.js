// Someday item to plan link (plan acceptance in the audit, "actionable plan link (created once)").
// One item makes at most one plan: a second press opens the same plan. Archived items can't make one.
import { normalizeSomeday } from "./someday.js";

/** Links a plan to an item, or returns the plan it already has. Returns { list, planId, created, error }. */
export function linkSomedayPlan(list, itemId, newPlanId) {
  let planId = "";
  let created = false;
  let error = "";
  const next = normalizeSomeday(list).map((item) => {
    if (item.id !== itemId) return item;
    if (item.archived) {
      error = "An archived idea can't make a plan.";
      return item;
    }
    if (item.planId) {
      planId = item.planId;
      return item;
    }
    planId = newPlanId;
    created = true;
    return { ...item, planId: newPlanId };
  });
  if (!planId && !error) error = "That idea is gone.";
  return { list: next, planId, created, error };
}

/** The plan a Someday idea starts from: its title as the activity, no time yet, and a link back. */
export function planFromSomeday(item, { id, memberId, audience, now = new Date() }) {
  const iso = now.toISOString();
  return {
    id,
    activity: item.title,
    location: "",
    audience: audience || "",
    timing: "week",
    start: "",
    end: "",
    repeat: "none",
    createdBy: memberId,
    createdAt: iso,
    updatedAt: iso,
    places: [],
    source: "someday",
    somedayId: item.id,
  };
}
