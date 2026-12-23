import * as v from "valibot";
import data from "../../data/catalogue.json";

export const ACADEMIC_YEARS = ["2022/2023", "2023/2024", "2024/2025", "2025/2026", "2026/2027"] as const;

const TrimesterSchema = v.picklist(["Autumn", "Spring"]);
const TimeSchema = v.pipe(v.string(), v.regex(/^([01]\d|2[0-3]):[0-5]\d$/));

const SessionSchema = v.object({
  trimester: TrimesterSchema,
  activity: v.string(),
  offering: v.string(),
  day: v.picklist([1, 2, 3, 4, 5, 6]),
  start: TimeSchema,
  end: TimeSchema,
  weeks: v.array(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(64))),
});

const TimetableSchema = v.object({
  capturedAt: v.string(),
  sessions: v.array(SessionSchema),
});

const AssessmentSchema = v.object({
  kind: v.string(),
  description: v.string(),
  timing: v.string(),
  percent: v.number(),
});

const ExamSchema = v.object({
  date: v.pipe(v.string(), v.isoDate()),
  start: TimeSchema,
  durationMinutes: v.number(),
  venue: v.string(),
});

const ModuleSchema = v.object({
  code: v.string(),
  title: v.string(),
  credits: v.number(),
  level: v.number(),
  trimesters: v.array(TrimesterSchema),
  delivery: v.string(),
  coordinator: v.nullable(v.string()),
  streams: v.array(v.string()),
  requires: v.array(v.string()),
  incompatible: v.array(v.string()),
  approvalRequired: v.boolean(),
  quantitative: v.boolean(),
  campusHours: v.object({ Autumn: v.optional(v.number()), Spring: v.optional(v.number()) }),
  teachingNote: v.nullable(v.string()),
  outsidePrerequisites: v.array(v.object({ code: v.string(), title: v.string() })),
  assessment: v.array(AssessmentSchema),
  exam2026: v.nullable(ExamSchema),
  timetables: v.object(v.entriesFromList(ACADEMIC_YEARS, v.optional(TimetableSchema))),
  verifiedAt: v.string(),
});

const CatalogueSchema = v.object({
  generatedAt: v.string(),
  timetableYears: v.array(v.picklist(ACADEMIC_YEARS)),
  modules: v.array(ModuleSchema),
});

export type AcademicYear = (typeof ACADEMIC_YEARS)[number];
export type Trimester = v.InferOutput<typeof TrimesterSchema>;
export type Session = v.InferOutput<typeof SessionSchema>;
export type Timetable = v.InferOutput<typeof TimetableSchema>;
export type Assessment = v.InferOutput<typeof AssessmentSchema>;
export type Exam = v.InferOutput<typeof ExamSchema>;
export type Module = v.InferOutput<typeof ModuleSchema>;
export type Catalogue = v.InferOutput<typeof CatalogueSchema>;

export const catalogue: Catalogue = v.parse(CatalogueSchema, data);

const byCode: ReadonlyMap<string, Module> = new Map(catalogue.modules.map((module) => [module.code, module]));

export function findModule(code: string): Module | undefined {
  return byCode.get(code);
}

export function requireModule(code: string): Module {
  const module = byCode.get(code);
  if (!module) throw new Error(`Unknown module ${code}`);
  return module;
}
