import * as v from "valibot";
import { decodePlan, encodePlan, PLAN_SLOTS, slotsFor, type Plan } from "../domain/plan.ts";
import { startingPlan } from "../domain/starting-plans.ts";
import type { PlannerActions, TermId } from "../ui/view-models.ts";
import { decodeLink, encodePrivateLink, encodeShareLink, type DecodedLink } from "./links.ts";
import { decodePreferences, DEFAULT_PREFERENCES, encodePreferences, type Preferences } from "./preferences.ts";

export const STORAGE_KEY = "ucd-planner:v1";
export const BROKEN_STORAGE_KEY = `${STORAGE_KEY}-broken`;

const UNREADABLE_DATA = "Your saved plan could not be read, so the planner started a new one.";
const COPY_KEPT = "A copy of the unreadable data was kept in this browser.";
const NOT_SAVED = "This browser cannot save your changes. They will be lost when you close the page.";
const BROKEN_LINK = "This link is broken. Your plan was not changed.";

const PREFERENCE_PARTS: readonly { name: string; fingerprint: (preferences: Preferences) => string }[] = [
  {
    name: "meetings",
    fingerprint: ({ meetings }) =>
      JSON.stringify(
        meetings
          .map(({ id, label, day, start, end, flexibility }) =>
            JSON.stringify([id, label, day, start, end, flexibility]),
          )
          .sort(),
      ),
  },
  { name: "grades", fingerprint: ({ grades }) => JSON.stringify(Object.entries(grades).sort()) },
  {
    name: "settings",
    fingerprint: ({ maxDays, workStart, workEnd, classStyle }) =>
      JSON.stringify([maxDays, workStart, workEnd, classStyle]),
  },
];

const StoredSchema = v.pipe(v.string(), v.parseJson(), v.strictObject({ plan: v.string(), preferences: v.string() }));

export type PickerState = { term: TermId; replacing: string | null };

export type State = { plan: Plan; preferences: Preferences; picker: PickerState | null };

export type Store = Omit<PlannerActions, "copyLink" | "copyPrivateLink" | "print"> & {
  getState(): State;
  subscribe(listener: () => void): () => void;
  openLink(fragment: string): void;
  reload(): void;
};

export type StoreDependencies = {
  storage: Pick<Storage, "getItem" | "setItem">;
  alert(message: string): void;
  confirm(message: string): boolean;
};

export function isEdited(plan: Plan, classStyle: Preferences["classStyle"]): boolean {
  const start = startingPlan(plan.pace, classStyle);
  return PLAN_SLOTS.some((slot) => plan[slot].join() !== start[slot].join());
}

function freshState(): State {
  return {
    plan: startingPlan("three-year", DEFAULT_PREFERENCES.classStyle),
    preferences: { ...DEFAULT_PREFERENCES },
    picker: null,
  };
}

function decodeStored(text: string): Omit<State, "picker"> {
  const stored = v.parse(StoredSchema, text);
  return { plan: decodePlan(stored.plan), preferences: decodePreferences(stored.preferences) };
}

function lostByLink({ plan, preferences }: State, link: DecodedLink): string[] {
  const lost: string[] = [];
  const untouched = !isEdited(plan, preferences.classStyle) && plan.capstone === "undecided";
  if (!untouched) {
    if (encodePlan({ ...plan, capstone: link.plan.capstone }) !== encodePlan(link.plan)) lost.push("plan");
    if (plan.capstone !== link.plan.capstone) lost.push("final project choice");
  }
  if (link.preferences === null) return lost;
  for (const { name, fingerprint } of PREFERENCE_PARTS) {
    const current = fingerprint(preferences);
    if (current !== fingerprint(DEFAULT_PREFERENCES) && current !== fingerprint(link.preferences)) lost.push(name);
  }
  return lost;
}

function stillOpen(picker: PickerState | null, plan: Plan): PickerState | null {
  if (picker === null || !slotsFor(plan.pace).includes(picker.term)) return null;
  return picker.replacing === null || plan[picker.term].includes(picker.replacing) ? picker : null;
}

function restarted(plan: Plan, pace: Plan["pace"], classStyle: Preferences["classStyle"]): Plan {
  return { ...startingPlan(pace, classStyle), capstone: plan.capstone };
}

export function createStore({ storage, alert, confirm }: StoreDependencies): Store {
  const listeners = new Set<() => void>();
  let warnedNotSaved = false;

  const warnNotSaved = (): void => {
    if (warnedNotSaved) return;
    warnedNotSaved = true;
    alert(NOT_SAVED);
  };

  const write = (key: string, value: string): boolean => {
    try {
      storage.setItem(key, value);
      return true;
    } catch {
      warnNotSaved();
      return false;
    }
  };

  const read = (key: string): string | null => {
    try {
      return storage.getItem(key);
    } catch {
      warnNotSaved();
      return null;
    }
  };

  let knownText: string | null = null;

  const save = ({ plan, preferences }: State): void => {
    const text = JSON.stringify({ plan: encodePlan(plan), preferences: encodePreferences(preferences) });
    if (write(STORAGE_KEY, text)) knownText = text;
  };

  const backUp = (text: string): boolean => {
    const stamped = `${BROKEN_STORAGE_KEY}-${new Date().toISOString()}`;
    let key = stamped;
    for (let copy = 2; read(key) !== null; copy++) key = `${stamped}-${copy}`;
    return write(key, text);
  };

  const reread = (current: State): State => {
    const text = read(STORAGE_KEY);
    if (text === null || text === knownText) return current;
    knownText = text;
    try {
      const stored = decodeStored(text);
      return { ...stored, picker: stillOpen(current.picker, stored.plan) };
    } catch {
      const kept = backUp(text);
      alert(kept ? `${UNREADABLE_DATA} ${COPY_KEPT}` : UNREADABLE_DATA);
      if (kept) save(current);
      return current;
    }
  };

  let state = reread(freshState());

  const publish = (next: State): void => {
    state = next;
    for (const listener of listeners) listener();
  };

  const reload = (): void => {
    const next = reread(state);
    if (next !== state) publish(next);
  };

  const update = (change: (current: State) => Partial<State>): void => {
    const current = reread(state);
    const next = { ...current, ...change(current) };
    if (next.plan !== current.plan || next.preferences !== current.preferences) save(next);
    publish(next);
  };

  const setPreferences = (change: (current: Preferences) => Partial<Preferences>): void =>
    update(({ preferences }) => ({ preferences: { ...preferences, ...change(preferences) } }));

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    openLink(fragment) {
      let link: DecodedLink;
      try {
        link = decodeLink(fragment);
      } catch {
        alert(BROKEN_LINK);
        return;
      }
      reload();
      const lost = lostByLink(state, link);
      if (lost.length > 0 && !confirm(`Replace your ${lost.join(", ")} with what is in this link?`)) return;
      update(({ preferences }) => ({ plan: link.plan, preferences: link.preferences ?? preferences, picker: null }));
    },
    reload,
    setPace: (pace) => update(({ plan, preferences }) => ({ plan: restarted(plan, pace, preferences.classStyle) })),
    setMaxDays: (maxDays) => setPreferences(() => ({ maxDays })),
    setClassStyle: (classStyle) =>
      update(({ plan, preferences }) => ({
        plan: restarted(plan, plan.pace, classStyle),
        preferences: { ...preferences, classStyle },
      })),
    setWorkWindow(workStart, workEnd) {
      if (workStart < workEnd) setPreferences(() => ({ workStart, workEnd }));
    },
    openPicker: (term, replacing) => update(() => ({ picker: { term, replacing } })),
    closePicker: () => update(() => ({ picker: null })),
    chooseCandidate: (code) =>
      update(({ plan, picker }) => {
        if (picker === null) return {};
        const { term, replacing } = picker;
        const codes = plan[term];
        const next =
          replacing === null ? [...codes, code] : codes.map((other) => (other === replacing ? code : other));
        return { plan: { ...plan, [term]: next }, picker: null };
      }),
    removeModule: (term, code) =>
      update(({ picker, plan }) => ({
        plan: { ...plan, [term]: plan[term].filter((other) => other !== code) },
        picker: picker?.term === term && picker.replacing === code ? null : picker,
      })),
    setCapstone: (capstone) => update(({ plan }) => ({ plan: { ...plan, capstone } })),
    setGrade: (code, grade) =>
      setPreferences(({ grades }) => {
        const { [code]: _previous, ...others } = grades;
        return { grades: grade === null ? others : { ...others, [code]: grade } };
      }),
    resetPlan: () =>
      update(({ plan, preferences }) => ({ plan: restarted(plan, plan.pace, preferences.classStyle) })),
    saveMeeting: ({ id, ...facts }) =>
      setPreferences(({ meetings }) => {
        if (id === null) return { meetings: [...meetings, { ...facts, id: crypto.randomUUID() }] };
        const saved = { ...facts, id };
        return {
          meetings: meetings.some((meeting) => meeting.id === id)
            ? meetings.map((meeting) => (meeting.id === id ? saved : meeting))
            : [...meetings, saved],
        };
      }),
    removeMeeting: (id) =>
      setPreferences(({ meetings }) => ({ meetings: meetings.filter((meeting) => meeting.id !== id) })),
  };
}

export function linkCopiers(
  getState: Store["getState"],
  clipboard: Pick<Clipboard, "writeText">,
  pageUrl: string,
): Pick<PlannerActions, "copyLink" | "copyPrivateLink"> {
  return {
    copyLink: async () => clipboard.writeText(`${pageUrl}#${encodeShareLink(getState().plan)}`),
    copyPrivateLink: async () => {
      const { plan, preferences } = getState();
      await clipboard.writeText(`${pageUrl}#${encodePrivateLink(plan, preferences)}`);
    },
  };
}
