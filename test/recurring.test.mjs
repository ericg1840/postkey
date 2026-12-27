import test from "node:test";
import assert from "node:assert/strict";
import { generateRecurringPosts } from "../functions/api/content/posts.mjs";
import { recurringDays } from "../src/lib/planner.mjs";

function stubDb() {
  const calls = [];
  return {
    calls,
    sql(strings, ...values) {
      calls.push({ text: strings.join("?"), values });
      return Promise.resolve([]);
    },
  };
}

test("generation is a single statement gated on the per-month ledger", async () => {
  const db = stubDb();
  await generateRecurringPosts(db, 7, "2026-02");
  assert.equal(db.calls.length, 1);
  const { text } = db.calls[0];
  // The ledger claim is what stops a dismissed suggestion coming back and
  // two concurrent views both inserting — losing it reintroduces both bugs.
  assert.match(text, /INSERT INTO content_recurring_generated/);
  assert.match(text, /ON CONFLICT DO NOTHING/);
  assert.match(text, /FROM claimed/);
});

test("scopes to the user's active topics and clamps to the month's length", async () => {
  const db = stubDb();
  await generateRecurringPosts(db, 7, "2026-02");
  const { text, values } = db.calls[0];
  assert.match(text, /user_id = \? AND active = true/);
  assert.ok(values.includes(7));
  assert.ok(values.includes("2026-02"));
  assert.equal(values.find(Array.isArray)[30], 28, "February 2026 has 28 days");
});

test("leap-year February clamps to the 29th", async () => {
  const db = stubDb();
  await generateRecurringPosts(db, 7, "2028-02");
  assert.equal(db.calls[0].values.find(Array.isArray)[30], 29);
});

test("a topic steps off a holiday, to the next day or back at the month's end", () => {
  assert.equal(recurringDays("2026-11")[10], 12, "Veterans Day moves to the 12th");
  assert.equal(recurringDays("2026-12")[30], 30, "New Year's Eve has no next day this month");
  assert.equal(recurringDays("2026-12")[24], 27, "steps past Christmas and Kwanzaa");
  assert.equal(recurringDays("2026-12")[9], 10, "ordinary days stay put");
  assert.equal(recurringDays("2026-06").length, 31);
});
