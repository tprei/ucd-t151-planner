import { describe, expect, test } from "bun:test";
import { encodePrivateLink, encodeShareLink } from "../../src/app/links.ts";
import { DEFAULT_PREFERENCES, type Preferences } from "../../src/app/preferences.ts";
import { BROKEN_STORAGE_KEY, createStore, STORAGE_KEY } from "../../src/app/store.ts";
import type { Plan } from "../../src/domain/plan.ts";

const MEETING = { id: null, label: "Tea round", start: "14:00", end: "14:20", flexibility: "fixed" } as const;

const LINKED: Plan = {
  pace: "two-year",
  y1a: ["COMP47460"],
  y1s: [],
  y2a: [],
  y2s: [],
  y3a: [],
  y3s: [],
  capstone: "internship",
};

const LINKED_PREFERENCES: Preferences = {
  maxDays: 2,
  workStart: "08:00",
  workEnd: "16:00",
  grades: { COMP47460: "A" },
  classStyle: "fewest-days",
  meetings: [{ id: "m1", label: "Review", day: 2, start: "14:00", end: "15:00", flexibility: "movable" }],
};

function setUp({ stored, accept = true, full = false }: { stored?: string; accept?: boolean; full?: boolean } = {}) {
  const entries = new Map<string, string>(stored === undefined ? [] : [[STORAGE_KEY, stored]]);
  const backups = () =>
    Array.from(entries).flatMap(([key, value]) => (key.startsWith(BROKEN_STORAGE_KEY) ? [value] : []));
  const alerts: string[] = [];
  const questions: string[] = [];
  const open = () =>
    createStore({
      storage: {
        getItem: (key) => entries.get(key) ?? null,
        setItem: (key, value) => {
          if (full) throw new Error("QuotaExceededError");
          entries.set(key, value);
        },
      },
      alert: (message) => alerts.push(message),
      confirm: (message) => {
        questions.push(message);
        return accept;
      },
    });
  return { store: open(), reopen: open, entries, backups, alerts, questions };
}

describe("store", () => {
  test("keeps every meeting saved in one tick, across a reload", () => {
    const { store, reopen } = setUp();
    for (const day of [1, 2, 3] as const) store.saveMeeting({ ...MEETING, day });
    const { meetings } = reopen().getState().preferences;
    expect(meetings.map((meeting) => meeting.day)).toEqual([1, 2, 3]);
    expect(new Set(meetings.map((meeting) => meeting.id)).size).toBe(3);
  });

  test("keeps the capstone and grades when the pace changes", () => {
    const { store } = setUp();
    store.setCapstone("dissertation");
    store.setGrade("COMP30690", "B+");
    store.setPace("two-year");
    const { plan, preferences } = store.getState();
    expect(plan.y1a).toEqual(["COMP30690", "COMP30940", "COMP47460"]);
    expect(plan.capstone).toBe("dissertation");
    expect(preferences.grades).toEqual({ COMP30690: "B+" });
  });

  test("replaces the chosen module in place and closes the picker", () => {
    const { store } = setUp();
    store.openPicker("y1a", "COMP30690");
    store.chooseCandidate("COMP47460");
    expect(store.getState().plan.y1a).toEqual(["COMP47460", "COMP30940"]);
    expect(store.getState().picker).toBeNull();
  });

  test("adds the chosen module to the picker's term", () => {
    const { store } = setUp();
    store.openPicker("y1a", null);
    store.chooseCandidate("COMP47460");
    expect(store.getState().plan.y1a).toEqual(["COMP30690", "COMP30940", "COMP47460"]);
    expect(store.getState().picker).toBeNull();
  });

  test("closes a picker that was replacing a removed module", () => {
    const { store } = setUp();
    store.openPicker("y1a", "COMP30690");
    store.removeModule("y1a", "COMP30690");
    expect(store.getState().picker).toBeNull();
  });

  test("ignores work hours that do not end after they start", () => {
    const { store } = setUp();
    store.setWorkWindow("10:00", "10:00");
    expect(store.getState().preferences.workStart).toBe("09:00");
    expect(store.getState().preferences.workEnd).toBe("17:30");
  });

  test.each([
    ["not JSON", "{oops"],
    ["an invalid plan", JSON.stringify({ plan: "pace=four-year", preferences: JSON.stringify(DEFAULT_PREFERENCES) })],
  ])("sets aside stored data that is %s and starts fresh", (_name, stored) => {
    const { store, backups, alerts } = setUp({ stored });
    expect(backups()).toEqual([stored]);
    expect(store.getState().plan.y1a).toEqual(["COMP30690", "COMP30940"]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain("copy");
  });

  test("keeps a backup of each unreadable save", () => {
    const { reopen, entries, backups } = setUp({ stored: "first bad" });
    entries.set(STORAGE_KEY, "second bad");
    reopen();
    expect(backups().sort()).toEqual(["first bad", "second bad"]);
  });

  test("keeps what another tab saved", () => {
    const { store, reopen } = setUp();
    const other = reopen();
    store.saveMeeting({ ...MEETING, day: 1 });
    other.setMaxDays(2);
    expect(reopen().getState().preferences.meetings.map((meeting) => meeting.label)).toEqual(["Tea round"]);
    expect(reopen().getState().preferences.maxDays).toBe(2);
  });

  test("shows what another tab saved when reloaded", () => {
    const { store, reopen } = setUp();
    let notified = 0;
    store.subscribe(() => notified++);
    reopen().setCapstone("internship");
    store.reload();
    expect(store.getState().plan.capstone).toBe("internship");
    expect(notified).toBe(1);
  });

  test("closes a picker for a term that another tab removed", () => {
    const { store, reopen } = setUp();
    store.openPicker("y3a", null);
    reopen().setPace("two-year");
    store.chooseCandidate("COMP47460");
    expect(reopen().getState().plan.y3a).toEqual([]);
    expect(store.getState().picker).toBeNull();
  });

  test("asks before a private link drops a saved meeting from an untouched plan", () => {
    const { store, questions } = setUp({ accept: false });
    store.saveMeeting({ ...MEETING, day: 1 });
    store.openLink(`#${encodePrivateLink(LINKED, LINKED_PREFERENCES)}`);
    expect(questions).toHaveLength(1);
    expect(questions[0]).toContain("meetings");
    expect(store.getState().preferences.meetings.map((meeting) => meeting.label)).toEqual(["Tea round"]);
  });

  test("asks before a plan link drops a chosen final project", () => {
    const { store, questions } = setUp({ accept: false });
    store.setCapstone("dissertation");
    store.openLink(`#${encodeShareLink(LINKED)}`);
    expect(questions).toHaveLength(1);
    expect(questions[0]).toContain("final project");
    expect(store.getState().plan.capstone).toBe("dissertation");
  });

  test("removes a module code that is not in the catalogue", () => {
    const stored = JSON.stringify({
      plan: "pace=two-year&y1a=COMP99999&y1s=&y2a=&y2s=&y3a=&y3s=&capstone=undecided",
      preferences: JSON.stringify(DEFAULT_PREFERENCES),
    });
    const { store, reopen } = setUp({ stored });
    store.removeModule("y1a", "COMP99999");
    expect(reopen().getState().plan.y1a).toEqual([]);
  });

  test("warns once when storage cannot be written and keeps working", () => {
    const { store, alerts } = setUp({ full: true });
    store.setMaxDays(2);
    store.setCapstone("internship");
    expect(alerts).toHaveLength(1);
    expect(store.getState().plan.capstone).toBe("internship");
  });

  test("replaces an edited plan from a link only after a yes", () => {
    const accepted = setUp();
    accepted.store.removeModule("y1a", "COMP30690");
    accepted.store.openLink(`#${encodeShareLink(LINKED)}`);
    expect(accepted.questions).toHaveLength(1);
    expect(accepted.store.getState().plan).toEqual(LINKED);

    const declined = setUp({ accept: false });
    declined.store.removeModule("y1a", "COMP30690");
    declined.store.openLink(`#${encodePrivateLink(LINKED, LINKED_PREFERENCES)}`);
    expect(declined.store.getState().plan.y1a).toEqual(["COMP30940"]);
    expect(declined.store.getState().preferences.meetings).toEqual([]);
  });

  test("keeps the stored plan when a link is broken", () => {
    const { store, alerts } = setUp();
    store.openLink("#pace=two-year&y1a=nonsense");
    expect(alerts).toHaveLength(1);
    expect(store.getState().plan.y1a).toEqual(["COMP30690", "COMP30940"]);
  });

  test("keeps stored preferences for a share link", () => {
    const { store, questions } = setUp();
    store.saveMeeting({ ...MEETING, day: 1 });
    store.openLink(`#${encodeShareLink(LINKED)}`);
    expect(questions).toEqual([]);
    expect(store.getState().plan).toEqual(LINKED);
    expect(store.getState().preferences.meetings.map((meeting) => meeting.label)).toEqual(["Tea round"]);
  });

  test("replaces preferences from a private link", () => {
    const { store, reopen, questions } = setUp();
    store.saveMeeting({ ...MEETING, day: 1 });
    store.openLink(`#${encodePrivateLink(LINKED, LINKED_PREFERENCES)}`);
    expect(questions).toHaveLength(1);
    expect(reopen().getState().preferences).toEqual(LINKED_PREFERENCES);
    expect(reopen().getState().plan).toEqual(LINKED);
  });
});
