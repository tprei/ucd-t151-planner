import type { ClassStyle } from "./alternatives.ts";
import type { Pace, Plan } from "./plan.ts";

const TWO_YEAR: Plan = {
  pace: "two-year",
  y1a: ["COMP30690", "COMP30940", "COMP47460"],
  y1s: ["COMP47650", "COMP47700", "MIS30010"],
  y2a: ["COMP41390", "COMP47670", "EEEN40680"],
  y2s: ["COMP41960", "COMP47950", "COMP47970"],
  y3a: [],
  y3s: [],
  capstone: "undecided",
};

const THREE_YEAR: Readonly<Record<ClassStyle, Plan>> = {
  "campus-first": {
    pace: "three-year",
    y1a: ["COMP30690", "COMP30940"],
    y1s: ["COMP41680", "COMP41960"],
    y2a: ["COMP47750", "EEEN40680"],
    y2s: ["COMP47650", "COMP47980"],
    y3a: ["COMP41390", "COMP41400"],
    y3s: ["COMP47700", "MIS30010"],
    capstone: "undecided",
  },
  "fewest-days": {
    pace: "three-year",
    y1a: ["COMP47460", "EEEN40680"],
    y1s: ["COMP40010", "COMP40400"],
    y2a: ["COMP30690", "COMP30940"],
    y2s: ["COMP41960", "COMP47650"],
    y3a: ["COMP41390", "COMP47670"],
    y3s: ["COMP47700", "MIS30010"],
    capstone: "undecided",
  },
};

export function startingPlan(pace: Pace, classStyle: ClassStyle): Plan {
  return structuredClone(pace === "two-year" ? TWO_YEAR : THREE_YEAR[classStyle]);
}
