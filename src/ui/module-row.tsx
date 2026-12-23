import { useId, useState } from "preact/hooks";
import {
  campusHoursFact,
  countOf,
  deliveryLabel,
  formatDateWithWeekday,
  formatDuration,
  formatMonth,
  formatYear,
  isOnlineWithFixedTimes,
  mayHaveGroups,
  subjectOutsideComputerScience,
  WEEKDAY_LONG,
} from "./format.ts";
import { Icon } from "./icons.tsx";
import { OnlineTag } from "./online-tag.tsx";
import type { ModuleView } from "./view-models.ts";

export type ModuleRowProps = {
  module: ModuleView;
  onReplace: (trigger: HTMLElement) => void;
  onRemove: () => void;
};

export function ModuleRow({ module, onReplace, onRemove }: ModuleRowProps) {
  const detailId = useId();
  const [open, setOpen] = useState(false);
  const subject = subjectOutsideComputerScience(module.code);
  const online = module.delivery === "Online";
  const campusHours = campusHoursFact(module.delivery, module.campusHoursPerWeek).full;
  return (
    <li class="module">
      <button
        type="button"
        class="module-title"
        aria-expanded={open}
        aria-controls={open ? detailId : undefined}
        onClick={() => setOpen(!open)}
      >
        <span>{module.title}</span>
        <Icon name="chevron" />
      </button>
      <p class="module-meta">
        {online && <OnlineTag campusHoursPerWeek={module.campusHoursPerWeek} />}
        <span>{module.code}</span>
        {subject !== undefined && <span>{subject}</span>}
        {module.level <= 3 && <span>Level {module.level}</span>}
        {!online && <span>{deliveryLabel(module.delivery)}</span>}
        {module.approvalRequired && <span class="tag">Needs approval</span>}
      </p>
      <p class="module-hours">
        {module.teachingNote === null ? (
          <strong>{campusHours}</strong>
        ) : (
          <>
            <strong>{campusHours}.</strong> {module.teachingNote}
          </>
        )}
      </p>
      <div class="module-actions">
        <button
          type="button"
          class="button button-quiet"
          aria-label={`Replace ${module.title}`}
          onClick={(event) => onReplace(event.currentTarget)}
        >
          Replace
        </button>
        <button type="button" class="button button-quiet" aria-label={`Remove ${module.title}`} onClick={onRemove}>
          Remove
        </button>
      </div>
      {open && <ModuleDetail id={detailId} module={module} />}
    </li>
  );
}

export type UnknownModuleRowProps = { code: string; onRemove: () => void };

export function UnknownModuleRow({ code, onRemove }: UnknownModuleRowProps) {
  return (
    <li class="module">
      <p class="module-title">{code}</p>
      <p class="module-hours">No longer in the module list</p>
      <div class="module-actions">
        <button type="button" class="button button-quiet" aria-label={`Remove ${code}`} onClick={onRemove}>
          Remove
        </button>
      </div>
    </li>
  );
}

type ModuleDetailProps = { id: string; module: ModuleView };

function ModuleDetail({ id, module }: ModuleDetailProps) {
  const { latestSessionsYear, exam } = module;
  const sessions = module.latestSessions;
  return (
    <dl id={id} class="module-detail">
      <div>
        <dt>
          {latestSessionsYear === null
            ? "Class times"
            : `Latest class times, from the ${formatYear(latestSessionsYear)} timetable`}
        </dt>
        {sessions.length === 0 ? (
          <dd>{module.delivery === "Online" ? "Online, no fixed times listed" : "None listed in any year"}</dd>
        ) : (
          <dd>
            <ul class="sessions">
              {sessions.map((session) => (
                <li key={`${session.activity} ${session.day} ${session.start} ${session.end}`}>
                  <span>{WEEKDAY_LONG[session.day]}</span>
                  <span>
                    {session.start} to {session.end}
                  </span>
                  <span>
                    {session.activity}, {countOf(session.weeks, "week")}
                  </span>
                </li>
              ))}
            </ul>
            {mayHaveGroups(sessions) && (
              <p class="field-note">
                Labs, tutorials and practicals can be split into groups. If so, you go to one group only.
              </p>
            )}
            {isOnlineWithFixedTimes(module.delivery, module.campusHoursPerWeek) && (
              <p class="field-note">
                UCD calls this module online. This planner counts its fixed class times as time on campus.
              </p>
            )}
          </dd>
        )}
      </div>
      {exam !== null && (
        <div>
          <dt>Exam in {formatMonth(exam.date)}</dt>
          <dd>
            {formatDateWithWeekday(exam.date)} at {exam.start}, {formatDuration(exam.durationMinutes)}
          </dd>
        </div>
      )}
      <div>
        <dt>Credits and level</dt>
        <dd>
          {module.credits} credits, level {module.level} ({module.level <= 3 ? "bachelor's" : "master's"})
        </dd>
      </div>
      {module.approvalRequired && (
        <div>
          <dt>Approval</dt>
          <dd>UCD must approve this module before you can register for it.</dd>
        </div>
      )}
    </dl>
  );
}
