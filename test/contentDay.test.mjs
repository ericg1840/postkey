import { test } from "node:test";
import assert from "node:assert/strict";
import { IDEA_GROUPS, PLAN_CATEGORY_KEYS } from "../src/lib/postIdeas.mjs";
import { SHOT_PLACES, buildShotList, contentDayPosts, hasSpecificShots, shotListText, shotsFor } from "../src/lib/contentDay.mjs";

const post = (id, title, category = "listing", extra = {}) => ({ id, title, category, date: "2027-01-10", status: "confirmed", posted: false, ...extra });

test("every library idea has its own shots, in a known place", () => {
  const places = new Set(SHOT_PLACES.map((p) => p.key));
  for (const { category, ideas } of IDEA_GROUPS) {
    for (const title of ideas) {
      assert.ok(hasSpecificShots(title), `no shots written for "${title}"`);
      assert.ok(shotsFor({ title, category }).every((s) => places.has(s.place) && s.text));
    }
  }
});

test("local ideas are shot around town and property ideas at a property", () => {
  for (const [category, place] of [["community", "town"], ["listing", "property"]]) {
    for (const title of IDEA_GROUPS.find((g) => g.category === category).ideas) {
      assert.ok(shotsFor({ title, category }).every((s) => s.place === place), title);
    }
  }
});

test("an agent's own titles match on their wording, else fall back to the category", () => {
  assert.deepEqual(shotsFor({ title: "419 Tall Oaks Dr — Just Listed", category: "listing" }), shotsFor({ title: "Just listed", category: "listing" }));
  for (const category of PLAN_CATEGORY_KEYS) assert.ok(shotsFor({ title: "Zzz", category }).length > 0);
  assert.ok(shotsFor({ title: "Zzz", category: "unknown" }).length > 0);
});

test("contentDayPosts keeps confirmed, unposted, upcoming posts in date order", () => {
  const out = contentDayPosts([
    post(1, "Later", "listing", { date: "2027-01-20" }),
    post(2, "Past", "listing", { date: "2027-01-04" }),
    post(3, "Suggested", "listing", { status: "suggested" }),
    post(4, "Posted", "listing", { posted: true }),
    post(5, "Today", "listing", { date: "2027-01-05" }),
  ], "2027-01-05");
  assert.deepEqual(out.map((p) => p.id), [5, 1]);
});

test("the shot list groups by place, skips empty places and gives every shot its own key", () => {
  const list = buildShotList([post(1, "Just listed"), post(2, "Just listed"), post(3, "Local parks and playgrounds", "community")]);
  assert.deepEqual(list.map((p) => p.key), ["property", "town"]);
  assert.deepEqual(list[0].items.map((i) => i.post.id), [1, 2]);
  const keys = list.flatMap((p) => p.items.flatMap((i) => i.shots.map((s) => s.key)));
  assert.equal(new Set(keys).size, keys.length);
});

test("the copied list reads as plain text", () => {
  const text = shotListText(buildShotList([post(1, "Guess the listing price", "bts")]), "Shot list: January 2027");
  assert.equal(text, "Shot list: January 2027\n\nAT A PROPERTY\nGuess the listing price\n- The home's most surprising room");
});
