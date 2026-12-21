// Types for /lib/activities.js (plain JavaScript, loaded outside the bundle).
export interface ActivitySuggestion {
  title: string;
  tag: string;
  description: string;
  season: "winter" | "spring" | "summer" | "fall";
}
export function seasonOf(date?: Date): ActivitySuggestion["season"];
export function suggestActivities(options?: { now?: Date; groupSize?: number; existingTitles?: string[]; count?: number }): ActivitySuggestion[];
