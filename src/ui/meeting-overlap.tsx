import { compareFlexibility, FlexibilityTag } from "./flexibility-tag.tsx";
import { formatYear, WEEKDAY_SHORT } from "./format.ts";
import type { DayNumber, MeetingFlexibility, MeetingHitView, YearView } from "./view-models.ts";

type OverlapRow = {
  key: string;
  label: string;
  day: DayNumber;
  flexibility: MeetingFlexibility;
  weeksByYear: Map<string, number>;
};

function overlapRows(years: YearView[]): OverlapRow[] {
  const rows = new Map<string, OverlapRow>();
  for (const year of years) {
    if (year.kind === "no-data") continue;
    const seen = new Map<string, number>();
    for (const { label, day, flexibility, weeks } of year.meetingHits) {
      const name = `${flexibility} ${day} ${label}`;
      const repeat = seen.get(name) ?? 0;
      seen.set(name, repeat + 1);
      const key = `${name} ${repeat}`;
      let row = rows.get(key);
      if (row === undefined) {
        row = { key, label, day, flexibility, weeksByYear: new Map() };
        rows.set(key, row);
      }
      row.weeksByYear.set(year.year, weeks);
    }
  }
  return Array.from(rows.values()).sort(
    (a, b) => compareFlexibility(a.flexibility, b.flexibility) || a.day - b.day || a.label.localeCompare(b.label),
  );
}

export type MeetingOverlapProps = { years: YearView[] };

export function MeetingOverlap({ years }: MeetingOverlapProps) {
  if (years.every((year) => year.kind === "no-data")) return null;
  const rows = overlapRows(years);
  if (rows.length === 0) return <p class="overlap-none">No class overlapped your meetings in these years.</p>;
  return (
    <table class="overlap">
      <caption>Weeks when a class overlapped a meeting</caption>
      <thead>
        <tr>
          <th scope="col">Meeting</th>
          {years.map(({ year }) => (
            <th key={year} scope="col" class="overlap-year" aria-label={formatYear(year)}>
              {formatYear(year).slice(2)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, label, day, flexibility, weeksByYear }) => (
          <tr key={key} data-flexibility={flexibility}>
            <th scope="row">
              <span class="overlap-name">{label}</span>
              <span class="overlap-facts">
                <FlexibilityTag flexibility={flexibility} />
                {WEEKDAY_SHORT[day]}
              </span>
            </th>
            {years.map((year) => (
              <td key={year.year} class="overlap-year">
                <OverlapCell year={year} weeks={weeksByYear.get(year.year)} flexibility={flexibility} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type OverlapCellProps = {
  year: YearView;
  weeks: MeetingHitView["weeks"] | undefined;
  flexibility: MeetingFlexibility;
};

function OverlapCell({ year, weeks, flexibility }: OverlapCellProps) {
  if (year.kind === "no-data") {
    return (
      <span class="weeks weeks-missing">
        <span class="sr-only">No timetable</span>
      </span>
    );
  }
  if (weeks === undefined) {
    return (
      <span class="weeks">
        <span class="sr-only">None</span>
      </span>
    );
  }
  return (
    <span class="weeks" data-flexibility={flexibility}>
      {weeks}
    </span>
  );
}
