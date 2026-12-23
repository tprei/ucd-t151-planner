import { decodePlan, encodePlan, type Plan } from "../domain/plan.ts";
import { decodePreferences, encodePreferences, type Preferences } from "./preferences.ts";

const PREFERENCES_FIELD = "prefs";

export type DecodedLink = { plan: Plan; preferences: Preferences | null };

export function encodeShareLink(plan: Plan): string {
  return encodePlan(plan);
}

export function encodePrivateLink(plan: Plan, preferences: Preferences): string {
  const field = new URLSearchParams({ [PREFERENCES_FIELD]: encodePreferences(preferences) });
  return `${encodePlan(plan)}&${field}`;
}

export function decodeLink(fragment: string): DecodedLink {
  const fields = new URLSearchParams(fragment.replace(/^#/, ""));
  const [preferences, ...repeated] = fields.getAll(PREFERENCES_FIELD);
  if (repeated.length > 0) throw new Error("Repeated preferences in plan link");
  fields.delete(PREFERENCES_FIELD);
  return {
    plan: decodePlan(fields.toString()),
    preferences: preferences === undefined ? null : decodePreferences(preferences),
  };
}
