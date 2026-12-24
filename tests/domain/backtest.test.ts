import { describe, expect, test } from "bun:test";
import { backtestSet } from "../../src/domain/backtest.ts";
import { requireModule, type AcademicYear, type Session, type Trimester } from "../../src/domain/catalogue.ts";

const WORK = { start: "09:00", end: "17:00" };
const YEARS: AcademicYear[] = ["2022/2023", "2023/2024", "2024/2025", "2025/2026", "2026/2027"];

type Cell = { days: Session["day"][]; clash: boolean } | null;

const free = (...days: Session["day"][]): Cell => ({ days, clash: false });
const clash = (...days: Session["day"][]): Cell => ({ days, clash: true });

const TABLE: [string, Trimester, Cell[]][] = [
  [
    "COMP41390 COMP47460 STAT40700",
    "Autumn",
    [free(1, 2, 3, 4), free(1, 2, 3, 4), free(1, 2, 3, 4), free(1, 2, 3, 4), clash(1, 2, 3, 4)],
  ],
  ["COMP30690 COMP30940 COMP40370", "Autumn", [null, free(2, 4), free(2, 4), free(2, 4), free(1, 2, 3, 4)]],
  [
    "COMP47650 COMP47700 STAT40150",
    "Spring",
    [clash(1, 3), clash(1, 3, 4), clash(1, 3, 4), clash(1, 3, 4), free(1, 2, 3, 5)],
  ],
  [
    "COMP40010 COMP41960 STAT30270",
    "Spring",
    [null, free(1, 2, 3, 5), free(2, 3, 5), clash(2, 3, 5), clash(2, 3, 4, 5)],
  ],
];

const run = (codes: string, trimester: Trimester, year: AcademicYear, work = WORK) =>
  backtestSet(codes.split(" ").map(requireModule), trimester, year, work, []);

describe("verification table", () => {
  for (const [codes, trimester, row] of TABLE) {
    row.forEach((cell, index) => {
      const year = YEARS[index]!;
      test(`${codes} ${year}`, () => {
        const result = run(codes, trimester, year);
        if (cell === null) {
          expect(result.kind).toBe("no-data");
          return;
        }
        if (result.kind !== "scored") throw new Error(`Expected a score for ${year}`);
        expect(result.days).toEqual(cell.days);
        expect(result.clashes.length > 0).toBe(cell.clash);
      });
    });
  }
});

describe("ACM40290 COMP30690 COMP30940", () => {
  const codes = "ACM40290 COMP30690 COMP30940";

  test.each(["2023/2024", "2024/2025", "2025/2026"] as const)("clashes in %s", (year) => {
    const result = run(codes, "Autumn", year);
    if (result.kind !== "scored") throw new Error(`Expected a score for ${year}`);
    expect(result.clashes.length).toBeGreaterThan(0);
  });

  test("is clash-free on 3 days in 2026/2027", () => {
    const result = run(codes, "Autumn", "2026/2027");
    expect(result).toMatchObject({ kind: "scored", clashes: [], days: [1, 3, 4] });
  });
});

describe("offerings", () => {
  test("a lecture listed only in Offering 1 is attended whichever lab group is chosen", () => {
    expect(run("STAT40150", "Spring", "2026/2027")).toMatchObject({ kind: "scored", days: [1, 3] });
  });
});

describe("modules without sessions", () => {
  test("a module that is not online makes the year no-data", () => {
    expect(run("ACM40290 MEEN40820", "Autumn", "2025/2026")).toEqual({ kind: "no-data", missing: ["MEEN40820"] });
  });

  test("an online module contributes nothing", () => {
    for (const year of YEARS) {
      expect(run("STAT40800", "Autumn", year)).toEqual({
        kind: "scored",
        days: [],
        dayTimes: [],
        classes: [],
        occasionalDays: [],
        clashes: [],
        workHours: 0,
        busiestWeekHours: 0,
        meetingHits: [],
      });
    }
  });

  test("an online module with class times in other years is no-data", () => {
    expect(run("COMP41730", "Autumn", "2025/2026")).toEqual({ kind: "no-data", missing: ["COMP41730"] });
  });

  test("an empty set is no-data", () => {
    expect(backtestSet([], "Autumn", "2025/2026", WORK, [])).toEqual({ kind: "no-data", missing: [] });
  });
});

describe("classes split into several rows", () => {
  test.each([
    ["COMP41760 COMP47670", 4],
    ["COMP47670 COMP47780", 3],
  ])("%s clash in %i weeks of Autumn 2026/2027", (codes, weeks) => {
    const result = run(codes, "Autumn", "2026/2027");
    if (result.kind !== "scored") throw new Error("Expected a score");
    expect(result.clashes.map((clash) => clash.weeks.length)).toEqual([weeks]);
  });
});

describe("overlaps inside one module", () => {
  const meeting = { id: "w", label: "Kettle", day: 3, start: "15:00", end: "18:00", flexibility: "fixed" } as const;

  test.each(YEARS)("STAT40700 takes a Wednesday lab over one on top of its tutorial in %s", (year) => {
    const result = backtestSet([requireModule("STAT40700")], "Autumn", year, WORK, [meeting]);
    if (result.kind !== "scored") throw new Error("Expected a score");
    expect(result.meetingHits.map((hit) => hit.weeks)).toEqual([4]);
  });
});

describe("class times on campus days", () => {
  test("COMP30690 COMP30940 span the first start to the last end of each day in 2026/2027", () => {
    expect(run("COMP30690 COMP30940", "Autumn", "2026/2027")).toMatchObject({
      dayTimes: [
        { day: 1, start: "13:00", end: "17:50" },
        { day: 3, start: "16:00", end: "17:50" },
        { day: 4, start: "16:00", end: "17:50" },
      ],
    });
  });
});

describe("classes to attend", () => {
  test("COMP30940 COMP47460 list each class with its module and number of weeks in 2026/2027", () => {
    expect(run("COMP30940 COMP47460", "Autumn", "2026/2027")).toMatchObject({
      classes: [
        { module: "COMP30940", activity: "Lecture", day: 1, start: "16:00", end: "17:50", weeks: 11 },
        { module: "COMP30940", activity: "Tutorial", day: 4, start: "16:00", end: "17:50", weeks: 4 },
        { module: "COMP47460", activity: "Tutorial", day: 5, start: "13:00", end: "14:50", weeks: 2 },
      ],
    });
  });
});

describe("occasional days and the busiest week", () => {
  test.each(YEARS)("COMP47460 EEEN40680 needs Friday in 2 weeks of %s", (year) => {
    expect(run("COMP47460 EEEN40680", "Autumn", year)).toMatchObject({
      kind: "scored",
      occasionalDays: [{ day: 5, weeks: 2 }],
    });
  });

  test("COMP30690 COMP30940 COMP47460 peaks at 8.17 hours in one week of 2026/2027", () => {
    const result = run("COMP30690 COMP30940 COMP47460", "Autumn", "2026/2027", { start: "09:00", end: "17:30" });
    if (result.kind !== "scored") throw new Error("Expected a score");
    expect(result.busiestWeekHours).toBeCloseTo(8.17, 2);
  });
});

describe("work hours", () => {
  test("averages the hours inside the window over 12 teaching weeks", () => {
    const whole = run("ACM40290", "Autumn", "2022/2023");
    const clipped = run("ACM40290", "Autumn", "2022/2023", { start: "11:30", end: "17:00" });
    if (whole.kind !== "scored" || clipped.kind !== "scored") throw new Error("Expected scores");
    expect(whole.workHours).toBeCloseTo(1750 / 720, 6);
    expect(clipped.workHours).toBeCloseTo(1390 / 720, 6);
  });
});
