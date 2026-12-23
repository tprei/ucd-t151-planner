import { describe, expect, test } from "bun:test";
import { DEFAULT_PREFERENCES, type Preferences } from "../../src/app/preferences.ts";
import { presentManager, presentPicker, presentPlan } from "../../src/app/presenter.ts";
import { backtestSet, type Meeting } from "../../src/domain/backtest.ts";
import { requireModule } from "../../src/domain/catalogue.ts";
import type { Plan } from "../../src/domain/plan.ts";
import { startingPlan } from "../../src/domain/starting-plans.ts";

const DAILY: Meeting[] = ([1, 2, 5] as const).map((day) => ({
  id: `d${day}`,
  label: `Kettle check ${day}`,
  day,
  start: "14:00",
  end: "14:20",
  flexibility: "fixed",
}));

const WITH_DAILY: Preferences = { ...DEFAULT_PREFERENCES, meetings: DAILY };

const PLAN = startingPlan("three-year", "fewest-days");

const scoredYears = (plan: Plan) =>
  presentPlan(plan, WITH_DAILY).terms.map((term) => ({
    term: term.id,
    years: term.years.filter((year) => year.kind === "scored"),
  }));

const hitWeeks = (plan: Plan) =>
  scoredYears(plan).flatMap(({ term, years }) =>
    years.flatMap((year) => {
      const weeks = year.meetingHits.reduce((sum, hit) => sum + hit.weeks, 0);
      return weeks === 0 ? [] : [[term, year.year, weeks] as const];
    }),
  );

describe("fewest-days three-year starting plan with daily fixed meetings", () => {
  test("loses 85 fixed-meeting weeks", () => {
    const hits = hitWeeks(PLAN);
    expect(hits).toEqual([
      ["y1a", "2022/2023", 12],
      ["y1a", "2024/2025", 2],
      ["y1a", "2025/2026", 2],
      ["y1a", "2026/2027", 2],
      ["y2a", "2023/2024", 12],
      ["y2a", "2024/2025", 12],
      ["y2a", "2026/2027", 11],
      ["y2s", "2026/2027", 12],
      ["y3s", "2026/2027", 20],
    ]);
    expect(hits.reduce((sum, [, , weeks]) => sum + weeks, 0)).toBe(85);
  });

  test("needs 56 campus days over 27 scored term-years, never more than 3", () => {
    const terms = scoredYears(PLAN);
    const days = terms.flatMap(({ years }) => years.map((year) => year.days.length));
    expect(terms.map(({ years }) => years.length)).toEqual([5, 4, 4, 4, 5, 5]);
    expect(Math.max(...days)).toBe(3);
    expect(days.reduce((sum, count) => sum + count, 0)).toBe(56);
    expect(days.length).toBe(27);
  });
});

describe("campus-first three-year starting plan with daily fixed meetings", () => {
  const plan = startingPlan("three-year", "campus-first");
  const terms = scoredYears(plan);

  test("loses 90 fixed-meeting weeks", () => {
    const hits = hitWeeks(plan);
    expect(hits).toEqual([
      ["y1a", "2023/2024", 12],
      ["y1a", "2024/2025", 12],
      ["y1a", "2026/2027", 11],
      ["y2a", "2022/2023", 12],
      ["y2s", "2026/2027", 12],
      ["y3a", "2022/2023", 11],
      ["y3s", "2026/2027", 20],
    ]);
    expect(hits.reduce((sum, [, , weeks]) => sum + weeks, 0)).toBe(90);
  });

  test("needs 69 campus days over 26 scored term-years, never more than 3, without clashes", () => {
    const years = terms.flatMap((term) => term.years);
    expect(terms.map((term) => term.years.length)).toEqual([4, 4, 5, 3, 5, 5]);
    expect(years.length).toBe(26);
    expect(years.reduce((sum, year) => sum + year.days.length, 0)).toBe(69);
    expect(Math.max(...years.map((year) => year.days.length))).toBe(3);
    expect(years.flatMap((year) => year.clashes)).toEqual([]);
  });
});

describe("class style", () => {
  const picks = (classStyle: Preferences["classStyle"]) =>
    presentPicker({ ...PLAN, y1a: ["COMP30690"] }, { ...DEFAULT_PREFERENCES, classStyle }, "y1a", null).candidates;

  test("campus-first puts on-campus modules ahead of equally robust blended ones", () => {
    const firstFive = picks("campus-first").filter((item) => item.held === 5 && item.scored === 5);
    const order = firstFive.map((item) => item.delivery);
    expect(order.lastIndexOf("On Campus")).toBeLessThan(order.indexOf("Blended"));
    expect(order).toContain("On Campus");
    expect(order).toContain("Blended");
  });

  test("warns about undergraduate study a T151 student will not have", () => {
    const view = presentPlan({ ...PLAN, y1s: ["COMP47480"] }, DEFAULT_PREFERENCES);
    expect(view.terms[1]!.violations).toContainEqual(
      expect.objectContaining({ severity: "warning", modules: ["COMP47480"] }),
    );
  });
});

describe("meeting hits", () => {
  test("counts 11 Monday weeks for COMP41390 and COMP41400 in Autumn 2022/2023", () => {
    const set = ["COMP41390", "COMP41400"].map(requireModule);
    const result = backtestSet(set, "Autumn", "2022/2023", { start: "09:00", end: "17:30" }, DAILY);
    if (result.kind !== "scored") throw new Error("Expected a score");
    expect(result.meetingHits.map((hit) => [hit.meeting.day, hit.weeks])).toEqual([[1, 11]]);
  });

  test("ranks a candidate and asks the manager only about fixed and movable meetings", () => {
    const plan: Plan = { ...PLAN, y1a: ["COMP41390"] };
    const meeting = (flexibility: Meeting["flexibility"]): Meeting => ({
      id: flexibility,
      label: `Kettle ${flexibility}`,
      day: 1,
      start: "14:00",
      end: "14:20",
      flexibility,
    });
    const preferences: Preferences = {
      ...DEFAULT_PREFERENCES,
      meetings: [meeting("fixed"), meeting("movable"), meeting("optional")],
    };
    const candidate = presentPicker(plan, preferences, "y1a", null).candidates.find((item) => item.code === "COMP41400");
    expect(candidate?.fixedMeetingWeeks).toBeGreaterThan(0);
    const asks = presentManager({ ...plan, y1a: ["COMP41390", "COMP41400"] }, preferences).meetingAsks;
    expect(asks.map((ask) => [ask.label, ask.end, ask.terms.map((term) => term.label)])).toEqual([
      ["Kettle fixed", "14:20", expect.arrayContaining(["Sep – Dec 2027"])],
      ["Kettle movable", "14:20", expect.arrayContaining(["Sep – Dec 2027"])],
    ]);
  });
});
