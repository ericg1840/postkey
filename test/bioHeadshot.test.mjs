import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// The handler builds its own database client, so this checks the source for
// the one thing that must not come back.
test("the headshot endpoint never redirects", async () => {
  const source = await readFile(new URL("../functions/api/bio-headshot.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /redirect\s*\(|Location/);
});
