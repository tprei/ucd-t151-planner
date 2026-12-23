import { DEFAULT_PREFERENCES, type Preferences } from "../app/preferences.ts";
import { presentCapstone, presentManager, presentPicker, presentPlan } from "../app/presenter.ts";
import { PLAN_SLOTS, type Plan } from "../domain/plan.ts";
import { startingPlan } from "../domain/starting-plans.ts";
import type { PlannerAppProps } from "./planner-app.tsx";
import type { MeetingView, TermId } from "./view-models.ts";

export type PickerRequest = { term: TermId; replacing: string | null };

export type Fixture = { plan: Plan; preferences: Preferences; picker: PickerRequest | null };

const MEETINGS: MeetingView[] = [
  { id: "m1", label: "Morning check-in", day: 1, start: "10:00", end: "10:15", flexibility: "fixed" },
  { id: "m2", label: "Morning check-in", day: 3, start: "10:00", end: "10:15", flexibility: "fixed" },
  { id: "m3", label: "Morning check-in", day: 5, start: "10:00", end: "10:15", flexibility: "fixed" },
  { id: "m4", label: "Roadmap review", day: 1, start: "14:00", end: "15:00", flexibility: "fixed" },
  { id: "m5", label: "Release planning", day: 2, start: "10:00", end: "11:30", flexibility: "fixed" },
  { id: "m6", label: "Mentor chat", day: 3, start: "15:00", end: "15:30", flexibility: "movable" },
  { id: "m7", label: "Design review", day: 3, start: "16:00", end: "17:00", flexibility: "movable" },
  { id: "m8", label: "Support handover", day: 4, start: "08:40", end: "08:55", flexibility: "movable" },
  { id: "m9", label: "Reading group", day: 4, start: "16:00", end: "17:00", flexibility: "optional" },
  { id: "m10", label: "Friday demo", day: 5, start: "15:00", end: "16:00", flexibility: "optional" },
];

const PREFERENCES: Preferences = { ...DEFAULT_PREFERENCES, meetings: MEETINGS };

const THREE_YEAR = startingPlan("three-year", "campus-first");

const threeYear: Fixture = { plan: THREE_YEAR, preferences: PREFERENCES, picker: null };

const withPlan = (changes: Partial<Plan>): Fixture => ({ ...threeYear, plan: { ...THREE_YEAR, ...changes } });

const withMeetings = (meetings: MeetingView[]): Fixture => ({
  ...threeYear,
  preferences: { ...PREFERENCES, meetings },
});

const twoYear: Fixture = { ...threeYear, plan: startingPlan("two-year", "campus-first") };

const noDataTerm = withPlan({ y1a: ["MEEN40820", "COMP41390"] });

const eightAsks = withMeetings(
  MEETINGS.map((meeting) => (meeting.flexibility === "optional" ? { ...meeting, flexibility: "movable" } : meeting)),
);

const LONG_NAMES = [
  "Quarterly forecast walkthrough with the overseas sales group",
  "Accessibility and performance guild",
  "Averylongmeetingnamewithoutanyspacesthatstillhastofitthebox",
];

export const FIXTURES = {
  threeYear,
  fewestDays: {
    ...threeYear,
    plan: startingPlan("three-year", "fewest-days"),
    preferences: { ...PREFERENCES, classStyle: "fewest-days" },
  },
  twoYear,
  edited: withPlan({ y2s: ["COMP47650", "COMP47700"], y3s: ["COMP47980", "MIS30010"] }),
  clash: withPlan({ y1a: ["ACM40290", "COMP30690"], y3a: ["COMP41390", "COMP30940"] }),
  tooManyDays: { ...threeYear, preferences: { ...PREFERENCES, maxDays: 2 } },
  noData: noDataTerm,
  violations: withPlan({
    y1a: ["ACM40290", "STAT40700"],
    y1s: ["STAT40150", "MIS30010"],
    y2a: ["COMP30690", "COMP30940"],
    y2s: ["COMP47650"],
    y3a: ["COMP30250", "COMP30040"],
    y3s: ["COMP41960", "COMP47950"],
  }),
  emptyTerm: withPlan({ y1a: [] }),
  emptyPlan: withPlan({ y1a: [], y1s: [], y2a: [], y2s: [], y3a: [], y3s: [] }),
  unknownModules: withPlan({ y1a: ["COMP30690", "COMP30940", "COMP99999"], y3a: ["COMP88888"] }),
  mixedCredits: withPlan({
    y1a: ["COMP30940"],
    y2a: ["COMP47750", "EEEN40680", "COMP30690"],
    y3a: ["COMP47460", "COMP41400"],
  }),
  longTitles: withPlan({ y3s: ["COMP40725", "COMP47970"] }),
  noMeetings: withMeetings([]),
  noOverlaps: withMeetings([
    { id: "m1", label: "Evening release", day: 5, start: "18:00", end: "18:30", flexibility: "fixed" },
  ]),
  longMeetings: withMeetings([
    ...MEETINGS.map((meeting, index) => ({ ...meeting, label: LONG_NAMES[index] ?? meeting.label })),
    { id: "m11", label: "Weekend cover call", day: 6, start: "09:30", end: "10:00", flexibility: "movable" },
  ]),
  pickerReplace: { ...threeYear, picker: { term: "y1a", replacing: "COMP30690" } },
  pickerAdd: { ...withPlan({ y3s: ["MIS30010"] }), picker: { term: "y3s", replacing: null } },
  pickerNoHistory: { ...withPlan({ y1a: ["COMP41390"] }), picker: { term: "y1a", replacing: null } },
  pickerEmpty: {
    ...withPlan({
      y1a: [
        "COMP41390",
        "COMP41400",
        "COMP41670",
        "COMP41740",
        "COMP47460",
        "COMP47470",
        "COMP47670",
        "COMP47790",
      ],
      y3a: [],
    }),
    picker: { term: "y1a", replacing: null },
  },
  partlyGraded: {
    ...threeYear,
    plan: { ...THREE_YEAR, capstone: "internship" },
    preferences: { ...PREFERENCES, grades: { COMP30690: "B+", COMP30940: "A-", COMP41680: "B" } },
  },
  graded: {
    ...threeYear,
    plan: { ...THREE_YEAR, capstone: "dissertation" },
    preferences: {
      ...PREFERENCES,
      grades: {
        COMP30690: "A",
        COMP30940: "A-",
        COMP41680: "B+",
        COMP41960: "A",
        COMP47750: "B+",
        EEEN40680: "A-",
        COMP47650: "B+",
        COMP47980: "B",
        COMP41390: "A-",
        COMP41400: "B",
        COMP47700: "A-",
        MIS30010: "B-",
        COMP47200: "B+",
      },
    },
  },
  managerEightAsks: eightAsks,
  managerPartial: withPlan({ y1a: ["MEEN40820", "COMP41390"], y1s: ["STAT40750"], capstone: "team-project" }),
} satisfies Record<string, Fixture>;

export function presentFixture({
  plan,
  preferences,
  picker,
}: Fixture): Pick<PlannerAppProps, "plan" | "picker" | "capstone" | "manager" | "isEdited"> {
  const start = startingPlan(plan.pace, preferences.classStyle);
  return {
    plan: presentPlan(plan, preferences),
    picker: picker === null ? null : presentPicker(plan, preferences, picker.term, picker.replacing),
    capstone: presentCapstone(plan, preferences),
    manager: presentManager(plan, preferences),
    isEdited: PLAN_SLOTS.some((slot) => plan[slot].join() !== start[slot].join()),
  };
}
