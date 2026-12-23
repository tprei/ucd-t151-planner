import { selectOfferings, type Meeting } from "./backtest.ts";
import { ACADEMIC_YEARS, catalogue, findModule, type Module, type Trimester } from "./catalogue.ts";
import { PLAN_SLOTS, SLOT_TRIMESTER, type Plan, type PlanSlot } from "./plan.ts";
import { areIncompatible, checkPlan, severityOf, totalCredits } from "./rules.ts";

export type ClassStyle = "campus-first" | "fewest-days";

export type SearchOptions = {
  maxDays: 2 | 3;
  credits: number;
  exclude: string[];
  quantitativeOnly: boolean;
  allowOnline: boolean;
  meetings: Meeting[];
  classStyle: ClassStyle;
};

export type AdditionOptions = Omit<SearchOptions, "credits">;

export type RankedSet = {
  modules: string[];
  held: number;
  scored: number;
  deliveryRank: number;
  averageDays: number | null;
  fixedMeetingWeeks: number | null;
  robust: boolean;
};

export type Replacement = RankedSet & { replacement: string };

const ROBUST_SCORED_YEARS = 3;
const DELIVERY_ORDER = ["On Campus", "Blended", "Online"];

function deliveryRank(modules: Module[]): number {
  let weighted = 0;
  for (const module of modules) {
    const position = DELIVERY_ORDER.indexOf(module.delivery);
    weighted += (position === -1 ? DELIVERY_ORDER.length : position) * module.credits;
  }
  return weighted / totalCredits(modules);
}

function rankSet(
  set: Module[],
  compared: Module[],
  trimester: Trimester,
  { maxDays, meetings, classStyle }: AdditionOptions,
): RankedSet {
  let held = 0;
  let scored = 0;
  let totalDays = 0;
  let totalFixedWeeks = 0;
  for (const year of ACADEMIC_YEARS) {
    const selection = selectOfferings(set, trimester, year, meetings);
    if (selection.kind === "no-data") continue;
    scored++;
    totalDays += selection.days.length;
    totalFixedWeeks += selection.fixedMeetingWeeks;
    if (selection.clashWeeks === 0 && selection.days.length <= maxDays) held++;
  }
  return {
    modules: set.map((module) => module.code),
    held,
    scored,
    deliveryRank: classStyle === "campus-first" ? deliveryRank(compared) : 0,
    averageDays: scored === 0 ? null : totalDays / scored,
    fixedMeetingWeeks: scored === 0 ? null : totalFixedWeeks / scored,
    robust: scored >= ROBUST_SCORED_YEARS && held === scored,
  };
}

function compareRanked(a: RankedSet, b: RankedSet): number {
  return (
    b.held / (b.scored || 1) - a.held / (a.scored || 1) ||
    b.scored - a.scored ||
    a.deliveryRank - b.deliveryRank ||
    (a.fixedMeetingWeeks ?? 0) - (b.fixedMeetingWeeks ?? 0) ||
    (a.averageDays ?? 0) - (b.averageDays ?? 0) ||
    a.modules.join().localeCompare(b.modules.join())
  );
}

function eligibleModules(trimester: Trimester, opts: AdditionOptions): Module[] {
  const excluded = new Set(opts.exclude);
  return catalogue.modules.filter(
    (module) =>
      module.trimesters.includes(trimester) &&
      !excluded.has(module.code) &&
      (!opts.quantitativeOnly || module.quantitative) &&
      (opts.allowOnline || module.delivery !== "Online"),
  );
}

function canShareTrimester(a: Module, b: Module): boolean {
  return !areIncompatible(a, b) && !a.requires.includes(b.code) && !b.requires.includes(a.code);
}

export function rankSets(trimester: Trimester, opts: SearchOptions): RankedSet[] {
  const modules = eligibleModules(trimester, opts);
  const ranked: RankedSet[] = [];
  const set: Module[] = [];

  const extend = (from: number, remaining: number): void => {
    if (remaining === 0) {
      ranked.push(rankSet(set, set, trimester, opts));
      return;
    }
    for (let index = from; index < modules.length; index++) {
      const module = modules[index]!;
      if (module.credits > remaining || !set.every((other) => canShareTrimester(other, module))) continue;
      set.push(module);
      extend(index + 1, remaining - module.credits);
      set.pop();
    }
  };
  if (opts.credits > 0) extend(0, opts.credits);

  return ranked.sort(compareRanked);
}

function modulesIn(plan: Plan, slot: PlanSlot): Module[] {
  return plan[slot].flatMap((code) => findModule(code) ?? []);
}

function plannedCodes(plan: Plan): Set<string> {
  return new Set(PLAN_SLOTS.flatMap((slot) => plan[slot]));
}

function breaksRules(plan: Plan, codes: string[]): boolean {
  return checkPlan(plan).some(
    (violation) =>
      violation.rule !== "taught-credits" &&
      severityOf(violation.rule) === "error" &&
      violation.modules.some((code) => codes.includes(code)),
  );
}

export function rankReplacements(plan: Plan, slot: PlanSlot, module: string, opts: SearchOptions): Replacement[] {
  const trimester = SLOT_TRIMESTER[slot];
  const planned = plannedCodes(plan);
  const set = modulesIn(plan, slot);
  const position = set.findIndex((other) => other.code === module);
  if (position === -1) throw new Error(`${module} is not in ${slot}`);
  const remainingCredits = totalCredits(set) - set[position]!.credits;

  const replacements: Replacement[] = [];
  for (const candidate of eligibleModules(trimester, opts)) {
    if (planned.has(candidate.code) || remainingCredits + candidate.credits !== opts.credits) continue;
    const next = { ...plan, [slot]: plan[slot].with(plan[slot].indexOf(module), candidate.code) };
    if (breaksRules(next, [candidate.code, module])) continue;
    replacements.push({ ...rankSet(set.with(position, candidate), [candidate], trimester, opts), replacement: candidate.code });
  }

  return replacements.sort(compareRanked);
}

export function rankAdditions(plan: Plan, slot: PlanSlot, opts: AdditionOptions): Replacement[] {
  const trimester = SLOT_TRIMESTER[slot];
  const planned = plannedCodes(plan);
  const set = modulesIn(plan, slot);

  const additions: Replacement[] = [];
  for (const candidate of eligibleModules(trimester, opts)) {
    if (planned.has(candidate.code)) continue;
    if (breaksRules({ ...plan, [slot]: [...plan[slot], candidate.code] }, [candidate.code])) continue;
    additions.push({ ...rankSet([...set, candidate], [candidate], trimester, opts), replacement: candidate.code });
  }

  return additions.sort(compareRanked);
}
