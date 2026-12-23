import { formatDayRange, NOT_PLANNED } from "./format.ts";
import { Icon } from "./icons.tsx";
import { ModuleRow, UnknownModuleRow } from "./module-row.tsx";
import type { DayNumber, TermId, TermView } from "./view-models.ts";
import { ViolationList } from "./violation-list.tsx";
import { YearRecord } from "./year-record.tsx";

export function termTitleId(term: TermId): string {
  return `term-${term}-title`;
}

export type TermSectionProps = {
  term: TermView;
  weekdays: readonly DayNumber[];
  hasMeetings: boolean;
  onOpenPicker: (term: TermId, replacing: string | null, trigger: HTMLElement) => void;
  onRemove: (term: TermView, code: string) => void;
};

export function TermSection({ term, weekdays, hasMeetings, onOpenPicker, onRemove }: TermSectionProps) {
  const empty = term.modules.length === 0;
  return (
    <section class="term" aria-labelledby={termTitleId(term.id)}>
      <header class="term-head">
        <h3 id={termTitleId(term.id)} tabIndex={-1}>
          {term.label}
        </h3>
        <dl class="term-facts">
          <div>
            <dt>Class dates</dt>
            <dd>{formatDayRange(term.teaching)}</dd>
          </div>
          {term.studyBreak !== null && (
            <div>
              <dt>Study break</dt>
              <dd>{formatDayRange(term.studyBreak)}</dd>
            </div>
          )}
          <div>
            <dt>Exam period</dt>
            <dd>{formatDayRange(term.exams)}</dd>
          </div>
          {!empty && (
            <div>
              <dt>Credits</dt>
              <dd>{term.credits}</dd>
            </div>
          )}
          {!empty && (
            <div>
              <dt>Study time with classes</dt>
              <dd>About {Math.round(term.effortHoursPerWeek)} h a week</dd>
            </div>
          )}
        </dl>
      </header>
      <ViolationList violations={term.violations} />
      <div class="term-body">
        <div class="term-modules">
          {(!empty || term.unknownCodes.length > 0) && (
            <ul class="modules">
              {term.modules.map((module) => (
                <ModuleRow
                  key={module.code}
                  module={module}
                  onReplace={(trigger) => onOpenPicker(term.id, module.code, trigger)}
                  onRemove={() => onRemove(term, module.code)}
                />
              ))}
              {term.unknownCodes.map((code) => (
                <UnknownModuleRow key={code} code={code} onRemove={() => onRemove(term, code)} />
              ))}
            </ul>
          )}
          {empty && <p class="term-empty">{NOT_PLANNED}</p>}
          <button
            type="button"
            class="button"
            aria-label={`Add a module to ${term.label}`}
            onClick={(event) => onOpenPicker(term.id, null, event.currentTarget)}
          >
            <Icon name="plus" />
            Add a module
          </button>
        </div>
        {!empty && <YearRecord term={term} weekdays={weekdays} hasMeetings={hasMeetings} />}
      </div>
    </section>
  );
}
