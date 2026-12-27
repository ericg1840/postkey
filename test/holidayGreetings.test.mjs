import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { holidaysForYear } from "../src/lib/holidays.mjs";
import { FAIR_HOUSING_RULES } from "../src/lib/fairHousing.mjs";
import { LOCAL_STYLE_LABELS, postTitle } from "../src/lib/localPost.mjs";
import { starterFor } from "../src/lib/localTemplates.mjs";
import { readFileSync } from "node:fs";
import { HOLIDAY_BACKGROUNDS, HOLIDAY_GREETINGS, OTHER_HOLIDAY, holidayFields, holidayPostFor, nextHolidayFields, plannedHolidayPost, withHoliday } from "../src/lib/holidayGreetings.mjs";

describe("holiday greetings", () => {
  test("every planner holiday opens as its own greeting", () => {
    for (const { name } of holidaysForYear(2026)) {
      const post = holidayPostFor(name);
      assert.equal(post?.holiday, name);
      assert.ok(LOCAL_STYLE_LABELS[post.style]);
      assert.equal(postTitle(post), post.holidayGreeting);
      assert.equal(starterFor(name), null, name);
    }
  });

  test("names are unique and the text fits the layout", () => {
    assert.equal(new Set(HOLIDAY_GREETINGS.map((h) => h.name)).size, HOLIDAY_GREETINGS.length);
    for (const h of HOLIDAY_GREETINGS) {
      assert.ok(h.message.length <= 120, h.name);
      for (const g of h.greetings) assert.ok(g.length <= 40, g);
    }
  });

  test("days of remembrance aren't wished happy", () => {
    for (const name of ["Memorial Day", "Veterans Day", "Martin Luther King Jr. Day"]) {
      for (const g of HOLIDAY_GREETINGS.find((h) => h.name === name).greetings) assert.doesNotMatch(g, /happy/i);
    }
  });

  test("none trips the fair-housing wording check", () => {
    for (const h of HOLIDAY_GREETINGS) {
      for (const rule of FAIR_HOUSING_RULES) assert.equal([...h.greetings, h.message].join("\n").search(rule.pattern), -1, `${h.name}: ${rule.id}`);
    }
  });

  test("found by greeting or nickname, and not for anything else", () => {
    assert.equal(holidayPostFor(" merry christmas ")?.holiday, "Christmas");
    assert.equal(holidayPostFor("Mother’s Day")?.holiday, "Mother's Day");
    assert.equal(holidayPostFor("4th of July")?.holiday, "Independence Day");
    for (const title of ["Local holiday events", "constructor", OTHER_HOLIDAY, "", undefined]) assert.equal(holidayPostFor(title), null);
  });

  test("starts on the next holiday, across the new year", () => {
    assert.equal(nextHolidayFields("2026-12-20").holiday, "Christmas");
    assert.equal(nextHolidayFields("2027-01-02").holiday, "Martin Luther King Jr. Day");
  });
});

test("every background offered has something to paint it", () => {
  const layouts = readFileSync(new URL("../src/localLayouts.mjs", import.meta.url), "utf8");
  const painters = layouts.slice(layouts.indexOf("const HOLIDAY_PAINT = {"));
  for (const { key } of HOLIDAY_BACKGROUNDS) assert.match(painters, new RegExp(`^  ${key}: \\{$`, "m"));
});

describe("withHoliday", () => {
  const christmas = holidayFields("Christmas");

  test("swaps the greeting and an untouched message", () => {
    assert.deepEqual(withHoliday(christmas, "Hanukkah"), holidayFields("Hanukkah"));
  });

  test("keeps a message the agent wrote", () => {
    const next = withHoliday({ ...christmas, holidayMessage: "See you at the toy drive!" }, "Hanukkah");
    assert.equal(next.holidayGreeting, "Happy Hanukkah");
    assert.equal(next.holidayMessage, "See you at the toy drive!");
  });
});

test("a Holiday-category post opens by its title, then its day, then its own words", () => {
  assert.equal(plannedHolidayPost("Christmas", "2026-12-31").holiday, "Christmas");
  assert.equal(plannedHolidayPost("Ringing in 2027", "2026-12-31").holiday, "New Year's Eve");
  const own = plannedHolidayPost("Happy Pi Day", "2027-03-14");
  assert.deepEqual([own.style, own.holiday, own.holidayGreeting], ["holiday", OTHER_HOLIDAY, "Happy Pi Day"]);
});
