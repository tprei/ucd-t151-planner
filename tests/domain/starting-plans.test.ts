import { describe, expect, test } from "bun:test";
import { backtestSet } from "../../src/domain/backtest.ts";
import { ACADEMIC_YEARS, requireModule } from "../../src/domain/catalogue.ts";
import { slotsFor, SLOT_TRIMESTER } from "../../src/domain/plan.ts";
import { checkPlan, severityOf } from "../../src/domain/rules.ts";
import { startingPlan } from "../../src/domain/starting-plans.ts";

describe.each([
  ["two-year", "campus-first"],
  ["three-year", "campus-first"],
  ["three-year", "fewest-days"],
] as const)("%s %s starting plan", (pace, classStyle) => {
  const plan = startingPlan(pace, classStyle);

  test("breaks no rule", () => {
    expect(checkPlan(plan).filter((violation) => severityOf(violation.rule) === "error")).toEqual([]);
  });

  test("has no clash and at most 3 days in every year with data", () => {
    const broken: string[] = [];
    let scored = 0;
    for (const slot of slotsFor(pace)) {
      for (const year of ACADEMIC_YEARS) {
        const set = plan[slot].map(requireModule);
        const result = backtestSet(set, SLOT_TRIMESTER[slot], year, { start: "09:00", end: "17:30" }, []);
        if (result.kind === "no-data") continue;
        scored++;
        if (result.clashes.length > 0 || result.days.length > 3) {
          broken.push(`${slot} ${year} days ${result.days.join()} ${JSON.stringify(result.clashes)}`);
        }
      }
    }
    expect(broken).toEqual([]);
    expect(scored).toBeGreaterThan(0);
  });
});
