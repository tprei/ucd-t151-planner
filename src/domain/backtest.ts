import { ACADEMIC_YEARS, type AcademicYear, type Module, type Session, type Trimester } from "./catalogue.ts";

export type WorkWindow = { start: string; end: string };

export type Clash = {
  modules: [string, string];
  activities: [string, string];
  day: Session["day"];
  start: string;
  end: string;
  weeks: number[];
};

export type Meeting = {
  id: string;
  label: string;
  day: Session["day"];
  start: string;
  end: string;
  flexibility: "fixed" | "movable" | "optional";
};

export type MeetingHit = { meeting: Meeting; weeks: number };

export type DayTimes = { day: Session["day"]; start: string; end: string };

export type AttendedClass = DayTimes & { module: string; activity: string; weeks: number };

export type YearResult =
  | { kind: "no-data"; missing: string[] }
  | {
      kind: "scored";
      days: Session["day"][];
      dayTimes: DayTimes[];
      classes: AttendedClass[];
      occasionalDays: { day: Session["day"]; weeks: number }[];
      clashes: Clash[];
      workHours: number;
      busiestWeekHours: number;
      meetingHits: MeetingHit[];
    };

type Slot = {
  activity: string;
  day: Session["day"];
  start: number;
  end: number;
  weeks: number[];
  lowWeeks: number;
  highWeeks: number;
};

type Option = {
  slots: Slot[];
  dayWeeks: Int32Array;
  overlapsWith: Map<Option, Int32Array | null>;
};

type ChoiceGroup = { module: number; options: Option[] };

export type Selection =
  | { kind: "no-data"; missing: string[] }
  | { kind: "selected"; slots: Slot[][]; clashWeeks: number; fixedMeetingWeeks: number; days: Session["day"][] };

const DAYS = [1, 2, 3, 4, 5, 6] as const;
const DAY_MASK_LENGTH = DAYS.length * 2;
const TEACHING_WEEKS = 12;
const CLASH_WEEKS = 2;
const OCCASIONAL_WEEKS = 3;
const EXAM_ACTIVITY = /exam/i;

const choiceCache = new WeakMap<Module, Map<string, Option[][] | null>>();

function minutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

function clockTime(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function bitCount(bits: number): number {
  let rest = bits - ((bits >>> 1) & 0x55555555);
  rest = (rest & 0x33333333) + ((rest >>> 2) & 0x33333333);
  return (((rest + (rest >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function toSlot(session: Session): Slot {
  let lowWeeks = 0;
  let highWeeks = 0;
  for (const week of session.weeks) {
    if (week <= 32) lowWeeks |= 1 << (week - 1);
    else highWeeks |= 1 << (week - 33);
  }
  return {
    activity: session.activity,
    day: session.day,
    start: minutes(session.start),
    end: minutes(session.end),
    weeks: session.weeks,
    lowWeeks,
    highWeeks,
  };
}

function dayMasks(slots: Slot[]): Int32Array {
  const masks = new Int32Array(DAY_MASK_LENGTH);
  for (const slot of slots) {
    const index = (slot.day - 1) * 2;
    masks[index] = masks[index]! | slot.lowWeeks;
    masks[index + 1] = masks[index + 1]! | slot.highWeeks;
  }
  return masks;
}

function toOption(slots: Slot[]): Option {
  return { slots, dayWeeks: dayMasks(slots), overlapsWith: new Map() };
}

function isClass(session: Session, trimester: Trimester): boolean {
  return session.trimester === trimester && !EXAM_ACTIVITY.test(session.activity);
}

function mergedSessions(sessions: Session[], trimester: Trimester): Iterable<Session> {
  const merged = new Map<string, Session>();
  for (const session of sessions) {
    if (!isClass(session, trimester)) continue;
    const { activity, offering, day, start, end } = session;
    const key = JSON.stringify([activity, offering, day, start, end]);
    const same = merged.get(key);
    if (same) {
      const weeks = Array.from(new Set([...same.weeks, ...session.weeks])).sort((a, b) => a - b);
      merged.set(key, { ...same, weeks });
    } else merged.set(key, session);
  }
  return merged.values();
}

function hasNoClassesInAnyYear(module: Module, trimester: Trimester): boolean {
  return ACADEMIC_YEARS.every(
    (year) => !module.timetables[year]?.sessions.some((session) => isClass(session, trimester)),
  );
}

function buildChoices(module: Module, trimester: Trimester, year: AcademicYear): Option[][] | null {
  const required: Slot[] = [];
  const activities = new Map<string, Map<string, Slot[]>>();
  for (const session of mergedSessions(module.timetables[year]?.sessions ?? [], trimester)) {
    if (session.activity === "Lecture" || session.activity === "Seminar") {
      required.push(toSlot(session));
      continue;
    }
    let offerings = activities.get(session.activity);
    if (!offerings) {
      offerings = new Map();
      activities.set(session.activity, offerings);
    }
    const slots = offerings.get(session.offering);
    if (slots) slots.push(toSlot(session));
    else offerings.set(session.offering, [toSlot(session)]);
  }
  const choices = Array.from(activities.values(), (offerings) => Array.from(offerings.values(), toOption));
  if (required.length > 0) choices.push([toOption(required)]);
  if (choices.length === 0 && !(module.delivery === "Online" && hasNoClassesInAnyYear(module, trimester))) return null;
  return choices;
}

function choicesFor(module: Module, trimester: Trimester, year: AcademicYear): Option[][] | null {
  let cached = choiceCache.get(module);
  if (!cached) {
    cached = new Map();
    choiceCache.set(module, cached);
  }
  const key = `${trimester} ${year}`;
  let choices = cached.get(key);
  if (choices === undefined) {
    choices = buildChoices(module, trimester, year);
    cached.set(key, choices);
  }
  return choices;
}

function sharesWeeks(a: Slot, b: Slot): boolean {
  if (a.day !== b.day || a.start >= b.end || b.start >= a.end) return false;
  return (a.lowWeeks & b.lowWeeks) !== 0 || (a.highWeeks & b.highWeeks) !== 0;
}

function overlapMasks(first: Slot[], second: Slot[]): Int32Array | null {
  let masks: Int32Array | null = null;
  for (const a of first) {
    for (const b of second) {
      if (!sharesWeeks(a, b)) continue;
      masks ??= new Int32Array(DAY_MASK_LENGTH);
      const index = (a.day - 1) * 2;
      masks[index] = masks[index]! | (a.lowWeeks & b.lowWeeks);
      masks[index + 1] = masks[index + 1]! | (a.highWeeks & b.highWeeks);
    }
  }
  return masks;
}

function optionOverlap(a: Option, b: Option): Int32Array | null {
  let masks = a.overlapsWith.get(b);
  if (masks === undefined) {
    masks = overlapMasks(a.slots, b.slots);
    a.overlapsWith.set(b, masks);
  }
  return masks;
}

function weekCount(masks: Int32Array, from: number, length: number): number {
  let count = 0;
  for (let index = from; index < from + length; index++) count += bitCount(masks[index]!);
  return count;
}

function clashingWeeks(weeks: number): number {
  return weeks > CLASH_WEEKS ? weeks : 0;
}

function meetingWeekMasks(slots: Slot[], meetings: Meeting[]): Int32Array {
  const masks = new Int32Array(meetings.length * 2);
  meetings.forEach((meeting, index) => {
    const start = minutes(meeting.start);
    const end = minutes(meeting.end);
    for (const slot of slots) {
      if (slot.day !== meeting.day || slot.start >= end || start >= slot.end) continue;
      masks[index * 2] = masks[index * 2]! | slot.lowWeeks;
      masks[index * 2 + 1] = masks[index * 2 + 1]! | slot.highWeeks;
    }
  });
  return masks;
}

function attendanceDays(options: Option[]): Session["day"][] {
  const days: Session["day"][] = [];
  for (const day of DAYS) {
    let low = 0;
    let high = 0;
    for (const option of options) {
      low |= option.dayWeeks[(day - 1) * 2]!;
      high |= option.dayWeeks[(day - 1) * 2 + 1]!;
    }
    if (bitCount(low) + bitCount(high) > OCCASIONAL_WEEKS) days.push(day);
  }
  return days;
}

function compareDayLists(a: number[], b: number[]): number {
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    const difference = a[index]! - b[index]!;
    if (difference !== 0) return difference;
  }
  return a.length - b.length;
}

export function selectOfferings(
  set: Module[],
  trimester: Trimester,
  year: AcademicYear,
  meetings: Meeting[],
): Selection {
  if (set.length === 0) return { kind: "no-data", missing: [] };
  const groups: ChoiceGroup[] = [];
  const missing: string[] = [];
  set.forEach((module, index) => {
    const choices = choicesFor(module, trimester, year);
    if (choices) for (const options of choices) groups.push({ module: index, options });
    else missing.push(module.code);
  });
  if (missing.length > 0) return { kind: "no-data", missing };
  groups.sort((a, b) => a.options.length - b.options.length);

  const fixed = meetings.filter((meeting) => meeting.flexibility === "fixed");
  const optionMasks = groups.map((group) => group.options.map((option) => meetingWeekMasks(option.slots, fixed)));
  const takenMasks = Array.from({ length: groups.length + 1 }, () => new Int32Array(fixed.length * 2));

  const pairMasks = Array.from(
    { length: groups.length + 1 },
    () => new Int32Array(set.length * set.length * DAY_MASK_LENGTH),
  );

  const chosen: Option[] = [];
  let best: Option[] = [];
  let bestWeeks = Infinity;
  let bestOwnWeeks = Infinity;
  let bestFixedWeeks = Infinity;
  let bestDays: Session["day"][] = [];

  const compareWithBest = (weeks: number, ownWeeks: number, fixedWeeks: number, days: Session["day"][]): number => {
    if (bestWeeks === Infinity) return -1;
    return (
      Number(weeks > 0) - Number(bestWeeks > 0) ||
      ownWeeks - bestOwnWeeks ||
      days.length - bestDays.length ||
      fixedWeeks - bestFixedWeeks ||
      weeks - bestWeeks
    );
  };

  const visit = (depth: number, weeks: number, ownWeeks: number, fixedWeeks: number): void => {
    const group = groups[depth];
    if (!group) {
      const days = attendanceDays(chosen);
      const order = compareWithBest(weeks, ownWeeks, fixedWeeks, days);
      if (order < 0 || (order === 0 && compareDayLists(days, bestDays) < 0)) {
        best = chosen.slice();
        bestWeeks = weeks;
        bestOwnWeeks = ownWeeks;
        bestFixedWeeks = fixedWeeks;
        bestDays = days;
      }
      return;
    }
    const before = takenMasks[depth]!;
    const after = takenMasks[depth + 1]!;
    const pairs = pairMasks[depth + 1]!;
    group.options.forEach((option, choice) => {
      let total = weeks;
      let totalOwn = ownWeeks;
      pairs.set(pairMasks[depth]!);
      for (let index = 0; index < depth; index++) {
        const overlap = optionOverlap(chosen[index]!, option);
        if (!overlap) continue;
        const other = groups[index]!.module;
        const cell =
          (Math.min(other, group.module) * set.length + Math.max(other, group.module)) * DAY_MASK_LENGTH;
        const previous = weekCount(pairs, cell, DAY_MASK_LENGTH);
        for (let day = 0; day < DAY_MASK_LENGTH; day++) pairs[cell + day] = pairs[cell + day]! | overlap[day]!;
        const current = weekCount(pairs, cell, DAY_MASK_LENGTH);
        if (other === group.module) totalOwn += current - previous;
        else total += clashingWeeks(current) - clashingWeeks(previous);
      }
      const masks = optionMasks[depth]![choice]!;
      let totalFixed = 0;
      for (let index = 0; index < after.length; index++) {
        after[index] = before[index]! | masks[index]!;
        totalFixed += bitCount(after[index]!);
      }
      chosen[depth] = option;
      chosen.length = depth + 1;
      if (compareWithBest(total, totalOwn, totalFixed, attendanceDays(chosen)) > 0) return;
      visit(depth + 1, total, totalOwn, totalFixed);
    });
  };
  visit(0, 0, 0, 0);

  const slots: Slot[][] = set.map(() => []);
  best.forEach((option, index) => slots[groups[index]!.module]!.push(...option.slots));
  return { kind: "selected", slots, clashWeeks: bestWeeks, fixedMeetingWeeks: bestFixedWeeks, days: bestDays };
}

function listClashes(set: Module[], slots: Slot[][]): Clash[] {
  const clashes: Clash[] = [];
  slots.forEach((first, i) => {
    slots.slice(i + 1).forEach((second, offset) => {
      const overlap = overlapMasks(first, second);
      if (!overlap || weekCount(overlap, 0, DAY_MASK_LENGTH) <= CLASH_WEEKS) return;
      for (const a of first) {
        for (const b of second) {
          if (!sharesWeeks(a, b)) continue;
          clashes.push({
            modules: [set[i]!.code, set[i + 1 + offset]!.code],
            activities: [a.activity, b.activity],
            day: a.day,
            start: clockTime(Math.max(a.start, b.start)),
            end: clockTime(Math.min(a.end, b.end)),
            weeks: a.weeks.filter((week) => b.weeks.includes(week)),
          });
        }
      }
    });
  });
  return clashes;
}

function workHoursIn(slots: Slot[], work: WorkWindow): { workHours: number; busiestWeekHours: number } {
  const windowStart = minutes(work.start);
  const windowEnd = minutes(work.end);
  const occupied = new Map<number, [number, number][]>();
  for (const slot of slots) {
    const start = Math.max(slot.start, windowStart);
    const end = Math.min(slot.end, windowEnd);
    if (slot.day > 5 || start >= end) continue;
    for (const week of slot.weeks) {
      const key = week * 8 + slot.day;
      const intervals = occupied.get(key);
      if (intervals) intervals.push([start, end]);
      else occupied.set(key, [[start, end]]);
    }
  }
  let total = 0;
  const weekTotals = new Map<number, number>();
  for (const [key, intervals] of occupied) {
    intervals.sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let dayTotal = 0;
    for (const [start, end] of intervals) {
      dayTotal += Math.max(0, end - Math.max(start, covered));
      covered = Math.max(covered, end);
    }
    const week = Math.floor(key / 8);
    weekTotals.set(week, (weekTotals.get(week) ?? 0) + dayTotal);
    total += dayTotal;
  }
  return { workHours: total / 60 / TEACHING_WEEKS, busiestWeekHours: Math.max(0, ...weekTotals.values()) / 60 };
}

function occasionalDays(slots: Slot[]): { day: Session["day"]; weeks: number }[] {
  const masks = dayMasks(slots);
  return DAYS.flatMap((day) => {
    const weeks = weekCount(masks, (day - 1) * 2, 2);
    return weeks === 0 || weeks > OCCASIONAL_WEEKS ? [] : { day, weeks };
  });
}

function timesOn(days: Session["day"][], slots: Slot[]): DayTimes[] {
  return days.map((day) => {
    const attended = slots.filter((slot) => slot.day === day);
    return {
      day,
      start: clockTime(Math.min(...attended.map((slot) => slot.start))),
      end: clockTime(Math.max(...attended.map((slot) => slot.end))),
    };
  });
}

function attendedClasses(set: Module[], slots: Slot[][]): AttendedClass[] {
  return slots
    .flatMap((attended, index) => attended.map((slot) => ({ slot, module: set[index]!.code })))
    .sort((a, b) => a.slot.day - b.slot.day || a.slot.start - b.slot.start)
    .map(({ slot: { activity, day, start, end, weeks }, module }) => ({
      module,
      activity,
      day,
      start: clockTime(start),
      end: clockTime(end),
      weeks: weeks.length,
    }));
}

function listMeetingHits(slots: Slot[], meetings: Meeting[]): MeetingHit[] {
  const masks = meetingWeekMasks(slots, meetings);
  return meetings.flatMap((meeting, index) => {
    const weeks = bitCount(masks[index * 2]!) + bitCount(masks[index * 2 + 1]!);
    return weeks === 0 ? [] : { meeting, weeks };
  });
}

export function backtestSet(
  set: Module[],
  trimester: Trimester,
  year: AcademicYear,
  work: WorkWindow,
  meetings: Meeting[],
): YearResult {
  const selection = selectOfferings(set, trimester, year, meetings);
  if (selection.kind === "no-data") return selection;
  const attended = selection.slots.flat();
  return {
    kind: "scored",
    days: selection.days,
    dayTimes: timesOn(selection.days, attended),
    classes: attendedClasses(set, selection.slots),
    occasionalDays: occasionalDays(attended),
    clashes: listClashes(set, selection.slots),
    ...workHoursIn(attended, work),
    meetingHits: listMeetingHits(attended, meetings),
  };
}
