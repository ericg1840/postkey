import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { agendaWeeks, groupAgendaDays, formatDateRange, monthWeeks, newPostFor, weekIndexOf, withCategory, withDate } from "../src/lib/planner.mjs";

const day = (date, { posts = [], holiday } = {}) => ({ date, posts, holiday });
const shape = (items) => items.map((i) => (i.type === "day" ? i.day.date : i.days.map((d) => d.date)));

describe("groupAgendaDays", () => {
  test("collapses a run of empty days into one gap", () => {
    const days = [day("2026-10-01", { posts: [{}] }), day("2026-10-02"), day("2026-10-03"), day("2026-10-04"), day("2026-10-05", { posts: [{}] })];
    assert.deepEqual(shape(groupAgendaDays(days, "2026-09-23")), [
      "2026-10-01", ["2026-10-02", "2026-10-03", "2026-10-04"], "2026-10-05",
    ]);
  });

  test("leaves a single empty day as its own row", () => {
    const days = [day("2026-10-01", { posts: [{}] }), day("2026-10-02"), day("2026-10-03", { posts: [{}] })];
    assert.deepEqual(shape(groupAgendaDays(days, "2026-09-23")), ["2026-10-01", "2026-10-02", "2026-10-03"]);
  });

  test("never folds today or a holiday into a gap", () => {
    const days = [day("2026-10-10"), day("2026-10-11"), day("2026-10-12", { holiday: "Columbus Day" }), day("2026-10-13"), day("2026-10-14")];
    assert.deepEqual(shape(groupAgendaDays(days, "2026-10-13")), [
      ["2026-10-10", "2026-10-11"], "2026-10-12", "2026-10-13", "2026-10-14",
    ]);
  });

  test("handles a trailing run and an empty month", () => {
    assert.deepEqual(shape(groupAgendaDays([day("2026-10-30"), day("2026-10-31")], "2026-09-23")), [["2026-10-30", "2026-10-31"]]);
    assert.deepEqual(groupAgendaDays([], "2026-09-23"), []);
  });
});

describe("agendaWeeks", () => {
  const from = (first, last, posts = {}) => Array.from({ length: last - first + 1 }, (_, i) => {
    const date = `2026-09-${String(first + i).padStart(2, "0")}`;
    return day(date, { posts: posts[date] });
  });

  test("starts at today and splits on Sundays", () => {
    const weeks = agendaWeeks(from(23, 30), "2026-09-23"); // a Wednesday
    assert.deepEqual(weeks.map((w) => [w.index, w.label, w.days[0].date, w.days.at(-1).date]), [
      [3, "This week", "2026-09-23", "2026-09-26"],
      [4, "Next week", "2026-09-27", "2026-09-30"],
    ]);
  });

  test("names no week in a month without today", () => {
    const weeks = agendaWeeks(from(1, 30), "2026-08-31");
    assert.equal(weeks.length, 5);
    assert.ok(weeks.every((w) => w.label === null));
  });

  test("counts suggestions apart from planned posts", () => {
    const [week] = agendaWeeks(from(6, 12, {
      "2026-09-07": [{ status: "confirmed" }, { status: "suggested" }],
      "2026-09-09": [{ status: "confirmed", posted: true }],
    }), "2026-08-31");
    assert.deepEqual([week.planned, week.suggested], [2, 1]);
  });

  test("handles no days", () => assert.deepEqual(agendaWeeks([], "2026-09-23"), []));
});

describe("formatDateRange", () => {
  test("drops the repeated month within one month", () => {
    assert.equal(formatDateRange("2026-10-03", "2026-10-06"), "Oct 3 – 6");
  });

  test("names both months across a boundary", () => {
    assert.equal(formatDateRange("2026-10-30", "2026-11-02"), "Oct 30 – Nov 2");
  });
});

describe("monthWeeks / weekIndexOf", () => {
  test("pads the first and last weeks with nulls (Sep 2026 starts on a Tuesday)", () => {
    const weeks = monthWeeks("2026-09");
    assert.equal(weeks.length, 5);
    assert.deepEqual(weeks[0].slice(0, 3), [null, null, "2026-09-01"]);
    assert.deepEqual(weeks[4], ["2026-09-27", "2026-09-28", "2026-09-29", "2026-09-30", null, null, null]);
    assert.ok(weeks.every((w) => w.length === 7));
  });

  test("a month can span six weeks", () => {
    assert.equal(monthWeeks("2026-08").length, 6); // Sat the 1st, 31 days
  });

  test("weekIndexOf finds the row a date sits in", () => {
    for (const key of ["2026-09-01", "2026-09-05", "2026-09-06", "2026-09-23", "2026-09-30", "2026-08-31"]) {
      const weeks = monthWeeks(key.slice(0, 7));
      assert.ok(weeks[weekIndexOf(key)].includes(key), key);
    }
  });
});

describe("holiday posts", () => {
  const nye = { date: "2026-12-31", title: "New Year's Eve", category: "holiday" };

  test("planning on a holiday starts that holiday's post, once", () => {
    assert.deepEqual(newPostFor("2026-12-31", []), nye);
    assert.deepEqual(newPostFor("2026-12-31", [{ ...nye, id: 1 }]), { date: "2026-12-31", title: "", category: "listing" });
    assert.deepEqual(newPostFor("2026-12-30", []), { date: "2026-12-30", title: "", category: "listing" });
  });

  test("either of two holidays sharing a day can be planned", () => {
    const post = newPostFor("2026-10-12", [], "Indigenous Peoples' Day");
    assert.equal(post.title, "Indigenous Peoples' Day");
    assert.equal(withCategory(post, "listing").title, "");
    assert.equal(withDate(post, "2026-10-31").title, "Halloween");
  });

  test("changing category fills in or clears only the holiday's own name", () => {
    assert.equal(withCategory(nye, "listing").title, "");
    assert.equal(withCategory({ ...nye, title: "", category: "listing" }, "holiday").title, "New Year's Eve");
    assert.equal(withCategory({ ...nye, title: "NYE open house" }, "listing").title, "NYE open house");
    assert.equal(withCategory({ ...nye, id: 1 }, "community").title, "New Year's Eve");
  });

  test("changing the date follows the holiday, and copes with a cleared date", () => {
    assert.equal(withDate(nye, "2027-01-01").title, "New Year's Day");
    assert.equal(withDate(nye, "2026-12-30").title, "New Year's Eve");
    assert.equal(withDate({ ...nye, title: "See you next year" }, "2027-01-01").title, "See you next year");
    assert.equal(withDate(nye, "").title, "New Year's Eve");
  });
});
