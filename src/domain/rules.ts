import { TERM_CALENDAR } from "./calendar.ts";
import { findModule, type Module, type Trimester } from "./catalogue.ts";
import { PLAN_SLOTS, SLOT_TRIMESTER, type Plan, type PlanSlot } from "./plan.ts";

export type RuleId =
  | "unknown-module"
  | "taught-credits"
  | "trimester-credits"
  | "low-level-credits"
  | "non-comp-credits"
  | "not-offered"
  | "requires"
  | "incompatible"
  | "duplicate"
  | "exam-clash"
  | "ml-background"
  | "outside-prerequisite";

export type Violation = { rule: RuleId; slot: PlanSlot | null; modules: string[]; detail: string };

export const TAUGHT_CREDITS = 60;
const MAX_TRIMESTER_CREDITS = 40;
export const MAX_LOW_LEVEL_CREDITS = 20;
export const MAX_NON_COMP_CREDITS = 15;
const ML_MODULE = "COMP47590";
const ML_BACKGROUND = ["COMP47460", "COMP47750", "COMP47990"];

const TERM_NAME: Readonly<Record<Trimester, string>> = {
  Autumn: "the autumn term (September to December)",
  Spring: "the spring term (January to May)",
};

const DATE_FORMAT = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function severityOf(rule: RuleId): "error" | "warning" {
  return rule === "exam-clash" || rule === "ml-background" || rule === "outside-prerequisite" ? "warning" : "error";
}

export function areIncompatible(a: Module, b: Module): boolean {
  return a.incompatible.includes(b.code) || b.incompatible.includes(a.code);
}

export function totalCredits(modules: Module[]): number {
  return modules.reduce((sum, module) => sum + module.credits, 0);
}

export function isLowLevel(module: Module): boolean {
  return module.level <= 3;
}

export function isNonComp(module: Module): boolean {
  return !module.code.startsWith("COMP");
}

function codesOf(modules: Module[]): string[] {
  return modules.map((module) => module.code);
}

function nameOf(code: string): string {
  const module = findModule(code);
  return module ? `${code} (${module.title})` : code;
}

export function checkPlan(plan: Plan): Violation[] {
  const violations: Violation[] = [];
  const report = (rule: RuleId, slot: PlanSlot | null, modules: string[], detail: string): void => {
    violations.push({ rule, slot, modules, detail });
  };

  const slots = PLAN_SLOTS.map((slot) => {
    const modules: Module[] = [];
    for (const code of plan[slot]) {
      const module = findModule(code);
      if (module) modules.push(module);
      else report("unknown-module", slot, [code], `${code} is not in the module list, so it cannot be checked or counted.`);
    }
    return { slot, trimester: SLOT_TRIMESTER[slot], modules };
  });
  const taken = slots.flatMap((entry) => entry.modules);

  const credits = totalCredits(taken);
  if (credits !== TAUGHT_CREDITS) {
    report(
      "taught-credits",
      null,
      [],
      `The plan has ${credits} credits of taught modules. The degree needs exactly ${TAUGHT_CREDITS}, not counting the final project.`,
    );
  }

  const lowLevel = taken.filter(isLowLevel);
  if (totalCredits(lowLevel) > MAX_LOW_LEVEL_CREDITS) {
    report(
      "low-level-credits",
      null,
      codesOf(lowLevel),
      `${totalCredits(lowLevel)} credits come from undergraduate modules (level 3 or below). At most ${MAX_LOW_LEVEL_CREDITS} are allowed.`,
    );
  }

  const nonComp = taken.filter(isNonComp);
  if (totalCredits(nonComp) > MAX_NON_COMP_CREDITS) {
    report(
      "non-comp-credits",
      null,
      codesOf(nonComp),
      `${totalCredits(nonComp)} credits come from modules outside Computer Science (codes not starting with COMP). At most ${MAX_NON_COMP_CREDITS} are allowed.`,
    );
  }

  const earlier = new Set<string>();
  for (const { slot, trimester, modules } of slots) {
    const load = totalCredits(modules);
    if (load > MAX_TRIMESTER_CREDITS) {
      report(
        "trimester-credits",
        slot,
        codesOf(modules),
        `${load} credits in ${TERM_CALENDAR[slot].label}. At most ${MAX_TRIMESTER_CREDITS} are allowed in one term.`,
      );
    }

    for (const module of modules) {
      if (!module.trimesters.includes(trimester)) {
        report("not-offered", slot, [module.code], `${nameOf(module.code)} is not taught in ${TERM_NAME[trimester]}.`);
      }
      for (const required of module.requires) {
        if (!earlier.has(required)) {
          report(
            "requires",
            slot,
            [module.code, required],
            `${nameOf(module.code)} can only be taken after ${nameOf(required)}, in an earlier term.`,
          );
        }
      }
      if (module.outsidePrerequisites.length > 0) {
        const missing = module.outsidePrerequisites.map(({ code, title }) => `${code} (${title})`).join(", ");
        report(
          "outside-prerequisite",
          slot,
          [module.code],
          `${nameOf(module.code)} expects undergraduate study you will not have: ${missing}. Ask the module coordinator before choosing it.`,
        );
      }
      if (module.code === ML_MODULE && !ML_BACKGROUND.some((code) => earlier.has(code))) {
        report(
          "ml-background",
          slot,
          [module.code],
          `${nameOf(module.code)} expects earlier machine learning study: take one of ${ML_BACKGROUND.map(nameOf).join(", ")} first.`,
        );
      }
    }

    if (trimester === "Autumn") {
      modules.forEach((first, index) => {
        for (const second of modules.slice(index + 1)) {
          const a = first.exam2026;
          const b = second.exam2026;
          if (first !== second && a && b && a.date === b.date && a.start === b.start) {
            report(
              "exam-clash",
              slot,
              [first.code, second.code],
              `${nameOf(first.code)} and ${nameOf(second.code)} had their exams at the same time in 2026 (${DATE_FORMAT.format(new Date(a.date))} at ${a.start}). This may happen again.`,
            );
          }
        }
      });
    }

    for (const module of modules) earlier.add(module.code);
  }

  const distinct = Array.from(new Set(taken));
  distinct.forEach((first, index) => {
    if (taken.indexOf(first) !== taken.lastIndexOf(first)) {
      report("duplicate", null, [first.code], `${nameOf(first.code)} is in the plan more than once.`);
    }
    for (const second of distinct.slice(index + 1)) {
      if (areIncompatible(first, second)) {
        report(
          "incompatible",
          null,
          [first.code, second.code],
          `${nameOf(first.code)} and ${nameOf(second.code)} overlap too much: only one of them can count.`,
        );
      }
    }
  });

  return violations;
}
