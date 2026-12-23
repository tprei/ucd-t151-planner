import * as v from "valibot";
import type { Grade } from "../ui/view-models.ts";

const GRADES = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-"] as const satisfies readonly Grade[];

const TimeSchema = v.pipe(v.string(), v.regex(/^([01]\d|2[0-3]):[0-5]\d$/));

const MeetingSchema = v.pipe(
  v.strictObject({
    id: v.string(),
    label: v.pipe(v.string(), v.maxLength(60)),
    day: v.picklist([1, 2, 3, 4, 5, 6]),
    start: TimeSchema,
    end: TimeSchema,
    flexibility: v.picklist(["fixed", "movable", "optional"]),
  }),
  v.check((meeting) => meeting.start < meeting.end, "A meeting must start before it ends"),
);

const PreferencesSchema = v.pipe(
  v.strictObject({
    maxDays: v.picklist([2, 3]),
    workStart: TimeSchema,
    workEnd: TimeSchema,
    grades: v.record(v.string(), v.picklist(GRADES)),
    meetings: v.array(MeetingSchema),
    classStyle: v.picklist(["campus-first", "fewest-days"]),
  }),
  v.check((preferences) => preferences.workStart < preferences.workEnd, "Work must start before it ends"),
);

const EncodedPreferencesSchema = v.pipe(v.string(), v.parseJson(), PreferencesSchema);

export type Preferences = v.InferOutput<typeof PreferencesSchema>;

export const DEFAULT_PREFERENCES: Readonly<Preferences> = {
  maxDays: 3,
  workStart: "09:00",
  workEnd: "17:30",
  grades: {},
  meetings: [],
  classStyle: "campus-first",
};

export function encodePreferences(preferences: Preferences): string {
  return JSON.stringify(preferences);
}

export function decodePreferences(text: string): Preferences {
  return v.parse(EncodedPreferencesSchema, text);
}
