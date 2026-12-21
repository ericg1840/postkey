import { test } from "node:test";
import assert from "node:assert/strict";
import { mayPublish } from "../functions/api/bio.mjs";

test("publishing a page takes a confirmed email", () => {
  assert.equal(mayPublish({ email_verified_at: null }, "jane"), false);
  assert.equal(mayPublish({ email_verified_at: "2026-01-01" }, "jane"), true);
});

test("saving without a handle doesn't", () => {
  assert.equal(mayPublish({ email_verified_at: null }, ""), true);
});
