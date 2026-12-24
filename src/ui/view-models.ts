export type TermId = "y1a" | "y1s" | "y2a" | "y2s" | "y3a" | "y3s";
export type Pace = "two-year" | "three-year";
export type CapstoneRoute = "dissertation" | "internship" | "team-project" | "undecided";
export type DayNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type Grade = "A+" | "A" | "A-" | "B+" | "B" | "B-" | "C+" | "C" | "C-" | "D+" | "D" | "D-";

export type DateRange = { start: string; end: string };

export type ClassStyle = "campus-first" | "fewest-days";

export type MeetingFlexibility = "fixed" | "movable" | "optional";

export type MeetingView = {
  id: string;
  label: string;
  day: DayNumber;
  start: string;
  end: string;
  flexibility: MeetingFlexibility;
};

export type MeetingHitView = {
  label: string;
  flexibility: MeetingFlexibility;
  day: DayNumber;
  weeks: number;
};

export type ClashView = {
  modules: [string, string];
  day: DayNumber;
  start: string;
  end: string;
  weeks: number;
};

export type SessionView = {
  activity: string;
  day: DayNumber;
  start: string;
  end: string;
  weeks: number;
};

export type ClassView = SessionView & { module: string };

export type YearView =
  | { kind: "no-data"; year: string; missing: string[] }
  | {
      kind: "scored";
      year: string;
      days: DayNumber[];
      dayTimes: { day: DayNumber; start: string; end: string }[];
      classes: ClassView[];
      verdict: "fits" | "too-many-days" | "clash";
      clashes: ClashView[];
      workHours: number;
      busiestWeekHours: number;
      occasionalDays: { day: DayNumber; weeks: number }[];
      meetingHits: MeetingHitView[];
    };

export type ModuleView = {
  code: string;
  title: string;
  credits: number;
  level: number;
  delivery: string;
  approvalRequired: boolean;
  latestSessions: SessionView[];
  latestSessionsYear: string | null;
  campusHoursPerWeek: number | null;
  teachingNote: string | null;
  exam: { date: string; start: string; durationMinutes: number } | null;
};

export type ViolationView = {
  severity: "error" | "warning";
  modules: string[];
  message: string;
};

export type TermView = {
  id: TermId;
  label: string;
  trimester: "Autumn" | "Spring";
  teaching: DateRange;
  studyBreak: DateRange | null;
  exams: DateRange;
  credits: number;
  effortHoursPerWeek: number;
  modules: ModuleView[];
  unknownCodes: string[];
  years: YearView[];
  held: number;
  scored: number;
  violations: ViolationView[];
};

export type CapView = { used: number; limit: number };

export type PlanView = {
  pace: Pace;
  maxDays: 2 | 3;
  workWindow: { start: string; end: string };
  terms: TermView[];
  caps: { taught: CapView; lowLevel: CapView; nonComp: CapView };
  planViolations: ViolationView[];
  meetings: MeetingView[];
  classStyle: ClassStyle;
  dataCapturedAt: string;
  timetableYears: string[];
};

export type CandidateView = {
  code: string;
  title: string;
  credits: number;
  delivery: string;
  approvalRequired: boolean;
  held: number;
  scored: number;
  averageDays: number | null;
  fixedMeetingWeeks: number | null;
  campusHoursPerWeek: number | null;
  teachingNote: string | null;
};

export type PickerView = {
  term: TermId;
  termLabel: string;
  replacing: { code: string; title: string } | null;
  candidates: CandidateView[];
};

export type CapstoneRouteView = {
  route: Exclude<CapstoneRoute, "undecided">;
  code: string;
  title: string;
  effortHours: number | null;
  fixedTime: string;
  grading: "graded" | "pass-fail";
  requirement: string;
};

export type GpaFigure = {
  value: number | null;
  gradedCredits: number;
  totalCredits: number;
  target: number;
};

export type CapstoneView = {
  selected: CapstoneRoute;
  timing: DateRange;
  routes: CapstoneRouteView[];
  grades: { term: string; code: string; title: string; credits: number; grade: Grade | null }[];
  dissertationEntry: GpaFigure;
  award: GpaFigure;
};

export type ManagerTermView = {
  label: string;
  teaching: DateRange;
  exams: DateRange;
  campusDays: { min: number; max: number } | null;
  workHours: { min: number; max: number } | null;
  busiestWeekHours: number | null;
  occasionalDays: { day: DayNumber; weeks: number }[];
  credits: number;
  basedOnYears: number;
};

export type MeetingAskView = {
  label: string;
  day: DayNumber;
  start: string;
  end: string;
  flexibility: MeetingFlexibility;
  terms: { label: string; yearsHit: number; yearsScored: number }[];
};

export type ManagerView = {
  terms: ManagerTermView[];
  meetingAsks: MeetingAskView[];
  usualDays: { day: DayNumber; share: number }[];
  workWindow: { start: string; end: string };
  capstone: { selected: CapstoneRoute; timing: DateRange };
  creditsPerTrimester: { min: number; max: number } | null;
};

export type PlannerActions = {
  setPace(pace: Pace): void;
  setMaxDays(maxDays: 2 | 3): void;
  setClassStyle(style: ClassStyle): void;
  setWorkWindow(start: string, end: string): void;
  openPicker(term: TermId, replacing: string | null): void;
  closePicker(): void;
  chooseCandidate(code: string): void;
  removeModule(term: TermId, code: string): void;
  setCapstone(route: CapstoneRoute): void;
  setGrade(code: string, grade: Grade | null): void;
  resetPlan(): void;
  copyLink(): Promise<void>;
  copyPrivateLink(): Promise<void>;
  saveMeeting(meeting: Omit<MeetingView, "id"> & { id: string | null }): void;
  removeMeeting(id: string): void;
  print(): void;
};
