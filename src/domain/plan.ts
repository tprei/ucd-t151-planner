import * as v from "valibot";
import type { Trimester } from "./catalogue.ts";

export const PLAN_SLOTS = ["y1a", "y1s", "y2a", "y2s", "y3a", "y3s"] as const;
export type PlanSlot = (typeof PLAN_SLOTS)[number];

export const SLOT_TRIMESTER: Readonly<Record<PlanSlot, Trimester>> = {
  y1a: "Autumn",
  y1s: "Spring",
  y2a: "Autumn",
  y2s: "Spring",
  y3a: "Autumn",
  y3s: "Spring",
};

const CodesSchema = v.array(v.pipe(v.string(), v.regex(/^[A-Z]{2,5}\d{5}$/)));
const PaceSchema = v.picklist(["two-year", "three-year"]);
const CapstoneSchema = v.picklist(["dissertation", "internship", "team-project", "undecided"]);

export const PlanSchema = v.pipe(
  v.strictObject({
    pace: PaceSchema,
    y1a: CodesSchema,
    y1s: CodesSchema,
    y2a: CodesSchema,
    y2s: CodesSchema,
    y3a: CodesSchema,
    y3s: CodesSchema,
    capstone: CapstoneSchema,
  }),
  v.check(
    (plan) => plan.pace === "three-year" || (plan.y3a.length === 0 && plan.y3s.length === 0),
    "A two-year plan cannot have third-year modules",
  ),
);

export type Plan = v.InferOutput<typeof PlanSchema>;
export type Pace = Plan["pace"];

export function slotsFor(pace: Pace): readonly PlanSlot[] {
  return pace === "two-year" ? PLAN_SLOTS.slice(0, 4) : PLAN_SLOTS;
}

const CODE_SEPARATOR = ".";

const FragmentSlotSchema = v.pipe(
  v.string(),
  v.transform((value) => (value === "" ? [] : value.split(CODE_SEPARATOR))),
);

const FragmentSchema = v.strictObject({
  pace: v.string(),
  y1a: FragmentSlotSchema,
  y1s: FragmentSlotSchema,
  y2a: FragmentSlotSchema,
  y2s: FragmentSlotSchema,
  y3a: FragmentSlotSchema,
  y3s: FragmentSlotSchema,
  capstone: v.string(),
});

export function encodePlan(plan: Plan): string {
  const slots = PLAN_SLOTS.map((slot) => `${slot}=${plan[slot].join(CODE_SEPARATOR)}`);
  return [`pace=${plan.pace}`, ...slots, `capstone=${plan.capstone}`].join("&");
}

export function decodePlan(fragment: string): Plan {
  const entries = Array.from(new URLSearchParams(fragment.replace(/^#/, "")));
  const fields = Object.fromEntries(entries);
  if (Object.keys(fields).length !== entries.length) throw new Error("Repeated field in plan link");
  return v.parse(PlanSchema, v.parse(FragmentSchema, fields));
}
