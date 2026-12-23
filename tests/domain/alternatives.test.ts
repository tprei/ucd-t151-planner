import { describe, expect, test } from "bun:test";
import { rankReplacements, rankSets, type SearchOptions } from "../../src/domain/alternatives.ts";
import type { Plan } from "../../src/domain/plan.ts";

const OPTIONS: SearchOptions = {
  maxDays: 3,
  credits: 15,
  exclude: [],
  quantitativeOnly: false,
  allowOnline: true,
  meetings: [],
  classStyle: "fewest-days",
};

describe("rankSets", () => {
  test("scores a set across every timetable year", () => {
    const ranked = rankSets("Autumn", OPTIONS).find(
      (set) => set.modules.join(" ") === "COMP30690 COMP30940 COMP40370",
    );
    expect(ranked).toMatchObject({ held: 3, scored: 4, averageDays: 2.5, robust: false });
  });
});

describe("rankReplacements", () => {
  const plan: Plan = {
    pace: "two-year",
    y1a: ["COMP30940", "COMP41390", "STAT40700"],
    y1s: ["COMP41960", "COMP47990", "COMP47700"],
    y2a: [],
    y2s: [],
    y3a: [],
    y3s: [],
    capstone: "undecided",
  };

  test("offers nothing that is already planned or breaks a rule", () => {
    const codes = rankReplacements(plan, "y1a", "COMP41390", OPTIONS).map((item) => item.replacement);
    expect(codes).toContain("COMP41400");
    expect(codes).not.toContain("STAT40700");
    expect(codes).not.toContain("COMP47460");
  });

  test("offers nothing when the removed module is a prerequisite", () => {
    expect(rankReplacements(plan, "y1a", "COMP30940", OPTIONS)).toEqual([]);
  });
});
