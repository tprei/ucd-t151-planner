import { describe, expect, test } from "bun:test";
import type { Plan } from "../../src/domain/plan.ts";
import { checkPlan, severityOf, type RuleId } from "../../src/domain/rules.ts";

function found(rule: RuleId, slots: Partial<Plan>): string[][] {
  const plan: Plan = {
    pace: "three-year",
    y1a: [],
    y1s: [],
    y2a: [],
    y2s: [],
    y3a: [],
    y3s: [],
    capstone: "undecided",
    ...slots,
  };
  return checkPlan(plan)
    .filter((violation) => violation.rule === rule)
    .map((violation) => violation.modules);
}

describe("checkPlan", () => {
  test("requires exactly 60 taught credits", () => {
    const sixty: Partial<Plan> = {
      y1a: ["COMP41390", "COMP47460", "STAT40700"],
      y1s: ["COMP47650", "COMP47700", "STAT40150"],
      y2a: ["COMP41400", "COMP41670", "COMP47790"],
      y2s: ["COMP40660", "COMP47480", "COMP47980"],
    };
    expect(found("taught-credits", sixty)).toEqual([]);
    expect(found("taught-credits", { ...sixty, y2s: ["COMP40660", "COMP47480"] })).toEqual([[]]);
  });

  test("allows 40 credits in a trimester but not 45", () => {
    const forty = [
      "COMP41390",
      "COMP41400",
      "COMP41670",
      "COMP41720",
      "COMP41740",
      "COMP41760",
      "COMP47790",
      "COMP47930",
    ];
    expect(found("trimester-credits", { y1a: forty })).toEqual([]);
    expect(found("trimester-credits", { y1a: [...forty, "COMP41770"] })).toHaveLength(1);
  });

  test("allows exactly 20 credits at level 3 or below", () => {
    const twenty = ["COMP30040", "COMP30250", "COMP30390", "COMP30690"];
    expect(found("low-level-credits", { y1a: twenty })).toEqual([]);
    expect(found("low-level-credits", { y1a: twenty, y2a: ["COMP30940"] })).toEqual([[...twenty, "COMP30940"]]);
  });

  test("allows exactly 15 credits without a COMP code", () => {
    const fifteen = ["ACM40290", "STAT40700", "STAT40400"];
    expect(found("non-comp-credits", { y1a: fifteen })).toEqual([]);
    expect(found("non-comp-credits", { y1a: fifteen, y2a: ["EEEN40060"] })).toEqual([[...fifteen, "EEEN40060"]]);
  });

  test("rejects a module outside its trimester", () => {
    expect(found("not-offered", { y1a: ["COMP47650"] })).toEqual([["COMP47650"]]);
    expect(found("not-offered", { y1s: ["COMP47650"] })).toEqual([]);
  });

  test("needs prerequisites in an earlier trimester", () => {
    expect(found("requires", { y1a: ["COMP30940"], y1s: ["COMP41960"] })).toEqual([]);
    expect(found("requires", { y1s: ["COMP30940", "COMP41960"] })).toEqual([["COMP41960", "COMP30940"]]);
    expect(found("requires", { y1s: ["COMP41960"], y2a: ["COMP30940"] })).toEqual([["COMP41960", "COMP30940"]]);
  });

  test("rejects incompatible modules in either order", () => {
    expect(found("incompatible", { y1a: ["COMP47460"], y1s: ["COMP47990"] })).toEqual([["COMP47460", "COMP47990"]]);
    expect(found("incompatible", { y1s: ["COMP47990"], y2a: ["COMP47460"] })).toEqual([["COMP47990", "COMP47460"]]);
  });

  test("reports a repeated module once", () => {
    expect(found("duplicate", { y1a: ["COMP47470"], y1s: ["COMP47470"] })).toEqual([["COMP47470"]]);
  });

  test("warns about a shared exam slot within one autumn trimester", () => {
    expect(found("exam-clash", { y1a: ["ACM40290", "COMP30690"] })).toEqual([["ACM40290", "COMP30690"]]);
    expect(found("exam-clash", { y1a: ["ACM40290"], y2a: ["COMP30690"] })).toEqual([]);
    expect(severityOf("exam-clash")).toBe("warning");
  });

  test("warns when COMP47590 has no earlier machine learning module", () => {
    expect(found("ml-background", { y1s: ["COMP47590"] })).toEqual([["COMP47590"]]);
    expect(found("ml-background", { y1a: ["COMP47460"], y1s: ["COMP47590"] })).toEqual([]);
    expect(severityOf("ml-background")).toBe("warning");
  });

  test("reports a code missing from the catalogue", () => {
    expect(found("unknown-module", { y1a: ["COMP99999"] })).toEqual([["COMP99999"]]);
  });
});
