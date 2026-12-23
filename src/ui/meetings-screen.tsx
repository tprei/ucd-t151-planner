import { useEffect, useId, useRef, useState } from "preact/hooks";
import { FLEXIBILITIES, FlexibilityTag } from "./flexibility-tag.tsx";
import { LIST, WEEKDAY_LONG, WEEKDAY_SHORT } from "./format.ts";
import { Icon } from "./icons.tsx";
import { SegmentedControl } from "./segmented-control.tsx";
import { TimeRange, timeOrderError } from "./time-range.tsx";
import type { DayNumber, MeetingFlexibility, MeetingView, PlannerActions } from "./view-models.ts";

const DAYS: readonly DayNumber[] = [1, 2, 3, 4, 5, 6];
const WORKING_WEEK: readonly DayNumber[] = [1, 2, 3, 4, 5];
const LONGEST_NAME = 60;
const USUAL_MINUTES = 30;
const LAST_MINUTE_OF_DAY = 23 * 60 + 59;

export type MeetingDraft = {
  label: string;
  days: DayNumber[];
  start: string;
  end: string;
  flexibility: MeetingFlexibility;
};

export type MeetingDrafts = {
  adding: MeetingDraft;
  editing: { meeting: MeetingView; draft: MeetingDraft } | null;
};

const NEW_MEETING: MeetingDraft = { label: "", days: [], start: "", end: "", flexibility: "fixed" };

export const NO_MEETING_DRAFTS: MeetingDrafts = { adding: NEW_MEETING, editing: null };

function draftOf({ label, day, start, end, flexibility }: MeetingView): MeetingDraft {
  return { label, days: [day], start, end, flexibility };
}

function sameDraft(a: MeetingDraft, b: MeetingDraft): boolean {
  return (
    a.label === b.label &&
    a.days.join() === b.days.join() &&
    a.start === b.start &&
    a.end === b.end &&
    a.flexibility === b.flexibility
  );
}

function hasUnsavedEdit({ editing }: MeetingDrafts): boolean {
  return editing !== null && !sameDraft(editing.draft, draftOf(editing.meeting));
}

export function hasUnsavedMeeting(drafts: MeetingDrafts): boolean {
  return hasUnsavedEdit(drafts) || !sameDraft(drafts.adding, NEW_MEETING);
}

function usualEnd(start: string): string {
  const [hours = 0, minutes = 0] = start.split(":").map(Number);
  const total = Math.min(hours * 60 + minutes + USUAL_MINUTES, LAST_MINUTE_OF_DAY);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function meetingElementId(id: string): string {
  return `meeting-${id}`;
}

type Notice = { text: string; removed: MeetingView | null };

export type MeetingsScreenProps = {
  meetings: MeetingView[];
  drafts: MeetingDrafts;
  onDraftsChange: (drafts: MeetingDrafts) => void;
  actions: Pick<PlannerActions, "saveMeeting" | "removeMeeting">;
};

export function MeetingsScreen({ meetings, drafts, onDraftsChange, actions }: MeetingsScreenProps) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [blocked, setBlocked] = useState(false);
  const focusNext = useRef<string | null>(null);
  const formId = useId();
  const { adding, editing } = drafts;

  useEffect(() => {
    if (focusNext.current === null) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });

  const titleId = `${formId}-title`;
  const nameId = `${formId}-name`;
  const undoId = `${formId}-undo`;

  const startEdit = (meeting: MeetingView): void => {
    const isOpen = editing?.meeting.id === meeting.id;
    if (isOpen || hasUnsavedEdit(drafts)) {
      setBlocked(!isOpen);
      document.getElementById(titleId)?.focus();
      return;
    }
    setNotice(null);
    focusNext.current = titleId;
    onDraftsChange({ adding, editing: { meeting, draft: draftOf(meeting) } });
  };

  const closeEdit = (focusId: string): void => {
    setBlocked(false);
    focusNext.current = focusId;
    onDraftsChange({ adding, editing: null });
  };

  const add = (): void => {
    const label = adding.label.trim();
    const { start, end, flexibility } = adding;
    for (const day of adding.days) actions.saveMeeting({ id: null, label, day, start, end, flexibility });
    setNotice({
      text: `${label} added on ${LIST.format(adding.days.map((day) => WEEKDAY_LONG[day]))}.`,
      removed: null,
    });
    focusNext.current = nameId;
    onDraftsChange({ adding: NEW_MEETING, editing: null });
  };

  const save = (meeting: MeetingView, draft: MeetingDraft): void => {
    const label = draft.label.trim();
    const { start, end, flexibility } = draft;
    for (const day of draft.days) actions.saveMeeting({ id: meeting.id, label, day, start, end, flexibility });
    setNotice({ text: `${label} saved.`, removed: null });
    closeEdit(meetingElementId(meeting.id));
  };

  const remove = (meeting: MeetingView): void => {
    actions.removeMeeting(meeting.id);
    setNotice({ text: `${meeting.label} on ${WEEKDAY_LONG[meeting.day]} removed.`, removed: meeting });
    closeEdit(undoId);
  };

  const undoRemove = ({ label, day, start, end, flexibility }: MeetingView): void => {
    actions.saveMeeting({ id: null, label, day, start, end, flexibility });
    setNotice({ text: `${label} is back on ${WEEKDAY_LONG[day]}.`, removed: null });
    focusNext.current = "week-title";
  };

  return (
    <div class="screen">
      <header class="screen-head">
        <h1 id="screen-title" tabIndex={-1}>
          Work meetings
        </h1>
        <p class="screen-intro">
          Your meetings stay in this browser. Only the private link includes them.
        </p>
      </header>
      <div class="meetings">
        {editing === null ? (
          <MeetingForm
            key="add"
            titleId={titleId}
            nameId={nameId}
            draft={adding}
            onChange={(draft) => onDraftsChange({ adding: draft, editing: null })}
            onSubmit={add}
          />
        ) : (
          <MeetingForm
            key={editing.meeting.id}
            titleId={titleId}
            nameId={nameId}
            draft={editing.draft}
            onChange={(draft) => {
              setBlocked(false);
              onDraftsChange({ adding, editing: { meeting: editing.meeting, draft } });
            }}
            onSubmit={() => save(editing.meeting, editing.draft)}
            edit={{
              blocked,
              onCancel: () => closeEdit(meetingElementId(editing.meeting.id)),
              onRemove: () => remove(editing.meeting),
            }}
          />
        )}
        <section class="week-section" aria-labelledby="week-title">
          <div class="week-head">
            <h2 id="week-title" tabIndex={-1}>
              Your week
            </h2>
            <div class="week-notice">
              <p role="status">{notice?.text}</p>
              {notice !== null && notice.removed !== null && (
                <UndoButton id={undoId} meeting={notice.removed} onUndo={undoRemove} />
              )}
            </div>
          </div>
          {meetings.length === 0 && (
            <p class="week-empty">
              No meetings yet. Add the ones you have every week, and the plan shows which classes overlapped them in past
              years.
            </p>
          )}
          <Week meetings={meetings} editingId={editing?.meeting.id ?? null} onEdit={startEdit} />
        </section>
      </div>
    </div>
  );
}

type UndoButtonProps = { id: string; meeting: MeetingView; onUndo: (meeting: MeetingView) => void };

function UndoButton({ id, meeting, onUndo }: UndoButtonProps) {
  return (
    <button
      id={id}
      type="button"
      class="button"
      aria-label={`Undo, put ${meeting.label} back`}
      onClick={() => onUndo(meeting)}
    >
      <Icon name="reset" />
      Undo
    </button>
  );
}

type MeetingFormProps = {
  titleId: string;
  nameId: string;
  draft: MeetingDraft;
  onChange: (draft: MeetingDraft) => void;
  onSubmit: () => void;
  edit?: { blocked: boolean; onCancel: () => void; onRemove: () => void };
};

function MeetingForm({ titleId, nameId, draft, onChange, onSubmit, edit }: MeetingFormProps) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [checked, setChecked] = useState(false);

  const addLabel = draft.days.length > 1 ? `Add ${draft.days.length} meetings` : "Add meeting";
  const orderError = timeOrderError(draft);
  const nameError = checked && draft.label.trim() === "" ? "Enter a name." : null;
  const dayError = checked && draft.days.length === 0 ? "Choose at least one day." : null;
  const timeError = orderError ?? (checked && (draft.start === "" || draft.end === "") ? "Enter both times." : null);

  const submit = (event: SubmitEvent): void => {
    event.preventDefault();
    const complete = draft.label.trim() !== "" && draft.days.length > 0 && draft.start !== "" && draft.end !== "";
    if (complete && orderError === null) {
      setChecked(false);
      onSubmit();
      return;
    }
    setChecked(true);
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
  };

  const toggleDay = (day: DayNumber): void => {
    if (edit !== undefined) {
      onChange({ ...draft, days: [day] });
      return;
    }
    const days = draft.days.includes(day) ? draft.days.filter((other) => other !== day) : [...draft.days, day];
    onChange({ ...draft, days: days.sort((a, b) => a - b) });
  };

  return (
    <form
      ref={form}
      class="meeting-form"
      aria-labelledby={titleId}
      noValidate
      onSubmit={submit}
    >
      <h2 id={titleId} tabIndex={-1}>
        {edit === undefined ? "Add a meeting" : "Edit meeting"}
      </h2>
      {edit?.blocked === true && (
        <p class="field-error" role="alert">
          Save or cancel these changes first.
        </p>
      )}
      <div class="field">
        <label class="field-title" for={nameId}>
          Name
        </label>
        <input
          id={nameId}
          class="text-input"
          type="text"
          maxLength={LONGEST_NAME}
          autocomplete="off"
          enterkeyhint="done"
          value={draft.label}
          aria-invalid={nameError !== null}
          aria-describedby={nameError === null ? undefined : `${id}-name-error`}
          onInput={(event) => onChange({ ...draft, label: event.currentTarget.value })}
        />
        <p id={`${id}-name-error`} class="field-error" role="alert">
          {nameError}
        </p>
      </div>
      <fieldset class="field">
        <legend>{edit === undefined ? "Days" : "Day"}</legend>
        <div class="day-choice">
          {DAYS.map((day) => (
            <label key={day} class="segment">
              <input
                type={edit === undefined ? "checkbox" : "radio"}
                name={`${id}-day`}
                checked={draft.days.includes(day)}
                aria-label={WEEKDAY_LONG[day]}
                aria-invalid={dayError !== null}
                aria-describedby={dayError === null ? undefined : `${id}-day-error`}
                onChange={() => toggleDay(day)}
              />
              <span aria-hidden="true">{WEEKDAY_SHORT[day]}</span>
            </label>
          ))}
        </div>
        <p id={`${id}-day-error`} class="field-error" role="alert">
          {dayError}
        </p>
      </fieldset>
      <fieldset class="field">
        <legend>Time</legend>
        <TimeRange
          value={{ start: draft.start, end: draft.end }}
          errorId={timeError === null ? undefined : `${id}-time-error`}
          onChange={(time) => onChange({ ...draft, ...time })}
          onEndFocus={() => {
            if (draft.start !== "" && draft.end === "") onChange({ ...draft, end: usualEnd(draft.start) });
          }}
        />
        <p id={`${id}-time-error`} class="field-error" role="alert">
          {timeError}
        </p>
      </fieldset>
      <div>
        <SegmentedControl<MeetingFlexibility>
          legend="Can it move?"
          value={draft.flexibility}
          options={FLEXIBILITIES}
          onChange={(flexibility) => onChange({ ...draft, flexibility })}
        />
        <p class="field-note">
          Fixed and movable meetings can appear on the page for your manager. Optional ones never do.
        </p>
      </div>
      <div class="form-buttons">
        <button type="submit" class="button button-primary">
          {edit === undefined ? addLabel : "Save changes"}
        </button>
        {edit !== undefined && (
          <>
            <button type="button" class="button" onClick={edit.onCancel}>
              Cancel
            </button>
            <button type="button" class="button button-quiet" aria-label="Remove meeting" onClick={edit.onRemove}>
              Remove
            </button>
          </>
        )}
      </div>
    </form>
  );
}

type WeekProps = { meetings: MeetingView[]; editingId: string | null; onEdit: (meeting: MeetingView) => void };

function Week({ meetings, editingId, onEdit }: WeekProps) {
  const days = meetings.some((meeting) => meeting.day === 6) ? DAYS : WORKING_WEEK;
  return (
    <ul class="week" style={{ "--weekdays": days.length }}>
      {days.map((day) => {
        const onDay = meetings
          .filter((meeting) => meeting.day === day)
          .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
        return (
          <li key={day} class="week-day" data-empty={onDay.length === 0}>
            <h3>{WEEKDAY_LONG[day]}</h3>
            {onDay.length === 0 ? (
              <span class="cell">
                <span class="sr-only">No meetings</span>
              </span>
            ) : (
              <ul>
                {onDay.map((meeting) => (
                  <li key={meeting.id}>
                    <MeetingBlock meeting={meeting} editing={meeting.id === editingId} onEdit={() => onEdit(meeting)} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type MeetingBlockProps = { meeting: MeetingView; editing: boolean; onEdit: () => void };

function MeetingBlock({ meeting, editing, onEdit }: MeetingBlockProps) {
  return (
    <button
      id={meetingElementId(meeting.id)}
      type="button"
      class="meeting"
      aria-current={editing ? "true" : undefined}
      onClick={onEdit}
    >
      <span class="sr-only">Edit </span>
      <span class="meeting-label">{meeting.label}</span>
      <span class="sr-only"> on {WEEKDAY_LONG[meeting.day]}, </span>
      <span class="meeting-time">
        {meeting.start} to {meeting.end}
      </span>
      <span class="meeting-foot">
        <FlexibilityTag flexibility={meeting.flexibility} />
        <Icon name="pencil" />
      </span>
    </button>
  );
}
