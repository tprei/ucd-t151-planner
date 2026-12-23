import { useEffect, useId, useRef, useState } from "preact/hooks";
import { ConfirmPanel } from "./confirm-panel.tsx";
import { SegmentedControl } from "./segmented-control.tsx";
import { TimeRange, timeOrderError } from "./time-range.tsx";
import type { ClassStyle, MeetingView, Pace, PlannerActions, PlanView } from "./view-models.ts";

const PACES = [
  { value: "two-year", label: "2 years" },
  { value: "three-year", label: "3 years" },
] as const satisfies readonly { value: Pace; label: string }[];

const DAY_LIMITS = [
  { value: 2, label: "Up to 2" },
  { value: 3, label: "Up to 3" },
] as const satisfies readonly { value: PlanView["maxDays"]; label: string }[];

const CLASS_STYLES = [
  { value: "campus-first", label: "Campus first" },
  { value: "fewest-days", label: "Fewest days" },
] as const satisfies readonly { value: ClassStyle; label: string }[];

type PlanChange = { setting: "pace"; value: Pace } | { setting: "style"; value: ClassStyle };

function changeLabel(change: PlanChange): string {
  const options = change.setting === "pace" ? PACES : CLASS_STYLES;
  return `Change to ${options.find((option) => option.value === change.value)?.label}`;
}

export type PlanSettingsProps = {
  plan: Pick<PlanView, "pace" | "maxDays" | "classStyle" | "workWindow" | "meetings">;
  isEdited: boolean;
  actions: Pick<PlannerActions, "setPace" | "setMaxDays" | "setClassStyle" | "setWorkWindow">;
  onOpenMeetings: () => void;
};

export function PlanSettings({ plan, isEdited, actions, onOpenMeetings }: PlanSettingsProps) {
  const { pace, maxDays, classStyle, workWindow, meetings } = plan;
  const [pending, setPending] = useState<PlanChange | null>(null);
  const paceField = useRef<HTMLDivElement>(null);
  const styleField = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (pending !== null) return;
    returnTo.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
    returnTo.current = null;
  }, [pending]);

  const apply = (change: PlanChange): void => {
    if (change.setting === "pace") actions.setPace(change.value);
    else actions.setClassStyle(change.value);
  };

  const request = (change: PlanChange): void => {
    if (isEdited) setPending(change);
    else apply(change);
  };

  const close = (): void => {
    returnTo.current = pending?.setting === "pace" ? paceField.current : styleField.current;
    setPending(null);
  };

  const confirmation = pending !== null && (
    <ConfirmPanel
      key={`${pending.setting} ${pending.value}`}
      message={`${changeLabel(pending)}? A starting plan will replace your plan. You will lose your module changes.`}
      confirmLabel={changeLabel(pending)}
      cancelLabel="Keep my plan"
      onConfirm={() => {
        apply(pending);
        close();
      }}
      onCancel={close}
    />
  );

  return (
    <div class="settings">
      <div ref={paceField} class="settings-pace">
        <SegmentedControl<Pace>
          legend="Pace"
          value={pace}
          options={PACES}
          onChange={(value) => request({ setting: "pace", value })}
        />
      </div>
      {pending?.setting === "pace" && confirmation}
      {pace === "three-year" && (
        <p class="field-note pace-note">
          Ask UCD first. It is not confirmed that this course can take 3 years, or what the third year costs.
        </p>
      )}
      <div class="settings-days">
        <SegmentedControl<PlanView["maxDays"]>
          legend="Campus days a week"
          value={maxDays}
          options={DAY_LIMITS}
          onChange={actions.setMaxDays}
        />
      </div>
      <div ref={styleField} class="settings-style">
        <SegmentedControl<ClassStyle>
          legend="Class style"
          value={classStyle}
          options={CLASS_STYLES}
          onChange={(value) => request({ setting: "style", value })}
        />
      </div>
      {pending?.setting === "style" && confirmation}
      <p class="field-note style-note">
        {pace === "two-year"
          ? "There is one 2-year starting plan for both styles. It relies on blended modules, which are part online."
          : "Fewest days also uses blended modules, which are part online."}
      </p>
      <WorkHoursField workWindow={workWindow} onChange={actions.setWorkWindow} />
      <div class="settings-meetings">
        <div>
          <h2>Work meetings</h2>
          <p>{meetingSummary(meetings)}</p>
        </div>
        <button type="button" class="button" onClick={onOpenMeetings}>
          {meetings.length === 0 ? "Add meetings" : "Edit meetings"}
        </button>
      </div>
    </div>
  );
}

function meetingSummary(meetings: MeetingView[]): string {
  if (meetings.length === 0) return "None yet";
  const fixed = meetings.filter((meeting) => meeting.flexibility === "fixed").length;
  return `${meetings.length} a week, ${fixed} fixed`;
}

type WorkHoursFieldProps = {
  workWindow: PlanView["workWindow"];
  onChange: PlannerActions["setWorkWindow"];
};

function WorkHoursField({ workWindow, onChange }: WorkHoursFieldProps) {
  const errorId = useId();
  const [draft, setDraft] = useState(workWindow);
  useEffect(() => setDraft({ start: workWindow.start, end: workWindow.end }), [workWindow.start, workWindow.end]);

  const incomplete = draft.start === "" || draft.end === "";
  const error = incomplete ? "Enter both times." : timeOrderError(draft);

  const update = (next: PlanView["workWindow"]): void => {
    setDraft(next);
    if (next.start !== "" && next.end !== "" && next.start < next.end) onChange(next.start, next.end);
  };

  return (
    <fieldset class="field work-hours">
      <legend>Your work hours</legend>
      <TimeRange value={draft} errorId={error === null ? undefined : errorId} onChange={update} />
      <p id={errorId} class="field-error" role="alert">
        {error}
      </p>
    </fieldset>
  );
}
