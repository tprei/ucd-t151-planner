import { Fragment, type ComponentChildren } from "preact";
import { useId, useState } from "preact/hooks";
import {
  countOf,
  formatHourSpan,
  formatYear,
  NOT_PLANNED,
  summariseRecord,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  type RecordTone,
} from "./format.ts";
import { Icon, type IconName } from "./icons.tsx";
import { MeetingOverlap } from "./meeting-overlap.tsx";
import type { ClashView, DayNumber, ModuleView, TermView, YearView } from "./view-models.ts";

type ScoredYear = Extract<YearView, { kind: "scored" }>;
type MissingYearView = Extract<YearView, { kind: "no-data" }>;
type Mark = "blank" | "occasional" | "fits" | "too-many-days" | "clash" | "clash-day";

const TONE_ICON: Readonly<Record<RecordTone, IconName>> = {
  held: "held",
  mixed: "alert",
  failed: "failed",
  unknown: "unknown",
};

const RESULT: Readonly<Record<ScoredYear["verdict"], string>> = {
  fits: "Fitted",
  "too-many-days": "Too many days",
  clash: "Clash",
};

const MARK_TEXT: Readonly<Record<Exclude<Mark, "occasional">, string>> = {
  blank: "No",
  fits: "Campus day",
  "too-many-days": "Campus day",
  clash: "Campus day",
  "clash-day": "Campus day with a clash",
};

function occasionalWeeks(year: ScoredYear, day: DayNumber): number {
  return year.occasionalDays.find((entry) => entry.day === day)?.weeks ?? 0;
}

function markFor(year: ScoredYear, day: DayNumber): Mark {
  if (year.clashes.some((clash) => clash.day === day)) return "clash-day";
  if (year.days.includes(day)) return year.verdict;
  return occasionalWeeks(year, day) > 0 ? "occasional" : "blank";
}

function hasOccasionalDays(term: TermView): boolean {
  return term.years.some((year) => year.kind === "scored" && year.occasionalDays.length > 0);
}

function Cell({ mark, children }: { mark: Mark; children?: ComponentChildren }) {
  return (
    <span class="cell" data-mark={mark}>
      {mark === "clash-day" ? <Icon name="cross" /> : children}
    </span>
  );
}

function RecordDay({ year, day }: { year: ScoredYear; day: DayNumber }) {
  const mark = markFor(year, day);
  if (mark !== "occasional") {
    const times = year.dayTimes.find((entry) => entry.day === day);
    return (
      <td class="record-day">
        <Cell mark={mark} />
        <span class="sr-only">
          {MARK_TEXT[mark]}
          {times && `, ${times.start} to ${times.end}`}
        </span>
      </td>
    );
  }
  const weeks = occasionalWeeks(year, day);
  return (
    <td class="record-day">
      <Cell mark={mark}>
        <span aria-hidden="true">{weeks}</span>
      </Cell>
      <span class="sr-only">Classes in only {countOf(weeks, "week")}</span>
    </td>
  );
}

export type RecordVerdictProps = { held: number; scored: number; short?: boolean };

export function RecordVerdict({ held, scored, short }: RecordVerdictProps) {
  const summary = summariseRecord(held, scored);
  return (
    <span class="verdict" data-tone={summary.tone}>
      <Icon name={TONE_ICON[summary.tone]} />
      <span>{short ? summary.short : summary.sentence}</span>
    </span>
  );
}

export type YearRecordProps = { term: TermView; weekdays: readonly DayNumber[]; hasMeetings: boolean };

export function YearRecord({ term, weekdays, hasMeetings }: YearRecordProps) {
  const id = useId();
  const [openYear, setOpenYear] = useState<string | null>(null);
  return (
    <div class="record">
      <h4>
        <RecordVerdict held={term.held} scored={term.scored} />
      </h4>
      <table>
        <caption class="sr-only">Campus days needed in past years for the {term.label} modules</caption>
        <thead>
          <tr>
            <th scope="col" class="record-year">
              Year
            </th>
            {weekdays.map((day) => (
              <th key={day} scope="col" class="record-day" aria-label={WEEKDAY_LONG[day]}>
                {WEEKDAY_SHORT[day]}
              </th>
            ))}
            <th scope="col" class="record-result">
              Result
            </th>
            <th scope="col" class="record-hours">
              <span class="hours">
                <span class="hours-title">Class hours a week during work</span>
                <span class="hours-column" aria-hidden="true">
                  Average
                </span>
                <span class="hours-column" aria-hidden="true">
                  Busiest
                </span>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {term.years.map((year) => {
            if (year.kind === "no-data") return <MissingYear key={year.year} year={year} weekdays={weekdays} />;
            const open = openYear === year.year;
            const detailId = `${id}-${year.year}`;
            return (
              <Fragment key={year.year}>
                <tr>
                  <th scope="row">{formatYear(year.year)}</th>
                  {weekdays.map((day) => (
                    <RecordDay key={day} year={year} day={day} />
                  ))}
                  <td class="record-result" data-verdict={year.verdict}>
                    {year.clashes.length === 0 ? (
                      RESULT[year.verdict]
                    ) : (
                      <button
                        type="button"
                        class="clash-toggle"
                        aria-expanded={open}
                        aria-controls={open ? detailId : undefined}
                        aria-label={`Clash in ${formatYear(year.year)}, details`}
                        onClick={() => setOpenYear(open ? null : year.year)}
                      >
                        Clash
                        <Icon name="chevron" />
                      </button>
                    )}
                  </td>
                  <td class="record-hours">
                    <span class="hours">
                      <span>
                        <span class="hours-label">Average </span>
                        {year.workHours.toFixed(1)}
                      </span>
                      <span>
                        <span class="hours-label">Busiest </span>
                        {year.busiestWeekHours.toFixed(1)}
                      </span>
                    </span>
                  </td>
                </tr>
                {open && (
                  <tr id={detailId} class="clash-detail">
                    <td colSpan={weekdays.length + 3}>
                      <ClashDetail clashes={year.clashes} modules={term.modules} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {hasOccasionalDays(term) && (
        <p class="field-note record-note">
          A number means classes in only that many weeks. It does not count as a campus day.
        </p>
      )}
      {hasMeetings && <MeetingOverlap years={term.years} />}
    </div>
  );
}

function MissingYear({ year, weekdays }: { year: MissingYearView; weekdays: readonly DayNumber[] }) {
  return (
    <tr>
      <th scope="row">{formatYear(year.year)}</th>
      <td colSpan={weekdays.length} class="record-missing">
        <span>{year.missing.join(", ")}</span>
      </td>
      <td class="record-result" colSpan={2}>
        No timetable
      </td>
    </tr>
  );
}

function ClashDetail({ clashes, modules }: { clashes: ClashView[]; modules: ModuleView[] }) {
  const nameOf = (code: string): string => {
    const module = modules.find((candidate) => candidate.code === code);
    return module ? `${module.title} (${code})` : code;
  };
  return (
    <ul>
      {clashes.map((clash) => (
        <li key={`${clash.modules.join()} ${clash.day} ${clash.start}`}>
          <strong>
            {WEEKDAY_LONG[clash.day]} {clash.start} to {clash.end}, in {clash.weeks} weeks
          </strong>
          <span>
            {nameOf(clash.modules[0])} and {nameOf(clash.modules[1])}
          </span>
        </li>
      ))}
    </ul>
  );
}

export type RecordOverviewProps = {
  terms: TermView[];
  weekdays: readonly DayNumber[];
  maxDays: number;
  hasMeetings: boolean;
  onOpenTerm: (term: TermView["id"]) => void;
};

export function RecordOverview({ terms, weekdays, maxDays, hasMeetings, onOpenTerm }: RecordOverviewProps) {
  return (
    <section class="overview" aria-labelledby="overview-title">
      <h2 id="overview-title">Past years at a glance</h2>
      <ul class="overview-terms">
        {terms.map((term) => (
          <li key={term.id}>
            <button type="button" class="overview-term" onClick={() => onOpenTerm(term.id)}>
              <span class="overview-text">
                <span class="overview-label">{term.label}</span>
                {term.modules.length === 0 ? (
                  <span class="verdict" data-tone="unknown">
                    <span>{NOT_PLANNED}</span>
                  </span>
                ) : (
                  <RecordVerdict held={term.held} scored={term.scored} short />
                )}
                {term.violations.some((violation) => violation.severity === "error") && (
                  <span class="verdict" data-tone="failed">
                    <Icon name="stop" />
                    <span>Rule broken</span>
                  </span>
                )}
              </span>
              <OverviewGrid term={term} weekdays={weekdays} />
            </button>
          </li>
        ))}
      </ul>
      <div class="overview-key">
        <p>
          10–17 means the first class starts at 10:00 and the last ends by 17:00. There can be free hours in between.
          {hasMeetings && " Your meetings do not change these results. Each term below lists the overlaps."}
        </p>
        <ul>
          <li>
            <Cell mark="fits" />
            Fitted: {maxDays} days or fewer, no clash
          </li>
          <li>
            <Cell mark="too-many-days" />
            More than {maxDays} days
          </li>
          <li>
            <Cell mark="clash-day" />
            Clash: two classes at the same time
          </li>
          {terms.some(hasOccasionalDays) && (
            <li>
              <Cell mark="occasional" />
              Only 1 to 3 weeks, not counted as a campus day
            </li>
          )}
          <li>
            <span class="cell cell-missing" />
            No timetable that year
          </li>
        </ul>
      </div>
    </section>
  );
}

function OverviewGrid({ term, weekdays }: { term: TermView; weekdays: readonly DayNumber[] }) {
  if (term.modules.length === 0) return <span class="overview-unplanned" aria-hidden="true" />;
  return (
    <span class="overview-grid" style={{ "--weekdays": weekdays.length }} aria-hidden="true">
      <span />
      {weekdays.map((day) => (
        <span key={day} class="overview-day">
          {WEEKDAY_SHORT[day]}
        </span>
      ))}
      {term.years.map((year) => (
        <Fragment key={year.year}>
          <span class="overview-year">{formatYear(year.year)}</span>
          {year.kind === "no-data" ? (
            <span class="cell cell-missing">No timetable</span>
          ) : (
            weekdays.map((day) => {
              const times = year.dayTimes.find((entry) => entry.day === day);
              return (
                <Cell key={day} mark={markFor(year, day)}>
                  {times && formatHourSpan(times)}
                </Cell>
              );
            })
          )}
        </Fragment>
      ))}
    </span>
  );
}
