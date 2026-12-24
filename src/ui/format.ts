import type { DateRange, DayNumber, SessionView } from "./view-models.ts";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const WEEKDAY_SHORT: Readonly<Record<DayNumber, string>> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

export const WEEKDAY_LONG: Readonly<Record<DayNumber, string>> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
};

const SUBJECTS: Readonly<Record<string, string>> = {
  ACM: "Applied and Computational Maths",
  COMP: "Computer Science",
  EEEN: "Electrical and Electronic Engineering",
  GEOG: "Geography",
  IS: "Information Studies",
  LING: "Linguistics",
  MEEN: "Mechanical Engineering",
  MIS: "Management Information Systems",
  PHIL: "Philosophy",
  SOC: "Sociology",
  STAT: "Statistics",
};

export const NOT_PLANNED = "Not planned yet";

export const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });

const DELIVERY: Readonly<Record<string, string>> = {
  "On Campus": "On campus",
  "Not yet recorded": "Delivery not listed yet",
};

const FULL_ATTENDANCE: Readonly<Record<string, true>> = { Lecture: true, Seminar: true };
const FEWEST_YEARS_TO_JUDGE = 3;

type DateParts = { day: number; month: number; year: number };

function parts(iso: string): DateParts {
  const [year = 0, month = 1, day = 1] = iso.split("-").map(Number);
  return { day, month, year };
}

export function formatDate(iso: string): string {
  const { day, month, year } = parts(iso);
  return `${day} ${MONTHS_SHORT[month - 1]} ${year}`;
}

export function formatDateWithWeekday(iso: string): string {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
  return `${names[weekday]} ${formatDate(iso)}`;
}

export function formatMonth(iso: string): string {
  const { month, year } = parts(iso);
  return `${MONTHS_LONG[month - 1]} ${year}`;
}

export function formatDayRange({ start, end }: DateRange): string {
  const from = parts(start);
  const to = parts(end);
  const startText = from.month === to.month ? `${from.day}` : `${from.day} ${MONTHS_SHORT[from.month - 1]}`;
  return `${startText} to ${to.day} ${MONTHS_SHORT[to.month - 1]}`;
}

export function formatDateRange(range: DateRange): string {
  return `${formatDayRange(range)} ${parts(range.end).year}`;
}

export function formatYear(academicYear: string): string {
  return academicYear.replace(/\/\d{2}(\d{2})$/, "/$1");
}

export function formatHourSpan({ start, end }: { start: string; end: string }): string {
  const lastHour = Number(end.slice(0, 2)) + (end.endsWith(":00") ? 0 : 1);
  return `${Number(start.slice(0, 2))}–${lastHour}`;
}

export function formatNumberRange(range: { min: number; max: number }, digits: number): string {
  const min = range.min.toFixed(digits);
  const max = range.max.toFixed(digits);
  return min === max ? min : `${min} to ${max}`;
}

export function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hoursText = hours === 1 ? "1 hour" : `${hours} hours`;
  if (minutes === 0) return hoursText;
  return hours === 0 ? `${minutes} minutes` : `${hoursText} ${minutes} minutes`;
}

export function countOf(count: number, singular: string): string {
  return count === 1 ? `1 ${singular}` : `${count} ${singular}s`;
}

export function subjectName(code: string): string | undefined {
  return SUBJECTS[code.replace(/\d.*$/, "")];
}

export function subjectOutsideComputerScience(code: string): string | undefined {
  return code.startsWith("COMP") ? undefined : subjectName(code);
}

export function isOnlineWithFixedTimes(delivery: string, campusHoursPerWeek: number | null): boolean {
  return delivery === "Online" && campusHoursPerWeek !== null;
}

export function deliveryLabel(delivery: string): string {
  return DELIVERY[delivery] ?? delivery;
}

export type Fact = { short: string; full: string };

export function campusHoursFact(delivery: string, campusHoursPerWeek: number | null): Fact {
  if (campusHoursPerWeek !== null) {
    const place = delivery === "Online" ? "at fixed times" : "on campus";
    return { short: campusHoursPerWeek.toFixed(1), full: `${campusHoursPerWeek} h a week ${place}` };
  }
  if (delivery === "Online") return { short: "None", full: "No fixed class times" };
  return { short: "Not known", full: "Campus hours not known" };
}

export function fixedOverlapFact(averagePerTerm: number | null): Fact {
  if (averagePerTerm === null) return { short: "Not known", full: "Meeting overlaps not known" };
  if (averagePerTerm === 0) return { short: "0", full: "No fixed meeting overlaps" };
  if (averagePerTerm < 1) return { short: "Under 1", full: "Under 1 fixed meeting overlap a term" };
  const count = Math.round(averagePerTerm);
  return { short: `${count}`, full: `${countOf(count, "fixed meeting overlap")} a term` };
}

export function mayHaveGroups(sessions: SessionView[]): boolean {
  const slotByActivity = new Map<string, string>();
  for (const { activity, day, start } of sessions) {
    if (FULL_ATTENDANCE[activity]) continue;
    const slot = `${day} ${start}`;
    const earlier = slotByActivity.get(activity);
    if (earlier !== undefined && earlier !== slot) return true;
    slotByActivity.set(activity, slot);
  }
  return false;
}

export type RecordTone = "held" | "mixed" | "failed" | "unknown";

export type RecordSummary = { tone: RecordTone; short: string; sentence: string };

export function summariseRecord(held: number, scored: number): RecordSummary {
  if (scored === 0) return { tone: "unknown", short: "No past data", sentence: "No past timetable to check" };
  const short = `Fitted ${held} of ${scored}`;
  if (held === 0) {
    const sentence =
      scored === 1
        ? "Did not fit in the only past year with a timetable"
        : `Did not fit in any of ${scored} past years`;
    return { tone: "failed", short, sentence };
  }
  if (held < scored) return { tone: "mixed", short, sentence: `Fitted in ${held} of ${scored} past years` };
  if (scored < FEWEST_YEARS_TO_JUDGE) {
    return { tone: "unknown", short, sentence: `Fitted in ${countOf(scored, "past year")}, too few to judge` };
  }
  return { tone: "held", short, sentence: `Fitted in all ${scored} past years` };
}
