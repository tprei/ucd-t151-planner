import { describe, expect, test } from "bun:test";
import { decodePlan, encodePlan, type Plan } from "../../src/domain/plan.ts";

const TWO_YEAR: Plan = {
  pace: "two-year",
  y1a: ["COMP41390", "COMP47460", "STAT40700"],
  y1s: ["COMP47650"],
  y2a: [],
  y2s: ["STAT30270", "COMP41960"],
  y3a: [],
  y3s: [],
  capstone: "team-project",
};

const THREE_YEAR: Plan = { ...TWO_YEAR, pace: "three-year", y3a: ["COMP47460"], y3s: ["COMP41960"] };

const EMPTY = "y1a=&y1s=&y2a=&y2s=&y3a=&y3s=";

describe("plan links", () => {
  test.each([TWO_YEAR, THREE_YEAR])("round trips a $pace plan through the URL fragment", (plan) => {
    expect(decodePlan(`#${encodePlan(plan)}`)).toEqual(plan);
  });

  test.each(["y3a=COMP47460&y3s=", "y3a=&y3s=COMP41960"])("rejects %s on a two-year plan", (third) => {
    expect(() => decodePlan(`pace=two-year&y1a=&y1s=&y2a=&y2s=&${third}&capstone=undecided`)).toThrow();
  });

  test.each([
    ["empty fragment", ""],
    ["missing pace", `${EMPTY}&capstone=undecided`],
    ["unknown pace", `pace=one-year&${EMPTY}&capstone=undecided`],
    ["missing slot", "pace=two-year&y1a=&y1s=&y2a=&y2s=&y3a=&capstone=undecided"],
    ["unknown field", `pace=two-year&${EMPTY}&capstone=undecided&y4a=`],
    ["repeated slot", `pace=two-year&y1a=&${EMPTY}&capstone=undecided`],
    ["unknown capstone", `pace=two-year&${EMPTY}&capstone=thesis`],
    ["bad module code", "pace=two-year&y1a=<script>&y1s=&y2a=&y2s=&y3a=&y3s=&capstone=undecided"],
    ["trailing separator", "pace=two-year&y1a=COMP47460.&y1s=&y2a=&y2s=&y3a=&y3s=&capstone=undecided"],
  ])("rejects %s", (_name, fragment) => {
    expect(() => decodePlan(fragment)).toThrow();
  });
});
