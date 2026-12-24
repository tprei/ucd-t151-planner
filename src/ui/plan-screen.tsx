import { useEffect, useRef, useState } from "preact/hooks";
import { CreditLimits } from "./credit-limits.tsx";
import { formatDate } from "./format.ts";
import { ModulePicker } from "./module-picker.tsx";
import { PlanSettings } from "./plan-settings.tsx";
import { PlanToolbar } from "./plan-toolbar.tsx";
import { Schedule } from "./schedule.tsx";
import { TermSection, termTitleId } from "./term-section.tsx";
import type { DayNumber, PickerView, PlannerActions, PlanView, TermId, TermView } from "./view-models.ts";
import { ViolationList } from "./violation-list.tsx";
import { RecordOverview } from "./year-record.tsx";

const WORKING_WEEK: readonly DayNumber[] = [1, 2, 3, 4, 5];
const WEEK_WITH_SATURDAY: readonly DayNumber[] = [1, 2, 3, 4, 5, 6];

const STUDY_YEARS = [
  { title: "Year 1", prefix: "y1" },
  { title: "Year 2", prefix: "y2" },
  { title: "Year 3", prefix: "y3" },
] as const;

function usesSaturday(terms: TermView[]): boolean {
  return terms.some((term) =>
    term.years.some(
      (year) =>
        year.kind === "scored" && (year.days.includes(6) || year.occasionalDays.some((entry) => entry.day === 6)),
    ),
  );
}

function goToTerm(term: TermId): void {
  const title = document.getElementById(termTitleId(term));
  title?.focus({ preventScroll: true });
  title?.scrollIntoView({ block: "start" });
}

export type PlanScreenProps = {
  plan: PlanView;
  picker: PickerView | null;
  isEdited: boolean;
  actions: PlannerActions;
  onOpenMeetings: () => void;
};

export function PlanScreen({ plan, picker, isEdited, actions, onOpenMeetings }: PlanScreenProps) {
  const [announcement, setAnnouncement] = useState("");
  const trigger = useRef<HTMLElement | null>(null);
  const pickerTerm = useRef<TermId | null>(null);
  const weekdays = usesSaturday(plan.terms) ? WEEK_WITH_SATURDAY : WORKING_WEEK;
  const hasMeetings = plan.meetings.length > 0;

  useEffect(() => {
    if (picker !== null) {
      pickerTerm.current = picker.term;
      return;
    }
    const term = pickerTerm.current;
    if (term === null) return;
    pickerTerm.current = null;
    const target = trigger.current?.isConnected ? trigger.current : document.getElementById(termTitleId(term));
    target?.focus();
  }, [picker]);

  const openPicker = (term: TermId, replacing: string | null, element: HTMLElement): void => {
    trigger.current = element;
    actions.openPicker(term, replacing);
  };

  const choose = (open: PickerView, code: string): void => {
    const title = open.candidates.find((candidate) => candidate.code === code)?.title ?? code;
    setAnnouncement(
      open.replacing === null
        ? `${title} added to ${open.termLabel}`
        : `${open.replacing.title} replaced with ${title}`,
    );
    actions.chooseCandidate(code);
  };

  const remove = (term: TermView, code: string): void => {
    const title = term.modules.find((module) => module.code === code)?.title ?? code;
    setAnnouncement(`${title} removed from ${term.label}`);
    actions.removeModule(term.id, code);
    document.getElementById(termTitleId(term.id))?.focus({ preventScroll: true });
  };

  return (
    <div class="plan">
      <header class="screen-head">
        <h1 id="screen-title" tabIndex={-1}>
          Module plan
        </h1>
        <PlanToolbar isEdited={isEdited} actions={actions} />
        <p class="screen-intro">
          UCD makes a new timetable every year and publishes it by late August. The results here are from past years
          only. From 2025/26 to 2026/27, just 19 of 50 module timetables stayed the same.
        </p>
      </header>
      <div class="plan-rail">
        <div class="plan-rail-content">
          <PlanSettings plan={plan} isEdited={isEdited} actions={actions} onOpenMeetings={onOpenMeetings} />
          <CreditLimits caps={plan.caps} />
        </div>
      </div>
      <div class="plan-main">
        <ViolationList violations={plan.planViolations} />
        <Schedule
          terms={plan.terms}
          timetableYears={plan.timetableYears}
          weekdays={weekdays}
          meetings={plan.meetings}
        />
        <RecordOverview
          terms={plan.terms}
          weekdays={weekdays}
          maxDays={plan.maxDays}
          hasMeetings={hasMeetings}
          onOpenTerm={goToTerm}
        />
        {STUDY_YEARS.map(({ title, prefix }) => {
          const terms = plan.terms.filter((term) => term.id.startsWith(prefix));
          if (terms.length === 0) return null;
          return (
            <section key={prefix} class="study-year" aria-labelledby={`${prefix}-title`}>
              <h2 id={`${prefix}-title`}>{title}</h2>
              {terms.map((term) => (
                <TermSection
                  key={term.id}
                  term={term}
                  weekdays={weekdays}
                  hasMeetings={hasMeetings}
                  onOpenPicker={openPicker}
                  onRemove={remove}
                />
              ))}
            </section>
          );
        })}
        <p class="data-date">Module data read from UCD on {formatDate(plan.dataCapturedAt)}.</p>
      </div>
      <p class="sr-only" role="status">
        {announcement}
      </p>
      {picker !== null && (
        <ModulePicker
          key={`${picker.term} ${picker.replacing?.code}`}
          picker={picker}
          onChoose={(code) => choose(picker, code)}
          onClose={actions.closePicker}
        />
      )}
    </div>
  );
}
