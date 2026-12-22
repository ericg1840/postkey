import { test } from "node:test";
import assert from "node:assert/strict";
import { IDEA_GROUPS, PLAN_CATEGORY_KEYS, randomIdea, shuffledIdeas } from "../src/lib/postIdeas.mjs";

test("the library is 50 distinct ideas in valid categories", () => {
  const titles = IDEA_GROUPS.flatMap((g) => g.ideas);
  assert.equal(titles.length, 50);
  assert.equal(new Set(titles.map((t) => t.toLowerCase())).size, 50);
  assert.ok(IDEA_GROUPS.every((g) => PLAN_CATEGORY_KEYS.includes(g.category)));
});

test("shuffledIdeas always returns the whole library, recently used last", () => {
  const recentTitles = ["just listed", "Renting vs. buying"];
  const out = shuffledIdeas({ recentTitles }).map((i) => i.title);
  assert.equal(new Set(out).size, 50);
  assert.deepEqual(out.slice(-2).sort(), ["Just listed", "Renting vs. buying"]);
});

test("randomIdea stays in the category and skips excluded titles", () => {
  const { ideas } = IDEA_GROUPS.find((g) => g.category === "buyer");
  assert.deepEqual(randomIdea({ category: "buyer", exclude: ideas.slice(1) }), { title: ideas[0], category: "buyer" });
  assert.equal(randomIdea({ category: "buyer", exclude: ideas }), null);
});

test("randomIdea draws on the whole library for a category with no ideas", () => {
  assert.ok(randomIdea({ category: "promo" }));
});
