import { describe, expect, test } from "bun:test";
import { decodeLink, encodePrivateLink, encodeShareLink } from "../../src/app/links.ts";
import { DEFAULT_PREFERENCES, type Preferences } from "../../src/app/preferences.ts";
import { startingPlan } from "../../src/domain/starting-plans.ts";

const PREFERENCES: Preferences = {
  ...DEFAULT_PREFERENCES,
  meetings: [
    { id: "m1", label: "Teapot & biscuit sync + 50%", day: 3, start: "14:00", end: "14:20", flexibility: "fixed" },
  ],
};

const PLAN = startingPlan("three-year", "campus-first");

describe("links", () => {
  test("a share link carries the plan and no meeting text", () => {
    const link = encodeShareLink(PLAN);
    expect(link).not.toMatch(/Teapot|biscuit|meetings|prefs/);
    expect(decodeLink(`#${link}`)).toEqual({ plan: PLAN, preferences: null });
  });

  test("a private link carries the plan and the preferences", () => {
    expect(decodeLink(`#${encodePrivateLink(PLAN, PREFERENCES)}`)).toEqual({ plan: PLAN, preferences: PREFERENCES });
  });

  test.each([
    ["empty fragment", ""],
    ["preferences without a plan", "prefs=%7B%7D"],
    ["broken preferences", `${encodeShareLink(PLAN)}&prefs=%7B`],
    ["empty preferences", `${encodeShareLink(PLAN)}&prefs=`],
    ["repeated preferences", `${encodePrivateLink(PLAN, PREFERENCES)}&prefs=%7B%7D`],
    ["unknown field", `${encodeShareLink(PLAN)}&extra=1`],
  ])("rejects %s", (_name, fragment) => {
    expect(() => decodeLink(fragment)).toThrow();
  });
});
