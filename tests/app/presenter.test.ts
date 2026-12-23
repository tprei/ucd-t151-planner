import { describe, expect, test } from "bun:test";
import { DEFAULT_PREFERENCES, type Preferences } from "../../src/app/preferences.ts";
import { presentCapstone, presentManager, presentPicker, presentPlan } from "../../src/app/presenter.ts";
import type { Plan } from "../../src/domain/plan.ts";

const EMPTY: Plan = {
  pace: "two-year",
  y1a: [],
  y1s: [],
  y2a: [],
  y2s: [],
  y3a: [],
  y3s: [],
  capstone: "undecided",
};

const YEAR_ONE: Plan = {
  ...EMPTY,
  y1a: ["COMP30690", "COMP30940", "COMP47460"],
  y1s: ["COMP47650", "COMP47700", "MIS30010"],
};

const YEAR_ONE_GRADES: Preferences["grades"] = {
  COMP30690: "A-",
  COMP30940: "A-",
  COMP47460: "A-",
  COMP47650: "B+",
  COMP47700: "B+",
  MIS30010: "B+",
};

function preferences(changes: Partial<Preferences>): Preferences {
  return { ...DEFAULT_PREFERENCES, ...changes };
}

function autumnYears(codes: string[]): [string, string][] {
  const term = presentPlan({ ...EMPTY, y1a: codes }, DEFAULT_PREFERENCES).terms[0]!;
  return term.years.map((year) => [year.year, year.kind === "scored" ? year.verdict : year.kind]);
}

describe("year verdicts", () => {
  test("separates fitting years, extra days and missing data", () => {
    expect(autumnYears(["COMP30690", "COMP30940", "COMP40370"])).toEqual([
      ["2022/2023", "no-data"],
      ["2023/2024", "fits"],
      ["2024/2025", "fits"],
      ["2025/2026", "fits"],
      ["2026/2027", "too-many-days"],
    ]);
  });

  test("reports a clash ahead of the extra day it also needs", () => {
    expect(autumnYears(["ACM40290", "COMP30690", "COMP30940"])).toEqual([
      ["2022/2023", "no-data"],
      ["2023/2024", "clash"],
      ["2024/2025", "clash"],
      ["2025/2026", "clash"],
      ["2026/2027", "fits"],
    ]);
  });
});

describe("GPA", () => {
  test("weights three A- and three B+ to 3.7", () => {
    const view = presentCapstone(YEAR_ONE, preferences({ grades: YEAR_ONE_GRADES }));
    expect(view.dissertationEntry).toEqual({ value: 3.7, gradedCredits: 30, totalCredits: 30, target: 3.68 });
  });

  test("keeps Year 2 grades out of the dissertation entry figure", () => {
    const view = presentCapstone(
      { ...YEAR_ONE, y2a: ["COMP41390"] },
      preferences({ grades: { ...YEAR_ONE_GRADES, COMP41390: "D-" } }),
    );
    expect(view.dissertationEntry.value).toBe(3.7);
    expect(view.award).toMatchObject({ value: 3.46, gradedCredits: 35, totalCredits: 35 });
  });

  test("counts a graded capstone and never the pass-fail one", () => {
    const grades: Preferences["grades"] = { ...YEAR_ONE_GRADES, COMP47200: "D-", COMP47220: "D-" };
    expect(presentCapstone({ ...YEAR_ONE, capstone: "dissertation" }, preferences({ grades })).award).toMatchObject({
      value: 2.85,
      gradedCredits: 60,
      totalCredits: 60,
    });
    expect(presentCapstone({ ...YEAR_ONE, capstone: "internship" }, preferences({ grades })).award).toMatchObject({
      value: 3.7,
      gradedCredits: 30,
      totalCredits: 30,
    });
  });
});

describe("presentManager", () => {
  test("gives the range of days and work hours over the years with data", () => {
    const view = presentManager({ ...EMPTY, y1a: ["COMP30690", "COMP30940", "COMP40370"] }, DEFAULT_PREFERENCES);
    expect(view.terms[0]).toMatchObject({
      campusDays: { min: 2, max: 4 },
      workHours: { min: 8.25, max: 9.125 },
      basedOnYears: 4,
    });
    expect(view.creditsPerTrimester).toEqual({ min: 15, max: 15 });
  });

  test("gives the lightest and heaviest term with modules", () => {
    const view = presentManager({ ...YEAR_ONE, y2a: ["COMP41390"] }, DEFAULT_PREFERENCES);
    expect(view.creditsPerTrimester).toEqual({ min: 5, max: 15 });
    expect(presentManager(EMPTY, DEFAULT_PREFERENCES).creditsPerTrimester).toBeNull();
  });

  test("does not count empty terms as checked years without campus days", () => {
    const view = presentManager(
      { ...EMPTY, pace: "three-year", y1a: ["COMP30690", "COMP30940"] },
      DEFAULT_PREFERENCES,
    );
    expect(view.terms.slice(1).map((term) => [term.basedOnYears, term.campusDays])).toEqual([
      [0, null],
      [0, null],
      [0, null],
      [0, null],
      [0, null],
    ]);
    expect(view.usualDays.find((day) => day.day === 4)?.share).toBe(1);
  });

  test("shows the days needed in only some weeks and the busiest week", () => {
    const [term] = presentManager(YEAR_ONE, DEFAULT_PREFERENCES).terms;
    expect(term?.occasionalDays).toEqual([{ day: 5, weeks: 2 }]);
    expect(term?.busiestWeekHours).toBeCloseTo(53 / 6, 6);
  });

  test("says in how many scored years a meeting was hit", () => {
    const meeting = { id: "w", label: "Kettle", day: 3, start: "15:00", end: "18:00", flexibility: "fixed" } as const;
    const view = presentManager({ ...EMPTY, y1a: ["STAT40700"] }, preferences({ meetings: [meeting] }));
    expect(view.meetingAsks).toEqual([
      {
        label: "Kettle",
        day: 3,
        start: "15:00",
        end: "18:00",
        flexibility: "fixed",
        terms: [{ label: "Sep – Dec 2027", yearsHit: 5, yearsScored: 5 }],
      },
    ]);
  });

  test("has no range when no year can be scored", () => {
    const view = presentManager({ ...EMPTY, y1a: ["MEEN40820", "COMP41990"] }, DEFAULT_PREFERENCES);
    expect(view.terms[0]).toMatchObject({ campusDays: null, workHours: null, basedOnYears: 0 });
  });

  test("lists codes missing from the catalogue and scores no year for them", () => {
    const term = presentPlan({ ...EMPTY, y1a: ["COMP99999"] }, DEFAULT_PREFERENCES).terms[0];
    expect(term).toMatchObject({ unknownCodes: ["COMP99999"], modules: [], scored: 0 });
  });
});

describe("presentPicker", () => {
  test("adds only modules that leave the term within the rules", () => {
    const codes = presentPicker(
      { ...EMPTY, y1a: ["COMP30940", "COMP47460"] },
      DEFAULT_PREFERENCES,
      "y1a",
      null,
    ).candidates.map((candidate) => candidate.code);
    expect(codes).toContain("COMP41390");
    expect(codes).not.toContain("COMP30940");
    expect(codes).not.toContain("COMP41960");
    expect(codes).not.toContain("COMP47750");
  });
});
