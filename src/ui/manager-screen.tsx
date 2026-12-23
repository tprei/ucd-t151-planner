import { compareFlexibility, FlexibilityTag } from "./flexibility-tag.tsx";
import {
  countOf,
  formatDateRange,
  formatDayRange,
  formatMonth,
  formatNumberRange,
  LIST,
  NOT_PLANNED,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
} from "./format.ts";
import { Icon } from "./icons.tsx";
import type {
  CapstoneRoute,
  ManagerTermView,
  ManagerView,
  MeetingAskView,
  MeetingView,
  PlannerActions,
} from "./view-models.ts";

type NumberRange = { min: number; max: number };

const FULL_TIME_CREDITS = 30;
const NO_TIMETABLE = "No past timetable";

const CAPSTONE_TEXT: Readonly<Record<CapstoneRoute, string>> = {
  dissertation: "A dissertation, with supervisor meetings and no weekly classes.",
  internship: "An internship: a 500-hour work placement and 100 more hours of study.",
  "team-project": "A team project, with sessions on campus during the summer.",
  undecided: "Not decided yet. It will be a dissertation, an internship or a team project.",
};

function overall(ranges: (NumberRange | null)[]): NumberRange | null {
  const known = ranges.filter((range) => range !== null);
  if (known.length === 0) return null;
  return { min: Math.min(...known.map(({ min }) => min)), max: Math.max(...known.map(({ max }) => max)) };
}

function rangeText(range: NumberRange, digits: number, unit: string): string {
  if (range.max === 0) return "None";
  if (range.min === 0) return `Up to ${range.max.toFixed(digits)}${unit}`;
  return `${formatNumberRange(range, digits)}${unit}`;
}

function studyLoadText(credits: NumberRange, everyTermPlanned: boolean): string {
  const amount = `${formatNumberRange(credits, 0)} credits`;
  if (!everyTermPlanned) return `${amount} in each planned term`;
  return credits.min === credits.max ? `${amount} each term` : `${amount} a term`;
}

export type ManagerScreenProps = {
  manager: ManagerView;
  meetings: MeetingView[];
  actions: Pick<PlannerActions, "print">;
  onOpenMeetings: () => void;
};

export function ManagerScreen({ manager, meetings, actions, onOpenMeetings }: ManagerScreenProps) {
  const { terms, meetingAsks, usualDays, workWindow, capstone, creditsPerTrimester } = manager;
  const start = terms.at(0)?.teaching.start ?? capstone.timing.start;
  const days = overall(terms.map((term) => term.campusDays));
  const hours = overall(terms.map((term) => term.workHours));
  const busiestWeek = Math.max(0, ...terms.map((term) => term.busiestWeekHours ?? 0));
  const hasPastYears = usualDays.length > 0;
  const hasMeetingsToKeep = meetings.some((meeting) => meeting.flexibility !== "optional");
  return (
    <div class="screen screen-document">
      <div class="document-bar">
        {meetings.length === 0 && (
          <p>
            Your work meetings are not on this page yet.{" "}
            <button type="button" class="link" onClick={onOpenMeetings}>
              Add meetings
            </button>
          </p>
        )}
        <button type="button" class="button button-primary" onClick={actions.print}>
          <Icon name="printer" />
          Print or save as PDF
        </button>
      </div>
      <article class="document">
        <header>
          <h1 id="screen-title" tabIndex={-1}>
            Part-time master's degree at UCD
          </h1>
          <p>
            I plan to study for an MSc in Computer Science at University College Dublin from {formatMonth(start)} to{" "}
            {formatMonth(capstone.timing.end)}, and keep my full-time job.
          </p>
        </header>
        {creditsPerTrimester !== null && (
          <dl class="document-facts">
            <div>
              <dt>Days on campus</dt>
              <dd>
                {days === null ? NO_TIMETABLE : rangeText(days, 0, days.max === 1 ? " day a week" : " days a week")}
              </dd>
              <dd class="document-note">Only in weeks with classes</dd>
              {terms.some((term) => term.occasionalDays.length > 0) && (
                <dd class="document-note">Plus a few single days in some terms</dd>
              )}
            </div>
            <div>
              <dt>
                Class hours during work, {workWindow.start} to {workWindow.end}
              </dt>
              <dd>{hours === null ? NO_TIMETABLE : rangeText(hours, 1, " hours in an average week")}</dd>
              {busiestWeek > 0 && (
                <dd class="document-note">Up to {busiestWeek.toFixed(1)} hours in the busiest week</dd>
              )}
              <dd class="document-note">Travel time not included</dd>
            </div>
            <div>
              <dt>Study load</dt>
              <dd>
                {studyLoadText(
                  creditsPerTrimester,
                  terms.every((term) => term.credits > 0),
                )}
              </dd>
              <dd class="document-note">Full-time is {FULL_TIME_CREDITS} credits</dd>
            </div>
          </dl>
        )}
        {hasPastYears && <UsualDays days={usualDays} />}
        <section class="table-section">
          <h2>Term by term</h2>
          <TermTable
            terms={terms}
            showCredits={creditsPerTrimester !== null && creditsPerTrimester.min !== creditsPerTrimester.max}
          />
          {hasPastYears && (
            <p>
              Days and hours are what the same modules needed in past years. The busiest week is the highest of all those
              years.
            </p>
          )}
        </section>
        {meetingAsks.length > 0 && <MeetingAsks asks={meetingAsks} terms={terms} />}
        {meetingAsks.length === 0 && hasPastYears && hasMeetingsToKeep && (
          <section>
            <h2>Meetings</h2>
            <p>In past timetables, classes overlapped none of my regular meetings for more than 2 weeks in a term.</p>
          </section>
        )}
        <div class="document-end">
          <section>
            <h2>Final project, {formatDateRange(capstone.timing)}</h2>
            <p>{CAPSTONE_TEXT[capstone.selected]}</p>
          </section>
          <section>
            <h2>When I will know the exact days</h2>
            <p>The real timetable is expected by late August each year. I will confirm my days then.</p>
          </section>
        </div>
      </article>
    </div>
  );
}

function UsualDays({ days }: { days: ManagerView["usualDays"] }) {
  return (
    <section>
      <h2>Usual campus days</h2>
      <ul class="usual-days" style={{ "--weekdays": days.length }}>
        {days.map(({ day, share }) => {
          const percent = `${Math.round(share * 100)}%`;
          return (
            <li key={day}>
              <span>{WEEKDAY_LONG[day]}</span>
              <strong>{percent}</strong>
              <span class="share-bar" aria-hidden="true">
                <span style={{ inlineSize: percent }} />
              </span>
            </li>
          );
        })}
      </ul>
      <p>The share of past terms when the same modules had classes on that day in more than 3 weeks.</p>
    </section>
  );
}

type MeetingAsksProps = { asks: ManagerView["meetingAsks"]; terms: ManagerTermView[] };

function MeetingAsks({ asks, terms }: MeetingAsksProps) {
  const ordered = asks.toSorted(
    (a, b) => compareFlexibility(a.flexibility, b.flexibility) || a.day - b.day || a.start.localeCompare(b.start),
  );
  return (
    <section class="table-section">
      <h2>Meetings to agree with you</h2>
      <p>
        The numbers show how many past years had classes at that time in more than 2 weeks of the term. If this happens
        again, can I miss or move the meeting?
      </p>
      <table class="asks-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              Meeting
            </th>
            <th scope="col" role="columnheader">
              When
            </th>
            <th scope="col" role="columnheader">
              Type
            </th>
            {terms.map(({ label }) => (
              <th key={label} scope="col" role="columnheader" class="asks-term">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {ordered.map((ask, index) => (
            <tr key={`${ask.label} ${ask.day} ${ask.start} ${ask.end}`} role="row">
              <th scope="row" role="rowheader">
                {ask.label}
              </th>
              <td role="cell" class="asks-when">
                {WEEKDAY_SHORT[ask.day]} {ask.start} to {ask.end}
              </td>
              <td role="cell" class="asks-type">
                <FlexibilityTag flexibility={ask.flexibility} />
              </td>
              {terms.map((term) => {
                if (term.basedOnYears > 0) {
                  return (
                    <AskTerm
                      key={term.label}
                      label={term.label}
                      hit={ask.terms.find((affected) => affected.label === term.label)}
                    />
                  );
                }
                if (index > 0) return null;
                return (
                  <td key={term.label} role="cell" class="asks-unknown" rowSpan={ordered.length}>
                    {term.credits === 0 ? NOT_PLANNED : NO_TIMETABLE}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

type AskTermProps = { label: string; hit: MeetingAskView["terms"][number] | undefined };

function AskTerm({ label, hit }: AskTermProps) {
  if (hit === undefined) {
    return (
      <td role="cell" class="asks-term" data-affected="false">
        <span class="sr-only">None</span>
      </td>
    );
  }
  return (
    <td role="cell" class="asks-term" data-affected="true">
      <span class="asks-label">{label}</span>
      <span class="asks-count">
        {hit.yearsHit} of {hit.yearsScored}
        <span class="asks-unit"> {hit.yearsScored === 1 ? "year" : "years"}</span>
      </span>
      <span class="share-bar" aria-hidden="true">
        <span style={{ inlineSize: `${(hit.yearsHit / hit.yearsScored) * 100}%` }} />
      </span>
    </td>
  );
}

type TermTableProps = { terms: ManagerTermView[]; showCredits: boolean };

function TermTable({ terms, showCredits }: TermTableProps) {
  return (
    <table class="document-table" role="table">
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" rowSpan={2} role="columnheader">
            Term
          </th>
          <th scope="col" rowSpan={2} role="columnheader">
            Class dates
          </th>
          <th scope="col" rowSpan={2} role="columnheader">
            Exam period
          </th>
          {showCredits && (
            <th scope="col" rowSpan={2} role="columnheader">
              Credits
            </th>
          )}
          <th scope="col" rowSpan={2} role="columnheader">
            Campus days a week
          </th>
          <th scope="colgroup" colSpan={2} role="columnheader">
            Class hours during work
          </th>
          <th scope="col" rowSpan={2} role="columnheader">
            Past years checked
          </th>
        </tr>
        <tr role="row">
          <th scope="col" role="columnheader">
            Average week
          </th>
          <th scope="col" role="columnheader">
            Busiest week
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {terms.map((term) => (
          <tr key={term.label} role="row">
            <th scope="row" role="rowheader">
              {term.label}
            </th>
            <td role="cell" class="document-dates" data-label="Class dates">
              {formatDayRange(term.teaching)}
            </td>
            <td role="cell" class="document-dates" data-label="Exam period">
              {formatDayRange(term.exams)}
            </td>
            {term.credits === 0 ? (
              <td role="cell" class="document-gap" colSpan={showCredits ? 5 : 4}>
                {NOT_PLANNED}
              </td>
            ) : (
              <>
                {showCredits && (
                  <td role="cell" data-label="Credits">
                    {term.credits}
                  </td>
                )}
                <TermResults term={term} />
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TermResults({ term }: { term: ManagerTermView }) {
  const { campusDays, workHours, busiestWeekHours, occasionalDays, basedOnYears } = term;
  if (campusDays === null || workHours === null || busiestWeekHours === null) {
    return (
      <td role="cell" class="document-gap" colSpan={4}>
        {NO_TIMETABLE}
      </td>
    );
  }
  return (
    <>
      <td role="cell" data-label="Campus days a week">
        {rangeText(campusDays, 0, "")}
        {occasionalDays.length > 0 && (
          <span class="table-note">
            plus up to {LIST.format(occasionalDays.map(({ day, weeks }) => countOf(weeks, WEEKDAY_LONG[day])))}
          </span>
        )}
      </td>
      <td role="cell" data-label="Class hours during work, average week">
        {rangeText(workHours, 1, "")}
      </td>
      <td role="cell" data-label="Class hours during work, busiest week">
        {busiestWeekHours === 0 ? "None" : busiestWeekHours.toFixed(1)}
      </td>
      <td role="cell" data-label="Past years checked">
        {basedOnYears}
      </td>
    </>
  );
}
