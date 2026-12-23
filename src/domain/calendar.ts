import type { Pace, PlanSlot } from "./plan.ts";

export type DateRange = { start: string; end: string };

export type TermDates = {
  label: string;
  teaching: DateRange;
  studyBreak: DateRange | null;
  exams: DateRange;
};

const range = (start: string, end: string): DateRange => ({ start, end });

export const TERM_CALENDAR: Readonly<Record<PlanSlot, TermDates>> = {
  y1a: {
    label: "Sep – Dec 2027",
    teaching: range("2027-09-06", "2027-11-26"),
    studyBreak: null,
    exams: range("2027-12-04", "2027-12-18"),
  },
  y1s: {
    label: "Jan – May 2028",
    teaching: range("2028-01-17", "2028-04-21"),
    studyBreak: range("2028-03-06", "2028-03-19"),
    exams: range("2028-04-29", "2028-05-13"),
  },
  y2a: {
    label: "Sep – Dec 2028",
    teaching: range("2028-09-11", "2028-12-01"),
    studyBreak: null,
    exams: range("2028-12-09", "2028-12-22"),
  },
  y2s: {
    label: "Jan – May 2029",
    teaching: range("2029-01-22", "2029-04-27"),
    studyBreak: range("2029-03-12", "2029-03-25"),
    exams: range("2029-05-05", "2029-05-19"),
  },
  y3a: {
    label: "Sep – Dec 2029",
    teaching: range("2029-09-10", "2029-11-30"),
    studyBreak: null,
    exams: range("2029-12-08", "2029-12-22"),
  },
  y3s: {
    label: "Jan – May 2030",
    teaching: range("2030-01-21", "2030-04-26"),
    studyBreak: range("2030-03-11", "2030-03-24"),
    exams: range("2030-05-04", "2030-05-18"),
  },
};

export const CAPSTONE_SUMMER: Readonly<Record<Pace, DateRange>> = {
  "two-year": range("2029-05-21", "2029-08-10"),
  "three-year": range("2030-05-20", "2030-08-09"),
};
