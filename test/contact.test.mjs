import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { SUPPORT_EMAIL } from "../src/lib/contact.mjs";

const SRC = fileURLToPath(new URL("../src", import.meta.url));

test("the support address is on the site's own domain", () => {
  assert.match(SUPPORT_EMAIL, /@postkeyapp\.io$/);
});

// postkey.app is a different domain: mail sent there doesn't reach us.
test("no page points at the postkey.app domain", async () => {
  for (const name of await readdir(SRC, { recursive: true })) {
    if (!/\.(jsx?|mjs)$/.test(name)) continue;
    const source = await readFile(path.join(SRC, name), "utf8");
    assert.doesNotMatch(source, /postkey\.app\b/, name);
  }
});
