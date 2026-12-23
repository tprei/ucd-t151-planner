import { useEffect, useRef, useState } from "preact/hooks";
import { CapstoneScreen } from "./capstone-screen.tsx";
import { Icon, PlannerMark, type IconName } from "./icons.tsx";
import { ManagerScreen } from "./manager-screen.tsx";
import { hasUnsavedMeeting, MeetingsScreen, NO_MEETING_DRAFTS } from "./meetings-screen.tsx";
import { PlanScreen } from "./plan-screen.tsx";
import type { CapstoneView, ManagerView, PickerView, PlannerActions, PlanView } from "./view-models.ts";

export type Destination = "plan" | "meetings" | "capstone" | "manager";

const DESTINATIONS = [
  { id: "plan", label: "Plan", icon: "calendar" },
  { id: "meetings", label: "Meetings", icon: "people" },
  { id: "capstone", label: "Capstone", icon: "graduation" },
  { id: "manager", label: "For my manager", icon: "document" },
] as const satisfies readonly { id: Destination; label: string; icon: IconName }[];

export type PlannerAppProps = {
  plan: PlanView;
  picker: PickerView | null;
  capstone: CapstoneView;
  manager: ManagerView;
  isEdited: boolean;
  actions: PlannerActions;
  initialDestination?: Destination;
};

export function PlannerApp({
  plan,
  picker,
  capstone,
  manager,
  isEdited,
  actions,
  initialDestination = "plan",
}: PlannerAppProps) {
  const [destination, setDestination] = useState<Destination>(initialDestination);
  const [meetingDrafts, setMeetingDrafts] = useState(NO_MEETING_DRAFTS);
  const shown = useRef(destination);
  const unsaved = hasUnsavedMeeting(meetingDrafts);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  useEffect(() => {
    if (shown.current === destination) return;
    shown.current = destination;
    window.scrollTo(0, 0);
    document.getElementById("screen-title")?.focus({ preventScroll: true });
  }, [destination]);

  return (
    <div class="app">
      <header class="app-header">
        <p class="app-name">
          <PlannerMark />
          UCD part-time planner
        </p>
        <nav class="app-nav" aria-label="Main">
          {DESTINATIONS.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              aria-current={destination === id ? "page" : undefined}
              onClick={() => setDestination(id)}
            >
              <Icon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </header>
      <main>
        {destination === "plan" && (
          <PlanScreen
            plan={plan}
            picker={picker}
            isEdited={isEdited}
            actions={actions}
            onOpenMeetings={() => setDestination("meetings")}
          />
        )}
        {destination === "meetings" && (
          <MeetingsScreen
            meetings={plan.meetings}
            drafts={meetingDrafts}
            onDraftsChange={setMeetingDrafts}
            actions={actions}
          />
        )}
        {destination === "capstone" && <CapstoneScreen capstone={capstone} actions={actions} />}
        {destination === "manager" && (
          <ManagerScreen
            manager={manager}
            meetings={plan.meetings}
            actions={actions}
            onOpenMeetings={() => setDestination("meetings")}
          />
        )}
      </main>
    </div>
  );
}
