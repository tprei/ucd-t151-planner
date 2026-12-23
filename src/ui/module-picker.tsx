import type { TargetedKeyboardEvent } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import {
  campusHoursFact,
  countOf,
  deliveryLabel,
  fixedOverlapFact,
  subjectName,
  subjectOutsideComputerScience,
  type Fact,
} from "./format.ts";
import { Icon } from "./icons.tsx";
import { OnlineTag } from "./online-tag.tsx";
import type { CandidateView, PickerView } from "./view-models.ts";

type CandidateGroup = { title: string; entries: { candidate: CandidateView; index: number }[] };

function groupTitle({ held, scored }: CandidateView): string {
  if (scored === 0) return "No past timetable";
  if (held === 0) return "Did not fit in any past year";
  return held === scored ? "Fitted every past year with a timetable" : "Fitted some past years";
}

function groupCandidates(candidates: CandidateView[]): CandidateGroup[] {
  const groups: CandidateGroup[] = [];
  candidates.forEach((candidate, index) => {
    const title = groupTitle(candidate);
    const last = groups.at(-1);
    if (last?.title === title) last.entries.push({ candidate, index });
    else groups.push({ title, entries: [{ candidate, index }] });
  });
  return groups;
}

function matchesQuery(candidate: CandidateView, words: string[]): boolean {
  const text = `${candidate.code} ${candidate.title} ${subjectName(candidate.code) ?? ""}`.toLowerCase();
  return words.every((word) => text.includes(word));
}

export type ModulePickerProps = {
  picker: PickerView;
  onChoose: (code: string) => void;
  onClose: () => void;
};

export function ModulePicker({ picker, onChoose, onClose }: ModulePickerProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const matches = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return picker.candidates.filter((candidate) => matchesQuery(candidate, words));
  }, [picker.candidates, query]);
  const groups = useMemo(() => groupCandidates(matches), [matches]);
  const showOverlaps = picker.candidates.some((candidate) => (candidate.fixedMeetingWeeks ?? 0) > 0);

  const listId = `${id}-list`;
  const optionId = (index: number): string => `${id}-option-${index}`;
  const active = matches[activeIndex];

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    input.current?.focus();
    return () => element?.close();
  }, []);

  const search = (value: string): void => {
    setQuery(value);
    setActiveIndex(0);
  };

  const moveTo = (index: number): void => {
    const next = Math.max(0, Math.min(index, matches.length - 1));
    setActiveIndex(next);
    document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: TargetedKeyboardEvent<HTMLInputElement>): void => {
    if (event.isComposing) return;
    const steps: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6 };
    const step = steps[event.key];
    if (step !== undefined) {
      event.preventDefault();
      moveTo(activeIndex + step);
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      onChoose(active.code);
    }
  };

  const title = picker.replacing === null ? "Add a module" : `Replace ${picker.replacing.title}`;

  return (
    <dialog
      ref={dialog}
      class="picker"
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div class="picker-frame">
        <header class="picker-head">
          <div class="picker-title">
            <h2 id={`${id}-title`}>{title}</h2>
            <p>{picker.termLabel}</p>
          </div>
          <button type="button" class="button button-quiet" onClick={onClose}>
            <Icon name="cross" />
            Close
          </button>
          {picker.candidates.length > 0 && (
            <div class="picker-search">
              <Icon name="search" />
              <input
                ref={input}
                type="text"
                role="combobox"
                aria-label="Search by title, code or subject"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={active ? optionId(activeIndex) : undefined}
                aria-describedby={`${id}-scope`}
                autocomplete="off"
                autocapitalize="none"
                spellcheck={false}
                enterkeyhint="done"
                placeholder="Title, code or subject"
                value={query}
                onInput={(event) => search(event.currentTarget.value)}
                onKeyDown={onKeyDown}
              />
            </div>
          )}
          {picker.candidates.length > 0 && (
            <p id={`${id}-scope`} class="picker-scope">
              Campus hours are for the module alone. The other results are for the whole term with that module in it.
            </p>
          )}
        </header>
        <p class="sr-only" role="status">
          {query === "" ? "" : `${countOf(matches.length, "module")} found`}
        </p>
        {matches.length === 0 ? (
          <PickerEmpty
            query={query}
            replacing={picker.replacing !== null}
            onClear={() => {
              search("");
              input.current?.focus();
            }}
          />
        ) : (
          <div
            id={listId}
            class="picker-list"
            role="listbox"
            aria-label="Modules"
            tabIndex={-1}
            data-overlaps={showOverlaps}
          >
            <div class="picker-columns" aria-hidden="true">
              <span>Module</span>
              <span>Years fitted</span>
              <span>Campus hours a week</span>
              <span>Campus days a week</span>
              {showOverlaps && <span>Fixed meeting overlaps a term</span>}
            </div>
            {groups.map((group, groupIndex) => (
              <div key={group.title} role="group" aria-labelledby={`${id}-group-${groupIndex}`}>
                <h3 id={`${id}-group-${groupIndex}`} role="presentation">
                  {group.title}
                </h3>
                {group.entries.map(({ candidate, index }) => (
                  <CandidateOption
                    key={candidate.code}
                    id={optionId(index)}
                    candidate={candidate}
                    active={index === activeIndex}
                    showOverlaps={showOverlaps}
                    onPoint={() => setActiveIndex(index)}
                    onChoose={() => onChoose(candidate.code)}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}

type CandidateOptionProps = {
  id: string;
  candidate: CandidateView;
  active: boolean;
  showOverlaps: boolean;
  onPoint: () => void;
  onChoose: () => void;
};

function CandidateOption({ id, candidate, active, showOverlaps, onPoint, onChoose }: CandidateOptionProps) {
  const { code, title, credits, delivery, approvalRequired, held, scored, averageDays } = candidate;
  const { campusHoursPerWeek, fixedMeetingWeeks, teachingNote } = candidate;
  const online = delivery === "Online";
  const subject = subjectOutsideComputerScience(code);
  return (
    <div
      id={id}
      class="option"
      role="option"
      aria-selected={active}
      onPointerMove={active ? undefined : onPoint}
      onClick={onChoose}
    >
      <div class="option-name">{title}</div>
      <div class="option-meta">
        {online && <OnlineTag campusHoursPerWeek={campusHoursPerWeek} />}
        <span>{code}</span>
        {subject !== undefined && <span>{subject}</span>}
        <span>{credits} credits</span>
        {!online && <span>{deliveryLabel(delivery)}</span>}
        {approvalRequired && <span class="tag">Needs approval</span>}
      </div>
      <div class="option-facts">
        {scored > 0 && (
          <span class="option-record">
            <span class="pips" aria-hidden="true">
              {Array.from({ length: scored }, (_, index) => (
                <span key={index} data-held={index < held} />
              ))}
            </span>
            <OptionFact short={`${held} of ${scored}`} full={`${held} of ${countOf(scored, "year")}`} />
          </span>
        )}
        <strong class="option-hours">
          <OptionFact {...campusHoursFact(delivery, campusHoursPerWeek)} />
        </strong>
        {averageDays !== null && (
          <span class="option-days">
            <OptionFact short={averageDays.toFixed(1)} full={`${averageDays.toFixed(1)} days a week`} />
          </span>
        )}
        {showOverlaps && scored > 0 && (
          <span class="option-overlaps">
            <OptionFact {...fixedOverlapFact(fixedMeetingWeeks)} />
          </span>
        )}
      </div>
      {teachingNote !== null && <p class="module-hours">{teachingNote}</p>}
    </div>
  );
}

function OptionFact({ short, full }: Fact) {
  return (
    <>
      <span class="fact-short" aria-hidden="true">
        {short}
      </span>
      <span class="fact-full">{full}</span>
    </>
  );
}

function PickerEmpty({ query, replacing, onClear }: { query: string; replacing: boolean; onClear: () => void }) {
  if (query === "") {
    return (
      <div class="picker-empty">
        <p>
          {replacing
            ? "No other module can take this place without breaking a course rule."
            : "No module can be added to this term without breaking a course rule."}
        </p>
      </div>
    );
  }
  return (
    <div class="picker-empty">
      <p>No module matches "{query.trim()}".</p>
      <button type="button" class="button" onClick={onClear}>
        Clear search
      </button>
    </div>
  );
}
