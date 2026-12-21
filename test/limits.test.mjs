import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hasRoomForPost, hasRoomForIdea, hasRoomForTopic, isPlannableMonth,
  MAX_CONTENT_POSTS, MAX_CONTENT_IDEAS, MAX_RECURRING_TOPICS,
} from "../functions/_lib/limits.mjs";

const withCount = (count) => ({ sql: () => Promise.resolve([{ count }]) });

test("each cap allows up to its limit and no further", async () => {
  assert.equal(await hasRoomForPost(withCount(MAX_CONTENT_POSTS - 1), 1), true);
  assert.equal(await hasRoomForPost(withCount(MAX_CONTENT_POSTS), 1), false);
  assert.equal(await hasRoomForPost(withCount(MAX_CONTENT_POSTS - 2), 1, 4), false);
  assert.equal(await hasRoomForIdea(withCount(MAX_CONTENT_IDEAS), 1), false);
  assert.equal(await hasRoomForTopic(withCount(MAX_RECURRING_TOPICS), 1), false);
});

test("recurring posts are only generated for months near now", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  for (const month of ["2026-11", "2026-12", "2027-01", "2028-12"]) assert.equal(isPlannableMonth(month, now), true, month);
  for (const month of ["2026-10", "2029-01", "9999-01", "2027-13", "2027-00"]) assert.equal(isPlannableMonth(month, now), false, month);
});
