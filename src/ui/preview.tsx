import { render } from "preact";
import { useMemo, useState } from "preact/hooks";
import type { Preferences } from "../app/preferences.ts";
import type { Plan } from "../domain/plan.ts";
import { startingPlan } from "../domain/starting-plans.ts";
import { FIXTURES, presentFixture, type Fixture } from "./fixture.ts";
import { PlannerApp, type Destination } from "./planner-app.tsx";
import type { PlannerActions } from "./view-models.ts";

type Scenario = { label: string; destination: Destination; fixture: Fixture; copyFails?: true };

const SCENARIOS: Readonly<Record<string, Scenario>> = {
  "three-year": { label: "Plan: three years", destination: "plan", fixture: FIXTURES.threeYear },
  "fewest-days": { label: "Plan: fewest days", destination: "plan", fixture: FIXTURES.fewestDays },
  "two-year": { label: "Plan: two years", destination: "plan", fixture: FIXTURES.twoYear },
  edited: { label: "Plan: edited", destination: "plan", fixture: FIXTURES.edited },
  clash: { label: "Plan: clash", destination: "plan", fixture: FIXTURES.clash },
  "too-many-days": { label: "Plan: too many days", destination: "plan", fixture: FIXTURES.tooManyDays },
  "no-data": { label: "Plan: no data", destination: "plan", fixture: FIXTURES.noData },
  violations: { label: "Plan: rules broken", destination: "plan", fixture: FIXTURES.violations },
  "empty-term": { label: "Plan: empty term", destination: "plan", fixture: FIXTURES.emptyTerm },
  "empty-plan": { label: "Plan: nothing planned", destination: "plan", fixture: FIXTURES.emptyPlan },
  "unknown-modules": { label: "Plan: modules no longer listed", destination: "plan", fixture: FIXTURES.unknownModules },
  "long-titles": { label: "Plan: long titles", destination: "plan", fixture: FIXTURES.longTitles },
  "no-meetings": { label: "Plan: no meetings", destination: "plan", fixture: FIXTURES.noMeetings },
  "no-overlaps": { label: "Plan: no overlaps", destination: "plan", fixture: FIXTURES.noOverlaps },
  "long-meetings": { label: "Plan: long meeting names", destination: "plan", fixture: FIXTURES.longMeetings },
  "copy-fails": { label: "Plan: copy link fails", destination: "plan", fixture: FIXTURES.threeYear, copyFails: true },
  meetings: { label: "Meetings: ten", destination: "meetings", fixture: FIXTURES.threeYear },
  "meetings-empty": { label: "Meetings: none", destination: "meetings", fixture: FIXTURES.noMeetings },
  "meetings-long": { label: "Meetings: long names", destination: "meetings", fixture: FIXTURES.longMeetings },
  "picker-replace": { label: "Picker: replace", destination: "plan", fixture: FIXTURES.pickerReplace },
  "picker-add": { label: "Picker: add", destination: "plan", fixture: FIXTURES.pickerAdd },
  "picker-no-history": {
    label: "Picker: module without past data",
    destination: "plan",
    fixture: FIXTURES.pickerNoHistory,
  },
  "picker-empty": { label: "Picker: no candidates", destination: "plan", fixture: FIXTURES.pickerEmpty },
  "capstone-undecided": { label: "Capstone: no grades", destination: "capstone", fixture: FIXTURES.threeYear },
  "capstone-partial": { label: "Capstone: some grades", destination: "capstone", fixture: FIXTURES.partlyGraded },
  "capstone-graded": { label: "Capstone: all grades", destination: "capstone", fixture: FIXTURES.graded },
  "manager-three": { label: "Manager: three years", destination: "manager", fixture: FIXTURES.threeYear },
  "manager-two": { label: "Manager: two years", destination: "manager", fixture: FIXTURES.twoYear },
  "manager-eight": { label: "Manager: eight meetings", destination: "manager", fixture: FIXTURES.managerEightAsks },
  "manager-long": { label: "Manager: long meeting names", destination: "manager", fixture: FIXTURES.longMeetings },
  "manager-no-meetings": { label: "Manager: no meetings", destination: "manager", fixture: FIXTURES.noMeetings },
  "manager-no-overlaps": { label: "Manager: no overlaps", destination: "manager", fixture: FIXTURES.noOverlaps },
  "manager-partial": { label: "Manager: missing data", destination: "manager", fixture: FIXTURES.managerPartial },
  "manager-empty-term": { label: "Manager: empty term", destination: "manager", fixture: FIXTURES.emptyTerm },
  "manager-empty-plan": { label: "Manager: nothing planned", destination: "manager", fixture: FIXTURES.emptyPlan },
  "manager-mixed-credits": {
    label: "Manager: credits differ",
    destination: "manager",
    fixture: FIXTURES.mixedCredits,
  },
};

const DEFAULT_SCENARIO = "three-year";
const THEMES = ["system", "light", "dark"] as const;

const parameters = new URLSearchParams(location.search);

function Stage({ scenario }: { scenario: Scenario }) {
  const [plan, setPlan] = useState<Plan>(scenario.fixture.plan);
  const [preferences, setPreferences] = useState<Preferences>(scenario.fixture.preferences);
  const [picker, setPicker] = useState(scenario.fixture.picker);
  const views = useMemo(() => presentFixture({ plan, preferences, picker }), [plan, preferences, picker]);

  const copy = (): Promise<void> =>
    scenario.copyFails ? Promise.reject(new Error("Clipboard blocked")) : Promise.resolve();

  const restart = (pace: Plan["pace"], classStyle: Preferences["classStyle"]): void =>
    setPlan({ ...startingPlan(pace, classStyle), capstone: plan.capstone });

  const actions: PlannerActions = {
    setPace: (pace) => restart(pace, preferences.classStyle),
    setMaxDays: (maxDays) => setPreferences((current) => ({ ...current, maxDays })),
    setClassStyle: (classStyle) => {
      setPreferences((current) => ({ ...current, classStyle }));
      restart(plan.pace, classStyle);
    },
    setWorkWindow: (workStart, workEnd) => setPreferences((current) => ({ ...current, workStart, workEnd })),
    openPicker: (term, replacing) => setPicker({ term, replacing }),
    closePicker: () => setPicker(null),
    chooseCandidate: (code) => {
      if (picker === null) return;
      const { term, replacing } = picker;
      const next =
        replacing === null ? [...plan[term], code] : plan[term].map((other) => (other === replacing ? code : other));
      setPlan({ ...plan, [term]: next });
      setPicker(null);
    },
    removeModule: (term, code) => setPlan({ ...plan, [term]: plan[term].filter((other) => other !== code) }),
    setCapstone: (capstone) => setPlan({ ...plan, capstone }),
    setGrade: (code, grade) =>
      setPreferences((current) => {
        const { [code]: _previous, ...grades } = current.grades;
        return { ...current, grades: grade === null ? grades : { ...grades, [code]: grade } };
      }),
    resetPlan: () => restart(plan.pace, preferences.classStyle),
    copyLink: copy,
    copyPrivateLink: copy,
    saveMeeting: ({ id, ...facts }) =>
      setPreferences((current) => ({
        ...current,
        meetings:
          id === null
            ? [...current.meetings, { ...facts, id: crypto.randomUUID() }]
            : current.meetings.map((meeting) => (meeting.id === id ? { ...facts, id } : meeting)),
      })),
    removeMeeting: (id) =>
      setPreferences((current) => ({
        ...current,
        meetings: current.meetings.filter((meeting) => meeting.id !== id),
      })),
    print: () => window.print(),
  };

  return <PlannerApp {...views} actions={actions} initialDestination={scenario.destination} />;
}

function Preview() {
  const [key, setKey] = useState(parameters.get("state") ?? DEFAULT_SCENARIO);
  const [theme, setTheme] = useState(parameters.get("theme") ?? THEMES[0]);
  const scenario = SCENARIOS[key];
  document.documentElement.dataset["theme"] = theme;
  if (scenario === undefined) return <p>There is no preview state called {key}.</p>;
  return (
    <>
      {!parameters.has("bare") && (
        <div class="preview-bar">
          <label>
            State
            <select value={key} onChange={(event) => setKey(event.currentTarget.value)}>
              {Object.entries(SCENARIOS).map(([id, { label }]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Theme
            <select value={theme} onChange={(event) => setTheme(event.currentTarget.value)}>
              {THEMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <strong>Preview. All meetings and grades are invented.</strong>
        </div>
      )}
      <Stage key={key} scenario={scenario} />
    </>
  );
}

const root = document.getElementById("preview");
if (root === null) throw new Error("preview.html has no #preview element");
render(<Preview />, root);
