import { describe, expect, test } from "bun:test";
import { decodePreferences, encodePreferences, type Preferences } from "../../src/app/preferences.ts";

const SAVED: Preferences = {
  maxDays: 2,
  workStart: "08:00",
  workEnd: "16:00",
  grades: { COMP47460: "A+" },
  classStyle: "fewest-days",
  meetings: [{ id: "m1", label: "Tea round", day: 1, start: "14:00", end: "14:20", flexibility: "movable" }],
};

describe("preferences", () => {
  test("round trips", () => {
    expect(decodePreferences(encodePreferences(SAVED))).toEqual(SAVED);
  });

  test.each([
    ["not JSON", "maxDays=3"],
    ["four days", '{"maxDays":4,"workStart":"09:00","workEnd":"17:30","grades":{},"meetings":[],"classStyle":"campus-first"}'],
    ["unknown grade", '{"maxDays":3,"workStart":"09:00","workEnd":"17:30","grades":{"COMP47460":"E"},"meetings":[],"classStyle":"campus-first"}'],
    ["reversed work hours", '{"maxDays":3,"workStart":"17:30","workEnd":"09:00","grades":{},"meetings":[],"classStyle":"campus-first"}'],
    ["a meeting ending before it starts", '{"maxDays":3,"workStart":"09:00","workEnd":"17:30","grades":{},"meetings":[{"id":"m1","label":"Tea round","day":1,"start":"14:20","end":"14:00","flexibility":"fixed"}],"classStyle":"campus-first"}'],
    ["a meeting on Sunday", '{"maxDays":3,"workStart":"09:00","workEnd":"17:30","grades":{},"meetings":[{"id":"m1","label":"Tea round","day":7,"start":"14:00","end":"14:20","flexibility":"fixed"}],"classStyle":"campus-first"}'],
    ["a 61 character label", '{"maxDays":3,"workStart":"09:00","workEnd":"17:30","grades":{},"meetings":[{"id":"m1","label":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx","day":1,"start":"14:00","end":"14:20","flexibility":"fixed"}],"classStyle":"campus-first"}'],
  ])("rejects %s", (_name, text) => {
    expect(() => decodePreferences(text)).toThrow();
  });
});
