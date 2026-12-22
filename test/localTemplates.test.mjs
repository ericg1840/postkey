import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { IDEA_GROUPS } from "../src/lib/postIdeas.mjs";
import { LOCAL_STYLE_LABELS, postTitle } from "../src/lib/localPost.mjs";
import { LOCAL_STARTERS, STYLE_EXAMPLES, parseScheduleLine, starterFor, withStyleExample } from "../src/lib/localTemplates.mjs";
import * as fairHousing from "../src/lib/fairHousing.mjs";

const starters = Object.entries(LOCAL_STARTERS);

describe("ready-made templates", () => {
  test("there is one for every planner idea outside Property marketing, and no strays", () => {
    const ideas = IDEA_GROUPS.filter((g) => g.category !== "listing").flatMap((g) => g.ideas);
    assert.deepEqual(Object.keys(LOCAL_STARTERS).sort(), [...ideas].sort());
  });

  test("each uses a real layout and, for cards, a real topic", () => {
    const tool = readFileSync(new URL("../src/CommunityTool.jsx", import.meta.url), "utf8");
    for (const [title, s] of starters) {
      assert.ok(LOCAL_STYLE_LABELS[s.style], title);
      assert.equal(!!s.template, s.style === "card", title);
      if (s.template) assert.match(tool, new RegExp(`^  ${s.template}: \\{$`, "m"), title);
      assert.ok(postTitle({ style: s.style, ...s.fields }), title);
    }
  });

  test("the text fits its layout", () => {
    const maxLines = { tips: 8, checklist: 6, stats: 7, steps: 5, schedule: 6 };
    for (const [title, { style, fields }] of starters) {
      if (fields.body) assert.ok(fields.body.length <= 120, title);
      if (fields.quoteText) assert.ok(fields.quoteText.length <= 140, title);
      if (fields.listItems) assert.ok(fields.listItems.split("\n").length <= maxLines[style], title);
    }
  });

  test("none trips the fair-housing wording check", () => {
    for (const [title, { fields }] of starters) {
      const text = Object.values(fields).join("\n");
      for (const rule of fairHousing.FAIR_HOUSING_RULES) assert.equal(text.search(rule.pattern), -1, `${title}: ${rule.id}`);
    }
  });

  test("found by title whatever the case, and not for anything else", () => {
    assert.equal(starterFor(" renting VS. buying ")?.style, "poll");
    assert.equal(starterFor("Just listed"), null);
    assert.equal(starterFor("constructor"), null);
    assert.equal(starterFor(undefined), null);
  });
});

describe("withStyleExample", () => {
  const defaults = { subject: "The Kettle & Vine", bigNumber: "5", listItems: "Turn on the AC" };

  test("fills in the layout's example over untouched text", () => {
    assert.equal(withStyleExample(defaults, "steps", [defaults]).subject, STYLE_EXAMPLES.steps.subject);
    const steps = withStyleExample(defaults, "steps", [defaults]);
    assert.equal(withStyleExample(steps, "stats", [defaults]).bigNumber, "$450,000");
  });

  test("keeps anything the agent typed", () => {
    const edited = { ...defaults, subject: "My own title" };
    assert.equal(withStyleExample(edited, "steps", [defaults]), edited);
  });
});

test("parseScheduleLine splits the day or time from the event", () => {
  assert.deepEqual(parseScheduleLine("Sat 10 AM - Farmers market"), { when: "Sat 10 AM", what: "Farmers market" });
  assert.deepEqual(parseScheduleLine("Fri – Open-air movie - Main St"), { when: "Fri", what: "Open-air movie - Main St" });
  assert.deepEqual(parseScheduleLine("Open-air movie"), { when: "", what: "Open-air movie" });
});
