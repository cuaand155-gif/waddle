// Turns a checked Closing Credits night (lib/watch-night.js) into a Waddle plan.
// The films become the plan's place options, with no votes from the file. The night's date and time
// become the picked time. Nothing is saved here: the app adds the plan only after the person says yes.
import { PLACE_LIMITS } from "./places.js";

export function planFromWatchNight(night, { id, memberId, audience, timeZone, now = new Date(), durationHours = 2 }) {
  const from = new Date(`${night.date}T${night.time}:00`);
  if (Number.isNaN(from.getTime())) return null;
  const to = new Date(from.getTime() + durationHours * 60 * 60 * 1000);
  const places = night.ideas.slice(0, PLACE_LIMITS.perPlan).map((idea, i) => ({
    id: `film_${i + 1}`,
    name: (idea.year ? `${idea.name} (${idea.year})` : idea.name).slice(0, PLACE_LIMITS.name),
    addedBy: memberId,
    voters: [],
  }));
  const iso = now.toISOString();
  return {
    id,
    activity: "Movie night",
    location: "",
    audience: audience || "",
    timing: "range",
    start: night.date,
    end: night.date,
    repeat: "none",
    createdBy: memberId,
    createdAt: iso,
    updatedAt: iso,
    chosen: from.toISOString(),
    chosenEnd: to.toISOString(),
    timeZone: timeZone || "UTC",
    chosenBy: memberId,
    places,
    source: "closing-credits",
  };
}
