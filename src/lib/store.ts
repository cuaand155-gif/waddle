import { useSyncExternalStore } from "react";
import { act, getSnapshot, subscribe } from "/lib/store.js";
import type { Plan } from "/lib/hangout.js";

/** The plan card as app.js works it out (planCardModel in app.js). */
export interface PlanCardModel {
  id: string;
  chosen: boolean;
  status: string;
  canManage: boolean;
  title: string;
  timing: string;
  leftNote: string;
  badge: string;
  label: string;
  eyebrow: string;
  heading: string;
  lead: string;
  voteOpen: boolean;
  nudge: { disabled: boolean; text: string } | null;
  best: { when: string; reason: string; start: number; end: number } | null;
  optionsLabel: string;
  canPick: boolean;
  options: { key: string; label: string; votes: number; mine: boolean; voters: string; start: number; end: number }[];
  places: {
    items: { id: string; name: string; url: string; votes: number; mine: boolean; picked: boolean; canRemove: boolean; voters: string }[];
    best: { id: string; name: string; reason: string } | null;
    canAdd: boolean;
    canPick: boolean;
    combined: string;
    decideBy: string;
  };
  rsvp: {
    mine: "yes" | "maybe" | "no" | null;
    summary: string;
    note: string;
    reasons: { name: string; answer: "maybe" | "no"; note: string }[];
  } | null;
  calendar: { googleUrl: string; google: boolean; ics: boolean; note: string } | null;
  canComment: boolean;
  comments: { id: string; mine: boolean; name: string; initials: string; palette: string; when: string; text: string }[];
}

/** A local event from GET /api/calendar?kind=events (lib/events.js). */
export interface LocalEvent {
  id: string;
  title: string;
  start: string;
  allDay: boolean;
  venue: string;
  city: string;
  category: string;
  url: string;
  image: string;
}

/** What app.js publishes after each render (see /lib/store.js). */
export interface WaddleSnapshot {
  plans: Plan[];
  currentPlanId: string | null;
  guest: boolean;
  card: PlanCardModel | null;
  bill: { people: { id: string; name: string }[]; bill: unknown; me: string | null; paidMe: boolean } | null;
  food: { blendId: string; chosenPlace: string } | null;
  ideaTitles: string[];
  groupSize: number;
  city: string;
  signedIn: boolean;
  stamps: PassportStamp[];
  memories: PassportMemory[];
  members: { id: string; name: string }[];
  me: string;
  memoryLimit: number;
}

export interface PassportStamp {
  id: string;
  planId: string;
  at: string;
  end: string;
  activity: string;
  location: string;
  design: string;
}

export interface PassportMemory {
  id: string;
  planId: string;
  at: string;
  authorId: string;
  text: string;
  createdAt: string;
}

/** The latest snapshot from app.js, or null before its first render. */
export function useWaddle(): WaddleSnapshot | null {
  return useSyncExternalStore(subscribe, getSnapshot as () => WaddleSnapshot | null, () => null);
}

/** The actions app.js provides to the React screens. */
export const actions = {
  selectPlan: (id: string) => act("selectPlan", id),
  newPlan: () => act("newPlan"),
  sharePlan: () => act("sharePlan"),
  editPlan: () => act("editPlan"),
  removePlan: () => act("removePlan"),
  nudge: () => act("nudge"),
  toggleVotes: () => act("toggleVotes"),
  voteTime: (key: string) => act("voteTime", key),
  pickTime: (start: number, end: number) => act("pickTime", start, end),
  suggestTime: (day: string, from: string) => act("suggestTime", day, from) as Promise<boolean> | undefined,
  rsvp: (answer: "yes" | "maybe" | "no", note?: string) => act("rsvp", answer, note),
  saveBill: (fields: { totalCents: number; tipCents: number; taxCents: number; paidBy: string; splitWith: string[]; paidUp: string[] }) =>
    act("saveBill", fields) as Promise<boolean> | undefined,
  clearBill: () => act("clearBill"),
  markMyShare: (paid: boolean) => act("markMyShare", paid),
  loadTablemate: (blendId: string | null) => act("loadTablemate", blendId),
  addTablematePicks: (picks: unknown[]) => act("addTablematePicks", picks),
  setFoodBlend: (blendId: string) => act("setFoodBlend", blendId) as Promise<boolean> | undefined,
  pickTablemateGroupPlace: (pick: unknown) => act("pickTablemateGroupPlace", pick),
  addPlace: (name: string, url: string) => act("addPlace", name, url) as Promise<boolean> | undefined,
  votePlace: (id: string) => act("votePlace", id),
  removePlace: (id: string) => act("removePlace", id),
  pickPlace: (id: string | null) => act("pickPlace", id),
  addedToGoogle: () => act("addedToGoogle"),
  downloadIcs: () => act("downloadIcs"),
  addComment: (text: string) => act("addComment", text) as Promise<boolean> | undefined,
  deleteComment: (id: string) => act("deleteComment", id),
  addIdea: (idea: { title: string; description?: string; location?: string; tag?: string }) => act("addIdea", idea) as Promise<boolean> | undefined,
  setCity: (city: string) => act("setCity", city),
  addMemory: (stamp: PassportStamp, text: string) => act("addMemory", stamp, text) as Promise<boolean> | undefined,
  deleteMemory: (id: string) => act("deleteMemory", id),
  loadEvents: (city: string) =>
    act("loadEvents", city) as Promise<{ configured: boolean; events: LocalEvent[] } | { error: string }> | undefined,
};
