import { rankAdditions, rankReplacements, type AdditionOptions } from "../domain/alternatives.ts";
import { backtestSet, type WorkWindow, type YearResult } from "../domain/backtest.ts";
import { CAPSTONE_SUMMER, TERM_CALENDAR } from "../domain/calendar.ts";
import {
  ACADEMIC_YEARS,
  catalogue,
  findModule,
  requireModule,
  type AcademicYear,
  type Module,
  type Trimester,
} from "../domain/catalogue.ts";
import { slotsFor, SLOT_TRIMESTER, type Plan, type PlanSlot } from "../domain/plan.ts";
import {
  checkPlan,
  isLowLevel,
  isNonComp,
  MAX_LOW_LEVEL_CREDITS,
  MAX_NON_COMP_CREDITS,
  severityOf,
  TAUGHT_CREDITS,
  totalCredits,
  type Violation,
} from "../domain/rules.ts";
import type {
  CapstoneRoute,
  CapstoneRouteView,
  CapstoneView,
  DayNumber,
  GpaFigure,
  Grade,
  ManagerView,
  MeetingAskView,
  ModuleView,
  PickerView,
  PlanView,
  SessionView,
  TermId,
  TermView,
  ViolationView,
  YearView,
} from "../ui/view-models.ts";
import type { Preferences } from "./preferences.ts";

const CAMPUS_HOURS_WEEKS = 12;
const HOURS_PER_CREDIT = 25;
const WEEKS_PER_TRIMESTER = 15;
const GPA_TARGET = 3.68;
const CAPSTONE_CREDITS = 30;
const MEETING_ASK_WEEKS = 2;
const WEEKDAYS: readonly DayNumber[] = [1, 2, 3, 4, 5, 6];

const GRADE_POINTS: Readonly<Record<Grade, number>> = {
  "A+": 4.2,
  A: 4.0,
  "A-": 3.8,
  "B+": 3.6,
  B: 3.4,
  "B-": 3.2,
  "C+": 3.0,
  C: 2.8,
  "C-": 2.6,
  "D+": 2.4,
  D: 2.2,
  "D-": 2.0,
};

const CAPSTONE_ROUTES: Readonly<Record<Exclude<CapstoneRoute, "undecided">, CapstoneRouteView>> = {
  dissertation: {
    route: "dissertation",
    code: "COMP47200",
    title: "Dissertation",
    effortHours: 650,
    fixedTime: "Supervisor meetings",
    grading: "graded",
    requirement:
      "A Year 1 GPA (grade average) of 3.68 or above and a computer science academic who agrees to supervise. The programme directors can waive this with a letter of support from the supervisor.",
  },
  internship: {
    route: "internship",
    code: "COMP47220",
    title: "Internship",
    effortHours: 600,
    fixedTime: "None, remote allowed",
    grading: "pass-fail",
    requirement: "A placement you find yourself needs the module coordinator's approval.",
  },
  "team-project": {
    route: "team-project",
    code: "COMP47250",
    title: "Team project",
    effortHours: null,
    fixedTime: "Tuesdays 10:00–16:50 for 12 summer weeks",
    grading: "graded",
    requirement: "None stated",
  },
};

type GradeRow = CapstoneView["grades"][number];

function modulesIn(plan: Plan, slot: PlanSlot): Module[] {
  return plan[slot].flatMap((code) => findModule(code) ?? []);
}

function workWindow(preferences: Preferences): WorkWindow {
  return { start: preferences.workStart, end: preferences.workEnd };
}

function backtestYear(modules: Module[], slot: PlanSlot, year: AcademicYear, preferences: Preferences): YearResult {
  return backtestSet(modules, SLOT_TRIMESTER[slot], year, workWindow(preferences), preferences.meetings);
}

function yearView(year: AcademicYear, result: YearResult, maxDays: number): YearView {
  if (result.kind === "no-data") return { kind: "no-data", year, missing: result.missing };
  let verdict: "fits" | "too-many-days" | "clash" = "fits";
  if (result.clashes.length > 0) verdict = "clash";
  else if (result.days.length > maxDays) verdict = "too-many-days";
  return {
    kind: "scored",
    year,
    days: result.days,
    dayTimes: result.dayTimes,
    classes: result.classes,
    verdict,
    clashes: result.clashes.map(({ modules: pair, day, start, end, weeks }) => ({
      modules: pair,
      day,
      start,
      end,
      weeks: weeks.length,
    })),
    workHours: result.workHours,
    busiestWeekHours: result.busiestWeekHours,
    occasionalDays: result.occasionalDays,
    meetingHits: result.meetingHits.map(({ meeting: { label, flexibility, day }, weeks }) => ({
      label,
      flexibility,
      day,
      weeks,
    })),
  };
}

function latestSessions(
  module: Module,
  trimester: Trimester,
): Pick<ModuleView, "latestSessions" | "latestSessionsYear"> {
  for (const year of ACADEMIC_YEARS.toReversed()) {
    const views = new Map<string, Omit<SessionView, "weeks"> & { weeks: Set<number> }>();
    for (const session of module.timetables[year]?.sessions ?? []) {
      if (session.trimester !== trimester || /exam/i.test(session.activity)) continue;
      const { activity, day, start, end } = session;
      const key = `${day} ${start} ${end} ${activity}`;
      const weeks = views.get(key)?.weeks ?? new Set<number>();
      for (const week of session.weeks) weeks.add(week);
      views.set(key, { activity, day, start, end, weeks });
    }
    if (views.size > 0) {
      const sessions = Array.from(views.values(), (view) => ({ ...view, weeks: view.weeks.size })).sort(
        (a, b) => a.day - b.day || a.start.localeCompare(b.start),
      );
      return { latestSessions: sessions, latestSessionsYear: year };
    }
  }
  return { latestSessions: [], latestSessionsYear: null };
}

function campusHoursPerWeek(module: Module, trimester: Trimester): number | null {
  const hours = module.campusHours[trimester];
  return hours === undefined ? null : Math.round((hours / CAMPUS_HOURS_WEEKS) * 10) / 10;
}

function moduleView(module: Module, trimester: Trimester): ModuleView {
  const { code, title, credits, level, delivery, approvalRequired, exam2026 } = module;
  return {
    code,
    title,
    credits,
    level,
    delivery,
    approvalRequired,
    ...latestSessions(module, trimester),
    campusHoursPerWeek: campusHoursPerWeek(module, trimester),
    teachingNote: module.teachingNote,
    exam:
      trimester === "Autumn" && exam2026
        ? { date: exam2026.date, start: exam2026.start, durationMinutes: exam2026.durationMinutes }
        : null,
  };
}

function violationView({ rule, modules, detail }: Violation): ViolationView {
  return { severity: severityOf(rule), modules, message: detail };
}

function termView(plan: Plan, slot: PlanSlot, preferences: Preferences, violations: Violation[]): TermView {
  const modules = modulesIn(plan, slot);
  const trimester = SLOT_TRIMESTER[slot];
  const credits = totalCredits(modules);
  const years = ACADEMIC_YEARS.map((year) =>
    yearView(year, backtestYear(modules, slot, year, preferences), preferences.maxDays),
  );
  return {
    id: slot,
    ...TERM_CALENDAR[slot],
    trimester,
    credits,
    effortHoursPerWeek: (credits * HOURS_PER_CREDIT) / WEEKS_PER_TRIMESTER,
    modules: modules.map((module) => moduleView(module, trimester)),
    unknownCodes: plan[slot].filter((code) => !findModule(code)),
    years,
    held: years.filter((year) => year.kind === "scored" && year.verdict === "fits").length,
    scored: years.filter((year) => year.kind === "scored").length,
    violations: violations.filter((violation) => violation.slot === slot).map(violationView),
  };
}

export function presentPlan(plan: Plan, preferences: Preferences): PlanView {
  const violations = checkPlan(plan);
  const slots = slotsFor(plan.pace);
  const taken = slots.flatMap((slot) => modulesIn(plan, slot));
  return {
    pace: plan.pace,
    maxDays: preferences.maxDays,
    workWindow: workWindow(preferences),
    terms: slots.map((slot) => termView(plan, slot, preferences, violations)),
    caps: {
      taught: { used: totalCredits(taken), limit: TAUGHT_CREDITS },
      lowLevel: { used: totalCredits(taken.filter(isLowLevel)), limit: MAX_LOW_LEVEL_CREDITS },
      nonComp: { used: totalCredits(taken.filter(isNonComp)), limit: MAX_NON_COMP_CREDITS },
    },
    planViolations: violations.filter((violation) => violation.slot === null).map(violationView),
    meetings: preferences.meetings,
    classStyle: preferences.classStyle,
    dataCapturedAt: catalogue.generatedAt,
    timetableYears: catalogue.timetableYears,
  };
}

export function presentPicker(plan: Plan, preferences: Preferences, term: TermId, replacing: string | null): PickerView {
  const options: AdditionOptions = {
    maxDays: preferences.maxDays,
    exclude: [],
    quantitativeOnly: false,
    allowOnline: true,
    meetings: preferences.meetings,
    classStyle: preferences.classStyle,
  };
  const ranked =
    replacing === null
      ? rankAdditions(plan, term, options)
      : rankReplacements(plan, term, replacing, { ...options, credits: totalCredits(modulesIn(plan, term)) });
  return {
    term,
    termLabel: TERM_CALENDAR[term].label,
    replacing: replacing === null ? null : { code: replacing, title: requireModule(replacing).title },
    candidates: ranked.map(({ replacement, held, scored, averageDays, fixedMeetingWeeks }) => {
      const module = requireModule(replacement);
      const { code, title, credits, delivery, approvalRequired } = module;
      return {
        code,
        title,
        credits,
        delivery,
        approvalRequired,
        held,
        scored,
        averageDays,
        fixedMeetingWeeks,
        campusHoursPerWeek: campusHoursPerWeek(module, SLOT_TRIMESTER[term]),
        teachingNote: module.teachingNote,
      };
    }),
  };
}

function gpa(rows: GradeRow[]): GpaFigure {
  let points = 0;
  let gradedCredits = 0;
  let allCredits = 0;
  for (const { credits, grade } of rows) {
    allCredits += credits;
    if (grade === null) continue;
    gradedCredits += credits;
    points += GRADE_POINTS[grade] * credits;
  }
  return {
    value: gradedCredits === 0 ? null : Math.round((points / gradedCredits) * 100) / 100,
    gradedCredits,
    totalCredits: allCredits,
    target: GPA_TARGET,
  };
}

export function presentCapstone(plan: Plan, preferences: Preferences): CapstoneView {
  const timing = CAPSTONE_SUMMER[plan.pace];
  const gradeRow = (term: string, code: string, title: string, credits: number): GradeRow => ({
    term,
    code,
    title,
    credits,
    grade: preferences.grades[code] ?? null,
  });
  const taughtRows = (slots: readonly PlanSlot[]): GradeRow[] =>
    slots.flatMap((slot) =>
      modulesIn(plan, slot).map((module) =>
        gradeRow(TERM_CALENDAR[slot].label, module.code, module.title, module.credits),
      ),
    );

  const grades = taughtRows(slotsFor(plan.pace));
  const selected = plan.capstone === "undecided" ? null : CAPSTONE_ROUTES[plan.capstone];
  if (selected?.grading === "graded") {
    grades.push(gradeRow(`Summer ${timing.start.slice(0, 4)}`, selected.code, selected.title, CAPSTONE_CREDITS));
  }

  return {
    selected: plan.capstone,
    timing,
    routes: Object.values(CAPSTONE_ROUTES),
    grades,
    dissertationEntry: gpa(taughtRows(["y1a", "y1s"])),
    award: gpa(grades),
  };
}

function spread(values: number[]): { min: number; max: number } | null {
  return values.length === 0 ? null : { min: Math.min(...values), max: Math.max(...values) };
}

type ScoredYear = Extract<YearResult, { kind: "scored" }>;

type ScoredTerm = { slot: PlanSlot; modules: Module[]; years: ScoredYear[] };

function scoredTerm(plan: Plan, slot: PlanSlot, preferences: Preferences): ScoredTerm {
  const modules = modulesIn(plan, slot);
  const years = ACADEMIC_YEARS.map((year) => backtestYear(modules, slot, year, preferences));
  return { slot, modules, years: years.filter((result) => result.kind === "scored") };
}

function meetingAsks(meetings: Preferences["meetings"], terms: ScoredTerm[]): MeetingAskView[] {
  return meetings.flatMap((meeting) => {
    if (meeting.flexibility === "optional") return [];
    const affected = terms.flatMap(({ slot, years }) => {
      const yearsHit = years.filter((year) =>
        year.meetingHits.some((hit) => hit.meeting === meeting && hit.weeks > MEETING_ASK_WEEKS),
      ).length;
      return yearsHit === 0 ? [] : { label: TERM_CALENDAR[slot].label, yearsHit, yearsScored: years.length };
    });
    if (affected.length === 0) return [];
    const { label, day, start, end, flexibility } = meeting;
    return { label, day, start, end, flexibility, terms: affected };
  });
}

function occasionalDays(years: ScoredYear[]): ManagerView["terms"][number]["occasionalDays"] {
  return WEEKDAYS.flatMap((day) => {
    const weeks = Math.max(
      0,
      ...years.flatMap((year) => year.occasionalDays.filter((entry) => entry.day === day).map((entry) => entry.weeks)),
    );
    return weeks === 0 ? [] : { day, weeks };
  });
}

function usualDays(years: ScoredYear[]): ManagerView["usualDays"] {
  if (years.length === 0) return [];
  return WEEKDAYS.map((day) => ({
    day,
    share: years.filter((year) => year.days.includes(day)).length / years.length,
  })).filter(({ day, share }) => day <= 5 || share > 0);
}

export function presentManager(plan: Plan, preferences: Preferences): ManagerView {
  const slots = slotsFor(plan.pace);
  const scoredTerms = slots.map((slot) => scoredTerm(plan, slot, preferences));
  return {
    terms: scoredTerms.map(({ slot, modules, years }) => {
      const { label, teaching, exams } = TERM_CALENDAR[slot];
      return {
        label,
        teaching,
        exams,
        campusDays: spread(years.map((year) => year.days.length)),
        workHours: spread(years.map((year) => year.workHours)),
        busiestWeekHours: spread(years.map((year) => year.busiestWeekHours))?.max ?? null,
        occasionalDays: occasionalDays(years),
        credits: totalCredits(modules),
        basedOnYears: years.length,
      };
    }),
    meetingAsks: meetingAsks(preferences.meetings, scoredTerms),
    usualDays: usualDays(scoredTerms.flatMap((term) => term.years)),
    workWindow: workWindow(preferences),
    capstone: { selected: plan.capstone, timing: CAPSTONE_SUMMER[plan.pace] },
    creditsPerTrimester: spread(
      scoredTerms.filter(({ modules }) => modules.length > 0).map(({ modules }) => totalCredits(modules)),
    ),
  };
}
