import { useState } from "preact/hooks";
import { countOf, formatYear, LIST, NOT_PLANNED, WEEKDAY_LONG, WEEKDAY_SHORT } from "./format.ts";
import { Icon } from "./icons.tsx";
import { SegmentedControl } from "./segmented-control.tsx";
import type { ClassView, DayNumber, MeetingView, ModuleView, TermView, YearView } from "./view-models.ts";

type ScoredYear = Extract<YearView, { kind: "scored" }>;
type Hours = { from: number; to: number };
type Entry = { key: string; name: string; start: string; end: string; from: number; to: number } & (
  | { kind: "class"; activity: string; weeks: number; tone: number }
  | { kind: "meeting" }
);
type PlacedEntry = { entry: Entry; lane: number; lanes: number };

const USUAL_DAY: Hours = { from: 9, to: 18 };
const FEW_WEEKS = 6;
const TONES = 4;
const HOURS_TO_SHOW_TIME = 1.5;
const LINES_PER_HOUR = 2.7;
const SHORTEST_ENTRY = 0.5;
const LIST_WITH_COMMAS = new Intl.ListFormat("en-GB", { type: "unit" });

function hourOf(time: string): number {
  return Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;
}

function classesIn(term: TermView, year: string): ClassView[] {
  return term.years.flatMap((view) => (view.year === year && view.kind === "scored" ? view.classes : []));
}

function hoursToShow(terms: TermView[], year: string, meetings: MeetingView[]): Hours {
  const shown = [...terms.flatMap((term) => classesIn(term, year)), ...meetings];
  return {
    from: Math.min(USUAL_DAY.from, ...shown.map(({ start }) => Math.floor(hourOf(start)))),
    to: Math.max(USUAL_DAY.to, ...shown.map(({ end }) => Math.ceil(hourOf(end)))),
  };
}

function entriesOn(day: DayNumber, year: ScoredYear, modules: ModuleView[], meetings: MeetingView[]): Entry[] {
  const classes = year.classes
    .filter((entry) => entry.day === day)
    .map(({ module, activity, start, end, weeks }): Entry => {
      const index = modules.findIndex(({ code }) => code === module);
      return {
        kind: "class",
        key: `${module} ${activity} ${start} ${end}`,
        name: modules[index]!.title,
        activity,
        start,
        end,
        from: hourOf(start),
        to: hourOf(end),
        weeks,
        tone: index % TONES,
      };
    });
  const held = meetings
    .filter((meeting) => meeting.day === day)
    .map(
      ({ id, label, start, end }): Entry => ({
        kind: "meeting",
        key: id,
        name: label,
        start,
        end,
        from: hourOf(start),
        to: hourOf(end),
      }),
    );
  return [...classes, ...held].sort((a, b) => a.from - b.from || a.to - b.to);
}

function inLanes(entries: Entry[]): PlacedEntry[] {
  const placed: PlacedEntry[] = [];
  let group: PlacedEntry[] = [];
  let laneEnds: number[] = [];
  const closeGroup = (): void => {
    for (const item of group) item.lanes = laneEnds.length;
    placed.push(...group);
    group = [];
    laneEnds = [];
  };
  for (const entry of entries) {
    if (laneEnds.every((end) => end <= entry.from)) closeGroup();
    const free = laneEnds.findIndex((end) => end <= entry.from);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = Math.max(entry.to, entry.from + SHORTEST_ENTRY);
    group.push({ entry, lane, lanes: 1 });
  }
  closeGroup();
  return placed;
}

export type ScheduleProps = {
  terms: TermView[];
  timetableYears: string[];
  weekdays: readonly DayNumber[];
  meetings: MeetingView[];
};

export function Schedule({ terms, timetableYears, weekdays, meetings }: ScheduleProps) {
  const [year, setYear] = useState(timetableYears[timetableYears.length - 1]!);
  const fixed = meetings.filter(({ flexibility }) => flexibility === "fixed");
  const needsSaturday = !weekdays.includes(6) && fixed.some(({ day }) => day === 6);
  const days: readonly DayNumber[] = needsSaturday ? [...weekdays, 6] : weekdays;
  const hours = hoursToShow(terms, year, fixed);
  return (
    <section class="schedule" aria-labelledby="schedule-title">
      <header class="schedule-head">
        <h2 id="schedule-title">Your week in each term</h2>
        <SegmentedControl
          legend="Timetable from"
          value={year}
          options={timetableYears.map((value) => ({ value, label: formatYear(value) }))}
          onChange={setYear}
        />
        <p class="schedule-print-year">Timetable from {formatYear(year)}</p>
      </header>
      <div class="schedule-terms">
        {terms.map((term) => (
          <article key={term.id} aria-labelledby={`schedule-${term.id}`}>
            <h3 id={`schedule-${term.id}`}>{term.label}</h3>
            <TermWeek term={term} year={year} weekdays={days} meetings={fixed} hours={hours} />
          </article>
        ))}
      </div>
      <ul class="schedule-key">
        <li>
          <span class="schedule-swatch" />
          Class
        </li>
        <li>
          <span class="schedule-swatch" data-few />
          Class in {FEW_WEEKS} weeks or fewer
        </li>
        {fixed.length > 0 && (
          <li>
            <span class="schedule-swatch" data-kind="meeting" />
            Your fixed meetings
          </li>
        )}
      </ul>
    </section>
  );
}

type TermWeekProps = {
  term: TermView;
  year: string;
  weekdays: readonly DayNumber[];
  meetings: MeetingView[];
  hours: Hours;
};

function TermWeek({ term, year, weekdays, meetings, hours }: TermWeekProps) {
  const result = term.years.find((view) => view.year === year);
  if (term.modules.length === 0 || result === undefined) return <p class="schedule-fact">{NOT_PLANNED}</p>;
  if (result.kind === "no-data") {
    return (
      <p class="schedule-fact">
        No {formatYear(year)} timetable for {LIST.format(result.missing)}
      </p>
    );
  }
  const marks = Array.from({ length: hours.to - hours.from + 1 }, (_, index) => hours.from + index);
  return (
    <>
      <p class="schedule-fact">
        {countOf(result.days.length, "campus day")}, {result.workHours.toFixed(1)} h of class a week during work
        {result.clashes.length > 0 && (
          <span class="verdict" data-tone="failed">
            <Icon name="failed" />
            <span>Two classes at the same time</span>
          </span>
        )}
      </p>
      <div class="timetable" style={{ "--hours": hours.to - hours.from }}>
        <div class="timetable-hours" aria-hidden="true">
          {marks.map((hour) => (
            <span key={hour} style={{ "--from": hour - hours.from }}>
              {hour}
            </span>
          ))}
        </div>
        <ol class="timetable-days" style={{ "--weekdays": weekdays.length }}>
          {weekdays.map((day) => {
            const entries = entriesOn(day, result, term.modules, meetings);
            return (
              <li key={day} class="timetable-day" data-empty={entries.length === 0}>
                <h4 aria-label={WEEKDAY_LONG[day]}>{WEEKDAY_SHORT[day]}</h4>
                <ol class="timetable-entries">
                  {inLanes(entries).map((placed) => (
                    <TimetableEntry key={placed.entry.key} {...placed} dayStart={hours.from} />
                  ))}
                </ol>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}

function TimetableEntry({ entry, lane, lanes, dayStart }: PlacedEntry & { dayStart: number }) {
  const length = entry.to - entry.from;
  const shared = lanes > 1;
  const showTime = length >= HOURS_TO_SHOW_TIME && !shared;
  const few = entry.kind === "class" && entry.weeks <= FEW_WEEKS;
  const weeksLines = shared ? 2 : 1;
  const nameLines = Math.floor(length * LINES_PER_HOUR) - Number(showTime) - (few ? weeksLines : 0);
  const time = `${entry.start}–${entry.end}`;
  const weeksText = few ? `${countOf(entry.weeks, "week")} only` : null;
  return (
    <li
      class="timetable-entry"
      data-kind={entry.kind}
      data-tone={entry.kind === "class" ? entry.tone : undefined}
      data-few={few || undefined}
      title={LIST_WITH_COMMAS.format([entry.name, time, ...(weeksText === null ? [] : [weeksText])])}
      style={{
        "--from": entry.from - dayStart,
        "--length": length,
        "--lane": lane,
        "--lanes": lanes,
        "--name-lines": Math.max(1, nameLines),
      }}
    >
      <span class="timetable-name">{entry.name}</span>
      {entry.kind === "class" && <span class="sr-only">{entry.activity}</span>}
      <span class="timetable-time" data-short={!showTime || undefined}>
        {time}
      </span>
      {weeksText !== null && <span class="timetable-weeks">{weeksText}</span>}
    </li>
  );
}
